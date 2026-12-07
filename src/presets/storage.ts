import { sanitizeSnapshot, type Snapshot } from "./snapshot";

export interface SavedGarden {
  id: string;
  name: string;
  savedAt: number; // epoch ms
  thumbnail?: string; // data URL
  snapshot: Snapshot;
}

const STORAGE_KEY = "lyrepunov.saved.v1";
const EXPORT_KIND = "lyrepunov.saved-gardens";

/** Validates a list of saved gardens from untrusted data, skipping invalid entries. */
export function parseSaved(raw: unknown): SavedGarden[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((item): SavedGarden[] => {
    const snapshot = sanitizeSnapshot(item?.snapshot);
    if (!snapshot || typeof item.id !== "string") return [];
    return [
      {
        id: item.id,
        name: typeof item.name === "string" ? item.name.slice(0, 60) : "Untitled",
        savedAt: typeof item.savedAt === "number" ? item.savedAt : 0,
        thumbnail: typeof item.thumbnail === "string" && item.thumbnail.startsWith("data:image/") ? item.thumbnail : undefined,
        snapshot,
      },
    ];
  });
}

/** Reads saved gardens, skipping any entries that no longer validate. */
export function loadSaved(storage: Storage | undefined = globalThis.localStorage): SavedGarden[] {
  try {
    return parseSaved(JSON.parse(storage?.getItem(STORAGE_KEY) ?? "[]"));
  } catch {
    return [];
  }
}

/** Returns false if the browser refused (private mode, quota full). */
export function storeSaved(list: SavedGarden[], storage: Storage | undefined = globalThis.localStorage): boolean {
  try {
    storage!.setItem(STORAGE_KEY, JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
}

/** The contents of an export file: every saved garden, thumbnails included. */
export function exportSaved(list: SavedGarden[], now = Date.now()): string {
  return JSON.stringify({ kind: EXPORT_KIND, version: 1, exportedAt: now, gardens: list }, null, 1);
}

/**
 * Reads an export file. Also accepts a bare list of gardens. Returns null if
 * the text isn't a garden export at all.
 */
export function parseExport(text: string): SavedGarden[] | null {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  if (Array.isArray(data)) return parseSaved(data);
  if (typeof data === "object" && data !== null && (data as { kind?: unknown }).kind === EXPORT_KIND) {
    return parseSaved((data as { gardens?: unknown }).gardens);
  }
  return null;
}

/** Adds imported gardens not already present (matched by id), newest first. */
export function mergeSaved(existing: SavedGarden[], incoming: SavedGarden[]) {
  const ids = new Set(existing.map((g) => g.id));
  const added = incoming.filter((g) => !ids.has(g.id) && ids.add(g.id));
  const list = [...existing, ...added].sort((a, b) => b.savedAt - a.savedAt);
  return { list, added: added.length, skipped: incoming.length - added.length };
}
