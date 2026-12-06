# lyrepunov — Chaotic Garden

Lyapunov fractals rendered live in the browser and turned into generative music.

A **listening point** wanders across the fractal. The Lyapunov exponent and the
orbit of the logistic map at that point drive four musical layers:

| Layer      | Driven by                                                                 |
| ---------- | ------------------------------------------------------------------------- |
| Bass       | Loops the attractor's cycle in stable regions; holds the root when chaotic |
| Melody     | Notes picked from a running orbit; Structure limits leaps, favours chord tones |
| Percussion | Fires when the orbit crosses thresholds; quantised to the beat by Structure |
| Texture    | Drone, wind and grains that brighten and thicken as chaos rises           |
| Evolution  | The listener drifts, seeking ground whose chaos matches the Chaos control  |

Controls: **Chaos** (Predictable → Unstable), **Tempo** (BPM) and **Musical
structure** (Free-form ambient → Melodic and rhythmic).

The **Mixer** has a strip per layer: volume and pan, sends to a shared reverb
and delay, a resonant filter (low-, high- or band-pass, 12 or 24 dB/oct, with a
tempo-synced sweep), and one character effect (chorus, phaser, distortion,
bitcrusher or auto-filter) with an amount. Mix settings sit on top of the levels
Structure sets, so Structure still moves the piece from washy to dry.

The melody strip also sets the **synth voice**: waveform (Auto, sawtooth,
square, pulse or supersaw) and a per-note filter envelope for plucks and
swells. A limiter and soft clipper on the master keep resonant, distorted
mixes from spiking above −1 dBFS.

**Record** captures the master output. Each take can be played back in the
page and saved as WAV, or in the browser's compressed format (WebM or Ogg).
It also captures the notes as a **MIDI** file: one track per part (bass,
melody, percussion on the General MIDI drum channel, drone and grains), placed
on the transport's beat grid with a tempo map, ready to drop into a DAW.

**Saved gardens** store the fractal, listener position and musical settings in
the browser (volume and layer mutes are left out). Any garden can be shared as
a link that opens the app with exactly that setup.

## Development

```bash
npm install
npm run dev     # http://localhost:5173/lyrepunov/
npm test        # engine unit tests
npm run build
```

## Layout

- `src/engine/` — Lyapunov maths and the wandering listener (pure TypeScript, tested)
- `src/render/` — WebGL2 fractal shader and the interactive canvas
- `src/audio/` — Chaotic Garden sonification (Tone.js)
- `src/ui/` — React controls

Pushes to `main` deploy to GitHub Pages via `.github/workflows/deploy.yml`.
