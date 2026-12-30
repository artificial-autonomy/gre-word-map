// Turns word relationships into 3D positions.
// Every pair of words gets a target distance; the solver then finds the
// arrangement whose real distances match those targets as closely as possible,
// while each word stays inside the left, middle or right group for its tone.

const FAR = 8;        // words with no known relationship
const OPPOSITE = 11;  // antonyms sit furthest apart

// Left-to-right centre of each tone group, and the size of a group.
export const TONES = { negative: -13, neutral: 0, positive: 13 };
const BAND = 7;    // width
const DEPTH = 6;   // front to back
const PULL = 0.002;

export const key = (w) => w.trim().toLowerCase();

export function relate(words) {
  const index = new Map();
  words.forEach((w, i) => {
    if (!w.word) throw new Error(`Entry ${i + 1} has no "word".`);
    if (index.has(key(w.word))) throw new Error(`"${w.word}" is listed twice.`);
    index.set(key(w.word), i);
  });
  const near = new Map(), opposite = new Map();
  const pair = (i, j) => (i < j ? `${i},${j}` : `${j},${i}`);
  words.forEach((w, i) => {
    for (const [other, score] of Object.entries(w.near ?? {})) {
      if (typeof score !== "number" || score <= 0 || score > 1)
        throw new Error(`"${w.word}" to "${other}": closeness must be above 0 and at most 1.`);
      const j = index.get(key(other));
      // Relations to words not added yet are skipped until those words exist.
      if (j === undefined || j === i) continue;
      near.set(pair(i, j), Math.max(score, near.get(pair(i, j)) ?? 0));
    }
    for (const other of w.opposite ?? []) {
      const j = index.get(key(other));
      if (j !== undefined && j !== i) opposite.set(pair(i, j), true);
    }
  });
  const list = (m) => [...m.keys()].map((k) => k.split(",").map(Number));
  return {
    near: list(near).map(([a, b]) => ({ a, b, score: near.get(`${a},${b}`) })),
    opposite: list(opposite).map(([a, b]) => ({ a, b })),
  };
}

export function targets(n, rel) {
  const d = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => (i === j ? 0 : FAR)));
  const set = (a, b, v) => { d[a][b] = d[b][a] = v; };
  for (const { a, b, score } of rel.near) set(a, b, 2.5 + (1 - score) * 5);
  // A neighbour's neighbour is fairly close too.
  for (let k = 0; k < n; k++)
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++)
        if (d[i][k] + d[k][j] < d[i][j]) d[i][j] = d[i][k] + d[k][j];
  for (const { a, b } of rel.opposite) set(a, b, OPPOSITE);
  return d;
}

// Seeded, so the same words always give the same map.
function random(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function solve(d, linked, centre, seed) {
  const n = d.length, rnd = random(seed);
  const p = centre.map((x) => [
    x + (rnd() - 0.5) * BAND, (rnd() - 0.5) * 2 * FAR, (rnd() - 0.5) * DEPTH]);
  const clamp = (v, mid, half) => Math.min(mid + half, Math.max(mid - half, v));
  let stress = 0;
  for (let step = 0; step < 400; step++) {
    stress = 0;
    for (let i = 0; i < n; i++) {
      // A slight pull to the middle of the group keeps the map compact.
      const sum = [centre[i] * PULL, 0, 0];
      let total = PULL;
      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        const v = [0, 1, 2].map((c) => p[i][c] - p[j][c]);
        const len = Math.hypot(...v) || 1e-6;
        // Unrelated words only need to be far enough apart; further is fine.
        if (!linked[i][j] && len >= d[i][j]) continue;
        const w = 1 / d[i][j] ** 2;
        for (let c = 0; c < 3; c++) sum[c] += w * (p[j][c] + (d[i][j] * v[c]) / len);
        total += w;
        stress += w * (len - d[i][j]) ** 2;
      }
      const q = sum.map((s) => s / total);
      p[i] = [clamp(q[0], centre[i], BAND / 2), q[1], clamp(q[2], 0, DEPTH / 2)];
    }
  }
  return { p, stress };
}

export function toneOf(w) {
  const tone = w.tone ?? "neutral";
  if (!(tone in TONES))
    throw new Error(`"${w.word}" has tone "${tone}"; use ${Object.keys(TONES).join(", ")}.`);
  return tone;
}

export function layout(words, rel) {
  const n = words.length, d = targets(n, rel);
  const centre = words.map((w) => TONES[toneOf(w)]);
  const linked = d.map((row) => row.map(() => false));
  for (const { a, b } of rel.near) linked[a][b] = linked[b][a] = true;
  let best = null;
  for (let s = 1; s <= (n < 60 ? 8 : 2); s++) {
    const r = solve(d, linked, centre, s);
    if (!best || r.stress < best.stress) best = r;
  }
  // Centre the height only: left and right carry the tone.
  const ys = best.p.map((q) => q[1]);
  const mid = (Math.min(...ys) + Math.max(...ys)) / 2;
  return best.p.map(([x, y, z]) => [x, y - mid, z]);
}
