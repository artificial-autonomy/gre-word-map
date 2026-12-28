// Turns word relationships into 3D positions.
// Every pair of words gets a target distance; the solver then finds the
// arrangement whose real distances match those targets as closely as possible.

const FAR = 8;        // words with no known relationship
const OPPOSITE = 11;  // antonyms sit furthest apart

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

function solve(d, seed) {
  const n = d.length, rnd = random(seed);
  const p = Array.from({ length: n }, () => [0, 1, 2].map(() => (rnd() - 0.5) * FAR));
  let stress = 0;
  for (let step = 0; step < 300; step++) {
    stress = 0;
    for (let i = 0; i < n; i++) {
      const sum = [0, 0, 0];
      let total = 0;
      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        const v = [0, 1, 2].map((c) => p[i][c] - p[j][c]);
        const len = Math.hypot(...v) || 1e-6;
        const w = 1 / d[i][j] ** 2;
        for (let c = 0; c < 3; c++) sum[c] += w * (p[j][c] + (d[i][j] * v[c]) / len);
        total += w;
        stress += w * (len - d[i][j]) ** 2;
      }
      if (total) p[i] = sum.map((s) => s / total);
    }
  }
  return { p, stress };
}

export function layout(words, rel) {
  const n = words.length, d = targets(n, rel);
  let best = null;
  for (let s = 1; s <= (n < 60 ? 8 : 2); s++) {
    const r = solve(d, s);
    if (!best || r.stress < best.stress) best = r;
  }
  const mid = [0, 1, 2].map((c) => best.p.reduce((t, q) => t + q[c], 0) / n);
  return best.p.map((q) => q.map((v, c) => v - mid[c]));
}
