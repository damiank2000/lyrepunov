import * as Tone from "tone";
import { attractorCycle, lyapunov, Orbit, type Point, type Sequence } from "../engine/lyapunov";
import { Channel } from "./channel";
import { LAYERS, type Layer, type MelodyVoice, type Mix, type Waveform } from "./mix";
import { degreeToMidi, SCALES, type ScaleName } from "./scales";

export { LAYERS, type Layer };

/**
 * Chaotic Garden: generative music driven by the Lyapunov system at the
 * listener's position.
 *
 *  Bass        loops the attractor's cycle; in chaotic regions it holds the root
 *  Melody      notes chosen from a running orbit, steered toward chord tones by Structure
 *  Percussion  fires when the orbit crosses thresholds (quantised by Structure)
 *  Texture     a drone and grain cloud that brighten and thicken with chaos
 *
 * Structure moves the whole piece from free-form ambient (0) to rhythmic/melodic (1).
 */

export interface GardenSettings {
  chaos: number; // 0..1
  structure: number; // 0..1
  tempo: number; // BPM
  scale: ScaleName;
  root: number; // pitch class, 0 = C
  volume: number; // dB
  muted: Record<Layer, boolean>;
  mix: Mix;
  melodyVoice: MelodyVoice;
}

export interface GardenState {
  lambda: number;
  period: number; // 0 when chaotic
}

/** MIDI parts; texture splits into the drone and the grain cloud. */
export type Part = "bass" | "melody" | "drums" | "drone" | "grains";

/** A note as played, for MIDI capture. Times are audio-context seconds. */
export interface NoteEvent {
  part: Part;
  pitch: number; // MIDI note number
  time: number;
  duration: number; // seconds
  velocity: number; // 0..1
  bpm: number; // tempo setting when played
}

// General MIDI drum notes
const KICK = 36;
const SNARE = 38;
const CLOSED_HAT = 42;

// Slider drags arrive far faster than they need applying; changes are batched to this interval.
const APPLY_INTERVAL_MS = 40;
// A bigger audio buffer and a longer scheduling lookahead than Tone's defaults trade a little
// control latency for resilience: the main thread can stall (painting, React) without notes
// arriving late or the audio thread running dry.
const LATENCY_HINT = "playback";
const LOOK_AHEAD_S = 0.2;
// Reverb tail length. A convolution reverb costs roughly in proportion to its length, and it is
// the largest steady load on the audio thread, so this is shorter than the 7 s it started at.
const REVERB_DECAY_S = 4.5;

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const midiToFreq = (m: number) => Tone.Frequency(m, "midi").toFrequency();

// Melody oscillators for each waveform ("Auto" is chosen by Structure), and level
// trims, measured so each sounds about as loud as the soft default (brighter
// waveforms sound louder at the same level, so they sit a little lower)
const WAVE_OSCILLATOR = {
  Sawtooth: { type: "sawtooth" },
  Square: { type: "square" },
  Pulse: { type: "pulse", width: 0.2 },
  Supersaw: { type: "fatsawtooth", count: 3, spread: 35 },
} as const;
const WAVE_TRIM_DB: Record<Waveform, number> = { Auto: 0, Sawtooth: -1, Square: -5.5, Pulse: -3.5, Supersaw: 4 };

export class ChaoticGarden {
  /** performance.now() of each layer's latest note, for the UI activity lights. */
  readonly activity: Record<Layer, number> = { bass: 0, melody: 0, percussion: 0, texture: 0 };
  readonly state: GardenState = { lambda: 0, period: 0 };
  /** Receives every audible note while set (muted layers are skipped). */
  onNote: ((e: NoteEvent) => void) | null = null;

  private settings: GardenSettings;
  private rhythmOrbit = new Orbit(3.4, 3.4, [0, 1]);
  private melodyOrbit = new Orbit(3.4, 3.4, [0, 1]);
  private cycle: number[] = [];
  private step = 0;
  private bassCount = 0;
  private chordRoot = 0;
  private melodyDegree = 7;
  private prevX = 0.5;
  private pending = { kick: false, snare: false, hat: false };
  private built = false;
  private playing = false;
  /** What the audio graph currently reflects, so an update only touches what changed. */
  private applied: Partial<Omit<GardenSettings, "chaos" | "scale" | "structure">> & { structure?: number } = {};
  private lastApply = 0;
  private applyTimer: ReturnType<typeof setTimeout> | undefined;

