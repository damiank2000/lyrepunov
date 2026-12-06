import { useEffect, useRef, useState } from "react";
import type { ChaoticGarden } from "../audio/garden";
import { SessionRecorder, toWav, type Recording } from "../audio/recording";

interface Props {
  garden: ChaoticGarden;
  playing: boolean;
  /** Starts playback if it isn't running, so there is something to record. */
  ensurePlaying: () => Promise<void>;
}

const formatTime = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

function download(url: string, filename: string) {
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
}

export function RecorderPanel({ garden, playing, ensurePlaying }: Props) {
  const recorderRef = useRef(new SessionRecorder());
  const [recording, setRecording] = useState(false);
  const [busy, setBusy] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [recordings, setRecordings] = useState<Recording[]>([]);
  const [converting, setConverting] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const start = async () => {
    setBusy(true);
    setError(null);
    try {
      await ensurePlaying();
      await recorderRef.current.start(garden);
      setElapsed(0);
      setRecording(true);
    } catch (e) {
      setError(`Couldn't start recording: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  const stop = async () => {
    setBusy(true);
    try {
      const rec = await recorderRef.current.stop();
      setRecordings((list) => [rec, ...list]);
    } finally {
      setRecording(false);
      setBusy(false);
    }
  };

  // Elapsed-time counter
  useEffect(() => {
    if (!recording) return;
    const startedAt = performance.now();
    const id = setInterval(() => setElapsed((performance.now() - startedAt) / 1000), 250);
    return () => clearInterval(id);
  }, [recording]);

  // Stopping playback ends the recording too
  useEffect(() => {
    if (!playing && recording && !busy) stop();
  }, [playing]);

  const saveWav = async (rec: Recording) => {
    setConverting(rec.id);
    setError(null);
    try {
      const wav = await toWav(rec.blob);
      const url = URL.createObjectURL(wav);
      download(url, `${rec.name}.wav`);
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (e) {
      setError(`Couldn't convert to WAV: ${(e as Error).message}`);
    } finally {
      setConverting(null);
    }
  };

  const saveMidi = (rec: Recording) => {
    const url = URL.createObjectURL(rec.midi);
    download(url, `${rec.name}.mid`);
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  };

  const remove = (rec: Recording) => {
    URL.revokeObjectURL(rec.url);
    setRecordings((list) => list.filter((r) => r.id !== rec.id));
  };

  if (!SessionRecorder.supported) {
    return <p className="hint">Recording isn't supported in this browser.</p>;
  }

  return (
    <div className="recorder">
      <button
        className={`record${recording ? " recording" : ""}`}
        onClick={recording ? stop : start}
        disabled={busy}
        aria-pressed={recording}
      >
        <span className="rec-dot" />
        {recording ? `Stop recording · ${formatTime(elapsed)}` : "Record"}
      </button>
      {error && <p className="hint error">{error}</p>}
      {recordings.length > 0 && (
        <ul className="recordings">
          {recordings.map((rec) => (
            <li key={rec.id}>
              <div className="recording-head">
                <span className="recording-name">{rec.name}</span>
                <span className="recording-time">{formatTime(rec.duration)}</span>
              </div>
              <audio controls src={rec.url} preload="metadata" />
              <div className="recording-actions">
                <span className="save-label">Save</span>
                <button className="secondary" onClick={() => saveWav(rec)} disabled={converting === rec.id} title="Uncompressed audio">
                  {converting === rec.id ? "…" : "WAV"}
                </button>
                <button
                  className="secondary"
                  onClick={() => download(rec.url, `${rec.name}.${rec.extension}`)}
                  title="Compressed audio, as recorded"
                >
                  .{rec.extension}
                </button>
                <button
                  className="secondary"
                  onClick={() => saveMidi(rec)}
                  disabled={rec.midiNotes === 0}
                  title={rec.midiNotes ? `${rec.midiNotes} notes, one track per layer` : "No notes were played"}
                >
                  MIDI
                </button>
                <button className="secondary icon" onClick={() => remove(rec)} title="Delete recording" aria-label="Delete recording">
                  ✕
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
