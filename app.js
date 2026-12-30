import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { CSS2DRenderer, CSS2DObject } from "three/addons/renderers/CSS2DRenderer.js";
import { relate, layout, toneOf, TONES } from "./layout.js?v=2";

const $ = (id) => document.getElementById(id);
const TINTS = ["#a63d2f", "#0f6b74", "#6a4c93", "#8a6100", "#2f6b3a", "#a3336b", "#34568b",
  "#5b6467", "#7b4b2a", "#1769c2", "#666b00", "#8e24aa"];

const SWING = Math.PI / 6;

async function load() {
  const res = await fetch("words.json", { cache: "no-cache" });
  if (!res.ok) throw new Error(`words.json could not be loaded (${res.status}).`);
  const { words } = await res.json();
  if (!Array.isArray(words) || !words.length) throw new Error("words.json has no words yet.");
  return words;
}

// Words joined by "near" links share a colour.
function groups(n, near) {
  const g = Array.from({ length: n }, (_, i) => i);
  const root = (i) => (g[i] === i ? i : (g[i] = root(g[i])));
  for (const { a, b } of near) g[root(a)] = root(b);
  const ids = new Map();
  return g.map((_, i) => {
    const r = root(i);
    if (!ids.has(r)) ids.set(r, ids.size);
    return ids.get(r);
  });
}