  // Audio graph, built on first start (browsers require a user gesture)
  private master!: Tone.Volume;
  private clipper!: Tone.WaveShaper;
  private reverbReturn!: Tone.Gain;
  private channels!: Record<Layer, Channel>;
  private bass!: Tone.MonoSynth;
  private melody!: Tone.PolySynth<Tone.MonoSynth>;
  private kick!: Tone.MembraneSynth;
  private snare!: Tone.NoiseSynth;
  private hat!: Tone.NoiseSynth;
  private drone!: Tone.FatOscillator;
  private droneFifth!: Tone.FatOscillator;
  private droneFilter!: Tone.Filter;
  private droneGain!: Tone.Gain;
  private wind!: Tone.Noise;
  private windFilter!: Tone.Filter;
  private windGain!: Tone.Gain;
  private grains!: Tone.PolySynth;

  constructor(settings: GardenSettings) {
    this.settings = settings;
  }

  get isPlaying() {
    return this.playing;
  }

  /** The tempo setting in BPM (the transport may still be ramping toward it). */
  get tempo() {
    return this.settings.tempo;
  }

  async start() {
    if (!this.built) Tone.setContext(new Tone.Context({ latencyHint: LATENCY_HINT, lookAhead: LOOK_AHEAD_S }));
    await Tone.start();
    if (!this.built) this.build();
    this.applySettings();
    this.drone.start();
    this.droneFifth.start();
    this.wind.start();
    Tone.getTransport().start();
    this.playing = true;
  }

  stop() {
    if (!this.built) return;
    Tone.getTransport().stop();
    this.drone.stop();
    this.droneFifth.stop();
    this.wind.stop();
    this.melody.releaseAll();
    this.grains.releaseAll();
    this.bass.triggerRelease();
    this.playing = false;
  }

  /** The node to tap for recording. */
  get output(): Tone.ToneAudioNode | null {
    return this.built ? this.clipper : null;
  }

  update(settings: GardenSettings) {
    this.settings = settings;
    if (!this.built) return;
    // Apply now if it has been a while, otherwise once the interval is up (with the latest values)
    const wait = APPLY_INTERVAL_MS - (performance.now() - this.lastApply);
    if (wait <= 0) this.applySettings();
    else this.applyTimer ??= setTimeout(() => this.applySettings(), wait);
  }

  /** Moves the listening point. Orbits keep their x, so the music morphs rather than restarts. */
  setListener(p: Point, seq: Sequence) {
    for (const orbit of [this.rhythmOrbit, this.melodyOrbit]) {
      orbit.a = p.a;
      orbit.b = p.b;
      orbit.seq = seq;
    }
    this.state.lambda = Math.max(-3, Math.min(1, lyapunov(p.a, p.b, seq)));
    this.cycle = this.state.lambda < 0 ? attractorCycle(p.a, p.b, seq, 12, 400) : [];
    this.state.period = this.cycle.length;
  }

