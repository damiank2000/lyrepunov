import * as Tone from "tone";
import { attractorCycle, lyapunov, Orbit, type Point, type Sequence } from "../engine/lyapunov";
import { createInstrument, type Bus, type Host, type Instrument, type Part, type TickContext } from "./instruments";
import { LAYERS, reverbDampingHz, reverbDecaySeconds, reverbGain, type InstrumentConfig, type Layer, type ReverbSettings } from "./mix";
import { SCALES, type ScaleName } from "./scales";

export { LAYERS, type Layer, type Part };

/**
 * Chaotic Garden: generative music driven by the Lyapunov system at the
 * listener's position. The garden is a list of instruments, each of one type:
 *
 *  Bass        loops the attractor's cycle; in chaotic regions it holds the root
 *  Melody      notes chosen from a running orbit, steered toward chord tones by Structure
 *  Percussion  fires when the orbit crosses thresholds (quantised by Structure)
 *  Texture     a drone and grain cloud that brighten and thicken with chaos
 *
 * Structure moves the whole piece from free-form ambient (0) to rhythmic/melodic (1).
 * The garden owns the clock, the shared effects and the master output; the instruments
 * (see ./instruments) own their sounds and what they play.
 */

export interface GardenSettings {
  chaos: number; // 0..1
  structure: number; // 0..1
  tempo: number; // BPM
  scale: ScaleName;
  root: number; // pitch class, 0 = C
  volume: number; // dB
  instruments: InstrumentConfig[];
  reverb: ReverbSettings;
  /** Light trades some richness for less CPU: a shorter reverb, fewer voices, a cheaper output stage. */
  quality: Quality;
  /** By instrument id. */
  muted: Record<string, boolean>;
}

export type Quality = "standard" | "light";

/**
 * The audio output buffer. A bigger one is more resilient (the audio thread can be late without
 * a click) at the cost of delay, which a generative piece doesn't mind. Chosen when the audio
 * starts, so it takes a reload to change.
 */
export type AudioBuffer = "normal" | "large" | "huge";
const BUFFER_HINT: Record<AudioBuffer, "playback" | number> = { normal: "playback", large: 0.1, huge: 0.25 };

/**
 * How well playback is keeping up, for finding the cause of clicks. A step that reaches the
 * scheduler after its time has already passed starts its notes late, and the envelopes then jump
 * instead of ramping: that sounds like a stuttering click.
 */
export interface PlaybackHealth {
  steps: number;
  /** Steps whose time had already passed when they were scheduled. */
  late: number;
  /** The most any step was late by, in ms. */
  worstLateMs: number;
  /** The smallest lead any step had over the audio clock, in ms (a small lead means little slack). */
  minLeadMs: number;
  /** The longest the page's main thread went without running a 20 ms timer, in ms. */
  longestStallMs: number;
}

export interface GardenState {
  lambda: number;
  period: number; // 0 when chaotic
}

/** A note as played, for MIDI capture. Times are audio-context seconds. */
export interface NoteEvent {
  /** The instrument's id. */
  instrument: string;
  part: Part;
  pitch: number; // MIDI note number
  time: number;
  duration: number; // seconds
  velocity: number; // 0..1
  bpm: number; // tempo setting when played
}

// Slider drags arrive far faster than they need applying; changes are batched to this interval.
const APPLY_INTERVAL_MS = 40;
// A bigger audio buffer and a longer scheduling lookahead than Tone's defaults trade a little
// control latency for resilience: the main thread can stall (painting, React) without notes
// arriving late or the audio thread running dry.
const LOOK_AHEAD_S = 0.2;
// Reverb tail length. A convolution reverb costs roughly in proportion to its length, and it is
// the largest steady load on the audio thread, so this is shorter than the 7 s it started at.
// Light uses a tail this fraction as long as Standard would.
const LIGHT_REVERB_FRACTION = 0.45;
// Changing the tail length regenerates the impulse response, so a slider drag waits this long.
const REVERB_REGEN_DELAY_MS = 300;
// A removed instrument's strip fades in 50 ms; its nodes are freed a little after
const RETIRE_DELAY_MS = 600;

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

