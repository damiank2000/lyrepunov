import { useEffect, useState } from "react";

/** The Screen Wake Lock API is missing from older browsers and from some insecure pages. */
export const wakeLockSupported = () => typeof navigator !== "undefined" && "wakeLock" in navigator;

/** The part of a wake lock this uses, so it can be swapped for a fake. */
interface Sentinel {
  release(): Promise<void>;
  addEventListener(type: "release", listener: () => void): void;
}

/**
 * Keeps the screen from sleeping while `active`. The browser drops the lock whenever the page is hidden
 * (another tab, a locked screen), so it is asked for again when the page is shown. Failures (the battery
 * saver refusing, say) are ignored: the screen just sleeps as it normally would.
 */
export function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || !wakeLockSupported()) return;
    let sentinel: Sentinel | null = null;
    let gone = false;
    const request = async () => {
      if (gone || sentinel || document.visibilityState !== "visible") return;
      try {
        const s = (await navigator.wakeLock.request("screen")) as Sentinel;
        if (gone) {
          s.release().catch(() => {});
          return;
        }
        sentinel = s;
        s.addEventListener("release", () => {
          if (sentinel === s) sentinel = null;
        });
      } catch {
        /* refused: the screen sleeps as usual */
      }
    };
    request();
    document.addEventListener("visibilitychange", request);
    return () => {
      gone = true;
      document.removeEventListener("visibilitychange", request);
      sentinel?.release().catch(() => {});
      sentinel = null;
    };
  }, [active]);
}

/** Whether the choice to keep the screen on is on. Kept per device, like the audio quality. */
const KEY = "lyrepunov.keepAwake";
export function loadKeepAwake(): boolean {
  try {
    return localStorage.getItem(KEY) !== "off";
  } catch {
    return true;
  }
}
export function saveKeepAwake(on: boolean) {
  try {
    localStorage.setItem(KEY, on ? "on" : "off");
  } catch {
    /* the choice just won't be remembered */
  }
}

/** The state of the "keep the screen on" choice, saved as it changes. */
export function useKeepAwakeChoice(): [boolean, (on: boolean) => void] {
  const [on, setOn] = useState(loadKeepAwake);
  return [
    on,
    (next) => {
      setOn(next);
      saveKeepAwake(next);
    },
  ];
}