  private build() {
    // Output safety for high resonance and distortion: a limiter catches peaks, then a
    // soft clipper rounds off anything left (unity gain at normal levels, never above -1 dBFS)
    this.clipper = new Tone.WaveShaper((x) => 0.89 * Math.tanh(x / 0.89), 4096).toDestination();
    this.clipper.oversample = "2x";
    const limiter = new Tone.Limiter(-3).connect(this.clipper);
    this.master = new Tone.Volume(this.settings.volume).connect(limiter);

    // Shared effects, fed by each channel's sends. The delay's echoes also get some reverb.
    this.reverbReturn = new Tone.Gain(1).connect(this.master);
    const reverb = new Tone.Reverb({ decay: REVERB_DECAY_S, wet: 1 }).connect(this.reverbReturn);
    const delay = new Tone.FeedbackDelay({ delayTime: "8n.", feedback: 0.35, wet: 1 }).connect(this.master);
    delay.connect(new Tone.Gain(0.3).connect(reverb));

    this.channels = {
      bass: new Channel(this.master, reverb, delay),
      melody: new Channel(this.master, reverb, delay),
      percussion: new Channel(this.master, reverb, delay),
      texture: new Channel(this.master, reverb, delay),
    };

    this.bass = new Tone.MonoSynth({
      oscillator: { type: "sawtooth" },
      filter: { Q: 2, type: "lowpass", rolloff: -24 },
      envelope: { attack: 0.01, decay: 0.3, sustain: 0.5, release: 0.4 },
      filterEnvelope: { attack: 0.005, decay: 0.25, sustain: 0.2, release: 0.5, baseFrequency: 70, octaves: 2.5 },
    }).connect(this.channels.bass.input);

    // Each voice has its own filter, so every note can open and close it (the envelope)
    this.melody = new Tone.PolySynth(Tone.MonoSynth, {
      oscillator: { type: "triangle" },
      envelope: { attack: 0.02, decay: 0.2, sustain: 0.3, release: 0.8 },
      filter: { type: "lowpass", rolloff: -24, Q: 0.7 },
      filterEnvelope: { attack: 0.005, decay: 0.3, sustain: 0.1, release: 0.8, baseFrequency: 20000, octaves: 0 },
    }).connect(this.channels.melody.input);
    this.melody.maxPolyphony = 12;

    this.kick = new Tone.MembraneSynth({ pitchDecay: 0.04, octaves: 6, envelope: { attack: 0.001, decay: 0.35, sustain: 0 } }).connect(
      this.channels.percussion.input,
    );
    this.snare = new Tone.NoiseSynth({ noise: { type: "white" }, envelope: { attack: 0.001, decay: 0.14, sustain: 0 } }).connect(
      this.channels.percussion.input,
    );
    // A closed hat as a short burst of high-passed noise. It was a MetalSynth (six FM oscillator
    // pairs per hit), which alone took about as much audio CPU as everything else together. The
    // volume matches the old hat's level, measured.
    const hatFilter = new Tone.Filter({ type: "highpass", frequency: 7000, Q: 0.5 }).connect(this.channels.percussion.input);
    this.hat = new Tone.NoiseSynth({
      noise: { type: "white" },
      envelope: { attack: 0.001, decay: 0.05, sustain: 0, release: 0.01 },
      volume: -5,
    }).connect(hatFilter);

    this.droneGain = new Tone.Gain(0.25).connect(this.channels.texture.input);
    this.droneFilter = new Tone.Filter({ type: "lowpass", frequency: 400, Q: 1 }).connect(this.droneGain);
    this.drone = new Tone.FatOscillator({ type: "sawtooth", count: 3, spread: 20 }).connect(this.droneFilter);
    this.droneFifth = new Tone.FatOscillator({ type: "sawtooth", count: 3, spread: 20, volume: -6 }).connect(this.droneFilter);

    this.windGain = new Tone.Gain(0).connect(this.channels.texture.input);
    this.windFilter = new Tone.Filter({ type: "bandpass", frequency: 800, Q: 4 }).connect(this.windGain);
    this.wind = new Tone.Noise("pink").connect(this.windFilter);

    this.grains = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: "sine" },
      envelope: { attack: 0.003, decay: 0.09, sustain: 0, release: 0.12 },
      volume: -4,
    }).connect(this.channels.texture.input);
    this.grains.maxPolyphony = 16;

    new Tone.Loop((time) => this.tick(time), "16n").start(0);
    this.built = true;
  }

  /** Brings the audio graph in line with the settings, touching only what has changed. */
  private applySettings() {
    clearTimeout(this.applyTimer);
    this.applyTimer = undefined;
    this.lastApply = performance.now();
    const { tempo, volume, structure: s, muted, root, mix, melodyVoice } = this.settings;
    const was = this.applied;
    const structureChanged = s !== was.structure;
    const tempoChanged = tempo !== was.tempo;

    if (tempoChanged) Tone.getTransport().bpm.rampTo(tempo, 0.3);
    if (volume !== was.volume) this.master.volume.rampTo(volume, 0.1);

    // Free-form: washy and soft. Melodic: drier, punchier, percussion forward.
    // The user's mix applies on top of these levels.
    const baseDb: Record<Layer, number> = { bass: -6, melody: -10, percussion: lerp(-22, -6, s), texture: lerp(-6, -16, s) };
    for (const layer of LAYERS) {
      // A layer's strip depends on its own mix and mute, the base level (Structure) and the tempo (sweep)
      if (mix[layer] !== was.mix?.[layer] || muted[layer] !== was.muted?.[layer] || structureChanged || tempoChanged) {
        this.channels[layer].apply(mix[layer], baseDb[layer], muted[layer], tempo);
      }
    }
    if (structureChanged) {
      this.reverbReturn.gain.rampTo(lerp(1.5, 0.55, s), 0.5);
      this.bass.set({ envelope: { attack: lerp(0.3, 0.01, s), release: lerp(2, 0.2, s) } });
    }
    if (structureChanged || melodyVoice !== was.melodyVoice) this.applyMelodyVoice(melodyVoice, s);

    if (root !== was.root) {
      const droneRoot = midiToFreq(36 + root);
      this.drone.frequency.rampTo(droneRoot, 1);
      this.droneFifth.frequency.rampTo(droneRoot * 1.5, 1);
    }
    this.applied = { tempo, volume, structure: s, muted, root, mix, melodyVoice };
  }

  private applyMelodyVoice(voice: MelodyVoice, s: number) {
    const { waveform, envAmount: a, envDecay } = voice;
    this.melody.set({
      oscillator: waveform === "Auto" ? { type: s < 0.4 ? "sine" : "triangle" } : WAVE_OSCILLATOR[waveform],
      envelope: { attack: lerp(0.25, 0.01, s), release: lerp(2.5, 0.35, s) },
      // Envelope amount lowers the resting cutoff and widens the sweep each note makes
      filter: { Q: 0.7 + a * 5 },
      filterEnvelope: {
        baseFrequency: 20000 * Math.pow(120 / 20000, a), // 20 kHz (open) down to 120 Hz
        octaves: a * 6,
        decay: 0.05 * Math.pow(30, envDecay), // 50 ms pluck .. 1.5 s swell
      },
    });
    this.melody.volume.rampTo(WAVE_TRIM_DB[waveform], 0.1);
  }

  private flash(layer: Layer, time: number) {
    Tone.getDraw().schedule(() => (this.activity[layer] = performance.now()), time);
  }

  private emit(layer: Layer, part: Part, pitch: number, time: number, duration: number, velocity: number) {
    if (this.onNote && !this.settings.muted[layer]) {
      this.onNote({ part, pitch, time, duration, velocity, bpm: this.settings.tempo });
    }
  }

  private tick(time: number) {
    const { structure: s, chaos, root } = this.settings;
    const scale = SCALES[this.settings.scale];
    const sixteenth = Tone.Time("16n").toSeconds();
    const { lambda } = this.state;
    const chaosAmount = clamp01(lambda / 0.6); // 0 when stable, 1 when strongly chaotic
    const step = this.step++;
    const x = this.rhythmOrbit.step();

    // ---- Bass: loop the attractor cycle; hold the root when chaotic
    const bassEvery = s > 0.66 ? 4 : s > 0.33 ? 8 : 16;
    if (step % bassEvery === 0) {
      const degree = this.cycle.length ? Math.floor(this.cycle[this.bassCount % this.cycle.length] * scale.length) : 0;
      this.bassCount++;
      this.chordRoot = degree;
      const note = degreeToMidi(degree, scale, root, 1);
      const length = sixteenth * bassEvery * lerp(0.95, 0.6, s);
      const velocity = lerp(0.6, 0.9, s);
      this.bass.triggerAttackRelease(midiToFreq(note), length, time, velocity);
      this.flash("bass", time);
      this.emit("bass", "bass", note, time, length, velocity);
    }

    // ---- Melody: orbit picks the note, Structure limits leaps and favours chord tones
    const melodyEvery = s > 0.5 ? 2 : 4;
    if (step % melodyEvery === 0) {
      const mx = this.melodyOrbit.step();
      const restChance = lerp(0.55, 0.15, s);
      if (Math.random() > restChance) {
        let target = Math.floor(mx * scale.length * 2);
        if (Math.random() < s) {
          // Snap to the nearest chord tone (root, third and fifth above the bass)
          const chord = [0, 2, 4].map((d) => this.chordRoot + d);
          const candidates = [...chord, ...chord.map((d) => d + scale.length), ...chord.map((d) => d + scale.length * 2)];
          target = candidates.reduce((best, d) => (Math.abs(d - target) < Math.abs(best - target) ? d : best));
        }
        const maxLeap = Math.round(lerp(8, 2, s) + chaos * 3);
        const leap = Math.max(-maxLeap, Math.min(maxLeap, target - this.melodyDegree));
        this.melodyDegree = Math.max(0, Math.min(scale.length * 3, this.melodyDegree + leap));
        const note = degreeToMidi(this.melodyDegree, scale, root, 4);
        const jitter = Math.random() * 0.5 * sixteenth * (1 - s);
        const accent = step % 16 === 0 ? 1 : 0.75;
        const length = sixteenth * melodyEvery * lerp(2.5, 0.9, s);
        const velocity = accent * lerp(0.5, 0.8, s);
        this.melody.triggerAttackRelease(midiToFreq(note), length, time + jitter, velocity);
        this.flash("melody", time + jitter);
        this.emit("melody", "melody", note, time + jitter, length, velocity);
      }
    }

    // ---- Percussion: threshold crossings of the rhythm orbit
    if (this.prevX < 0.5 && x >= 0.5) this.pending.kick = true;
    if (Math.abs(x - this.prevX) > 0.6) this.pending.snare = true;
    if (this.prevX < 0.8 && x >= 0.8) this.pending.hat = true;
    this.prevX = x;
    if (s > 0.8 && step % 16 === 0) this.pending.kick = true; // anchor the downbeat

    // Quantised: hits wait for their grid slot. Free-form: they fire now, loosely.
    const quantised = s > 0.5;
    const jitter = quantised ? 0 : Math.random() * 0.5 * sixteenth * (1 - s);
    let hit = false;
    if (this.pending.kick && (!quantised || step % 4 === 0)) {
      this.kick.triggerAttackRelease("C1", "8n", time + jitter, 0.9);
      this.emit("percussion", "drums", KICK, time + jitter, sixteenth, 0.9);
      this.pending.kick = false;
      hit = true;
    }
    if (this.pending.snare && (!quantised || step % 8 === 4)) {
      this.snare.triggerAttackRelease("16n", time + jitter, 0.5);
      this.emit("percussion", "drums", SNARE, time + jitter, sixteenth, 0.5);
      this.pending.snare = false;
      hit = true;
    }
    if (this.pending.hat) {
      const velocity = 0.3 + Math.random() * 0.3;
      this.hat.triggerAttackRelease("32n", time + jitter, velocity);
      this.emit("percussion", "drums", CLOSED_HAT, time + jitter, sixteenth / 2, velocity);
      this.pending.hat = false;
      hit = true;
    }
    if (hit) this.flash("percussion", time + jitter);

    // ---- Texture: brighter, wider drone and denser grains as chaos rises
    const brightness = clamp01((lambda + 0.6) / 1.2);
    this.droneFilter.frequency.rampTo(lerp(180, 2200, brightness) * (0.8 + x * 0.4), sixteenth * 2, time);
    this.drone.spread = lerp(10, 60, chaosAmount);
    this.windGain.gain.rampTo(chaosAmount * lerp(0.25, 0.08, s), sixteenth * 4, time);
    this.windFilter.frequency.rampTo(300 + x * 3000, sixteenth, time);
    if (Math.random() < chaosAmount * 0.5 + chaos * 0.1) {
      const note = degreeToMidi(Math.floor(Math.random() * scale.length * 2), scale, root, 6);
      const offset = Math.random() * sixteenth;
      const velocity = 0.2 + Math.random() * 0.3;
      this.grains.triggerAttackRelease(midiToFreq(note), 0.05, time + offset, velocity);
      this.flash("texture", time + offset);
      this.emit("texture", "grains", note, time + offset, 0.05, velocity);
    }
    // The drone sounds continuously; for MIDI it becomes a held root and fifth each bar
    if (step % 16 === 0) {
      this.emit("texture", "drone", 36 + root, time, sixteenth * 16, 0.5);
      this.emit("texture", "drone", 43 + root, time, sixteenth * 16, 0.4);
    }
  }
}
