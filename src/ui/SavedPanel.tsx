import { useEffect, useState, useSyncExternalStore } from "react";
import { deleteSample, listSamples, readSample, storeSample } from "../audio/sampleStore";
import { sampleBankVersion, subscribeSamples } from "../audio/samples";
import { shareUrl, snapshotSampleIds, type Snapshot } from "../presets/snapshot";
import { exportSaved, loadSaved, mergeSaved, parseExport, parseExportSamples, storeSaved, type ExportedSample, type SavedGarden } from "../presets/storage";

interface Props {
  getSnapshot: () => Snapshot;
  getThumbnail: (s: Snapshot) => string | undefined;
  suggestedName: string;
  onLoad: (s: Snapshot) => void;
  /** Starts again from nothing: no instruments, every setting at its default. Asked about here first. */
  onNew: () => void;
}

const newId = () => globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;

const formatDate = (ms: number) =>
  new Date(ms).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

async function copyLink(snapshot: Snapshot): Promise<boolean> {
  const url = shareUrl(snapshot, window.location);
  try {
    await navigator.clipboard.writeText(url);
    return true;
  } catch {
    // Clipboard blocked (e.g. insecure context): let the user copy it by hand
    window.prompt("Copy this link:", url);
    return false;
  }
}

const sampleChanges = new Set<() => void>();
/** Tells every sample list to read the database again. */
const notifySamplesChanged = () => sampleChanges.forEach((f) => f());

const formatSize = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