export class ChaoticGarden {
  /** performance.now() of each instrument's latest note, by id, for the UI activity lights. */
  readonly activity: Record<string, number> = {};
  readonly state: GardenState = { lambda: 0, period: 0 };
  readonly health: PlaybackHealth = { steps: 0, late: 0, worstLateMs: 0, minLeadMs: Infinity, longestStallMs: 0 };
  /** Receives every audible note while set (muted instruments are skipped). */
  onNote: ((e: NoteEvent) => void) | null = null;

  private settings: GardenSettings;
  private rhythmOrbit = new Orbit(3.4, 3.4, [0, 1]);
  private listener: { p: Point; seq: Sequence } | null = null;
  private cycle: number[] = [];
  private step = 0;
  private harmony = { chordRoot: 0 };
  private built = false;
  private playing = false;
  /** What the audio graph currently reflects, so an update only touches what changed. */
  private applied: { tempo?: number; volume?: number; structure?: number; root?: number; light?: boolean; reverbSize?: number; reverbLevel?: number; reverbDamping?: number } = {};
  private lastApply = 0;
  private applyTimer: ReturnType<typeof setTimeout> | undefined;
  private stallTimer: ReturnType<typeof setInterval> | undefined;

  // Audio graph, built on first start (browsers require a user gesture)
  private master!: Tone.Volume;
  private clipper!: Tone.WaveShaper;
  private reverbReturn!: Tone.Gain;
  private reverbDamping!: Tone.Filter;
  private reverbTimer: ReturnType<typeof setTimeout> | undefined;
  private reverb!: Tone.Reverb;
  private instruments: Instrument[] = [];
  private bus!: Bus;
  private host!: Host;

  /** `offline`: render inside the current offline context instead of making a live one (for measuring load). */
  constructor(
    settings: GardenSettings,
    private readonly options: { offline?: boolean; buffer?: AudioBuffer } = {},
  ) {
    this.settings = settings;
  }

  /** Resolves once the reverb's impulse response exists. Only meaningful after start(). */
  get ready(): Promise<void> {
    return this.built ? this.reverb.ready : Promise.resolve();
  }

  /** Display names by instrument id, for labelling MIDI tracks. */
  get instrumentNames(): Map<string, string> {
    return new Map(this.settings.instruments.map((i) => [i.id, i.name]));
  }

  get isPlaying() {
    return this.playing;
  }

  /** The tempo setting in BPM (the transport may still be ramping toward it). */
  get tempo() {
    return this.settings.tempo;
  }

  async start() {
    if (!this.built && !this.options.offline) {
      const hint = BUFFER_HINT[this.options.buffer ?? "normal"];
      // Notes are scheduled far enough ahead to cover the buffer
      const lookAhead = typeof hint === "number" ? Math.max(LOOK_AHEAD_S, hint + 0.15) : LOOK_AHEAD_S;
      // (Tone's own options only take a named hint, so a number goes to the browser's context directly)
      const context = typeof hint === "number" ? new Tone.Context(new AudioContext({ latencyHint: hint })) : new Tone.Context({ latencyHint: hint });
      context.lookAhead = lookAhead;
      Tone.setContext(context);
    }
    await Tone.start();
    if (!this.built) this.build();
    this.applySettings();
    for (const i of this.instruments) i.start();
    Tone.getTransport().start();
    this.playing = true;
    this.watchStalls();
  }

  /** Clears the health counters, to measure from now. */
  resetHealth() {
    Object.assign(this.health, { steps: 0, late: 0, worstLateMs: 0, minLeadMs: Infinity, longestStallMs: 0 });
  }

  private watchStalls() {
    if (this.options.offline || this.stallTimer) return;
    let last = performance.now();
    this.stallTimer = setInterval(() => {
      const now = performance.now();
      this.health.longestStallMs = Math.max(this.health.longestStallMs, Math.round(now - last - 20));
      last = now;
    }, 20);
  }

  stop() {
    if (!this.built) return;
    Tone.getTransport().stop();
    for (const i of this.instruments) i.stop();
    this.playing = false;
    clearInterval(this.stallTimer);
    this.stallTimer = undefined;
  }

  /** The audio context, once built, for measuring load. */
  get audioContext(): BaseAudioContext | null {
    return this.built ? Tone.getContext().rawContext : null;
  }

  /** The node to tap for recording. */
  get output(): Tone.ToneAudioNode | null {
    return this.built ? this.clipper : null;
  }

