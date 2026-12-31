// ─────────────────────────────────────────────────────────────────────────────
// The app shell. It owns the renderer, camera, controls and the render loop,
// and hands each chapter a `ctx` object to build its scene with.
// Chapters live in ./chapters/*.js and are plain functions: setup(ctx) → hooks.
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GUI } from 'three/addons/libs/lil-gui.module.min.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { chapters } from './chapters/index.js';

// ── Renderer / camera / controls (shared by every chapter) ───────────────────
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 500);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;

// A pre-baked "room" environment so metals and glass have something to reflect.
const pmrem = new THREE.PMREMGenerator(renderer);
const envMap = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

const timer = new THREE.Timer();
timer.connect(document); // no huge delta after the tab was hidden
let gui = null;
let current = null;        // hooks returned by the active chapter
let listeners = [];        // event listeners registered through ctx.listen
let chapterIndex = -1;

function makeContext() {
  return {
    THREE, scene, camera, renderer, controls, canvas, envMap, gui,
    addons: { OrbitControls, EffectComposer, RenderPass, UnrealBloomPass, OutputPass },
    get size() { return { width: canvas.clientWidth, height: canvas.clientHeight }; },
    // Register a DOM listener that is removed automatically when the chapter unloads.
    listen(target, type, fn, opts) {
      target.addEventListener(type, fn, opts);
      listeners.push(() => target.removeEventListener(type, fn, opts));
    },
  };
}

// ── Teardown: free GPU memory and reset shared state between chapters ────────
function disposeScene() {
  current?.dispose?.();
  current = null;
  listeners.forEach((off) => off());
  listeners = [];
  scene.traverse((obj) => {
    obj.geometry?.dispose?.();
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const m of mats) {
      if (!m) continue;
      for (const v of Object.values(m)) if (v?.isTexture) v.dispose();
      m.dispose?.();
    }
  });
  scene.clear();
  scene.background = null;
  scene.environment = null;
  scene.environmentIntensity = 1;
  scene.fog = null;
  camera.position.set(0, 2.5, 7);
  camera.near = 0.1; camera.far = 500; camera.fov = 55;
  camera.updateProjectionMatrix();
  controls.reset();
  controls.target.set(0, 0, 0);
  controls.autoRotate = false;
  renderer.setClearColor(0x000000, 1);
  gui?.destroy();
  gui = new GUI({ container: document.getElementById('guiHost'), title: 'Tweak me' });
  if (matchMedia('(max-width: 1100px)').matches) gui.close(); // don't cover a small viewport
}

// ── Running a chapter (from its file, or from the user's edited source) ──────
const statusEl = document.getElementById('status');
function showError(err) {
  console.error(err);
  statusEl.textContent = '⚠ ' + (err?.stack || err);
  statusEl.classList.remove('hidden');
}

function runSource(src) {
  disposeScene();
  statusEl.classList.add('hidden');
  const ctx = makeContext();
  try {
    // Wrap the function text in parentheses so it becomes an expression we can call.
    const fn = new Function('ctx', `"use strict";\nreturn (${src})(ctx);`);
    current = fn(ctx) || {};
    onResize();
  } catch (err) {
    showError(err);
  }
}

