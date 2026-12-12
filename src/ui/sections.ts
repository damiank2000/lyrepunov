/** Which of the panel's sections are open. Plain functions, so they can be tested without a browser. */

export const SECTIONS_KEY = "lyrepunov.sections";

/**
 * What a section does before the person has opened or closed it. Computers show everything except
 * Diagnostics, which is rarely wanted. On a phone the panel is a long scroll, so only Music starts open.
 */
export function defaultSectionOpen(title: string, phone: boolean): boolean {
  return phone ? title === "Music" : title !== "Diagnostics";
}

/** Reads the saved choices: a map of section title to open. Anything that isn't a boolean is ignored. */
export function parseSectionState(raw: string | null): Record<string, boolean> {
  if (!raw) return {};
  try {
    const data: unknown = JSON.parse(raw);
    if (typeof data !== "object" || data === null || Array.isArray(data)) return {};
    const out: Record<string, boolean> = {};
    for (const [title, open] of Object.entries(data)) if (typeof open === "boolean") out[title] = open;
    return out;
  } catch {
    return {};
  }
}

/** The element id of a section, so other parts of the page can find and open it. */
export const sectionId = (title: string) => `section-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;

const isPhone = () => {
  try {
    return window.matchMedia("(pointer: coarse)").matches;
  } catch {
    return false;
  }
};

function readSaved(): Record<string, boolean> {
  try {
    return parseSectionState(localStorage.getItem(SECTIONS_KEY));
  } catch {
    return {};
  }
}

/** Whether a section should start open on this device: its saved choice, or else its default. */
export function initialSectionOpen(title: string): boolean {
  return readSaved()[title] ?? defaultSectionOpen(title, isPhone());
}

/** Remembers that the person opened or closed a section, on this device. Fails quietly if storage is unavailable. */
export function saveSectionOpen(title: string, open: boolean) {
  try {
    localStorage.setItem(SECTIONS_KEY, JSON.stringify({ ...readSaved(), [title]: open }));
  } catch {
    /* the choice just won't be remembered */
  }
}