  update(settings: GardenSettings) {
    this.settings = settings;
    if (!this.built) return;
    const changed = this.syncInstruments();
    // Apply now if it has been a while, otherwise once the interval is up (with the latest values)
    const wait = APPLY_INTERVAL_MS - (performance.now() - this.lastApply);
    if (wait <= 0 || changed) this.applySettings();
    else this.applyTimer ??= setTimeout(() => this.applySettings(), wait);
  }

  /** Moves the listening point. Orbits keep their x, so the music morphs rather than restarts. */
  setListener(p: Point, seq: Sequence) {
    this.listener = { p, seq };
    this.rhythmOrbit.a = p.a;
    this.rhythmOrbit.b = p.b;
    this.rhythmOrbit.seq = seq;
    for (const i of this.instruments) i.setListener(p, seq);
    this.state.lambda = Math.max(-3, Math.min(1, lyapunov(p.a, p.b, seq)));
    this.cycle = this.state.lambda < 0 ? attractorCycle(p.a, p.b, seq, 12, 400) : [];
    this.state.period = this.cycle.length;
  }

  private build() {
    // Output safety for high resonance and distortion: a limiter catches peaks, then a
    // soft clipper rounds off anything left (unity gain at normal levels, never above -1 dBFS)
    this.clipper = new Tone.WaveShaper((x) => 0.89 * Math.tanh(x / 0.89), 4096).toDestination();
    const light = this.settings.quality === "light";
    this.applied.light = light;
    this.clipper.oversample = light ? "none" : "2x";
    const limiter = new Tone.Limiter(-3).connect(this.clipper);
    this.master = new Tone.Volume(this.settings.volume).connect(limiter);

    // Shared effects, fed by each instrument's sends. The delay's echoes also get some reverb.
    this.reverbReturn = new Tone.Gain(1).connect(this.master);
    this.reverbDamping = new Tone.Filter({ type: "lowpass", frequency: reverbDampingHz(this.settings.reverb.damping), rolloff: -12 }).connect(this.reverbReturn);
    const reverb = (this.reverb = new Tone.Reverb({ decay: this.reverbDecay(light), wet: 1 }).connect(this.reverbDamping));
    const delay = new Tone.FeedbackDelay({ delayTime: "8n.", feedback: 0.35, wet: 1 }).connect(this.master);
    delay.connect(new Tone.Gain(0.3).connect(reverb));

    this.bus = { master: this.master, reverb, delay };
    this.host = {
      flash: (id: string, time: number) => Tone.getDraw().schedule(() => (this.activity[id] = performance.now()), time),
      emit: (id: string, part: Part, pitch: number, time: number, duration: number, velocity: number) => {
        if (this.onNote && !this.settings.muted[id]) this.onNote({ instrument: id, part, pitch, time, duration, velocity, bpm: this.settings.tempo });
      },
    };
    this.instruments = this.settings.instruments.map((config) => this.create(config));
    this.syncInstrumentSettings();

    new Tone.Loop((time) => this.tick(time), "16n").start(0);
    this.built = true;
  }

  private reverbDecay(light: boolean) {
    const seconds = reverbDecaySeconds(this.settings.reverb.size);
    return light ? seconds * LIGHT_REVERB_FRACTION : seconds;
  }

  private create(config: InstrumentConfig) {
    const instrument = createInstrument(config, this.bus, this.host);
    if (this.listener) instrument.setListener(this.listener.p, this.listener.seq);
    return instrument;
  }

  /** New instruments for ids that appeared (not yet applied), and a fade-out for ones that went. Returns whether anything changed. */
  private syncInstruments(): boolean {
    const wanted = this.settings.instruments;
    const have = new Map(this.instruments.map((i) => [i.id, i]));
    const changed = wanted.length !== this.instruments.length || wanted.some((c, n) => this.instruments[n]?.id !== c.id);
    if (changed) {
      const next = wanted.map((config) => have.get(config.id) ?? this.join(config));
      for (const [id, i] of have) if (!wanted.some((c) => c.id === id)) this.retire(i);
      this.instruments = next;
    }
    this.syncInstrumentSettings();
    return changed;
  }

  private joining = new Set<Instrument>();

