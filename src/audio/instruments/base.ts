import { Channel } from "../channel";
import type { Point, Sequence } from "../../engine/lyapunov";
import { VOLUME_OFF, type ChannelMix, type InstrumentConfig, type Layer } from "../mix";
import { clamp01 } from "./util";
import type { ApplyContext, Bus, Host, Instrument, TickContext } from "./types";

/** What every instrument shares: a mixer strip, and applying its mix only when something changed. */
export abstract class InstrumentBase implements Instrument {
  abstract readonly type: Layer;
  readonly channel: Channel;
  muted = false;
  private appliedMix: ChannelMix | undefined;
  private appliedMuted: boolean | undefined;
  private appliedStructure: number | undefined;

  constructor(
    public config: InstrumentConfig,
    bus: Bus,
    protected readonly host: Host,
  ) {
    this.channel = new Channel(bus.master, bus.reverb, bus.delay);
  }

  /**
   * Muted, or with its fader all the way down. Nothing can be heard then, so an instrument skips
   * making sound (it need not skip its bookkeeping) and costs almost nothing.
   */
  protected get silent() {
    return this.muted || this.config.mix.volume <= VOLUME_OFF;
  }

  get id() {
    return this.config.id;
  }

  /** The level Structure sets for this instrument. The user's mix applies on top. */
  protected abstract baseDb(structure: number): number;
  /** Applies whatever is specific to the type. */
  protected abstract applyVoice(a: ApplyContext): void;
  abstract start(): void;
  abstract stop(): void;
  /** Plays one step. `t` already has this instrument's Structure offset and timing applied. */
  protected abstract play(t: TickContext): void;
  /** Disposes the type's own nodes; the base disposes the strip after. */
  protected abstract disposeVoice(): void;

  dispose() {
    this.disposeVoice();
    this.channel.dispose();
  }
  setListener(_p: Point, _seq: Sequence) {}

  tick(t: TickContext) {
    const { structure, timing } = this.config;
    if (structure === 0 && timing === 0) return this.play(t);
    // Early or late by up to half a sixteenth (never before time zero, which the browser rejects)
    this.play({ ...t, structure: clamp01(t.structure + structure), time: Math.max(0, t.time + timing * t.sixteenth * 0.5) });
  }

  apply(global: ApplyContext) {
    const { mix } = this.config;
    // This instrument's Structure is the garden's plus its own offset
    const structure = clamp01(global.structure + this.config.structure);
    const a = { ...global, structure, structureChanged: global.structureChanged || structure !== this.appliedStructure };
    // The strip depends on its own mix and mute, the base level (Structure) and the tempo (sweep)
    if (mix !== this.appliedMix || this.muted !== this.appliedMuted || a.structureChanged || a.tempoChanged) {
      this.channel.apply(mix, this.baseDb(structure), this.muted, a.tempo, a.jump);
    }
    this.appliedMix = mix;
    this.appliedMuted = this.muted;
    this.appliedStructure = structure;
    this.applyVoice(a);
  }
}
