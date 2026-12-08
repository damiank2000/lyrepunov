import { Channel } from "../channel";
import type { Point, Sequence } from "../../engine/lyapunov";
import { VOLUME_OFF, type ChannelMix, type InstrumentConfig, type Layer } from "../mix";
import type { ApplyContext, Bus, Host, Instrument, TickContext } from "./types";

/** What every instrument shares: a mixer strip, and applying its mix only when something changed. */
export abstract class InstrumentBase implements Instrument {
  abstract readonly type: Layer;
  readonly channel: Channel;
  muted = false;
  private appliedMix: ChannelMix | undefined;
  private appliedMuted: boolean | undefined;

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
  abstract tick(t: TickContext): void;
  /** Disposes the type's own nodes; the base disposes the strip after. */
  protected abstract disposeVoice(): void;

  dispose() {
    this.disposeVoice();
    this.channel.dispose();
  }
  setListener(_p: Point, _seq: Sequence) {}

  apply(a: ApplyContext) {
    const { mix } = this.config;
    // The strip depends on its own mix and mute, the base level (Structure) and the tempo (sweep)
    if (mix !== this.appliedMix || this.muted !== this.appliedMuted || a.structureChanged || a.tempoChanged) {
      this.channel.apply(mix, this.baseDb(a.structure), this.muted, a.tempo, a.jump);
    }
    this.appliedMix = mix;
    this.appliedMuted = this.muted;
    this.applyVoice(a);
  }
}
