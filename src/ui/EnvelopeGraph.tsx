import { melodyEnvelope, type MelodyVoice } from "../audio/mix";

interface Props {
  structure: number;
  voice: Pick<MelodyVoice, "attack" | "decay" | "sustain" | "release">;
}

const W = 240;
const H = 64;
const PAD = 4;
const STEPS = 14; // points per curved stage
const HOLD = 0.7; // the held part's width, in the same units as the stages' √seconds

const seconds = (t: number) => (t < 1 ? `${Math.round(t * 1000)} ms` : `${t.toFixed(1)} s`);

/**
 * The melody's volume envelope as a picture: attack up, decay down to the sustain level, a held
 * stretch, then release. Widths use the square root of each stage's time, so a 10 ms attack and a
 * 3 s release both stay visible. The curves approximate Tone's: linear up, exponential down.
 */
export function EnvelopeGraph({ structure, voice }: Props) {
  const e = melodyEnvelope(structure, voice);
  const wA = Math.sqrt(e.attack);
  const wD = Math.sqrt(e.decay);
  const wR = Math.sqrt(e.release);
  const scale = (W - 2 * PAD) / (wA + wD + HOLD + wR);
  const x0 = PAD;
  const x1 = x0 + wA * scale;
  const x2 = x1 + wD * scale;
  const x3 = x2 + HOLD * scale;
  const x4 = x3 + wR * scale;
  const yBase = H - PAD;
  const yTop = PAD;
  const level = (v: number) => yBase - v * (yBase - yTop);

  const points: [number, number][] = [[x0, yBase], [x1, yTop]];
  for (let i = 1; i <= STEPS; i++) {
    const u = i / STEPS;
    points.push([x1 + (x2 - x1) * u, level(e.sustain + (1 - e.sustain) * Math.pow(1 - u, 2.2))]);
  }
  points.push([x3, level(e.sustain)]);
  for (let i = 1; i <= STEPS; i++) {
    const u = i / STEPS;
    points.push([x3 + (x4 - x3) * u, level(e.sustain * Math.pow(1 - u, 2.2))]);
  }
  const line = points.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");

  return (
    <figure className="envelope-graph">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Volume envelope: attack, decay, sustain, release">
        <line className="envelope-base" x1={PAD} y1={yBase} x2={W - PAD} y2={yBase} />
        <polygon className="envelope-fill" points={`${x0},${yBase} ${line} ${x4},${yBase}`} />
        <polyline className="envelope-line" points={line} />
        {[x1, x2, x3].map((x) => (
          <line key={x} className="envelope-tick" x1={x} y1={yTop} x2={x} y2={yBase} />
        ))}
      </svg>
      <figcaption>
        <span>A {seconds(e.attack)}</span>
        <span>D {seconds(e.decay)}</span>
        <span>S {Math.round(e.sustain * 100)}%</span>
        <span>R {seconds(e.release)}</span>
      </figcaption>
    </figure>
  );
}
