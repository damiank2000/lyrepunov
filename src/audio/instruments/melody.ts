import * as Tone from "tone";
import { Orbit, type Point, type Sequence } from "../../engine/lyapunov";
import { DEFAULT_MELODY_VOICE, melodyEnvelope, type MelodyVoice, type Waveform } from "../mix";
import { melodyMidi } from "../scales";
import { InstrumentBase } from "./base";
import type { ApplyContext, TickContext } from "./types";
import { lerp, midiToFreq, startOffset } from "./util";

// Melody oscillators for each waveform ("Auto" is chosen by Structure), and level
// trims, measured so each sounds about as loud as the soft default (brighter
// waveforms sound louder at the same level, so they sit a little lower)
const WAVE_OSCILLATOR = {
  Sawtooth: { type: "sawtooth" },
  Square: { type: "square" },
  Pulse: { type: "pulse", width: 0.2 },
} as const;
const WAVE_TRIM_DB: Record<Waveform, number> = { Auto: 0, Sawtooth: -1, Square: -5.5, Pulse: -3.5 };

/** Notes chosen from a running orbit; Structure limits leaps and steers toward chord tones. */
export class MelodyInstrument extends InstrumentBase {
  readonly type = "melody" as const;
  // A second melody starts elsewhere in its orbit, so the two don't play the same notes
  private orbit = Object.assign(new Orbit(3.4, 3.4, [0, 1]), { x: this.startX() });
  private degree = 7;
  private appliedVoice: MelodyVoice | undefined;
  // Each voice has its own filter, so every note can open and close it (the envelope)
  private synth = new Tone.PolySynth(Tone.MonoSynth, {
    oscillator: { type: "triangle" },
    envelope: { attack: 0.02, decay: 0.2, sustain: 0.3, release: 0.8 },
    filter: { type: "lowpass", rolloff: -24, Q: 0.7 },
    filterEnvelope: { attack: 0.005, decay: 0.3, sustain: 0.1, release: 0.8, baseFrequency: 20000, octaves: 0 },
  }).connect(this.channel.input);

  private startX() {
    const offset = startOffset(this.config.id, "melody");
    return offset === 0 ? 0.5 : 0.1 + offset * 0.8;
  }

  private get voice() {
    return this.config.voice ?? DEFAULT_MELODY_VOICE;
  }

  constructor(...args: ConstructorParameters<typeof InstrumentBase>) {
    super(...args);
    this.synth.maxPolyphony = 12;
  }

  protected baseDb() {
    return -10;
  }

  setListener(p: Point, seq: Sequence) {
    this.orbit.a = p.a;
    this.orbit.b = p.b;
    this.orbit.seq = seq;
  }

  protected applyVoice({ structure: s, structureChanged }: ApplyContext) {
    const voice = this.voice;
    if (!structureChanged && voice === this.appliedVoice) return;
    this.appliedVoice = voice;
    const { waveform, envAmount: a, envDecay } = voice;
    this.synth.set({
      oscillator: waveform === "Auto" ? { type: s < 0.4 ? "sine" : "triangle" } : WAVE_OSCILLATOR[waveform],
      envelope: melodyEnvelope(s, voice),
      // Envelope amount lowers the resting cutoff and widens the sweep each note makes
      filter: { Q: 0.7 + a * 5 },
      filterEnvelope: {
        baseFrequency: 20000 * Math.pow(120 / 20000, a), // 20 kHz (open) down to 120 Hz
        octaves: a * 6,
        decay: 0.05 * Math.pow(30, envDecay), // 50 ms pluck .. 1.5 s swell
      },
    });
    this.synth.volume.rampTo(WAVE_TRIM_DB[waveform], 0.1);
  }

  start() {}

  stop() {
    this.synth.releaseAll();
  }

  protected disposeVoice() {
    this.synth.dispose();
  }

  tick({ time, step, sixteenth, structure: s, chaos, root, scale, harmony }: TickContext) {
    const every = s > 0.5 ? 2 : 4;
    if (step % every !== 0 || this.silent) return;
    const mx = this.orbit.step();
    const restChance = lerp(0.55, 0.15, s);
    if (Math.random() <= restChance) return;
    let target = Math.floor(mx * scale.length * 2);
    if (Math.random() < s) {
      // Snap to the nearest chord tone (root, third and fifth above the bass)
      const chord = [0, 2, 4].map((d) => harmony.chordRoot + d);
      const candidates = [...chord, ...chord.map((d) => d + scale.length), ...chord.map((d) => d + scale.length * 2)];
      target = candidates.reduce((best, d) => (Math.abs(d - target) < Math.abs(best - target) ? d : best));
    }
    const maxLeap = Math.round(lerp(8, 2, s) + chaos * 3);
    const leap = Math.max(-maxLeap, Math.min(maxLeap, target - this.degree));
    this.degree = Math.max(0, Math.min(scale.length * 3, this.degree + leap));
    const note = melodyMidi(this.degree, scale, root, this.voice.octave);
    const jitter = Math.random() * 0.5 * sixteenth * (1 - s);
    const accent = step % 16 === 0 ? 1 : 0.75;
    const length = sixteenth * every * lerp(2.5, 0.9, s);
    const velocity = accent * lerp(0.5, 0.8, s);
    this.synth.triggerAttackRelease(midiToFreq(note), length, time + jitter, velocity);
    this.host.flash(this.id, time + jitter);
    this.host.emit(this.id, "melody", note, time + jitter, length, velocity);
  }
}
