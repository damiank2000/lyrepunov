# lyrepunov — Chaotic Garden

Lyapunov fractals rendered live in the browser and turned into generative music.

**Live app:** https://damiank2000.github.io/lyrepunov/

A **listening point** wanders across a Lyapunov fractal. At each moment, the
maths at that point — how stable or chaotic the system is there, and the values
its orbit passes through — drives a four-layer piece of music called the
*Chaotic Garden*. Stable regions sound settled and repetitive; chaotic regions
sound restless and bright. You can steer the listener, reshape the fractal, mix
and process each layer, record the result as audio and MIDI, and save or share
any combination of settings.

## Contents

- [Using the app](#using-the-app)
- [How it works](#how-it-works)
- [Design decisions](#design-decisions)
- [Project history](#project-history)
- [Known limitations](#known-limitations)
- [Development](#development)
- [Project layout](#project-layout)
- [Deployment](#deployment)

## Using the app

Press **Play** (or the space bar). The **Master volume** slider just under the
Play button sets the overall level. Browsers only allow audio after a click or
key press, so nothing sounds until you do.

**Panel sections.** The panel has the Play button, the instrument rows and
Record at the top, always visible, and below them the sections: Music, Reverb,
Saved gardens, Evolution and Diagnostics. The Fractal section is the exception:
it sits under the fractal view (on a wide screen, in the left column; on a
phone, between the fractal and the panel). Click a section's heading (or
focus it and press Enter or space) to fold it away or open it again. Your
choices are remembered on this device, not saved in gardens. Before you've
chosen, a computer shows every section except Diagnostics, and a phone (a touch
screen as the main pointer) shows only Music, to save scrolling. (Each
instrument's own settings are not a section: they open under its row, below.)

### The fractal

- **Drag** to pan, **scroll** to zoom.
- **Click** anywhere, or **drag the marker**, to move the listener. A fading
  trail shows where it has been.
- Below the image: the listener's position (*a*, *b*), the Lyapunov exponent
  *λ*, whether the region is **Stable**, **Chaotic** or at the **Edge of
  chaos**, and the length of the repeating pattern in stable regions. While
  the listener wanders, this readout refreshes about once a second; the marker
  itself moves smoothly.
- **Fractal** section, under the image: presets, the **A/B sequence** (up to 64 letters), the
  *a*/*b* ranges, **Detail** (iterations per pixel) and five colour schemes.

### Music

| Control | What it does |
| --- | --- |
| **Chaos** (Predictable → Unstable) | Sets the kind of ground the wandering listener seeks: deep stable regions at 0%, strongly chaotic ones at 100% |
| **Tempo** (40–180 BPM) | Speed of the sequencer, the bass and percussion grid, and the filter sweep, auto-pan and tremolo effects |
| **Musical structure** (Free-form → Melodic) | Free-form is ambient: washy, sparse, loose timing, soft tones. Melodic is rhythmic: drier, stepwise melodies on chord tones, drums locked to the beat |
| **Scale** and **Key** | Every pitched note is drawn from this scale |
| **Reverb** (own section) | The shared reverb. **Level** (−12 to +12 dB; the middle is the old sound), **Size** (tail length, 1–12 s) and **Damping** (darkens the tail). Saved in gardens. Each instrument's own *Reverb send* still sets how much of it goes in |
| **Keep the screen on while playing** | Stops the screen from turning off or locking while music plays, using the browser's Screen Wake Lock. On by default and remembered on this device. In a browser without it the checkbox is replaced by a note |
| **Audio quality** | **Standard**, or **Light** for phones and busy computers: a reverb tail 0.45× as long (2 s instead of 4.5 s at the default size), fewer simultaneous voices, and a cheaper output stage. The choice is remembered on this device, not saved in gardens |
| **Evolution** | Whether the listener wanders while playing, and how fast |

Each instrument has a two-line row. The first line has its name, which flashes
when it plays and, when clicked, opens or folds that instrument's settings
directly under the row (see Instrument settings below; several can be open at
once, and which are open isn't remembered), then three small buttons: **M**
mutes it, **S** solos it and **✕**
removes it (after asking you to confirm, since its settings are lost). The
second line is its volume fader. The fader runs from **Off** (all the way
down, completely silent) to +6 dB; double-click it to reset to 0 dB. On a touch screen a slider moves only when you drag its handle, so scrolling past it is safe. A muted
instrument, or one with its fader at Off, stops playing altogether rather than
playing silently, so it frees its CPU (it also stops evolving while silent;
the bass keeps track of its chord so melodies still follow it).

**Instruments.** A new session starts with **none**: you build the garden with
the **+ Bass / + Melody / + Percussion / + Texture** buttons (and + Noise,
+ Pad, + Arpeggiator and + Sampler) under the rows, which add one while the music plays,
up to **8** in all, of any mix of types. (Gardens saved before instruments
were a list still load with the original four: one each of bass, melody,
percussion and texture.) and an instrument's settings have a name box and a
**Remove** button, as does each row's **✕** (both ask first; you can remove all of them, default four included, and start from an empty garden). A removed instrument
fades out at once. Each instrument has its own settings, and a melody has its
own voice (waveform, octave, envelopes), so two melodies can sit in different
octaves with different sounds. The limit is there because each instrument costs
audio CPU, which matters on phones; it can be raised if it proves too tight.
Any extra instrument has its own running orbit (or, for a bass, starts partway
round the cycle), so it doesn't just double the original. The original
percussion and texture follow the garden's shared rhythm orbit.

There is a **Pad** type too, which slow,
soft chords that follow the bass's harmony (see How it works). Its settings have a
**Chord** setting: **Auto** (a triad that gains a seventh and then a ninth as
chaos rises), **Open** (root, fifth and the root an octave below, wide and
hollow), **Triad**, **Seventh** or **Ninth**; and an Octave. If the garden has no
bass, the garden supplies the chord changes itself, from the same attractor
cycle, so pads and melodies still have a harmony to follow.

The **Sampler** type plays slices of a loop. It comes with six drum breaks (boom
bap, funk, four on the floor, breakbeat, half time and a two-bar roller), made
in code when the page loads, so there is nothing to download. Its settings:
**Sample** (a break, or your own), **Slices** (the loop cut into 4, 8 or 16
equal parts), **Scramble**, **Reverse** and **Pitch**. A slice plays at every slice length of the beat,
and the loop is stretched so it always fits the garden's tempo. By default each
slice is the one the loop itself would play, so you hear the break in order.
The fractal takes over as the garden gets more chaotic: how often depends on
**Scramble** and on chaos (0 keeps the loop in order; at 100% a stable region
replaces about a third of the slices and a chaotic one all of them). What
replaces a slice comes from where the listener is: in a stable region, the next
value of the attractor's repeating cycle, so the substitutions fall into a
pattern, and elsewhere the instrument's own running orbit. **Reverse** (never
by default) is how likely a slice is to play backwards. It is chosen by the
fractal too, with no dice: a second running orbit (or, in a stable region, the
attractor's cycle, so the reversals repeat in a pattern) is compared with a
chance that is Reverse times the same chaos weighting (30% to 100%). **Pitch**
(original by default) raises or lowers the sample by up to an octave in
semitones. It changes the speed too, like a turntable, so a raised slice ends
before its time is up and a lowered one is cut off; the loop still lines up with the
beat. **Load your own
sample…** takes any audio file the browser can play (up to 20 MB and 30
seconds); say how many bars long it is (a guess is made) and it is stretched
to fit that many bars. The file is kept in this browser's own database
(IndexedDB), so it is still there next time, and a garden remembers the sample
by a code made from the file's contents plus its name. Load a garden that uses
one and it is brought back automatically. A browser that doesn't have it (a
link opened on another device, or the data cleared) plays a break instead and
says which file is missing; load the file again, or import an export file that
carries it. The samples being kept are listed in the Diagnostics section (only when
there are any), each with a ✕ to delete it (deleting a garden leaves its sample alone).

The **Arpeggiator** type plays the bass's
current chord one note at a time, in a pattern. Its settings: **Pattern** (Up,
Down, Up & down, Random, or **Auto**), **Rate** (¼ note, ⅛ note, 1/16 note, or
**Auto**) and **Range** (1 to 3 octaves), as well as an Octave. On Auto, its
own running orbit chooses each bar's direction and speed (so by default it
keeps changing shape), and it also opens and closes the tone. As the garden
gets more chaotic the chord gains colour tones and the pattern gets a few more
gaps; Structure makes it firmer and brighter. The "+ Arpeggiator" button adds
one.

There is a fifth type, **Noise**: a bed of
brown, pink or white noise whose brightness and level drift with its own orbit
(see Instrument settings). Brown is a deep rumble, pink is natural like rain, and
white is a bright hiss.

**S** solos an instrument: while any are soloed only they
are heard, whatever else is playing. Like mute, solo is a listening preference
and isn't saved with a garden. An instrument's settings can move it up or down
the list.

**Measure audio load** (in the **Diagnostics** section at the bottom of the panel) renders a few seconds of the garden as
it is playing right now, offline, and times it. It reports the cost as a share of
one CPU core on *this* device, so a slow phone reads higher than a fast PC.
"Comfortable" is under 75%, "busy" up to 125%, and above that it is probably too
much. These are rough guides: the figure runs high (see Design decisions), so a
garden can play cleanly at a reading over 100%. Muted instruments don't count.
Measuring takes a few seconds and the sound carries on while it does.

**Playback health** (a fold-out in Diagnostics, shown while playing) counts how
many steps reached the audio engine after their time had already passed, the
smallest lead steps had over the audio clock, and the longest the page froze. A
late step starts its notes late and their envelopes jump rather than ramp, which
sounds like a stuttering click. It is there to find the cause of clicks on a
phone, where the average load reading can be low while clicks still happen.
**Reset counters** starts it again.

**Audio buffer** (next to Audio quality) is the output buffer the browser uses:
Normal, Large (100 ms) or Huge (about 170 ms). A bigger buffer gives the audio
thread more room to be late without a click, at the cost of delay, which a
generative piece doesn't mind. Phones (a touch screen as the main pointer)
start on Large; other devices on Normal. The choice is remembered per device and
takes effect after a reload. With a larger buffer the first couple of seconds after pressing
play can report late steps while everything starts up; it settles after that.

### Instrument settings

Click an instrument's name in the list to open its settings under its row
(click again to fold them away). The row keeps its own controls (name, mute,
solo, remove, volume fader); everything else about the instrument is below it,
in the groups listed here. The row and its settings sit together in one
box, edged in the instrument's colour, so it's clear what belongs to what. The
box is there whether the instrument is folded or not, so opening one doesn't
move anything above it; click the row's name to fold it again. At the bottom are **Reset** (back to the type's
defaults, keeping the volume), **Move up / down** (its place in the list) and
**Remove**, kept apart from the settings above them. There are no badges
summarising what has changed: **Reset** is greyed out while nothing has.

- **Instrument** (every type): the **Name**, a **Structure** offset (-100% to
  +100%, added to the main Musical structure so this one instrument can be looser
  or tighter than the rest), **Timing** (up to half a sixteenth early or late)
  and **Octave** (bass, pad, and the texture's grains).
- **Texture** (Texture only): **Mix**, the balance between the low drone (with
  its wind) and the twinkling grains. In the middle (the default) both are as
  loud as they always were; moving toward Drone turns the grains down to
  silence at the end, and toward Twinkle does the same to the drone.
- **Noise** (Noise only): **Colour** (brown, pink, white) and **Movement**: how
  far the orbit sweeps the noise's brightness (up to ±3 octaves) and swells its
  level. At 0 it's a steady bed. Structure sets the pace: long drifts in
  Free-form, quicker moves in Melodic.
- **Synth** (Melody only): **Waveform** — Auto (sine or triangle, chosen by
  Structure), Sawtooth, Square or Pulse; **Octave**, which moves the whole
  melody up or down by up to two octaves (it follows in the MIDI export); and a
  per-note **Filter envelope** with a **Filter decay** from short pluck to
  slow swell.
- **Volume envelope** (Melody only): a classic ADSR with a curve showing the
  resulting shape and times. **Attack**, **Decay** and **Release** are
  relative to Structure: the centre ("Auto") keeps the times Structure sets
  (decay: a fixed 0.2 s), and the ends scale them to ¼× or 4×. **Sustain** is
  the level a note holds, from 0% (a pluck that dies away as soon as it peaks)
  to 100% (held at full level); its default, 30%, is what the melody always
  used, so 100% is about 10 dB louder. Release is capped at 3 s.
- **Filter**: low-, high- or band-pass, 12 or 24 dB/oct, **Cutoff**,
  **Resonance** (Smooth → Squelchy). (A sweeping filter is now an effect:
  see Filter sweep below.)
- **Effects**: a chain of up to **4** effects per instrument, each with its own
  settings. They run in order, top to bottom, before the filter, so order
  matters (distortion then bitcrusher sounds different from the reverse). **+
  Add effect** adds one at the end (it picks a type not already in the chain,
  where there is one, and starts it at its defaults); each has **▲ ▼** to move
  it earlier or later and **✕** to remove it. Changing an effect's type resets
  its settings. The same effect may appear more than once. The types:
  - **Chorus** and **Phaser**: **Mix** (dry to wet), **Rate** (0.05–10 Hz, a
    free rate not tied to the tempo) and **Depth** (how far the sound is
    modulated; for the phaser, how many octaves it sweeps, up to 6).
  - **Distortion**, **Bitcrusher**: one **Amount** (how wet, and also how hard).
  - **Filter sweep**: a filter whose cutoff sweeps up and down with the tempo.
    **Filter** type and **Slope** (12 or 24 dB/oct), **Centre** (the middle of
    the sweep), **Resonance**, **Rate**, **Wave** and **Depth** (up to 3
    octaves either side of the centre). At depth 0 it is a plain filter.
  - **Auto-pan**: moves the sound between left and right. **Rate**, **Wave**
    and **Depth** (0 stays central, 100% sweeps hard left to hard right).
  - **Tremolo** (first called Volume sweep; gardens saved under that name still
    load): an LFO (low-frequency oscillator) raises and lowers the
    volume, like a tremolo. **Rate**, **Wave** and **Depth** (100% fades to
    silence at the bottom of each cycle).
  - **Delay**: repeating echoes of the instrument, separate from the shared
    delay below. **Echo** is dry to wet, **Repeat** is how many repeats there
    are (Once up to a long trail; the echoes always die away) and **Speed** is
    the time between them in milliseconds (20–1000, not tied to the tempo).

  Rates for the three sweeps are note lengths at the garden's tempo, from 4
  bars down to 1/32 note; the wave is sine, triangle or square. There is no free
  (Hz) rate.
- **Level**: pan, and **sends** to a shared reverb and a shared delay. (Each
  layer's volume is its fader in the layer rows above.)

### Recording and MIDI

**Record** captures what you hear (and starts playback if needed). Each take
appears with a player and three downloads:

- **WAV** — uncompressed and sample-exact, captured directly from the output;
  opens in any audio editor.
- **.webm / .ogg** — the browser's compressed recording, much smaller.
- **MIDI** — the notes themselves, one track per instrument, named as you
  named it (a texture gives a drone track and a grains track), with General MIDI
  instruments; percussion is on the drum channel as kick, snare and closed hat.
  Pitched tracks take the other 15 channels in turn. Notes sit on the app's beat
  grid starting at a bar line, with a tempo map, so they line up in a DAW.

Stopping playback also ends a recording. Takes last for the session only —
download the ones you want to keep.

### Saved gardens and share links

**Save** stores the current garden — fractal, view, colour scheme, listener
position, musical settings, and every instrument's mixer and voice settings — in this browser, with a
thumbnail. Click one to load it. Each saved garden has a **💾** button that, after asking, saves the current garden over it (keeping its name), a **🔗** and a **✕**. **New garden…** (also here, after asking) clears everything: no instruments and every setting back to its default (master volume, which is a listening preference, stays). It replaces the old Reset view button; choosing the Swallow preset still puts the view back. **🔗** or **Copy link to this garden** copies a
link that opens the app with exactly that setup on any device. Master volume
and layer mutes are left out: they're listening preferences, not part of the
piece.

**Export all** downloads every saved garden (with thumbnails) as a JSON file,
for backup or to move them to another browser or device. **Import…** adds the
gardens from such a file; ones already present are skipped, and a file that
isn't an export is rejected. Samples used by the gardens travel inside the file
too (the audio, so the file can be large), and Import… puts them back in this
browser: that is how to move a garden and its sample to another device. Share
links carry only the sample's code, not the audio.

### Install and offline use

The app can be installed (the browser's Install button or "Add to home screen"), and once it has been opened online it starts with no network too. Online, it always loads the latest version: a new deploy appears on the next load, with no second refresh. Gardens are saved in the browser, so they are there offline as well.

## How it works

### The maths

The logistic map `x → r·x·(1−x)` is iterated with `r` alternating between two
values, *a* and *b*, following the A/B sequence. The **Lyapunov exponent**
`λ = average of ln|r·(1−2x)|` measures whether nearby orbits converge (λ < 0,
stable) or diverge (λ > 0, chaotic). Colouring every (*a*, *b*) point by λ
gives the fractal.

The same calculation exists twice: as a WebGL fragment shader that colours each
pixel, and in TypeScript (`src/engine/lyapunov.ts`) for the audio engine. They
are kept in step so the sound always matches the picture.

### From maths to music

The engine runs a sixteenth-note loop. At the listener's position it keeps two
running orbits (one for rhythm, one for melody), the exponent λ, and, in stable
regions, the **attractor cycle** — the repeating set of values the orbit
settles into.

| Instrument type | Source |
| --- | --- |
| **Bass** | Loops the attractor cycle, mapped to scale degrees, so stable regions produce repeating bass lines on their own. In chaotic regions there is no cycle, so it holds the root |
| **Melody** | Each note comes from the melody orbit's value. Structure limits leaps and pulls notes toward chord tones above the bass; Chaos widens leaps a little |
| **Percussion** | Fires when the rhythm orbit crosses thresholds: rising through 0.5 → kick, big jumps → snare, rising through 0.8 → hat. In Melodic mode hits wait for their slot on the beat; in Free-form they fall loosely |
| **Sampler** | A loop (a built-in break or your own) cut into 4, 8 or 16 slices, one played per slice length and stretched to the tempo. It plays the slice the loop itself would, and the more chaotic the region the more often it takes one from the fractal instead: the attractor's cycle in a stable region, its own running orbit elsewhere |
| **Arpeggiator** | The pad's chord (so a triad, then a seventh and ninth as chaos rises) folded into one octave and repeated up through its range, played a note at a time in a pattern. With Pattern and Rate on Auto its orbit picks each bar's direction (down, up, up and down, random) and speed (quarter, eighth or sixteenth notes). A few gaps appear as chaos rises |
| **Pad** | A slow chord built on the bass's current root (the scale's root, third and fifth stacked, then a seventh and ninth as chaos rises), voiced close together and held for at least a bar (half a bar when Melodic). When the chord changes, tones it shares with the last one keep sounding and only the others fade in and out, so it glides. Its filter opens and closes with its own orbit and brightens with chaos |
| **Noise** | A noise bed through a low-pass filter. The instrument's own orbit sets the filter's cutoff (around a centre that depends on the colour) and a swell in level. Its light blinks on the beat so a steady bed still shows it is alive |
| **Texture** | A detuned drone whose filter opens and spreads as λ rises, pink-noise wind that fades in with chaos, and a cloud of high grains whose density follows chaos |
| **Evolution** | The listener's walk (see below) — the music develops as it moves |

When the listener moves, the orbits keep their current value and simply take
on the new *a* and *b*, so the music morphs instead of restarting.

### The wandering listener

Each step (about 12 a second) samples nine candidate points in an arc ahead
of the listener and picks the one whose λ is closest to a target set by Chaos,
with a penalty for sharp turns and some randomness so it meanders. If every
candidate is off-screen it turns around.

### Audio signal path

```
each layer's instruments
  → strip: up to 4 effects  → filter (low/high/band-pass)  → pan → fader → mute ─┬→ master
                                                                                   ├→ reverb send ┐
                                                                                   └→ delay send ─┤
shared reverb (→ damping filter → level) / delay (delay also feeds the reverb) ────────→ master ┘
master volume → limiter → soft clipper → speakers
                                       ├→ PCM capture worklet → WAV
                                       └→ MediaRecorder → compressed audio
```

## Design decisions

- **WebGL for the fractal.** Each pixel needs hundreds of iterations; the GPU
  redraws instantly as you pan, zoom or edit, where the CPU couldn't keep up.
- **One wandering listener, not the whole image.** Tying sound to a single
  point makes the link between what you see and hear obvious, and moving it
  gives the piece a natural sense of development. Chaos steers *where* it goes
  rather than adding randomness to the sound.
- **A custom slider, not the browser's.** The built-in one jumps to wherever a
  finger lands, so scrolling past it on a phone changed values by accident, and
  its behaviour can't be adjusted. The custom one only reacts to touches on its
  handle and leaves vertical swipes to the page. The handle's grab area is 48 × 40 px around a 22 px dot, and a halo shows on hover and focus, so it is easy to find. Cost: it needs its own keyboard
  and screen-reader support, which is added.
- **Structure spans both ambient and rhythmic music**, rather than the app
  committing to one style.
- **Shared reverb and delay with per-strip sends**, as on a mixing desk: more
  cohesive than four separate reverbs and far cheaper to run.
- **Your mix sits on top of Structure.** Structure still moves the piece from
  washy to dry; mixer settings adjust the balance relative to that.
- **Mutes use their own gain stage.** Muting by setting a volume to −∞ was
  silently undone when Structure ramped that volume (see history).
- **A layer's fader goes all the way to silent.** Its volume is relative to the
  level Structure sets, so a fader whose bottom was just "−24 dB" still left
  layers audible. The bottom position now means Off and closes the layer's mute
  stage, sends included. Each layer has one volume control, beside its mute
  button, rather than a second one inside the mixer strip.
- **Filter sweeps move the filter's detune in cents**, so they sweep evenly in
  pitch rather than spending most of their time at high frequencies, and their
  rate is computed from the tempo so they stay in time. That is why Filter
  sweep is its own filter and LFO rather than Tone's `AutoFilter`, which sweeps
  linearly in Hz and so sounds different.
- **Panel sections are native `details` elements, with their state kept in local
  storage.** The browser already gives `details` keyboard and screen-reader
  behaviour, so nothing needed building for that. The choice is per device and
  not part of a garden, like Audio quality, because how much of the panel you want
  open is about your screen, not the piece. The defaults differ by device
  (everything but Diagnostics on a computer; only Music on a phone) and the
  saved choice wins over them. A section only saves when the person changes it:
  browsers also fire the toggle event for a section's initial state, and saving
  that would have turned the defaults into saved choices. Folded sections stay
  mounted, so their controls keep their state, but folding saves no CPU.
- **One list of instruments, with the settings inside it.** The instrument rows
  and the Mixer section's strips were two lists of the same instruments, and a
  click on a name scrolled you from one to the other. The Mixer section is gone:
  clicking a name now unfolds that instrument's settings in place, under its
  row. The settings are the same component as before, so nothing about them
  changed. Several can be open at once; which are open is not remembered, since
  a new session usually wants a short list to start from. The strips' summary
  badges (waveform, effects, "changed" dot) were dropped rather than moved: with
  the settings one click away their job of saying what was set is small, and
  **Reset** greys out when nothing differs. They are easy to add back inside the
  settings. The row's **✕** and the **Remove** at the bottom of the settings
  both stay.
- **The title is gone.** The "Chaotic Garden" heading and its subtitle took the
  top of the panel; the Play button is now first. The page still has the name as
  its browser tab title.
- **The strip's own sweep became the Filter sweep effect.** Gardens saved with a
  Sweep on a strip's filter load with a Filter sweep at the end of the chain that
  takes over the filter's type, slope, cutoff, resonance, rate and depth, and the
  strip's own filter left wide open, so they sound as before (checked: an offline
  render of a migrated strip differs from the old design built by hand by 0.4%,
  against 74% from a static filter). A sweep with depth 0 did nothing, so it
  isn't migrated and the filter stays as it was. The old **Auto-filter** effect
  (a fixed, free-running sweep in Hz) loads as a Filter sweep at about the same
  speed and range (two bars, an 800 Hz centre, ±2 octaves), which is close but
  not identical, and a dry one (amount 0) is dropped.
- **Auto-pan keeps the stereo image through the strip's pan.** Tone's pan
  control sums a stereo signal to mono first, which silenced the auto-pan
  completely (left and right came out identical in testing). While an Auto-pan
  is in the chain, the strip's pan keeps stereo; without one it is left alone,
  so existing sounds don't change. Centre level matches a dry strip, and the
  extremes are about 3 dB louder, as hard-panning is.
- **The LFO rates run down to 1/32 note** (two shorter than before), because a
  tremolo or auto-pan wants to be faster than the filter sweep ever was.
- **The melody voice has a filter per note** (each voice is a filtered synth),
  which is what makes the per-note filter envelope possible. Brighter waveforms
  are level-matched to the default so switching doesn't jump in volume.
- **A limiter plus a soft clipper on the master** contain spikes from high
  resonance and distortion — measured at −1.6 dBFS with the input overdriven
  by about 26 dB — while leaving normal levels unchanged.
- **MIDI positions come from the transport's beat clock**, not wall-clock
  time, so notes land on the grid even across tempo changes; files start at a
  bar line so bars align in a DAW. The drone is continuous, so MIDI represents
  it as a held root and fifth each bar.
- **The wandering listener doesn't go through React.** It used to update
  React state about 12 times a second, which re-rendered the whole app, resized
  and redrew the marker canvas, and repainted the readout each time. Now each
  step updates the audio and asks the fractal canvas to move the marker
  directly; the canvas redraws at most once per frame, never reallocates its
  bitmap (it is also capped at 2× pixel ratio, like the fractal itself) and
  strokes the trail in eight bands instead of 160 separate lines. React hears
  about a move only when the user makes one, and the readout polls once a
  second. The saved-garden position is read from the walker, not from state.
- **Control changes are batched, and only what changed is applied.** A slider
  drag fires dozens of changes a second. The engine applies them at most every
  40 ms and only touches the layers, voice and effects whose settings
  actually differ, instead of re-setting every parameter on every layer (and
  all twelve melody voices) each time.
- **A bigger audio buffer and a longer lookahead.** The audio context uses
  Tone's "playback" latency hint and a 0.2 s scheduling lookahead (default
  0.1 s). The cost is a little control latency; the benefit is that a stall on
  the main thread (painting, a slider drag, a busy phone) doesn't make notes
  late or starve the audio thread, which is heard as cracks and stutter.
- **A closed hat is filtered noise, not a MetalSynth.** Measuring the audio
  thread (rendering the garden offline and timing it against real time) showed
  the hat voice, six FM oscillator pairs per hit, cost about as much CPU as the
  rest of the piece put together. A burst of high-passed white noise has the
  same brightness and, with its volume set by measurement, the same level, for
  a fraction of the cost.
- **The reverb tail is 4.5 s, not 7 s.** The convolution reverb is the largest
  steady load on the audio thread (it works even when nothing is playing), and
  its cost grows with its length. Measured: 7 s about 0.20 of a core, 5 s 0.15,
  3.5 s 0.11, so 4.5 s costs about two thirds of before while keeping the washy
  character. The level wasn't retuned for the shorter tail, so check it by ear.
  Algorithmic reverbs were measured too: Freeverb cost no less than a 3.5 s
  convolution, and JCReverb was cheaper (about 0.06) but is a different kind of
  reverb that hasn't been listened to.
- **Supersaw was removed.** It was by far the most expensive melody voice
  (a stack of detuned saws per note: about 0.24 of a CPU core on top of
  everything else, even after being cut from five saws to three), on a
  project where audio CPU on a phone is the limiting factor. Saved gardens and
  links that used it load with Sawtooth, its nearest and much cheaper
  neighbour.
- **The volume envelope scales Structure's times rather than replacing them.**
  Consistent with "your mix sits on top of Structure": the centre position of
  Attack, Decay and Release is exactly the old behaviour (so older gardens
  sound the same), and Structure still moves the piece from washy to tight.
  Sustain is a level, not a time, so it is absolute; its default is the 30%
  the melody always had. The release cap exists because a longer release keeps
  each note's voice running, and every voice costs CPU (about 0.02 of a core
  each; the melody can hold up to 12). Sustain and decay don't add voices. The
  curve draws each stage's width from the square root of its time, so a 10 ms
  attack and a 3 s release both stay visible, and the filter envelope's
  slider was renamed "Filter decay" so it isn't mistaken for the volume
  envelope's Decay.
- **Octave shifts only the final pitch.** The melody still chooses scale
  degrees, leaps and chord tones exactly as before, and the octave is added
  when a degree becomes a note, so the tune is the same one transposed (checked:
  the same notes at every setting, 12 semitones apart) and it costs no CPU. The
  melody spans three octaves above its base, so the highest settings would pass
  MIDI's limit of 127 (and the top of what a speaker or the sample rate can
  reproduce); notes above C8 (note 108) fold down an octave instead, which only
  happens near the top of the range at the highest setting.
- **The fractal redraws once per frame, and hovering is free.** Pan, zoom and
  Detail changes are coalesced into one shader pass per frame, and pointer
  move listeners exist only while a button is held. The layer lights only
  touch the page when a light's brightness changes.
- **WAV is captured directly, not decoded from the compressed recording.** An
  audio worklet stores the output as 16-bit samples while recording. WAV first
  came from decoding the browser's compressed (Opus) recording, but lossy
  compression overshot on loud, distorted mixes and the WAV clipped. Direct
  capture is sample-exact and needs no conversion; the cost is about 11 MB of
  memory per minute recorded. Silent stretches arrive at the worklet as empty
  input and are written as silence, so the WAV keeps real time. The compressed
  recording is kept for the in-page player and small downloads.
- **Synth voices are created on demand.** Tone.js builds polyphonic voices as
  they're needed and disposes of idle ones every second. Building them up
  front was tried, to avoid a one-off Tone.js warning, but Tone's clean-up
  undoes it and the silent pre-roll dropped real notes, so it was reverted.
- **Saved gardens and links are validated on load.** Missing or out-of-range
  values fall back to defaults or are clamped, so a hand-edited or old link
  can't break the app, and gardens saved before a feature existed still load.
- **Share links live in the URL hash** and are removed from the address bar
  after loading, so the address doesn't go stale as you change things.
- **Per-instrument Structure and timing are applied once, in the shared base
  class.** The garden's Structure plus the instrument's offset (clamped to
  0..1) is handed to the instrument's own rules, and a timing offset shifts the
  step's time, so no type needed its own handling and the defaults (offset 0)
  take exactly the old path. The reverb's level still follows the garden's
  Structure, because it is shared.
- **Light quality shortens the reverb, caps voices and drops the output
  oversampling**, the three things that cost most per sound. It was kept to
  those so the character stays recognisable. It is per device (local storage),
  not per garden, because a shared link shouldn't make someone else's phone
  sound different from yours.
- **The load meter times an offline render, not the live audio.** Chrome has a
  live measure, but it wasn't there in the test browser, and Firefox and Safari
  never had it. Timing a real render of the actual garden works everywhere, and
  needs no model of what each instrument costs. The price is that it overstates
  the reverb and is a few seconds of extra work on demand, so it's a button.
- **Instruments are objects with a shared interface.** Each type is a class
  that owns its synths and mixer strip and decides what to play on each
  sixteenth step; the garden keeps only what is shared (the clock, the rhythm
  orbit, the reverb and delay, the master output, and the bass's current chord
  for the melodies to follow). Settings are handed to an instrument as soon as
  they change, but applied to the audio graph in batches, as before. Ids, not
  names, identify an instrument, so renaming is free and two can share a name.
  The old four got their old layer names as ids, which is how mutes and
  version 1 gardens map across.
- **An effect chain is a list, kept in order, and capped at four.** A strip used
  to have one "character" effect and an amount. It now has a list of
  `{ type, amount }` slots, so effects can be stacked and reordered. Older
  gardens and share links hold the single `character` and `amount`; on load they
  become a chain of one (or none for "None"), and a saved `effects` list wins
  over them, so a garden round-trips unchanged. Unknown effects are dropped and
  the list is cut to four, because each effect is a live audio node and a phone
  has little spare CPU (eight instruments of four effects each would be 32). The
  strip wiring keeps an effect when its position and type are unchanged, so
  moving a slider or adding an effect at the end doesn't restart the others'
  oscillators; only a change of type or order rewires. Checked by rendering a
  strip offline in headless Edge: a chain edited after it was built renders
  sample-for-sample like the same chain built directly (difference 0), and order
  changes the sound.
- **The maths, MIDI writer, WAV encoder, snapshot format and mix settings are
  plain TypeScript with no audio dependencies**, so they're unit-tested
  directly.

- **A hand-written service worker, network first for the page.** The cost of
  offline support is usually stale updates. Here the page is fetched from the
  network each time (the saved copy is only a fallback), and the built files
  are named by content, so they can be kept and reused safely. That needs no
  build step or plugin, and `sw.js` doesn't change when the app does. The
  price: offline start-up is as fast as the saved copy allows, but online
  start-up still waits for the page request (it is small).

## Project history

1. **Chaotic Garden** — live WebGL fractal with pan/zoom and controls, the
   wandering listener, the four-layer Tone.js engine, and the Chaos, Tempo and
   Structure controls. GitHub Pages deployment.
2. **Audio recording** — record the master output; save as WAV or compressed.
3. **Saved gardens and share links** — browser storage with thumbnails, and
   links that encode a whole garden.
4. **MIDI export** — every take also captures its notes as a multi-track MIDI
   file with a tempo map.
5. **Per-layer mixer** — volume, pan, reverb and delay sends, tone and a
   character effect per layer. Fixed two mute bugs: muting Percussion or
   Texture was undone by Structure's volume ramps, and the grains bypassed the
   Texture layer entirely.
6. **Resonant filters and melody synth** — the tone control became a full
   resonant filter with a tempo-synced sweep on every strip; the melody gained
   waveforms and a per-note filter envelope; the master gained a limiter and
   soft clipper.
7. **Documentation** — this README and a `CLAUDE.md` policy to keep it current.
8. **Limitations pass** — WAV is now captured uncompressed, fixing clipping in
   exports of extreme mixes; saved gardens can be exported and imported as a
   file. Looked into the Supersaw warning and kept it (it went away when Supersaw
   was removed in 12).
9. **Layer volume faders** — each layer button gained a volume fader whose
   bottom position is truly silent. Previously the lowest volume was only
   24 dB down, so layers could still be heard with their volume at minimum.
10. **Cracks and stutter** — reported on a phone and an old PC, worse with the
    page visible, while moving sliders (resonance especially) and while moving
    the mouse over the fractal. Measuring the real app's output in Edge ruled
    out clipping: even with every control at its worst the output peaked at
    0.72 (about −3 dBFS) and resonance produced no clicks. The cause was
    main-thread load making scheduled notes late, so the listener, canvas,
    readout, slider handling and lights were made cheap (see design
    decisions). In headless Edge the main thread was busy 29% → 20% of the time
    while wandering, and JavaScript time during a resonance drag fell from
    31% to 13%.
11. **Audio CPU diet** — crackling remained on a busy PC and was worse on a
    phone, which means the audio thread itself was short of CPU, not the main
    thread. The garden was rendered offline in the browser and timed against
    real time, then taken apart piece by piece. It came to about 0.9 of a CPU
    core: the hi-hat voice alone was about 0.3, the reverb about 0.2 (even
    idle), the melody about 0.15 (Supersaw: another 0.24) and the kick 0.05;
    the delay, filters, effects, clipper and limiter were small. Replacing the
    hat, shortening the reverb and slimming the Supersaw cut the total by about
    40% (50% with Supersaw) with the overall level unchanged. Offline timings
    overstate the reverb (live playback moves its long tail to a background
    thread) but compare fairly between variants.
12. **Volume envelope controls; Supersaw removed** — the melody gained Attack
    and Release sliders (relative to Structure, release capped at 3 s), checked
    by playing one note through the real garden and measuring the fade-in and
    how long it rings (about 0.35 s, 0.95 s and 1.2 s for release at the
    minimum, centre and maximum in Free-form). Supersaw was removed for its CPU
    cost; old gardens that used it load as Sawtooth, and the one-off Tone.js
    warning it caused is gone with it.
13. **Full ADSR** — Decay and Sustain joined Attack and Release, with a curve of
    the envelope above the sliders. Checked through the real garden with one
    note: sustain 0% went silent 0.2 s after the note began, sustain 100% held
    10.4 dB above the default (exactly 1.0 against 0.3), and decay ×4 fell
    gradually from −29 dB to the sustain level over about half a second where
    ×¼ was there within 50 ms. Gardens saved before sustain and decay existed
    load with the old fixed values.
14. **Melody octave** — a −2 to +2 octave setting for the melody. Checked
    through the real garden by capturing every note: the same 28-note tune at
    each setting, exactly 12 semitones apart, none above the ceiling.
15. **Instruments as a list (groundwork)** — the engine was one block of code
    with one of each of four layers built in. It is now a list of instruments,
    each an instance of one of the four types with its own id, name, mixer
    settings (and, for a melody, its own voice), so that several of a type can
    exist. This step adds no feature: the garden still has one of each, and
    the aim was that nothing changes. That was checked by rendering thirteen
    seeded garden set-ups offline with the old engine and the new one: every
    note (instrument, pitch, time, length, velocity) is identical and the audio
    levels agree to within one part in a hundred million. Saved gardens and
    share links moved to format version 2 (a list of instruments); version 1
    ones, with four fixed mixers and one melody voice, still load and are
    converted, and a version 1 link was checked in the real app.
16. **Add, remove and rename instruments** — up to 8, any mix of types, added
    and removed while playing. A new strip starts at its level instead of
    ramping up from 0 dB (which would blare for 0.3 s); a removed one is
    silenced at once and its nodes freed 0.6 s later. Checked in the real app:
    adding to the cap of 8 and removing back to one while recording the output
    gave no clicks or dropouts or page errors, every row flashed, and the
    level with eight playing was about 3 dB above four. The default four still
    render identically to before. MIDI now has a track per instrument part
    (checked offline with eight instruments: eleven tracks, ten channels,
    names as set, the extra melodies playing different notes).
17. **Muting frees CPU** — muting used to close only the last gain in the
    strip, so a muted instrument still chose notes, played its synths and ran
    its drone. Now a silent instrument (muted, or fader at Off) skips all of
    that. Offline renders of the whole garden (noisy, as the machine was busy)
    took roughly 27% less with the melody muted, 14% with the texture, 11% with
    the percussion and 2% with the bass, and about 94% less with all four muted
    (the shared reverb idling). The bass still tracks its chord when muted,
    and the texture's oscillators stop 80 ms after the fade-out so stopping
    them can't click. Unmuted gardens render exactly as before.
18. **Finishing the instruments, and a noise instrument** — own orbits for
    extra percussion, textures and noise; a Structure offset, a Timing offset
    and an Octave for each instrument; solo and move up/down; a measured load
    button; and Light quality. A new **Noise** instrument (brown, pink or white)
    was added at the same time. Checked: the default garden still renders
    exactly as before; two percussions play different patterns (65 of about
    105 hits coincide); a +50% Structure offset on a melody at Structure 30%
    plays exactly as many notes as the garden at 80%; late timing shifts a
    note by about half a sixteenth; bass octaves shift by exactly 12
    semitones. Found and fixed along the way: an "early" timing on the first
    step produced a negative audio time, which the browser rejects. The three
    noise colours were levelled to within 0.3 dB of each other (about −40 dB
    alone), after the first version came out some 13 dB too quiet. Light
    quality saved about 17–25% of the CPU in interleaved offline runs, less than
    hoped because the shorter reverb is most of it. A planned live load meter
    (Chrome's render-capacity API) turned out not to exist in the test browser,
    so the load is measured by timing an offline render instead.
19. **Playback health readout** — on a Pixel 9a a garden measuring 48% load
    clicked, and three instruments at 19% still did, with clicks at the start of
    notes and the noise muted. The average load can't show that, so a readout now
    counts late steps, the lead over the audio clock and main-thread freezes.
    The cause is not yet known; this is to find it. The first phone readings
    (1146 steps, none late, smallest lead 55 ms, longest freeze 130 ms, 21 ms
    buffer) showed that notes reach the audio engine on time, so the clicks are
    not late scheduling. Recordings of melodies, bass and texture rendered
    offline are free of clicks at every Structure setting (the only hits were
    drum transients), so the sound itself isn't clicking either. That leaves
    the audio thread missing blocks on the phone, so an **Audio buffer** choice
    was added to test whether a bigger buffer cures it.

    It did. On the Pixel 9a the Normal buffer was only 21 ms, and Chrome there
    ignored the first test (it reported 21 ms again until the page was reloaded,
    because the choice is read when the audio starts). With the buffer at Large
    (100 ms) and at Huge (171 ms) the same garden played with no clicks at all,
    where before it clicked at the start of notes even with three instruments at
    19% load. So the clicks were the audio thread missing a deadline now and then,
    which the load figure (an average) can't show and the late-step counters
    can't see either. Phones now default to Large. Possibly the same cause as
    the earlier glitching with 8 instruments: re-test the cap with the larger
    buffer.

20. **Instrument list buttons** — each instrument row is now two lines: its
    name (which opens its strip in the Mixer and scrolls to it, rather than
    muting), then **M**, **S** and **✕** (with a confirmation, which the strip's
    own Remove button now has too), and below that the volume fader. One line
    would not fit in the 340 px panel with a usable fader.

21. **Sliders that don't move when you scroll** — on a phone, scrolling the page
    with a thumb over a slider often changed it, because a browser slider jumps
    to wherever a finger lands on its track. All sliders are now a custom
    control (`RangeInput`): a vertical swipe from anywhere on the track scrolls
    the page (`touch-action: pan-y`), a touch only moves the slider when its
    handle (a 32 px grab area) is dragged, and a tap on the track does nothing.
    With a mouse, clicking the track still jumps there. Keyboard (arrows, Page
    Up/Down, Home, End) and screen readers (`role="slider"`) still work.
    Checked with emulated touch: a tap on the track and a vertical swipe both
    left the value alone (the swipe scrolled the page 105 px), and dragging the
    handle changed it. Not yet felt on a real phone.

22. **A Pad instrument** — slow chords that follow the bass. The chord is the
    bass's current root with a third and fifth above it in the scale (so it
    stays in key), plus a seventh and ninth as chaos rises; it is folded into a
    two-octave window so neighbouring chords sit close together. A chord holds
    for at least a bar so a fast bass doesn't make it thrash, and tones shared by
    the old and new chord are left sounding, which gives smooth voice leading.
    Notes are reported to MIDI when they end, since their length isn't known
    when they start (a General MIDI "new age pad" program on its own track).
    A garden with no bass used to leave the melodies on one chord for ever;
    now the garden itself picks chords from the attractor cycle when there is no
    bass. Checked offline: no clicks at any Structure setting; chords change on
    the bass's roots (a 4-chord cycle gave 12–24 changes in 40 s depending on
    Structure); the pad sits about 3–6 dB under the melody, as a bed should;
    Light and Standard are level-matched to within 0.1 dB (Light uses a single
    oscillator per voice, which was 5 dB louder until trimmed). It costs about as
    much CPU as another melody (+0.22 of a core in the offline measure on top of
    the default four, +0.14 in Light), which is why it isn't in the starting
    garden.
23. **Adjustable reverb** — the reverb was subtle even at full send, because the
    shared return was fixed (and quietened as Structure rose). A Reverb section
    now has **Level** (0.25× to 4×, i.e. −12 to +12 dB, on top of the Structure
    scaling), **Size** (1–12 s) and **Damping** (a low-pass on the return, 18 kHz
    down to 500 Hz). The defaults reproduce the old sound (the default size is
    4.4 s rather than 4.5 s). They are part of a garden; older gardens and share
    links load with the defaults. Changing Size regenerates the convolution
    impulse response, so the audio engine waits 0.3 s after a slider stops; at
    the longest tails that regeneration briefly stalls the page (one late step in
    a headless test), and a long tail costs more CPU. Light multiplies the
    chosen length by 0.45. Level and Damping are smooth, cheap changes. Not yet
    auditioned by ear.
24. **Several effects per instrument** — a strip's single effect became a chain
    of up to four, each with its own amount, which can be added, removed and
    reordered (see Mixer and Design decisions). Gardens saved with one effect
    load as a chain of one, tested for both the old saved-garden shape and the
    new one. Also fixed a flaky test: the load-meter test imports the audio
    library, which could take over the default 5 s on a busy machine and fail
    the run; it now allows 30 s. Not yet auditioned by ear.
25. **Three new effects: Filter sweep, Auto-pan and Volume sweep** — the
    strip's tempo-synced filter sweep moved out of the Filter section and
    became the **Filter sweep** effect, with its own filter, so it works
    whatever the strip's filter is doing (before, it did nothing audible unless
    the filter's cutoff was lowered first). **Auto-pan** and **Volume sweep** (now called Tremolo)
    are new. Old gardens' sweeps and the old Auto-filter effect load as Filter
    sweeps (see Design decisions). Found and fixed while testing: the strip's
    pan summed stereo to mono, which cancelled an auto-pan. Checked by
    rendering offline in headless Edge: auto-pan swings left and right in
    opposite directions; volume sweep rises and falls with the beat and depth
    0 is flat; effects added or removed after building render the same as a
    chain built directly. Not yet auditioned by ear.
26. **Foldable panel sections, tidier strips, and no title** — every section
    below the instrument rows folds away, remembered per device, with a phone
    defaulting to Music only (see Using the app and Design decisions). In an
    instrument's strip, Move up, Move down and Remove moved from the Instrument
    group to the bottom of the strip, below Reset. The "Chaotic Garden" heading
    and subtitle were removed from the panel. Checked in headless Edge: the
    defaults on a computer and (with a coarse pointer) a phone, that choices
    survive a reload, that clicking an instrument's name opens a folded Mixer
    and its strip, and that folded strips stay mounted. The default choices and
    the saved-state reader have unit tests.
27. **The Mixer section folded into the instrument list** — clicking an
    instrument's name now opens its settings under its row, instead of scrolling
    to a duplicate strip in a Mixer section, which no longer exists. The strip's
    summary badges were dropped (see Design decisions). `MixerPanel.tsx` became
    `InstrumentSettings.tsx`. Checked in headless Edge: the sections no longer
    include Mixer; a click opens that instrument's settings inside its own
    block, two can be open at once, an effect added there goes to that
    instrument only, and Move down and Remove at the bottom of the settings work.
28. **A Delay effect** — an effect with its own echoes, so one instrument can
    have a delay of its own while the shared delay (the Delay send) stays as
    it was. Parameters: Echo (dry/wet), Repeat (feedback, held below 90% so it
    always decays) and Speed (the time in ms). Saved gardens load as before;
    a Delay's settings are checked on load and covered by tests.

29. **Rate, Depth and Mix on Chorus and Phaser** — before, each had only a
    wet amount, with the rate and depth fixed. The amount is now called Mix,
    and Rate (Hz) and Depth are new. Gardens saved before load with the old
    fixed values as their rate and depth (1.5 Hz and 0.7 for the chorus, 0.4 Hz
    and 3 octaves for the phaser), so they sound as they did. Checked by
    rendering offline in headless Edge. Not yet auditioned by ear.

30. **Installable and offline** — a web app manifest, icons and a small service
    worker. The page itself is fetched from the network first (falling back to
    the saved copy offline or after 4 s), and the built files, which are renamed
    whenever they change, come from the saved copy, so going online costs
    nothing and an update shows on the next load. Old files are cleared when the
    page is fetched. Checked in headless Edge against a production build:
    registered and cached on the first visit, reloaded and ran with the network
    off, and a changed build replaced the old files on the next visit.

31. **Texture Mix** — a control for the balance between the drone and the
    twinkling grains, equal in the middle, where the sound is exactly what it was
    (older gardens load there). Checked by rendering the texture offline in
    headless Edge: at Drone there are no grains, at Twinkle no drone, and the
    middle plays both. Not yet auditioned by ear.

32. **An Arpeggiator instrument** — plays the bass's chord as a pattern, with
    its pattern and rate chosen each bar by its own orbit when left on Auto (see
    Using the app). The note pool and pattern order are plain functions in
    `arpeggio.ts`, with tests. Checked by rendering it offline in headless Edge:
    up, down and up-and-down patterns play the expected notes at the chosen rate,
    and Auto changes bar by bar. Not yet auditioned by ear, so the sound (a soft
    triangle pluck), levels and default sends are a first guess.

33. **A blank start, New garden and overwrite-save** — a new session now begins
    with no instruments (the original four remain what a garden saved without
    an instrument list loads with, so older gardens and links are unchanged).
    **New garden…** in the Saved gardens section replaces the Fractal section's
    Reset view and, after a confirmation, clears the instruments, mute and
    solo and sets everything else to its default; each saved garden gained a
    **💾** that overwrites it with the current garden after asking. Checked in
    headless Edge: the blank start, the overwrite replacing the stored
    instruments, and New leaving the saved gardens in place.

34. **A Sampler instrument** — slices a loop into 4, 8 or 16 and plays them from
    the fractal: the loop's own order in calm regions, the attractor's cycle or
    the instrument's orbit as chaos rises. Comes with six synthesised drum
    breaks (`breaks.ts`, so no files and no licensing) and can load your own
    sample for the session. The slice choice and the break rendering are plain
    functions with tests. Checked by rendering it offline in headless Edge (with
    no scramble the 8- and 16-slice versions reproduce the loop at the tempo; the
    scrambled ones differ; one with a custom sample that was not loaded plays a
    break) and in the built app (a bad file gives an error; a loaded file shows
    in the Sample list). Found on the way: Tone's source `onended` fires when
    a stop is scheduled, which silenced every slice until the clean-up was
    moved to a timer. The built-in breaks are my own simple drum synthesis and
    have not been auditioned, so their sound is a first guess.

35. **Easier-to-grab slider handles** — the grab area around each handle grew
    from 32 × 28 px to 48 × 40 px, the dot from 18 to 22 px, and a halo shows on
    hover and focus. Checked in headless Edge: a press 20 px to either side of
    the dot's centre (outside the old area) now picks the handle up without
    the value jumping, and dragging moves it. Not tried on a real touch screen.

36. **Keep the screen on while playing** — a checkbox in Music (on by default,
    remembered per device) that holds a Screen Wake Lock while the music plays,
    asks again when the page comes back into view, and lets go on Stop or when
    switched off. Checked in headless Edge with a stand-in for the browser's
    wake lock: requested on Play, released on Stop and when switched off
    mid-play, requested again when switched back on. Not tried on a real
    phone, and the re-request after leaving and returning to the page is
    untested.
37. **Fractal section moved under the fractal view** — it now sits beneath the
    image (left column on a wide screen, directly under it on a phone) instead
    of in the panel; the left column scrolls if the section is open and the
    window is short.
38. **Reversed sampler slices** — a **Reverse** slider (0 by default, so older
    gardens sound the same) on the Sampler. Each slice plays backwards when a
    fractal-driven value (a second orbit, or the attractor's cycle in stable
    regions) falls below Reverse × (0.3 + 0.7 × chaos). The choice is unit-tested;
    the playback itself (a reversed copy of the loop, slice mirrored) has not been rendered or listened to.

39. **Samples that last** — a loaded sample's file is kept in IndexedDB under an
    id made from its contents, gardens (and share links) remember that id and
    the file name, a garden restores its sample when loaded, a list in Saved
    gardens shows and deletes them, and **Export all** / **Import…** carry the
    audio inside the file. Checked in headless Edge against the built app:
    load a WAV (stored, listed), save, export (the file holds it), delete it,
    reload (garden says not loaded), import (kept again), load the garden
    (restored), and after another reload (restored from the browser). The
    helpers (ids, base64, export parsing) are unit-tested. Not tried on a
    phone or Safari.
40. **Instrument row inside its box** — an opened instrument's row (name, mute,
    solo, remove, volume) now sits inside the same coloured box as its
    settings, and the settings' "Instrument" heading is gone, so the name to
    click to fold it away is the top of the box. Checked by screenshot in
    headless Edge.
41. **The instrument box always shown** — the coloured box round an
    instrument's row is now there when it is folded too, so opening one just
    adds the settings underneath and the row no longer shifts.
42. **Master volume under Play** — the master Volume slider moved from the
    Music section to just under the Play button (renamed Master volume), so it
    is always in reach. Same setting, same range; nothing saved changes.
43. **Sample list moved to Diagnostics** — the list of samples kept in the
    browser (with delete) is no longer in Saved gardens; it is in Diagnostics.
44. **Tremolo (was Volume sweep) now really reaches silence** — at 100% depth the quiet half
    of a square-wave sweep was only about 5 dB down, not silent (Tone's
    tremolo doesn't reach zero, and its LFO stops short of the ends of its
    range). The effect is now a gain moved by a stretched-and-clipped LFO:
    depth 100% is exactly silent at the bottom, 50% is half level.
    Measured offline in headless Edge on brown noise (silent windows are
    exactly 0 with a square wave). Gardens that already used a volume sweep
    now sweep deeper at the same Depth.
45. **Volume sweep renamed Tremolo** — the name says what it is. Saved gardens
    and links that say "Volume sweep" load as Tremolo with their settings
    (unit-tested).
46. **A new deploy now shows on the very next load** — GitHub Pages lets a
    browser keep the page for 10 minutes, and the service worker's page fetch
    honoured that, so a reload shortly after a deploy could still run the old
    version. It now always checks with the server (a quick "has it changed?"
    request). Diagnostics also shows the build's version (commit) and time, so
    it is easy to tell which one a browser is running. Found while chasing a
    report that Tremolo still let noise through: a full-garden offline render
    (master chain and sends included) is exactly silent in its off bars, so
    that was most likely an old copy.
47. **Sampler pitch** — a **Pitch** slider, -12 to +12 semitones (0 by default,
    so older gardens and links sound as before and load with it at 0). It
    changes the playback speed on top of the stretch that fits the loop to the
    tempo, and each slice is limited to the shorter of its slot and its own
    length at the new speed, so a raised slice doesn't run into the next one.
    The setting is unit-tested; the sound has not been listened to.

## Known limitations

- **Offline needs one online visit first, per browser,** and the saved copy is only the app itself. Safari may clear it after a while without use. Installing on a phone has not been tried on a real device; it was checked in headless Edge only.
- **The sound balance hasn't been tuned by ear.** Levels were set from
  measurements of recordings; layer balance and default sends may want
  adjusting after listening.
- **Saved gardens are per browser.** They live in local storage, so clearing
  site data removes them. Use **Export all** to back them up or move them, or
  share links for a single garden. There's no automatic sync: that would need
  a server.
- **Recordings are held in memory** until you leave the page: about 11 MB per
  minute for the WAV, plus the compressed copy. Very long takes use a lot of
  memory; download and delete takes you're done with.
- **The cracks-and-stutter fix is measured on a desktop only.** The savings
  above come from headless Edge on a PC; it hasn't been confirmed by ear on a
  phone. The larger audio buffer showed no change there (Windows reports 10 ms
  either way), so any effect would be on Android. The audio is still fairly
  heavy (about half a CPU core in the offline measurement); the reverb, the
  melody voices and 24 dB filters are what remains, so a phone that still
  stutters needs fewer instruments or Light quality, which saved roughly a
  fifth of the CPU in the offline measurement.
- **Extra instruments are not balanced automatically.** Adding several raises
  the overall level a little (about 3 dB for four more). How many a phone can
  carry hasn't been measured on a phone: use **Measure audio load** there.
- **The load reading is a guide, not a limit.** It is measured offline, where
  the reverb costs more than in a live browser, and its thresholds were set from
  earlier crackle reports rather than tested on many devices. Chrome's own live
  load measure (`AudioContext.renderCapacity`) wasn't available in the Edge used
  for testing, so it isn't used. While measuring, the app's audio library
  briefly points at the offline context for about a second, which could in
  principle nudge a live note; none was heard or recorded.
- **Keeping the screen on doesn't keep the music going when you lock the phone yourself or switch apps.** Most phones pause web audio then (iPhone Safari always does); that would need a lock-screen media control and a silent-audio workaround, which are not built.
- **The sampler is not in the MIDI export** (a slice has no note). A sample is kept in the browser that loaded it (and in export files), not in share links, and a browser may clear it (Safari after a few weeks unused, or "clear site data").
- **Texture octave collapses at the top.** The grains are already high, so with
  the octave raised the notes that would pass the highest pitch worth playing
  (MIDI 108) are folded back down, and some share a pitch.
- **The LFO effects run at the tempo's note lengths only.** There is no free
  (Hz) rate, and their cycles aren't phase-locked to the beat: each starts when
  the effect is created, so a tremolo's peaks don't necessarily land on the
  beat.
- **Effect chains cost CPU, and aren't measured on a phone.** Each effect is a
  live audio node, so a garden with many long chains is heavier. Use **Measure
  audio load** after adding them. Reordering or changing the type of an effect
  rewires the strip, which could in principle click on a held note; none was
  heard in testing, but it was checked offline rather than by ear.
- **Muting saves CPU, but removing saves more.** A silent instrument stops
  triggering notes and the texture's drone and wind stop, but its synth, strip
  and effect nodes stay in the graph, and the shared reverb and delay always
  run.
- **Zoom has a floor** of about 0.00001 in *a* and *b*, where the GPU's 32-bit
  floats run out of precision.
- **WebGL2 is required** for the fractal.

## Development

```bash
npm install
npm run dev     # http://localhost:5173/lyrepunov/
npm test        # unit tests (Vitest)
npm run build   # type-check and production build into dist/
npm run preview # serve the production build
```

Tests cover the Lyapunov maths and listener, the melody pitch mapping, the WAV writer, the MIDI writer
(read back by a small parser), mix, instrument-list and snapshot validation (including loading
version 1 gardens), storage, and export/import.
Behaviour that needs a real browser and audio — rendering, recording, effects,
routing — has been checked by driving headless Firefox and measuring the
recorded audio.

## Project layout

```
public/                manifest, icons and the service worker (sw.js), copied to dist as they are
src/
  engine/
    lyapunov.ts        Sequence parsing, Lyapunov exponent, attractor cycles, running orbits
    listener.ts        The wandering listener's walk
  render/
    fractalRenderer.ts WebGL2 shader (same maths as lyapunov.ts)
    FractalCanvas.tsx  Canvas with pan, zoom, listener marker and trail
    colorSchemes.ts    Colour schemes
    thumbnail.ts       Thumbnails for saved gardens
  audio/
    garden.ts          The Chaotic Garden engine: clock, shared effects, master, quality, runs the instruments
    instruments/       One class per instrument type (bass, melody, percussion, texture, noise, pad), a
                       shared base that owns the mixer strip, Structure offset and timing, and the
                       interface between them and the garden
    loadMeter.ts       Times an offline render of the current garden to report its CPU cost
    channel.ts         One mixer strip: effect chain, filter, pan, fader, sends
    mix.ts             Instrument list, mixer and melody-voice settings, defaults, validation
    scales.ts          Scales and note mapping
    chords.ts          How the pad's chords are built and voiced from a root degree
    arpeggio.ts        The arpeggiator's note pool and pattern order
    breaks.ts          The sampler's built-in drum breaks, synthesised in code
    slicing.ts         How the sampler cuts a loop and chooses a slice
    samples.ts         Loaded samples in memory, their ids, base64
    sampleStore.ts     Keeps the sample files in IndexedDB
    sampleLoader.ts    Decodes a sample file; brings kept samples back
    recording.ts       Records a take: WAV, compressed audio and MIDI together
    pcmCapture.ts      Audio worklet that captures uncompressed output for WAV
    wav.ts             WAV file writer
    midi.ts            MIDI file writer
    midiCapture.ts     Captures played notes as MIDI
  presets/
    snapshot.ts        The saved-garden format (version 2; version 1 is migrated), share-link encoding, validation
    storage.ts         Browser storage, export and import for saved gardens
  ui/                  React panels: controls, instrument rows (LayerControls), instrument settings, load meter,
                       envelope graph, recorder, saved gardens,
                       sections.ts (which panel sections start open, and remembering the choice)
                       and wakeLock.ts (keeping the screen on while playing)
  App.tsx              Wires the fractal, listener, engine and panels together
```

## Deployment

The app is a PWA (progressive web app): `public/manifest.webmanifest`, the icons and `public/sw.js` are copied into `dist/` as they are, and `src/main.tsx` registers the service worker in production builds only. `sw.js` needs no change when the app changes (see Design decisions).

Every push to `main` runs `.github/workflows/deploy.yml`: install, test, build,
and publish `dist/` to GitHub Pages. The repository's **Settings → Pages →
Source** must be set to **GitHub Actions**. The Vite `base` is `/lyrepunov/` to
match the Pages URL.

## Licence

MIT: see [LICENSE](LICENSE).
