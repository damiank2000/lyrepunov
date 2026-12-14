/**
 * Keeps the original files of loaded samples in the browser's IndexedDB, so they are still there next time. Every call
 * fails quietly (null or false) if the browser has no IndexedDB or won't let the page use it, e.g. in a private window.
 */

export interface StoredSample {
  id: string;
  name: string;
  /** The file's media type, e.g. "audio/wav". */
  type: string;
  bytes: ArrayBuffer;
}

const DB_NAME = "chaotic-garden-samples";
const STORE = "samples";

let opened: Promise<IDBDatabase | null> | undefined;
function open(): Promise<IDBDatabase | null> {
  opened ??= new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: "id" });
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return opened;
}

async function run<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest<T>): Promise<T | null> {
  const db = await open();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const req = fn(db.transaction(STORE, mode).objectStore(STORE));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function storeSample(sample: StoredSample): Promise<boolean> {
  return (await run("readwrite", (s) => s.put(sample))) !== null;
}

export async function readSample(id: string): Promise<StoredSample | null> {
  return ((await run("readonly", (s) => s.get(id))) as StoredSample | undefined | null) ?? null;
}

export async function deleteSample(id: string): Promise<boolean> {
  return (await run("readwrite", (s) => s.delete(id))) !== null;
}

/** Everything kept, without the audio itself. */
export async function listSamples(): Promise<{ id: string; name: string; size: number }[]> {
  const all = ((await run("readonly", (s) => s.getAll())) as StoredSample[] | null) ?? [];
  return all.map((s) => ({ id: s.id, name: s.name, size: s.bytes.byteLength })).sort((a, b) => a.name.localeCompare(b.name));
}