  private join(config: InstrumentConfig) {
    const instrument = this.create(config);
    this.joining.add(instrument);
    if (this.playing) instrument.start();
    return instrument;
  }

  /** Silences an instrument now and frees it once its strip has faded out. */
  private retire(instrument: Instrument) {
    instrument.channel.silence();
    delete this.activity[instrument.id];
    setTimeout(() => {
      instrument.stop();
      instrument.dispose();
    }, RETIRE_DELAY_MS);
  }

  /** Hands each instrument its latest settings (cheap; the audio graph follows in applySettings). */
  private syncInstrumentSettings() {
    for (const i of this.instruments) {
      i.config = this.settings.instruments.find((c) => c.id === i.id) ?? i.config;
      i.muted = this.settings.muted[i.id] ?? false;
    }
  }

  /** Brings the audio graph in line with the settings, touching only what has changed. */
  private applySettings() {
    clearTimeout(this.applyTimer);
    this.applyTimer = undefined;
    this.lastApply = performance.now();
    const { tempo, volume, structure, root } = this.settings;
    const light = this.settings.quality === "light";
    const was = this.applied;
    const structureChanged = structure !== was.structure;
    const tempoChanged = tempo !== was.tempo;

    if (tempoChanged) Tone.getTransport().bpm.rampTo(tempo, 0.3);
    if (volume !== was.volume) this.master.volume.rampTo(volume, 0.1);
    if (light !== this.applied.light) this.clipper.oversample = light ? "none" : "2x";
    const { size, level, damping } = this.settings.reverb;
    if (light !== this.applied.light || size !== was.reverbSize) {
      // Regenerates the impulse response, so wait until a slider drag settles
      clearTimeout(this.reverbTimer);
      const set = () => (this.reverb.decay = this.reverbDecay(this.settings.quality === "light"));
      if (was.reverbSize === undefined || this.options.offline) set();
      else this.reverbTimer = setTimeout(set, REVERB_REGEN_DELAY_MS);
    }
    if (damping !== was.reverbDamping) this.reverbDamping.frequency.rampTo(reverbDampingHz(damping), 0.1);
    if (structureChanged || level !== was.reverbLevel) this.reverbReturn.gain.rampTo(lerp(1.5, 0.55, structure) * reverbGain(level), 0.3);

    const context = { structure, tempo, root, structureChanged, tempoChanged, rootChanged: root !== was.root, light };
    for (const i of this.instruments) {
      if (this.joining.delete(i)) i.apply({ ...context, structureChanged: true, tempoChanged: true, rootChanged: true, jump: true });
      else i.apply(context);
    }
    this.applied = { tempo, volume, structure, root, light, reverbSize: size, reverbLevel: level, reverbDamping: damping };
  }

  private tick(time: number) {
    if (!this.options.offline) {
      const lead = (time - Tone.getContext().rawContext.currentTime) * 1000;
      const h = this.health;
      h.steps++;
      h.minLeadMs = Math.min(h.minLeadMs, Math.round(lead));
      if (lead < 0) {
        h.late++;
        h.worstLateMs = Math.max(h.worstLateMs, Math.round(-lead));
      }
    }
    const { structure, chaos, root } = this.settings;
    const { lambda } = this.state;
    const context: TickContext = {
      time,
      step: this.step++,
      sixteenth: Tone.Time("16n").toSeconds(),
      structure,
      chaos,
      root,
      scale: SCALES[this.settings.scale],
      lambda,
      chaosAmount: clamp01(lambda / 0.6), // 0 when stable, 1 when strongly chaotic
      x: this.rhythmOrbit.step(),
      cycle: this.cycle,
      harmony: this.harmony,
    };
    // The bass chooses the chord the melodies and pads follow. With no bass in the garden, the garden
    // does it, from the same cycle and at the same rate, so those instruments still have a harmony.
    if (!this.instruments.some((i) => i.type === "bass")) {
      const every = structure > 0.66 ? 4 : structure > 0.33 ? 8 : 16;
      if (context.step % every === 0) {
        const degree = this.cycle.length ? Math.floor(this.cycle[this.chordCount++ % this.cycle.length] * context.scale.length) : 0;
        this.harmony.chordRoot = degree;
      }
    }
    for (const i of this.instruments) i.tick(context);
  }
  private chordCount = 0;
}
