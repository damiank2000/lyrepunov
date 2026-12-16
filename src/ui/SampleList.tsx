import { useEffect, useState, useSyncExternalStore } from "react";
import { deleteSample, listSamples } from "../audio/sampleStore";
import { sampleBankVersion, subscribeSamples } from "../audio/samples";

const sampleChanges = new Set<() => void>();
/** Tells every sample list to read the database again. */
export const notifySamplesChanged = () => sampleChanges.forEach((f) => f());

const formatSize = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

/** The sample files this browser is keeping, each with a way to delete it. Shown (in Diagnostics) only when there are some. */
export function SampleList() {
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