// ── Editor (textarea + a highlighted <pre> underneath it) ────────────────────
const sourceEl = document.getElementById('source');
const highlightEl = document.getElementById('highlight');
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
// One regex, one pass: each alternative is a token class, so inserted HTML is never re-scanned.
const TOKEN = new RegExp([
  /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)/.source,                                  // 1 comment
  /(`(?:\\.|[^`\\])*`|'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*")/.source,        // 2 string
  /\bTHREE\.([A-Za-z_$][\w$]*)/.source,                                    // 3 THREE.Thing
  /\b(const|let|var|function|return|if|else|for|of|in|while|new|class|extends|this|true|false|null|undefined|import|export|from|async|await|typeof|instanceof|break|continue|switch|case|default|uniform|varying|attribute|void|float|vec2|vec3|vec4|mat4)\b/.source, // 4 keyword
  /\b(\d+\.?\d*(?:e[-+]?\d+)?)\b/.source,                                  // 5 number
  /\b([A-Za-z_$][\w$]*)(?=\s*\()/.source,                                  // 6 function call
].join('|'), 'g');
function highlight(code) {
  return esc(code).replace(TOKEN, (m, cm, str, three, kw, num, fn) => {
    if (cm) return `<span class="tok-cm">${m}</span>`;
    if (str) return `<span class="tok-str">${m}</span>`;
    if (three) return `THREE.<span class="tok-three">${three}</span>`;
    if (kw) return `<span class="tok-kw">${m}</span>`;
    if (num) return `<span class="tok-num">${m}</span>`;
    if (fn) return `<span class="tok-fn">${m}</span>`;
    return m;
  });
}
function syncEditor() {
  highlightEl.innerHTML = highlight(sourceEl.value) + '\n';
  highlightEl.scrollTop = sourceEl.scrollTop;
  highlightEl.scrollLeft = sourceEl.scrollLeft;
}
sourceEl.addEventListener('input', syncEditor);
sourceEl.addEventListener('scroll', syncEditor);
sourceEl.addEventListener('keydown', (e) => {
  if (e.key === 'Tab') {
    e.preventDefault();
    const { selectionStart: s, selectionEnd: en, value } = sourceEl;
    sourceEl.value = value.slice(0, s) + '  ' + value.slice(en);
    sourceEl.selectionStart = sourceEl.selectionEnd = s + 2;
    syncEditor();
  }
});
document.getElementById('runBtn').onclick = () => runSource(sourceEl.value);
document.getElementById('resetBtn').onclick = () => loadChapter(chapterIndex);
window.addEventListener('keydown', (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') { e.preventDefault(); runSource(sourceEl.value); }
  if (e.target === sourceEl || e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return; // editor or panel
  if (e.key === 'ArrowRight') loadChapter(chapterIndex + 1);
  if (e.key === 'ArrowLeft') loadChapter(chapterIndex - 1);
});

// ── Chapter navigation ───────────────────────────────────────────────────────
const listEl = document.getElementById('chapterList');
chapters.forEach((ch, i) => {
  const li = document.createElement('li');
  li.innerHTML = `<span class="n">${String(i).padStart(2, '0')}</span><span>${ch.meta.title}</span>`;
  li.onclick = () => loadChapter(i);
  listEl.appendChild(li);
});
const titleEl = document.getElementById('chapterTitle');
function showChapters(on) {
  document.body.classList.toggle('show-chapters', on);
  titleEl.setAttribute('aria-expanded', String(on));
}
titleEl.onclick = () => showChapters(!document.body.classList.contains('show-chapters'));
canvas.addEventListener('pointerdown', () => showChapters(false));
document.getElementById('prevBtn').onclick = () => loadChapter(chapterIndex - 1);
document.getElementById('nextBtn').onclick = () => loadChapter(chapterIndex + 1);
document.querySelectorAll('.tab').forEach((tab) => {
  tab.onclick = () => {
    document.querySelectorAll('.tab, .tabpane').forEach((el) => el.classList.remove('active'));
    tab.classList.add('active');
    document.getElementById(tab.dataset.tab).classList.add('active');
    syncEditor();
  };
});

function loadChapter(i) {
  if (i < 0 || i >= chapters.length) return;
  chapterIndex = i;
  showChapters(false);
  const ch = chapters[i];
  location.hash = String(i);
  [...listEl.children].forEach((li, j) => li.classList.toggle('active', j === i));
  document.getElementById('chapterTitle').textContent = ch.meta.title;
  document.getElementById('learn').innerHTML = `<h1>${ch.meta.title}</h1>${ch.meta.blurb}`;
  document.getElementById('learn').scrollTop = 0;
  sourceEl.value = ch.setup.toString();
  syncEditor();
  runSource(sourceEl.value);
}

// ── Resize + render loop ─────────────────────────────────────────────────────
function onResize() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (canvas.width !== w * renderer.getPixelRatio() || canvas.height !== h * renderer.getPixelRatio()) {
    renderer.setSize(w, h, false);
  }
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  current?.resize?.(w, h);
}
window.addEventListener('resize', onResize);

let frames = 0, fpsTimer = 0;
const fpsEl = document.getElementById('fps');
function tick() {
  requestAnimationFrame(tick);
  timer.update();
  const dt = Math.min(timer.getDelta(), 0.1);
  const t = timer.getElapsed();
  controls.update();
  try {
    current?.update?.(t, dt);
    if (current?.render) current.render(t, dt);
    else renderer.render(scene, camera);
  } catch (err) {
    showError(err);
    current = {};
  }
  frames++; fpsTimer += dt;
  if (fpsTimer >= 0.5) { fpsEl.textContent = Math.round(frames / fpsTimer) + ' fps'; frames = 0; fpsTimer = 0; }
}

onResize();
loadChapter(Math.min(parseInt(location.hash.slice(1)) || 0, chapters.length - 1));
tick();