function start(words) {
  const rel = relate(words);
  const pos = layout(words, rel).map((p) => new THREE.Vector3(...p));
  const group = groups(words.length, rel.near);
  const top = Math.max(...pos.map((p) => p.y)) + 3;
  // Half the size of the map, with room for the labels.
  const size = {
    x: Math.max(...Object.values(TONES)) + 6, y: top + 1.5,
    z: Math.max(...pos.map((p) => Math.abs(p.z))) };
  const SLOPE = Math.tan(THREE.MathUtils.degToRad(22.5));
  const stage = $("stage");
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 1000);
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  stage.append(renderer.domElement);
  const labels = new CSS2DRenderer({ element: $("labels") });

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.enablePan = false;
  controls.autoRotate = !still;
  controls.autoRotateSpeed = 0.5;
  // Never turn far enough to swap left and right.
  controls.minAzimuthAngle = -SWING;
  controls.maxAzimuthAngle = SWING;
  controls.addEventListener("start", () => { controls.autoRotate = false; });

  // Inside another page, the wheel scrolls that page until the map is clicked.
  if (window.self !== window.top) {
    controls.enableZoom = false;
    addEventListener("pointerdown", () => { controls.enableZoom = true; });
    document.documentElement.addEventListener("mouseleave", () => { controls.enableZoom = false; });
  }

  const ball = new THREE.SphereGeometry(0.16, 24, 16);
  const nodes = words.map((w, i) => {
    const tint = TINTS[group[i] % TINTS.length];
    const mesh = new THREE.Mesh(ball, new THREE.MeshBasicMaterial({ color: tint, transparent: true }));
    mesh.position.copy(pos[i]);
    const holder = document.createElement("div");
    const button = document.createElement("button");
    button.className = "word";
    button.textContent = w.word;
    button.style.setProperty("--tint", tint);
    button.setAttribute("aria-pressed", "false");
    button.addEventListener("click", () => select(i));
    holder.append(button);
    mesh.add(new CSS2DObject(holder));
    scene.add(mesh);
    return { mesh, button };
  });

  for (const [tone, x] of Object.entries(TONES)) {
    const heading = document.createElement("div");
    heading.className = "tone";
    heading.textContent = tone[0].toUpperCase() + tone.slice(1);
    const label = new CSS2DObject(heading);
    label.position.set(x, top, 0);
    scene.add(label);
  }

  const line = (link, material) => {
    const l = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([pos[link.a], pos[link.b]]), material);
    l.computeLineDistances();
    scene.add(l);
    return { ...link, line: l };
  };
  rel.near.forEach((k) => line(k, new THREE.LineBasicMaterial({ color: "#7d8b8a" })));
  const opposites = rel.opposite.map((k) => line(k,
    new THREE.LineDashedMaterial({ color: "#9aa5a3", dashSize: 0.3, gapSize: 0.25 })));

  const linked = (links, i) => links
    .filter((k) => k.a === i || k.b === i)
    .sort((x, y) => (y.score ?? 0) - (x.score ?? 0))
    .map((k) => (k.a === i ? k.b : k.a));

  let selected = null;
  function fill(id, title, items) {
    const box = $(id);
    box.replaceChildren(title);
    box.hidden = !items.length;
    for (const j of items) {
      const b = document.createElement("button");
      b.textContent = words[j].word;
      b.addEventListener("click", () => { select(j); $("close").focus(); });
      box.append(b);
    }
  }
  function select(i) {
    selected = i;
    controls.autoRotate = false;
    nodes.forEach((n, j) => n.button.setAttribute("aria-pressed", String(j === i)));
    opposites.forEach((k) => { k.line.visible = k.a === i || k.b === i; });
    $("card").hidden = i === null;
    if (i === null) return frame();
    $("title").textContent = words[i].word;
    for (const f of ["part", "meaning", "example"]) {
      $(f).textContent = words[i][f] ?? "";
      $(f).hidden = !words[i][f];
    }
    $("part").textContent = [words[i].part, toneOf(words[i])].filter(Boolean).join(" \u00b7 ");
    $("part").hidden = false;
    fill("near", "Close to", linked(rel.near, i));
    fill("opposite", "Opposite of", linked(rel.opposite, i));
    frame();
  }
  opposites.forEach((k) => { k.line.visible = false; });
  const close = () => {
    const i = selected;
    select(null);
    if (i !== null) nodes[i].button.focus();
  };
  $("close").addEventListener("click", close);
  addEventListener("keydown", (e) => { if (e.key === "Escape" && selected !== null) close(); });
  $("count").textContent = `${words.length} ${words.length === 1 ? "word" : "words"}`;

  // The map is fitted to whatever space the card leaves free, and eases there.
  let view = null, goal = null;
  function frame() {
    const w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h) return;
    const card = $("card");
    const beside = w > 760;
    const usedW = !card.hidden && beside ? card.offsetWidth + 20 : 0;
    const usedH = !card.hidden && !beside ? Math.min(card.offsetHeight + 20, h * 0.6) : 0;
    const fit = size.z + Math.max(
      size.x / ((SLOPE * (w - usedW)) / h), size.y / ((SLOPE * (h - usedH)) / h));
    goal = { x: -usedW / 2, y: usedH / 2, fit };
    if (!view) {
      view = { ...goal };
      camera.position.set(0, 0.15, 1).setLength(view.fit);
    }
  }
  function ease() {
    if (!view) return;
    const before = view.fit;
    for (const k of ["x", "y", "fit"]) {
      view[k] = still || Math.abs(goal[k] - view[k]) < 0.01
        ? goal[k] : view[k] + (goal[k] - view[k]) * 0.12;
    }
    controls.minDistance = view.fit * 0.2;
    controls.maxDistance = view.fit * 2;
    camera.position.multiplyScalar(view.fit / before);
    const w = stage.clientWidth, h = stage.clientHeight;
    if (w && h) camera.setViewOffset(w, h, view.x, view.y, w, h);
  }
  function resize() {
    const w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h) return;
    camera.aspect = w / h;
    renderer.setSize(w, h);
    labels.setSize(w, h);
    frame();
  }
  new ResizeObserver(resize).observe(stage);
  resize();

  renderer.setAnimationLoop(() => {
    ease();
    // Sway gently instead of spinning right round.
    const turn = controls.getAzimuthalAngle();
    if (Math.abs(turn) > SWING / 2) {
      controls.autoRotateSpeed = Math.sign(turn) * Math.abs(controls.autoRotateSpeed);
    }
    controls.update();
    const dist = camera.position.length();
    // Text shrinks with the map on small screens and grows as you zoom in.
    const unit = stage.clientHeight / 2 / SLOPE / dist;
    const base = THREE.MathUtils.clamp(unit * 0.9, 11, 22);
    for (const { mesh, button } of nodes) {
      // Nearer words are larger and stronger, which makes the depth readable.
      const depth = camera.position.distanceTo(mesh.position) / dist;
      button.style.fontSize = `${THREE.MathUtils.clamp(base / depth, 10, 40)}px`;
      const strength = THREE.MathUtils.clamp(1.75 - depth * 0.75, 0.6, 1);
      button.style.opacity = strength;
      mesh.material.opacity = strength;
    }
    renderer.render(scene, camera);
    labels.render(scene, camera);
  });
}

load().then(start).catch((e) => {
  console.error(e);
  $("error").textContent = `The word map could not start. ${e.message}`;
  $("error").hidden = false;
});
