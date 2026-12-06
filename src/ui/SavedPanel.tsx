import { useState } from "react";
import { shareUrl, type Snapshot } from "../presets/snapshot";
import { loadSaved, storeSaved, type SavedGarden } from "../presets/storage";

interface Props {
  getSnapshot: () => Snapshot;
  getThumbnail: (s: Snapshot) => string | undefined;
  suggestedName: string;
  onLoad: (s: Snapshot) => void;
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

export function SavedPanel({ getSnapshot, getThumbnail, suggestedName, onLoad }: Props) {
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

  const share = async (snapshot: Snapshot) => {
    if (await copyLink(snapshot)) flash("Link copied");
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
      <button className="secondary" onClick={() => share(getSnapshot())}>
        Copy link to this garden
      </button>
      {status && <p className={`hint${status.error ? " error" : ""}`}>{status.text}</p>}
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