/** The sample files this browser is keeping, each with a way to delete it. Shown only when there are some. */
function SampleList() {
  const [items, setItems] = useState<{ id: string; name: string; size: number }[]>([]);
  // A sample just loaded in an instrument is stored a moment later
  const loaded = useSyncExternalStore(subscribeSamples, sampleBankVersion);
  useEffect(() => {
    let alive = true;
    const refresh = () => void listSamples().then((l) => alive && setItems(l));
    refresh();
    sampleChanges.add(refresh);
    return () => {
      alive = false;
      sampleChanges.delete(refresh);
    };
  }, [loaded]);
  if (items.length === 0) return null;
  return (
    <div className="sample-list">
      <p className="hint">Your samples, kept in this browser:</p>
      <ul>
        {items.map((s) => (
          <li key={s.id}>
            <span className="saved-name" title={s.name}>
              {s.name}
            </span>
            <span className="saved-meta">{formatSize(s.size)}</span>
            <button
              className="secondary icon"
              title="Delete this sample from this browser"
              aria-label={`Delete the sample “${s.name}”`}
              onClick={async () => {
                if (!window.confirm(`Delete the sample “${s.name}” from this browser? Gardens that use it will play a drum break instead until you load it again.`)) return;
                await deleteSample(s.id);
                notifySamplesChanged();
              }}
            >
              ✕
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function SavedPanel({ getSnapshot, getThumbnail, suggestedName, onLoad, onNew }: Props) {
  const [saved, setSaved] = useState<SavedGarden[]>(() => loadSaved());
  const [name, setName] = useState("");
  const [status, setStatus] = useState<{ text: string; error?: boolean } | null>(null);

  const flash = (text: string, error = false) => {
    setStatus({ text, error });
    setTimeout(() => setStatus((s) => (s?.text === text ? null : s)), 2500);
  };

  const update = (list: SavedGarden[]) => {
    setSaved(list);
    if (!storeSaved(list)) flash("Browser storage is unavailable, so saves will be lost on reload", true);
  };

  const save = () => {
    const snapshot = getSnapshot();
    const garden: SavedGarden = {
      id: newId(),
      name: name.trim() || suggestedName,
      savedAt: Date.now(),
      thumbnail: getThumbnail(snapshot),
      snapshot,
    };
    update([garden, ...saved]);
    setName("");
    flash(`Saved “${garden.name}”`);
  };

  const overwrite = (g: SavedGarden) => {
    if (!window.confirm(`Overwrite “${g.name}” with the current garden? What it holds now will be lost.`)) return;
    const snapshot = getSnapshot();
    update(saved.map((x) => (x.id === g.id ? { ...x, savedAt: Date.now(), thumbnail: getThumbnail(snapshot), snapshot } : x)));
    flash(`Saved over “${g.name}”`);
  };

  const share = async (snapshot: Snapshot) => {
    if (await copyLink(snapshot)) flash("Link copied");
  };

  const exportAll = async () => {
    // Any samples the gardens use travel in the file too, so they work on another device
    const samples: ExportedSample[] = [];
    let missing = 0;
    for (const id of new Set(saved.flatMap((g) => snapshotSampleIds(g.snapshot)))) {
      const s = await readSample(id);
      if (s) samples.push({ id, name: s.name, type: s.type, bytes: new Uint8Array(s.bytes) });
      else missing++;
    }
    if (missing) flash(`${missing} sample${missing === 1 ? " isn't" : "s aren't"} in this browser, so ${missing === 1 ? "it was" : "they were"} left out`, true);
    const url = URL.createObjectURL(new Blob([exportSaved(saved, Date.now(), samples)], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `chaotic-garden-saves-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  };

  const importFile = async (file: File) => {
    const text = await file.text();
    const incoming = parseExport(text);
    if (!incoming) {
      flash("That file isn't a Chaotic Garden export", true);
      return;
    }
    const samples = parseExportSamples(text);
    let kept = 0;
    for (const s of samples) if (await storeSample({ id: s.id, name: s.name, type: s.type, bytes: s.bytes.slice().buffer })) kept++;
    if (samples.length) notifySamplesChanged();
    const { list, added, skipped } = mergeSaved(saved, incoming);
    if (added) update(list);
    const plural = (n: number) => `${n} garden${n === 1 ? "" : "s"}`;
    const withSamples = kept ? ` and ${kept} sample${kept === 1 ? "" : "s"}` : "";
    flash(added ? `Imported ${plural(added)}${withSamples}${skipped ? ` (${skipped} already here)` : ""}` : kept ? `No new gardens (all ${plural(skipped)} already here); kept ${kept} sample${kept === 1 ? "" : "s"}` : `No new gardens: all ${plural(skipped)} already here`);
  };

  return (
    <div className="saved">
      <form
        className="save-row"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder={suggestedName} aria-label="Name" maxLength={60} />
        <button type="submit" className="secondary">
          Save
        </button>
      </form>
      <button
        className="secondary"
        title="Clear everything: no instruments, and every setting back to its default"
        onClick={() => window.confirm("Start a new garden? This removes every instrument and puts every setting back to its default. Anything you haven't saved will be lost.") && onNew()}
      >
        New garden…
      </button>
      <button className="secondary" onClick={() => share(getSnapshot())}>
        Copy link to this garden
      </button>
      {status && <p className={`hint${status.error ? " error" : ""}`}>{status.text}</p>}
      <div className="row even">
        <button className="secondary" onClick={exportAll} disabled={saved.length === 0} title="Download every saved garden as a backup file">
          Export all
        </button>
        <label className="secondary file-button" title="Add saved gardens from an export file">
          Import…
          <input
            type="file"
            accept=".json,application/json"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = ""; // allow importing the same file again
              if (file) importFile(file);
            }}
          />
        </label>
      </div>
      <SampleList />
      {saved.length > 0 && (
        <ul className="saved-list">
          {saved.map((g) => (
            <li key={g.id}>
              <button className="saved-load" onClick={() => onLoad(g.snapshot)} title={`Load “${g.name}”`}>
                {g.thumbnail ? <img src={g.thumbnail} alt="" /> : <span className="thumb-empty" />}
                <span className="saved-text">
                  <span className="saved-name">{g.name}</span>
                  <span className="saved-meta">
                    {g.snapshot.sequence} · {formatDate(g.savedAt)}
                  </span>
                </span>
              </button>
              <button className="secondary icon" onClick={() => overwrite(g)} title="Save the current garden over this one" aria-label={`Save the current garden over “${g.name}”`}>
                💾
              </button>
              <button className="secondary icon" onClick={() => share(g.snapshot)} title="Copy share link" aria-label={`Copy link to “${g.name}”`}>
                🔗
              </button>
              <button
                className="secondary icon"
                onClick={() => window.confirm(`Delete “${g.name}”?`) && update(saved.filter((x) => x.id !== g.id))}
                title="Delete"
                aria-label={`Delete “${g.name}”`}
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
