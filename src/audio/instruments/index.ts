import type { InstrumentConfig } from "../mix";
import { ArpeggiatorInstrument } from "./arpeggiator";
import { BassInstrument } from "./bass";
import { MelodyInstrument } from "./melody";
import { NoiseInstrument } from "./noise";
import { PadInstrument } from "./pad";
import { PercussionInstrument } from "./percussion";
import { SamplerInstrument } from "./sampler";
import { TextureInstrument } from "./texture";
import type { Bus, Host, Instrument } from "./types";

export type { Bus, Host, Instrument, Part, TickContext, ApplyContext } from "./types";

/** Builds the instrument a config describes. */
export function createInstrument(config: InstrumentConfig, bus: Bus, host: Host): Instrument {
  switch (config.type) {
    case "bass":
      return new BassInstrument(config, bus, host);
    case "melody":
      return new MelodyInstrument(config, bus, host);
    case "percussion":
      return new PercussionInstrument(config, bus, host);
    case "texture":
      return new TextureInstrument(config, bus, host);
    case "noise":
      return new NoiseInstrument(config, bus, host);
    case "pad":
      return new PadInstrument(config, bus, host);
    case "arpeggiator":
      return new ArpeggiatorInstrument(config, bus, host);
    case "sampler":
      return new SamplerInstrument(config, bus, host);
  }
}
