import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChaoticGarden, type AudioBuffer, type GardenSettings, type Quality } from "./audio/garden";
import { addableInstrument, MAX_INSTRUMENTS, reverbDecaySeconds, reverbGain, type Layer } from "./audio/mix";
import { NOTE_NAMES, SCALES, type ScaleName } from "./audio/scales";
import { stepWalker, type Walker } from "./engine/listener";
import { DEFAULT_VIEW, parseSequence, type Point, type Sequence, type View } from "./engine/lyapunov";
import { COLOR_SCHEMES } from "./render/colorSchemes";
import { FractalCanvas, type FractalHandle } from "./render/FractalCanvas";
import { LayerControls } from "./ui/LayerControls";
import { LoadMeter } from "./ui/LoadMeter";
import { NumberField, Section, Select, Slider } from "./ui/controls";
import { RecorderPanel } from "./ui/RecorderPanel";
import { SavedPanel } from "./ui/SavedPanel";
import { useKeepAwakeChoice, useWakeLock, wakeLockSupported } from "./ui/wakeLock";
import { SampleList } from "./ui/SampleList";
import { restoreSamples } from "./audio/sampleLoader";
import { DEFAULT_SNAPSHOT, snapshotFromHash, snapshotSampleIds, type Snapshot } from "./presets/snapshot";
import { renderThumbnail } from "./render/thumbnail";

const PRESETS: { name: string; sequence: string; view: View }[] = [
  { name: "Swallow (AB)", sequence: "AB", view: DEFAULT_VIEW },
  { name: "Zircon Zity", sequence: "BBBBBBAAAAAA", view: { aMin: 3.4, aMax: 4, bMin: 2.5, bMax: 3.4 } },
  { name: "Tangle (AABAB)", sequence: "AABAB", view: DEFAULT_VIEW },
  { name: "Spires (AAAABBBB)", sequence: "AAAABBBB", view: { aMin: 2.5, aMax: 4, bMin: 2.5, bMax: 4 } },
  { name: "Lace (ABBBA)", sequence: "ABBBA", view: { aMin: 3, aMax: 4, bMin: 3, bMax: 4 } },
];

// A shared link (#g=...) opens that garden; read once, at load
const INITIAL: Snapshot = snapshotFromHash(window.location.hash) ?? DEFAULT_SNAPSHOT;

// Audio quality is about the device, not the piece, so it is remembered here and not saved in gardens
const QUALITY_KEY = "lyrepunov.quality";
function loadQuality(): Quality {
  try {
    return localStorage.getItem(QUALITY_KEY) === "light" ? "light" : "standard";
  } catch {
    return "standard";
  }
}

// Likewise the audio buffer; it is read when the audio starts, so changing it asks for a reload
const BUFFER_KEY = "lyrepunov.buffer";
// Phones (a touch screen as the main pointer) have a small default buffer that clicks when the
// audio thread is interrupted; a larger one fixes it, and the delay doesn't matter here
function defaultBuffer(): AudioBuffer {
  try {
    return window.matchMedia("(pointer: coarse)").matches ? "large" : "normal";
  } catch {
    return "normal";
  }
}
function loadBuffer(): AudioBuffer {
  try {
    const v = localStorage.getItem(BUFFER_KEY);
    if (v === "normal" || v === "large" || v === "huge") return v;
  } catch {
    /* fall through to the default */
  }
  return defaultBuffer();
}
const INITIAL_BUFFER = loadBuffer();

const INITIAL_SETTINGS: GardenSettings = {
  chaos: INITIAL.chaos,
  structure: INITIAL.structure,
  tempo: INITIAL.tempo,
  scale: INITIAL.scale,
  root: INITIAL.root,
  volume: -8,
  muted: {},
  instruments: INITIAL.instruments,
  reverb: INITIAL.reverb,
  quality: loadQuality(),
};

const schemeIndexOf = (name: string) => Math.max(0, COLOR_SCHEMES.findIndex((s) => s.name === name));

const EVOLVE_INTERVAL_MS = 80;
// The readout under the fractal changes slowly; repainting it at the walking rate is wasted work
const READOUT_INTERVAL_MS = 1000;
const pct = (v: number) => `${Math.round(v * 100)}%`;
const reverbLevelLabel = (v: number) => {
  const db = Math.round(20 * Math.log10(reverbGain(v)));
  return `${db > 0 ? "+" : ""}${db} dB`;
};

