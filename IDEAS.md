# Ideas

A parking place for possible enhancements, so they aren't lost. Add anything
here, in any state of readiness. When an idea is built, move it to the README's
Project history and delete it here. Effort: **S** (an evening), **M** (a few
sessions), **L** (a project).

## Todo

Things decided on, as opposed to ideas that might happen. Roughly in the order
that makes sense to build them: the first item is what the next three need.

- **Multiple effects per instrument (M).** Today a strip has one character
  effect (chorus, phaser, distortion, bitcrusher or auto-filter). Allow a chain
  of several, each with its own amount, in a set order. Saved gardens and share
  links must keep loading: an old single effect becomes a chain of one, and the
  sanitize function needs a default and a test.
- **Move the auto-sweeping filter into the effects (S–M).** The tempo-synced
  filter sweep is a separate part of the strip and the "auto-filter" is a
  different effect. Make the sweep a normal effect in the chain, so it can be
  added, removed, ordered and used alongside others. Older gardens that used
  the sweep must still sound the same, and the old auto-filter effect should
  load as this one.
- **New auto-pan effect (S).** Moves the instrument left and right with an LFO
  (low-frequency oscillator), with rate (tempo-synced or free), depth and
  waveform. Needs a MIDI-export check: panning isn't in the notes, so nothing
  should change there.
- **New LFO-driven volume sweep effect (S).** A tremolo-style effect where an
  LFO moves the volume, with rate (tempo-synced or free), depth and waveform.
  Sits in the chain like the others. Decide how it relates to the fader and the
  mute stage (it should sit before them so Off still means silent).
- **Collapsible settings sections, or sections behind buttons (S–M).** The
  control panel is long. Let each section (Fractal, Music, Reverb, Mixer,
  Recording, Saved gardens, Diagnostics) fold away, or open from a button.
  Remember the state per device, with a sensible default on a phone. Check that
  the sliders, the keyboard and screen readers still work.

README changes to remember for each: **Using the app**, **Mixer**, **Audio
signal path** (the diagram changes), **Design decisions**, **Project history**,
and **Project layout** if files are added.

## Music

- **Song sections / arrangement (M).** Let the garden move through scenes
  (intro, build, drop, outro) by automating which instruments are active and the
  Structure and Chaos values over a set number of bars, so a take has a shape.
- **Chord progression follows the walk (M).** Today the bass root comes from the
  attractor cycle. Add a mode where the chord changes follow the listener's
  region (stable/chaotic/edge), giving a more obviously "harmonic" piece.
- **Arpeggiator instrument (S–M).** Plays the current chord as a pattern, with
  the rate and direction driven by an orbit. Fits the existing instrument
  interface.
- **Lead line with call-and-response (M).** Two melodies that answer each other
  by sharing a motif seeded from the orbit.
- **More scales and microtonal tunings (S).** Maqam, just intonation, 19-EDO.
  `scales.ts` is plain TypeScript, so it is easy to test.
- **Sample-based instrument (M).** Load a user sample (or a small built-in set)
  and trigger it from the rhythm orbit.
- **Swing and humanise (S).** A swing amount on the sixteenth grid, and small
  random velocity variation. Needs MIDI export to follow.
- **Sidechain "pump" (S–M).** Duck pads, noise and texture on each kick, with a
  depth control.
- **Per-instrument orbit seed and sequence (M).** Let an instrument use its own
  A/B sequence or a different fractal point, so layers can sit in different
  regions at once.

## Fractal and visuals

- **Audio-reactive visuals (S–M).** Pulse the marker, trail or palette with the
  kick, or ripple the fractal's colours with the master level.
- **Animated colour cycling (S).** Slowly rotate the palette; optionally tie the
  speed to tempo.
- **Deeper zoom (L).** Emulated double precision or perturbation in the shader
  to go past the 0.00001 floor.
- **Fractal variants (M).** Other maps (sine map, Hénon) or a three-letter
  sequence with a third parameter *c*. The shader and `lyapunov.ts` must change
  together.
- **Multiple listeners (M–L).** Two or more markers, each driving its own
  instruments, which would make the link between picture and sound richer.
- **Trail as a score (S).** Show the listener's recent path and λ as a small
  strip graph under the fractal.
- **Fullscreen "performance" mode (S).** Hide the panels, show only the fractal
  and a few controls, for projecting or relaxing.

## Interaction

- **MIDI/keyboard controller mapping (M).** Web MIDI input for faders and knobs
  (Chaos, Structure, tempo, instrument volumes).
- **Playable listener (S).** Arrow keys or a gamepad steer the marker.
- **Undo/redo for settings (M).** A short history of garden changes.
- **Randomise / "surprise me" (S).** Randomise the fractal, scale and mix within
  sensible limits, with a lock on parts to keep.
- **Morph between two gardens (M).** Crossfade settings from one saved garden to
  another over N bars.
- **Preset gardens built in (S).** A small gallery of starter gardens so a new
  visitor hears something good straight away.
- **Keyboard shortcuts and a help overlay (S).**
- **Installable app / offline (S).** A manifest and service worker so it works
  as a PWA on a phone.

## Recording and sharing

- **Stream recordings to disk or cap size (M).** Takes are held in memory at
  about 11 MB per minute. Use the File System Access API or chunked storage.
- **Stems export (M).** One WAV per instrument, in sync.
- **Loop-length bounce (M).** Render a fixed number of bars offline, faster than
  real time, rather than recording live.
- **Gallery of shared gardens (L).** Needs a backend; a static JSON gallery in
  the repo is a cheap first step.
- **Link previews (S–M).** A share link with a thumbnail image for chat apps.
- **Saved gardens sync (L).** Needs a server; possibly a GitHub Gist or file
  based approach instead.

## Performance and quality

- **Move the audio scheduling off the main thread (L).** Would remove the
  late-step stutter caused by page work.
- **Real removal of muted instruments' nodes (M).** Muting currently keeps the
  synth, strip and effects in the graph.
- **Automatic instrument balance (S–M).** Trim levels as instruments are added.
- **Auto-pick Light quality (S).** Use the load meter result on first play on a
  device to suggest or choose Light.
- **A cheaper algorithmic reverb option (M).** JCReverb was measured at about a
  third of the convolution cost, but has not been listened to.
- **Fix Texture octave collapse at the top (S).** Notes folded past MIDI 108 can
  share a pitch.

## Housekeeping

- **Listening pass (S).** Tune sound balance, default sends and the new reverb by
  ear; confirm the stutter fix on a real phone.
- **Browser test script (M).** Capture the headless-browser checks as a
  repeatable script, so audio regressions can be caught.
- **Accessibility pass (S–M).** Screen-reader labels for the canvas readout,
  reduced-motion setting for the trail and colour cycling.
- **WebGL2 fallback message or 2D renderer (S–M).** At present the fractal does
  not appear without WebGL2.

## Your ideas

<!-- Add yours below. -->
