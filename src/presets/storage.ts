import { sanitizeSnapshot, type Snapshot } from "./snapshot";

export interface SavedGarden {
  id: string;
  name: string;
  savedAt: number; // epoch ms
  thumbnail?: string; // data URL
  snapshot: Snapshot;
}

const STORAGE_KEY = "lyrepunov.saved.v1";

/** Reads saved gardens, skipping any entries that no longer validate. */
export function loadSaved(storage: Storage | undefined = globalThis.localStorage): SavedGarden[] {
  try {
    const raw = JSON.parse(storage?.getItem(STORAGE_KEY) ?? "[]");
    if (!Array.isArray(raw)) return [];
    return raw.flatMap((item): SavedGarden[] => {
      const snapshot = sanitizeSnapshot(item?.snapshot);
      if (!snapshot || typeof item.id !== "string") return [];
      return [
        {
          id: item.id,
          name: typeof item.name === "string" ? item.name : "Untitled",
          savedAt: typeof item.savedAt === "number" ? item.savedAt : 0,
          thumbnail: typeof item.thumbnail === "string" && item.thumbnail.startsWith("data:image/") ? item.thumbnail : undefined,
          snapshot,
        },
      ];
    });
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