function inView(p: Point, v: View): Point {
  return { a: Math.min(v.aMax, Math.max(v.aMin, p.a)), b: Math.min(v.bMax, Math.max(v.bMin, p.b)) };
}

export function App() {
  const [seqText, setSeqText] = useState(INITIAL.sequence);
  const [sequence, setSequence] = useState<Sequence>(() => parseSequence(INITIAL.sequence)!);
  const [view, setView] = useState<View>(INITIAL.view);
  const [iterations, setIterations] = useState(INITIAL.iterations);
  const [schemeIndex, setSchemeIndex] = useState(() => schemeIndexOf(INITIAL.scheme));
  const [listener, setListener] = useState<Point>(INITIAL.listener);
  const [settings, setSettings] = useState(INITIAL_SETTINGS);
  const [evolve, setEvolve] = useState(INITIAL.evolve);
  const [evolveSpeed, setEvolveSpeed] = useState(INITIAL.evolveSpeed);
  const [playing, setPlaying] = useState(false);
  // Stops the screen sleeping (and with it, on most phones, the music) while playing
  const [keepAwake, setKeepAwake] = useKeepAwakeChoice();
  useWakeLock(playing && keepAwake);
  const [readout, setReadout] = useState({ a: INITIAL.listener.a, b: INITIAL.listener.b, lambda: 0, period: 0 });
  const canvas = useRef<FractalHandle>(null);

  const [buffer, setBuffer] = useState<AudioBuffer>(INITIAL_BUFFER);
  const gardenRef = useRef<ChaoticGarden>();
  gardenRef.current ??= new ChaoticGarden(INITIAL_SETTINGS, { buffer: INITIAL_BUFFER });
  const garden = gardenRef.current;

  const walker = useRef<Walker>({ ...listener, heading: Math.random() * Math.PI * 2 });

  const moveListener = useCallback((p: Point) => {
    walker.current = { ...walker.current, ...p };
    setListener(p);
  }, []);

  const changeView = useCallback((v: View) => {
    setView(v);
    // Keep the listener on screen so the walk can't get stuck outside the view. The walker, not
    // the `listener` state, knows where the wandering listener is now.
    const clamped = inView({ a: walker.current.a, b: walker.current.b }, v);
    walker.current = { ...walker.current, ...clamped };
    setListener(clamped);
  }, []);

  const updateSettings = (patch: Partial<GardenSettings>) => setSettings((s) => ({ ...s, ...patch }));

  // Solo is a listening preference like mute: while anything is soloed, only soloed instruments play
  const [solo, setSolo] = useState<Record<string, boolean>>({});
  const gardenSettings = useMemo(() => {
    const anySolo = settings.instruments.some((i) => solo[i.id]);
    if (!anySolo) return settings;
    const muted = { ...settings.muted };
    for (const i of settings.instruments) if (!solo[i.id]) muted[i.id] = true;
    return { ...settings, muted };
  }, [settings, solo]);
  useEffect(() => garden.update(gardenSettings), [garden, gardenSettings]);
  // A garden opened from a link may use a sample this browser has kept
  useEffect(() => void restoreSamples(snapshotSampleIds(INITIAL)), []);
  useEffect(() => {
    try {
      localStorage.setItem(QUALITY_KEY, settings.quality);
    } catch {
      // private browsing or storage disabled: the choice just won't be remembered
    }
  }, [settings.quality]);

  // Wandering updates the walker and the audio directly, not React state, so only moves the user
  // makes (and sequence changes) come through here. The readout follows at its own pace.
  const refreshReadout = useCallback(() => {
    const { a, b } = walker.current;
    const { lambda, period } = garden.state;
    setReadout((r) => (r.a === a && r.b === b && r.lambda === lambda && r.period === period ? r : { a, b, lambda, period }));
  }, [garden]);

  useEffect(() => {
    garden.setListener({ a: walker.current.a, b: walker.current.b }, sequence);
    refreshReadout();
  }, [garden, listener, sequence, refreshReadout]);

  useEffect(() => {
    const id = setInterval(refreshReadout, READOUT_INTERVAL_MS);
    return () => clearInterval(id);
  }, [refreshReadout]);

  // Evolution: the listener wanders, seeking regions that match the Chaos setting
  const latest = useRef({ view, sequence, chaos: settings.chaos, evolveSpeed });
  latest.current = { view, sequence, chaos: settings.chaos, evolveSpeed };
  useEffect(() => {
    if (!playing || !evolve) return;
    const id = setInterval(() => {
      const { view: v, sequence: seq, chaos, evolveSpeed: speed } = latest.current;
      walker.current = stepWalker(walker.current, v, seq, chaos, 0.001 + speed * 0.011);
      const p = { a: walker.current.a, b: walker.current.b };
      garden.setListener(p, seq);
      canvas.current?.moveListener(p);
    }, EVOLVE_INTERVAL_MS);
    return () => clearInterval(id);
  }, [garden, playing, evolve]);

  const togglePlay = useCallback(async () => {
    if (garden.isPlaying) {
      garden.stop();
      setPlaying(false);
    } else {
      await garden.start();
      setPlaying(true);
    }
  }, [garden]);

  const ensurePlaying = useCallback(async () => {
    if (!garden.isPlaying) {
      await garden.start();
      setPlaying(true);
    }
  }, [garden]);

  // Space bar toggles playback (unless typing in a field)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement).tagName;
      if (e.code === "Space" && tag !== "INPUT" && tag !== "SELECT" && tag !== "TEXTAREA") {
        e.preventDefault();
        togglePlay();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [togglePlay]);

  const onSequenceText = (text: string) => {
    setSeqText(text);
    const parsed = parseSequence(text);
    if (parsed) setSequence(parsed);
  };

  const applyPreset = (name: string) => {
    const preset = PRESETS.find((p) => p.name === name);
    if (!preset) return;
    onSequenceText(preset.sequence);
    changeView(preset.view);
    moveListener({ a: (preset.view.aMin + preset.view.aMax) / 2, b: (preset.view.bMin + preset.view.bMax) / 2 });
  };

  // Drop the #g=... from the address bar once loaded, so it doesn't go stale as things change
  useEffect(() => {
    if (window.location.hash) history.replaceState(null, "", window.location.pathname + window.location.search);
  }, []);

  const getSnapshot = (): Snapshot => ({
    v: 2,
    sequence: sequence.map((s) => "AB"[s]).join(""), // the last valid sequence, not a half-typed one
    view,
    iterations,
    scheme: COLOR_SCHEMES[schemeIndex].name,
    listener: { a: walker.current.a, b: walker.current.b },
    chaos: settings.chaos,
    structure: settings.structure,
    tempo: settings.tempo,
    scale: settings.scale,
    root: settings.root,
    evolve,
    evolveSpeed,
    instruments: settings.instruments,
    reverb: settings.reverb,
  });

  const getThumbnail = (s: Snapshot) =>
    renderThumbnail(
      { view: s.view, sequence: parseSequence(s.sequence)!, iterations: s.iterations, scheme: COLOR_SCHEMES[schemeIndexOf(s.scheme)] },
      s.listener,
    );

  const loadSnapshot = (s: Snapshot) => {
    void restoreSamples(snapshotSampleIds(s));
    onSequenceText(s.sequence);
    setView(s.view);
    setIterations(s.iterations);
    setSchemeIndex(schemeIndexOf(s.scheme));
    moveListener(s.listener);
    setSettings((cur) => ({ ...cur, chaos: s.chaos, structure: s.structure, tempo: s.tempo, scale: s.scale, root: s.root, instruments: s.instruments, reverb: s.reverb }));
    setEvolve(s.evolve);
    setEvolveSpeed(s.evolveSpeed);
  };

  // Back to a blank slate. Mute and solo belong to the old instruments, whose ids a new one could reuse
  const newGarden = () => {
    loadSnapshot(DEFAULT_SNAPSHOT);
    setSolo({});
    setSettings((s) => ({ ...s, muted: {} }));
  };

  const addInstrument = (type: Layer) =>
    setSettings((s) => (s.instruments.length >= MAX_INSTRUMENTS ? s : { ...s, instruments: [...s.instruments, addableInstrument(s.instruments, type)] }));
  const removeInstrument = (id: string) => {
    const name = settings.instruments.find((i) => i.id === id)?.name ?? "this instrument";
    if (!window.confirm(`Remove “${name}”? Its settings will be lost.`)) return;
    setSettings((s) => ({ ...s, instruments: s.instruments.filter((i) => i.id !== id) }));
  };
  const toggleSolo = (id: string) => setSolo((s) => ({ ...s, [id]: !s[id] }));
  const moveInstrument = (id: string, by: -1 | 1) =>
    setSettings((s) => {
      const from = s.instruments.findIndex((i) => i.id === id);
      const to = from + by;
      if (from < 0 || to < 0 || to >= s.instruments.length) return s;
      const instruments = [...s.instruments];
      [instruments[from], instruments[to]] = [instruments[to], instruments[from]];
      return { ...s, instruments };
    });
  const toggleMute = (id: string) => setSettings((s) => ({ ...s, muted: { ...s.muted, [id]: !s.muted[id] } }));

  const sequenceValid = parseSequence(seqText) !== null;
  const region = readout.lambda < -0.05 ? "Stable" : readout.lambda > 0.05 ? "Chaotic" : "Edge of chaos";

  return (
    <div className="app">
      <main className="stage">
        <FractalCanvas
          ref={canvas}
          view={view}
          sequence={sequence}
          iterations={iterations}
          scheme={COLOR_SCHEMES[schemeIndex]}
          listener={listener}
          onListenerMove={moveListener}
          onViewChange={changeView}
        />
        <div className="readout">
          <span>a {readout.a.toFixed(4)}</span>
          <span>b {readout.b.toFixed(4)}</span>
          <span>λ {readout.lambda.toFixed(3)}</span>
          <span className={`region region-${region.split(" ")[0].toLowerCase()}`}>{region}</span>
          {readout.period > 0 && <span>period {readout.period}</span>}
        </div>
        <p className="tip">Drag to pan · scroll to zoom · click or drag the marker to move the listener</p>
        <div className="stage-fractal">
          <Section title="Fractal">
            <Select
              label="Preset"
              value=""
              options={[{ value: "", label: "Choose a preset…" }, ...PRESETS.map((p) => ({ value: p.name, label: p.name }))]}
              onChange={applyPreset}
            />
            <label className="text-field">
              <span>A/B sequence</span>
              <input
                value={seqText}
                onChange={(e) => onSequenceText(e.target.value)}
                aria-invalid={!sequenceValid}
                spellCheck={false}
              />
              {!sequenceValid && <span className="hint error">Use only A and B (up to 64 letters)</span>}
            </label>
            <div className="range-grid">
              <NumberField label="a min" value={view.aMin} onCommit={(aMin) => aMin < view.aMax && changeView({ ...view, aMin })} />
              <NumberField label="a max" value={view.aMax} onCommit={(aMax) => aMax > view.aMin && changeView({ ...view, aMax })} />
              <NumberField label="b min" value={view.bMin} onCommit={(bMin) => bMin < view.bMax && changeView({ ...view, bMin })} />
              <NumberField label="b max" value={view.bMax} onCommit={(bMax) => bMax > view.bMin && changeView({ ...view, bMax })} />
            </div>
            <Slider label="Detail (iterations)" value={iterations} min={50} max={1500} step={50} onChange={setIterations} />
            <div className="swatches" role="radiogroup" aria-label="Colour scheme">
              {COLOR_SCHEMES.map((scheme, i) => (
                <button
                  key={scheme.name}
                  role="radio"
                  aria-checked={i === schemeIndex}
                  title={scheme.name}
                  className="swatch"
                  style={{
                    background: `linear-gradient(90deg, ${[scheme.deep, scheme.stable, scheme.edge, scheme.chaos]
                      .map((c) => `rgb(${c.map((v) => Math.round(v * 255)).join(",")})`)
                      .join(",")})`,
                  }}
                  onClick={() => setSchemeIndex(i)}
                >
                  <span>{scheme.name}</span>
                </button>
              ))}
            </div>
          </Section>
        </div>
      </main>

      <aside className="panel">
        <button className={`play${playing ? " playing" : ""}`} onClick={togglePlay}>
          {playing ? "■ Stop" : "▶ Play"}
        </button>

        <Slider
          label="Master volume"
          value={settings.volume}
          min={-40}
          max={0}
          format={(v) => `${v} dB`}
          onChange={(volume) => updateSettings({ volume })}
        />

        <LayerControls
          garden={garden}
          muted={settings.muted}
          instruments={settings.instruments}
          onToggle={toggleMute}
          structure={settings.structure}
          onChange={(next) => updateSettings({ instruments: settings.instruments.map((i) => (i.id === next.id ? next : i)) })}
          onMove={moveInstrument}
          onRemove={removeInstrument}
          solo={solo}
          onSolo={toggleSolo}
          onAdd={addInstrument}
          onVolume={(id, volume) =>
            updateSettings({ instruments: settings.instruments.map((i) => (i.id === id ? { ...i, mix: { ...i.mix, volume } } : i)) })
          }
        />

        <RecorderPanel garden={garden} playing={playing} ensurePlaying={ensurePlaying} />

        <Section title="Music">
          <Slider
            label="Chaos"
            value={settings.chaos}
            min={0}
            max={1}
            step={0.01}
            format={pct}
            ends={["Predictable", "Unstable"]}
            hint="Steers the wandering listener toward stable or chaotic ground"
            onChange={(chaos) => updateSettings({ chaos })}
          />
          <Slider
            label="Tempo"
            value={settings.tempo}
            min={40}
            max={180}
            format={(v) => `${v} BPM`}
            onChange={(tempo) => updateSettings({ tempo })}
          />
          <Slider
            label="Musical structure"
            value={settings.structure}
            min={0}
            max={1}
            step={0.01}
            format={pct}
            ends={["Free-form", "Melodic"]}
            onChange={(structure) => updateSettings({ structure })}
          />
          <div className="row">
            <Select
              label="Scale"
              value={settings.scale}
              options={Object.keys(SCALES).map((s) => ({ value: s as ScaleName, label: s }))}
              onChange={(scale) => updateSettings({ scale })}
            />
            <Select
              label="Key"
              value={settings.root}
              options={NOTE_NAMES.map((n, i) => ({ value: i, label: n }))}
              onChange={(root) => updateSettings({ root })}
            />
          </div>
          <Select
            label="Audio quality"
            value={settings.quality}
            options={[
              { value: "standard" as Quality, label: "Standard" },
              { value: "light" as Quality, label: "Light (for phones and busy computers)" },
            ]}
            onChange={(quality) => updateSettings({ quality })}
          />
          <Select
            label="Audio buffer (applies after a reload)"
            value={buffer}
            options={[
              { value: "normal" as AudioBuffer, label: "Normal (about 20 ms)" },
              { value: "large" as AudioBuffer, label: "Large (100 ms, the phone default)" },
              { value: "huge" as AudioBuffer, label: "Huge (170 ms, most resilient)" },
            ]}
            onChange={(next) => {
              setBuffer(next);
              try {
                localStorage.setItem(BUFFER_KEY, next);
              } catch {
                /* the choice just won't be remembered */
              }
            }}
          />
          {wakeLockSupported() ? (
            <label className="check" title="Stops the screen from turning off or locking while the music plays">
              <input type="checkbox" checked={keepAwake} onChange={(e) => setKeepAwake(e.target.checked)} />
              Keep the screen on while playing
            </label>
          ) : (
            <p className="hint">This browser can't keep the screen on, so the phone may lock and stop the music.</p>
          )}
          {buffer !== INITIAL_BUFFER && <p className="hint">Reload the page to use the new buffer.</p>}
        </Section>

        <Section title="Reverb">
          <Slider label="Level" value={settings.reverb.level} min={0} max={1} step={0.01} format={reverbLevelLabel} onChange={(level) => updateSettings({ reverb: { ...settings.reverb, level } })} />
          <Slider label="Size" value={settings.reverb.size} min={0} max={1} step={0.01} format={(v) => `${reverbDecaySeconds(v).toFixed(1)} s`} onChange={(size) => updateSettings({ reverb: { ...settings.reverb, size } })} />
          <Slider label="Damping" value={settings.reverb.damping} min={0} max={1} step={0.01} format={pct} onChange={(damping) => updateSettings({ reverb: { ...settings.reverb, damping } })} />
          <p className="hint">Shared by every instrument; each instrument's own Reverb send decides how much goes in. Longer tails cost more CPU.</p>
        </Section>

        <Section title="Saved gardens">
          <SavedPanel
            getSnapshot={getSnapshot}
            getThumbnail={getThumbnail}
            suggestedName={`${sequence.map((s) => "AB"[s]).join("")} · ${region.toLowerCase()}`}
            onLoad={loadSnapshot}
            onNew={newGarden}
          />
        </Section>

        <Section title="Evolution">
          <label className="check">
            <input type="checkbox" checked={evolve} onChange={(e) => setEvolve(e.target.checked)} />
            Listener wanders while playing
          </label>
          <Slider
            label="Drift speed"
            value={evolveSpeed}
            min={0}
            max={1}
            step={0.01}
            format={pct}
            onChange={setEvolveSpeed}
          />
        </Section>

        <Section title="Diagnostics">
          <LoadMeter settings={gardenSettings} getListener={() => ({ a: walker.current.a, b: walker.current.b })} sequence={sequence} garden={garden} />
          <SampleList />
          <p className="hint">
            Version {__BUILD__.sha}, built {new Date(__BUILD__.built).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
          </p>
        </Section>
      </aside>
    </div>
  );
}
