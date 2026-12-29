import { createDriver } from '../play/webgl.js?v=3';
import { Sound } from '../play/sound.js?mix=2';
import { load } from '../play/runtime.js';

const PLAY_ROOT = new URL('../play/', import.meta.url);
const resUrl = (name) => new URL('res/' + name, PLAY_ROOT).href;
const clip = (n, a, b) => Math.max(a, Math.min(n, b));

export const COURSES = {
  ocean_reef: ['🌊 Ocean Reef', 'ocean'],
  glacier_slide: ['❄️ Glacier Slide', 'glacier'],
  carnival_pier: ['🎡 Helter-Skelter Pier', 'carnival'],
  sunlit_maple: ['🍁 Sunlit Maple', 'maple'],
  honeycomb_hive: ['🍯 Honeycomb Hive', 'hive'],
  waterfall_canyon: ['💧 Waterfall Canyon', 'waterfall'],
  volcano_gauntlet: ['🌋 Volcano Gauntlet', 'volcano'],
  christmas_workshop: ['🎄 North Pole Run', 'christmas'],
  forest_canopy: ['🌲 Forest Canopy', 'forest'],
};

const CAMERA_MODES = [
  ['DIRECTOR_AUTO', '🎥 Director TV'],
  ['FIRST_PLACE', '🎥 1st Place'],
  ['HIGH_OVERVIEW', '🎥 High View'],
];

const PLINTH_FILES = [
  'podium_plinth_gold_1st.webp',
  'podium_plinth_silver_2nd.webp',
  'podium_plinth_bronze_3rd.webp',
];
const TROPHY_FILES = [
  'ic_podium_trophy_1st_3d.webp',
  'ic_podium_trophy_2nd_3d.webp',
  'ic_podium_trophy_3rd_3d.webp',
];

const id = (k) => document.getElementById(k);
const sound = new Sound();
const art = new Map();
const imgCache = new Map();

let engine = null;
let atlasPromise = null;
let wasmPromise = null;
let gl = null;
let driver = null;
let attached = false;
let detailed = false;
let keepLight = false;
let renderScale = 1;
let rafId = 0;
let clockMs = 0;
let accum = 0;
let lastHudMs = 0;
let lastDigit = -1;
let drawCount = 0;
let drawTime = 0;
let camIdx = 0;
let runToken = 0;
let activeRace = null;
let seatById = new Map();
let choiceEntries = []; // [{ choiceIndex, label, seatId, species, texture, node }]
let finishHoldTimer = 0;
let finishedTriggered = false;
let capturedFrames = []; // Offscreen canvas snapshots for 9:16 3D clip export
let lastSnapMs = 0;
let clipExporting = false;

const FIXED_DT = 1 / 60;
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

function loadImageCached(url) {
  if (imgCache.has(url)) return imgCache.get(url);
  const p = new Promise((resolve) => {
    const im = new Image();
    im.crossOrigin = 'anonymous';
    im.onload = () => resolve(im);
    im.onerror = () => resolve(null);
    im.src = url;
  });
  imgCache.set(url, p);
  return p;
}

function seededRng(seed) {
  let s = (seed >>> 0) || 123456789;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function syncAudioUi() {
  const btn = id('settleAudioBtn');
  if (!btn) return;
  btn.textContent = sound.enabled ? '🔊' : '🔇';
  btn.setAttribute('aria-pressed', String(sound.enabled));
  btn.setAttribute('aria-label', sound.enabled ? 'Mute sound' : 'Enable sound');
}

function syncCameraUi() {
  const btn = id('settleCamBtn');
  if (!btn) return;
  btn.textContent = CAMERA_MODES[camIdx][1];
}

function resizeCanvas() {
  const canvas = id('track');
  const box = id('stageWrap');
  if (!canvas || !box || !gl) return;
  const cw = Math.max(240, box.clientWidth || 440);
  const ch = Math.max(320, box.clientHeight || 560);
  const scale = Math.min(devicePixelRatio || 1, 2, 860 / cw, 1500 / ch) * renderScale;
  const w = Math.max(2, Math.round(cw * scale));
  const h = Math.max(2, Math.round(ch * scale));
  if (canvas.width === w && canvas.height === h) return;
  canvas.width = w;
  canvas.height = h;
  if (attached && engine) engine.resize(w, h);
}

function detachEngine() {
  cancelAnimationFrame(rafId);
  rafId = 0;
  if (attached && engine) {
    try { engine.detach(); } catch (_) {}
  }
  attached = false;
  if (driver) {
    try { driver.close(); } catch (_) {}
  }
  driver = null;
  sound.stop();
}

function openScene(rich, focusId, w, h) {
  detailed = rich;
  driver = createDriver(gl, art);
  globalThis.derbyGL = driver;
  engine.sceneDetail?.(rich);
  engine.attach(focusId, w, h);
  attached = true;
  engine.reduce(reduceMotion.matches);
  engine.mode(CAMERA_MODES[camIdx][0]);
  engine.draw(0.0083);
}

function prepareScene(focusId) {
  const canvas = id('track');
  if (!keepLight && engine.sceneDetail && gl.getExtension('EXT_color_buffer_float')) {
    try {
      openScene(true, focusId, canvas.width, canvas.height);
      if (gl.getError() === gl.NO_ERROR) return;
    } catch (e) {
      if (gl.isContextLost()) throw e;
    }
    keepLight = true;
    try { engine.detach(); } catch (_) {}
    attached = false;
    driver?.close();
    driver = null;
    if (gl.isContextLost()) throw new Error('WebGL context lost');
  }
  openScene(false, focusId, canvas.width, canvas.height);
}

async function decodeTextures(files) {
  await Promise.all(files.map(async ({ id: texId, src }) => {
    if (art.has(texId)) return;
    const im = new Image();
    im.src = resUrl(src);
    await im.decode();
    art.set(texId, im);
  }));
}

async function ensureEngineLoaded(biome, seed, myToken) {
  const canvas = id('track');
  if (!canvas) throw new Error('Missing #track canvas');
  gl ??= canvas.getContext('webgl2', {
    alpha: false,
    antialias: false,
    depth: true,
    preserveDrawingBuffer: true,
    powerPreference: 'high-performance',
  });
  if (!gl || gl.isContextLost()) throw new Error('WebGL 2 unavailable');
  resizeCanvas();

  wasmPromise ??= load(new URL('derby.wasm?mix=3', PLAY_ROOT).href).then((v) => v.exports);
  atlasPromise ??= fetch(new URL('art.json?field=1', PLAY_ROOT)).then((r) => {
    if (!r.ok) throw new Error('Missing race art atlas');
    return r.json();
  });

  const [app, atlasData] = await Promise.all([wasmPromise, atlasPromise]);
  if (myToken !== runToken) return null;
  engine = app;

  const sceneryFiles = Object.entries(atlasData)
    .filter(([name]) => !name.startsWith('critter_'))
    .map(([, entry]) => entry);

  const safeBiome = Object.hasOwn(COURSES, biome) ? biome : 'ocean_reef';
  const rawSeed = (seed | 0) || 42;
  const seats = JSON.parse(engine.startField(safeBiome, rawSeed, true, rawSeed));
  seatById.clear();
  const chosenTextures = new Set();
  for (const s of seats) {
    seatById.set(s.id, s);
    if (atlasData[s.texture]) chosenTextures.add(s.texture);
  }
  const racerFiles = Array.from(chosenTextures, (name) => atlasData[name]);
  await Promise.all([decodeTextures(sceneryFiles), decodeTextures(racerFiles)]);
  if (myToken !== runToken) return null;
  return seats;
}

function renderEntrantStrip() {
  const strip = id('entrantStrip');
  if (!strip) return;
  strip.replaceChildren();
  for (const entry of choiceEntries) {
    const chip = document.createElement('span');
    chip.className = 'entrant-chip';
    const im = document.createElement('img');
    im.src = resUrl(entry.texture + '.webp');
    im.alt = '';
    const txt = document.createElement('span');
    txt.textContent = entry.label;
    txt.dir = 'auto';
    chip.append(im, txt);
    strip.append(chip);
  }
}

function rebuildNameplates() {
  const layer = id('settleTags');
  if (!layer) return;
  layer.replaceChildren();
  for (const entry of choiceEntries) {
    const tag = document.createElement('span');
    tag.className = 'choice-tag';
    const im = document.createElement('img');
    im.src = resUrl(entry.texture + '.webp');
    im.alt = '';
    const b = document.createElement('b');
    b.textContent = entry.label;
    b.dir = 'auto';
    tag.append(im, b);
    tag.hidden = true;
    layer.append(tag);
    entry.node = tag;
  }
}

function projectNameplates(hud, sortedChoices) {
  const box = id('stageWrap');
  if (!box || !engine) return;
  const w = box.clientWidth;
  const h = box.clientHeight;
  if (!w || !h) return;

  const leadId = sortedChoices[0]?.entry.seatId;
  const candidates = [];
  for (const entry of choiceEntries) {
    if (!engine.project(entry.seatId)) {
      entry.node.hidden = true;
      continue;
    }
    const sx = engine.x();
    const sy = engine.y();
    const px = sx * w;
    const py = sy * h - 18;
    const isLead = entry.seatId === leadId;
    const width = Math.min(156, Math.max(66, entry.label.length * 7.8 + 36));
    if (sx < 0.02 || sx > 0.98 || sy < 0.08 || sy > 0.95) {
      entry.node.hidden = true;
      continue;
    }
    candidates.push({
      entry,
      px: clip(px, width * 0.5 + 4, w - width * 0.5 - 4),
      py: clip(py, 58, h - 22),
      width,
      isLead,
      depth: isLead ? -1e5 : engine.depth(),
    });
  }
  candidates.sort((a, b) => a.depth - b.depth);
  const placed = [];
  const shown = new Set();
  for (const c of candidates) {
    let y = c.py;
    const collides = () => placed.some(
      (p) => Math.abs(c.px - p.x) < (c.width + p.w) * 0.48 && Math.abs(y - p.y) < 24,
    );
    if (collides()) {
      y -= 24;
      if (collides()) continue;
    }
    if (y < 54 || (y < h * 0.38 && c.px < 146)) continue;
    placed.push({ x: c.px, y, w: c.width });
    shown.add(c.entry.seatId);
    c.entry.node.classList.toggle('lead', c.isLead);
    c.entry.node.style.left = c.px.toFixed(1) + 'px';
    c.entry.node.style.top = y.toFixed(1) + 'px';
    c.entry.node.hidden = false;
  }
  for (const entry of choiceEntries) {
    if (!shown.has(entry.seatId)) entry.node.hidden = true;
  }
}

function getChoiceStandings(hud) {
  const byRunnerId = new Map();
  const list = hud.results && hud.results.length ? hud.results : hud.runners;
  for (const r of list) byRunnerId.set(r.id, r);
  const rows = choiceEntries.map((entry) => {
    const r = byRunnerId.get(entry.seatId) || { rank: 99, progress: 0, finishTime: null };
    return { entry, runner: r };
  });
  rows.sort((a, b) => {
    const fa = a.runner.finishTime;
    const fb = b.runner.finishTime;
    if (fa != null && fb != null) return fa - fb;
    if (fa != null) return -1;
    if (fb != null) return 1;
    return a.runner.rank - b.runner.rank;
  });
  return rows;
}

function updateHud(hud, sorted) {
  const phaseEl = id('settlePhase');
  const timerEl = id('settleTimer');
  if (phaseEl) {
    phaseEl.textContent = hud.canPickLane
      ? '🏆 GET READY'
      : finishedTriggered
        ? '🏆 FINISHED'
        : '🏆 RACING';
  }
  if (timerEl) {
    timerEl.textContent = hud.canPickLane ? '' : (hud.elapsed || 0).toFixed(1) + 's';
  }

  // Countdown badge
  const gateEl = id('settleCountdown');
  if (gateEl) {
    if (hud.canPickLane && hud.countdownDigit > 0) {
      gateEl.hidden = false;
      gateEl.textContent = String(hud.countdownDigit);
    } else {
      gateEl.hidden = true;
    }
  }
  if (hud.countdownDigit !== lastDigit) {
    if (lastDigit !== -1) {
      if (!hud.countdownDigit) sound.play('countdown_go', 1);
      else sound.play('countdown_tick', 0.9);
    }
    lastDigit = hud.countdownDigit;
  }

  // Top-3 standings card
  const rankEl = id('settleRank');
  if (rankEl) {
    const top3 = sorted.slice(0, 3);
    rankEl.replaceChildren(...top3.map((row, idx) => {
      const div = document.createElement('div');
      div.className = 's-rank-row' + (idx === 0 ? ' lead' : '');
      const n = document.createElement('i');
      n.textContent = String(idx + 1);
      const im = document.createElement('img');
      im.src = resUrl(row.entry.texture + '.webp');
      im.alt = '';
      const sp = document.createElement('span');
      sp.textContent = row.entry.label;
      sp.dir = 'auto';
      div.append(n, im, sp);
      return div;
    }));
  }

  // Right-side progress rail
  const miniDot = id('settleMiniLead');
  if (miniDot && sorted[0]) {
    const p = clip(sorted[0].runner.progress || 0, 0, 1);
    miniDot.style.top = (8 + p * 80).toFixed(1) + '%';
    const src = resUrl(sorted[0].entry.texture + '.webp');
    if (miniDot.dataset.src !== src) {
      miniDot.dataset.src = src;
      miniDot.src = src;
    }
  }
}

function capture3dSnapshot() {
  const srcCanvas = id('track');
  if (!srcCanvas || !srcCanvas.width || !srcCanvas.height) return;
  const snap = document.createElement('canvas');
  snap.width = 360;
  snap.height = 480;
  const sctx = snap.getContext('2d');
  // Center-crop srcCanvas into 3:4 portrait snapshot
  const sr = srcCanvas.width / srcCanvas.height;
  const dr = snap.width / snap.height;
  let sx = 0, sy = 0, sw = srcCanvas.width, sh = srcCanvas.height;
  if (sr > dr) {
    sw = srcCanvas.height * dr;
    sx = (srcCanvas.width - sw) * 0.5;
  } else {
    sh = srcCanvas.width / dr;
    sy = (srcCanvas.height - sh) * 0.5;
  }
  sctx.drawImage(srcCanvas, sx, sy, sw, sh, 0, 0, snap.width, snap.height);
  capturedFrames.push(snap);
  if (capturedFrames.length > 52) capturedFrames.shift();
}

function showSculptedPodium(sorted) {
  const podium = id('settlePodium');
  const winnersEl = id('settleWinners');
  const titleEl = id('settlePodiumWinner');
  if (!podium || !winnersEl) return;

  const champ = sorted[0];
  const order = sorted.length >= 3 ? [1, 0, 2] : sorted.length === 2 ? [1, 0] : [0];
  winnersEl.replaceChildren();
  for (const idx of order) {
    const row = sorted[idx];
    if (!row) continue;
    const col = document.createElement('div');
    col.className = 'sp-col' + (idx === 0 ? ' champ' : idx === 2 ? ' third' : '');

    const namePill = document.createElement('span');
    namePill.className = 'sp-name';
    namePill.textContent = (idx === 0 ? '👑 ' : '') + row.entry.label;
    namePill.dir = 'auto';

    const marble = document.createElement('img');
    marble.className = 'sp-marble';
    marble.src = resUrl(row.entry.texture + '.webp');
    marble.alt = row.entry.label;

    const plinthWrap = document.createElement('div');
    plinthWrap.className = 'sp-plinth-wrap';

    const plinthArt = document.createElement('img');
    plinthArt.className = 'sp-plinth-art';
    plinthArt.src = resUrl(PLINTH_FILES[idx]);
    plinthArt.alt = '';

    const plaque = document.createElement('div');
    plaque.className = 'sp-plaque';
    const trophy = document.createElement('img');
    trophy.src = resUrl(TROPHY_FILES[idx]);
    trophy.alt = '';
    const rk = document.createElement('em');
    rk.textContent = '#' + (idx + 1);
    const tm = document.createElement('small');
    tm.textContent = row.runner.finishTime ? row.runner.finishTime.toFixed(2) + 's' : '';
    plaque.append(trophy, rk, tm);

    plinthWrap.append(plinthArt, plaque);
    col.append(namePill, marble, plinthWrap);
    winnersEl.append(col);
  }
  if (titleEl && champ) {
    titleEl.textContent = '🏆 ' + champ.entry.label;
  }
  podium.hidden = false;
  sound.stop();
  sound.play('podium_fanfare', 1);

  if (typeof window.__onSettle3DFinish === 'function') {
    window.__onSettle3DFinish({
      winnerLabel: champ.entry.label,
      winnerIndex: champ.entry.choiceIndex,
      winnerSpecies: champ.entry.species,
      winnerTexture: champ.entry.texture,
      standings: sorted.map((s) => ({
        label: s.entry.label,
        choiceIndex: s.entry.choiceIndex,
        species: s.entry.species,
        texture: s.entry.texture,
        finishTime: s.runner.finishTime,
      })),
    });
  }
}

function frameLoop(now, myToken) {
  if (myToken !== runToken || !attached || !engine) return;
  try {
    const dt = clockMs ? clip((now - clockMs) / 1000, 0, 0.25) : FIXED_DT;
    clockMs = now;
    drawCount++;
    drawTime += dt;
    if (drawTime >= 1.5) {
      if (detailed && drawCount / drawTime < 34) {
        engine.sceneDetail?.(false);
        detailed = false;
        keepLight = true;
      }
      if (drawCount / drawTime < 22 && renderScale > 0.66) {
        renderScale = Math.max(0.66, renderScale * 0.84);
        resizeCanvas();
      }
      drawCount = drawTime = 0;
    }

    let hud = JSON.parse(engine.hud());
    // Speed through the start gate countdown slightly so Settle It! drops fast (~1.5s)
    const speedMult = hud.canPickLane ? 2.0 : 1.0;
    accum += dt * speedMult;
    let stepped = false;
    while (accum + 1e-10 >= FIXED_DT) {
      engine.advance(FIXED_DT, 0);
      accum -= FIXED_DT;
      stepped = true;
      sound.frame(engine);
      if (engine.finished()) break;
    }

    engine.draw(clip(dt, 0.001, 0.05));
    if (stepped || now - lastHudMs >= 90 || engine.finished()) {
      hud = JSON.parse(engine.hud());
      lastHudMs = now;
      const sorted = getChoiceStandings(hud);
      updateHud(hud, sorted);
      projectNameplates(hud, sorted);

      // Capture periodic 3D WebGL snapshots during active racing for 9:16 video clip export
      if (!hud.canPickLane && !finishedTriggered && now - lastSnapMs >= 75) {
        lastSnapMs = now;
        capture3dSnapshot();
      }

      const leaderFinished = sorted[0]?.runner.finishTime != null;
      const podiumCount = Math.min(3, sorted.length);
      const podiumReady = sorted.slice(0, podiumCount).every((r) => r.runner.finishTime != null);
      if (leaderFinished && !finishedTriggered) {
        finishHoldTimer += dt;
      }
      if (!finishedTriggered && (engine.finished() || (podiumReady && finishHoldTimer >= 0.45) || finishHoldTimer >= 2.2)) {
        finishedTriggered = true;
        updateHud(hud, sorted);
        showSculptedPodium(sorted);
        return;
      }
    }

    rafId = requestAnimationFrame((t) => frameLoop(t, myToken));
  } catch (err) {
    console.warn('Settle3D frame error', err);
    showEngineError(err?.message || '3D race error');
  }
}

function showEngineError(msg) {
  detachEngine();
  const loading = id('settleLoading');
  if (loading) loading.hidden = true;
  const banner = id('winnerBanner');
  if (banner) {
    banner.textContent = '3D WebGL 2 is required to race here (' + msg + ').';
  }
}

async function startRace3D(race) {
  const myToken = ++runToken;
  activeRace = race;
  detachEngine();
  finishedTriggered = false;
  finishHoldTimer = 0;
  capturedFrames = [];
  lastSnapMs = 0;
  lastDigit = -1;
  accum = 0;
  clockMs = 0;
  drawCount = 0;
  drawTime = 0;

  const podium = id('settlePodium');
  if (podium) podium.hidden = true;
  const stageWrap = id('stageWrap');
  if (stageWrap) stageWrap.hidden = false;
  const loading = id('settleLoading');
  if (loading) {
    loading.hidden = false;
    const lbl = id('settleLoadLabel');
    if (lbl) lbl.textContent = (COURSES[race.biome]?.[0] || '🌊 Ocean Reef') + ' • Loading 3D course…';
  }
  const coursePill = id('settleBiomePill');
  if (coursePill) coursePill.textContent = COURSES[race.biome]?.[0] || '🌊 Ocean Reef';

  sound.open(race.biome || 'ocean_reef');
  sound.play('ui_tap');

  try {
    const seats = await ensureEngineLoaded(race.biome, race.seed, myToken);
    if (!seats || myToken !== runToken) return;

    // Deterministically assign each user choice to a unique seat/critter marble
    const rng = seededRng(race.seed ^ 0x9e3779b9);
    const pool = seats.slice();
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    choiceEntries = race.items.map((label, idx) => {
      const seat = pool[idx % pool.length];
      return {
        choiceIndex: idx,
        label,
        seatId: seat.id,
        species: seat.species,
        texture: seat.texture,
        node: null,
      };
    });

    renderEntrantStrip();
    rebuildNameplates();
    prepareScene(choiceEntries[0].seatId);
    if (loading) loading.hidden = true;
    sound.resume();
    rafId = requestAnimationFrame((t) => frameLoop(t, myToken));
  } catch (err) {
    if (myToken !== runToken) return;
    console.warn('Settle3D start error', err);
    showEngineError(err?.message || 'Unable to start 3D race');
  }
}

function abandonRace3D() {
  runToken++;
  detachEngine();
  finishedTriggered = false;
  capturedFrames = [];
  const podium = id('settlePodium');
  if (podium) podium.hidden = true;
  const loading = id('settleLoading');
  if (loading) loading.hidden = true;
  const tags = id('settleTags');
  if (tags) tags.replaceChildren();
}

function drawRoundedBox(ectx, x, y, w, h, r) {
  ectx.beginPath();
  if (typeof ectx.roundRect === 'function') {
    ectx.roundRect(x, y, w, h, r);
  } else {
    ectx.moveTo(x + r, y);
    ectx.lineTo(x + w - r, y);
    ectx.lineTo(x + w, y + r);
    ectx.lineTo(x + w, y + h - r);
    ectx.lineTo(x + w - r, y + h);
    ectx.lineTo(x + r, y + h);
    ectx.lineTo(x, y + h - r);
    ectx.lineTo(x, y + r);
    ectx.closePath();
  }
}

async function exportClip3D(finishInfo, strings) {
  if (clipExporting || !finishInfo) return;
  clipExporting = true;
  const statusEl = id('clipStatus');
  if (statusEl) statusEl.textContent = strings.clipRendering;

  const [stageBg, plinth1, plinth2, plinth3, ...critterSprites] = await Promise.all([
    loadImageCached(resUrl('bg_podium_theater_stage.jpg')),
    loadImageCached(resUrl(PLINTH_FILES[0])),
    loadImageCached(resUrl(PLINTH_FILES[1])),
    loadImageCached(resUrl(PLINTH_FILES[2])),
    ...finishInfo.standings.slice(0, 3).map((s) => loadImageCached(resUrl(s.texture + '.webp'))),
  ]);
  const plinths = [plinth1, plinth2, plinth3];

  const W = 540;
  const H = 960;
  const exportCanvas = document.createElement('canvas');
  exportCanvas.width = W;
  exportCanvas.height = H;
  const ectx = exportCanvas.getContext('2d');

  const snaps = capturedFrames.slice();
  const podiumFrames = 50;
  const totalFrames = snaps.length + podiumFrames;

  function drawFrame(idx) {
    const grad = ectx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#0E1A33');
    grad.addColorStop(0.55, '#132850');
    grad.addColorStop(1, '#1B2F57');
    ectx.fillStyle = grad;
    ectx.fillRect(0, 0, W, H);

    // Header pill
    drawRoundedBox(ectx, 34, 34, W - 68, 70, 24);
    ectx.fillStyle = '#0E1D3D';
    ectx.fill();
    ectx.strokeStyle = '#FFC94A';
    ectx.lineWidth = 3;
    ectx.stroke();
    ectx.fillStyle = '#FFD84D';
    ectx.font = '900 23px Nunito, system-ui, sans-serif';
    ectx.textAlign = 'center';
    ectx.fillText('CRITTER DERBY • SETTLE IT! 3D', W / 2, 77);

    if (idx < snaps.length) {
      const snap = snaps[idx];
      ectx.save();
      drawRoundedBox(ectx, 36, 128, 468, 624, 28);
      ectx.clip();
      ectx.drawImage(snap, 36, 128, 468, 624);
      ectx.restore();
      drawRoundedBox(ectx, 36, 128, 468, 624, 28);
      ectx.strokeStyle = '#FFC94A';
      ectx.lineWidth = 4;
      ectx.stroke();
    } else {
      // Sculpted 3D Champion Stage podium card
      ectx.save();
      drawRoundedBox(ectx, 36, 128, 468, 624, 28);
      ectx.clip();
      if (stageBg) ectx.drawImage(stageBg, 36, 128, 468, 624);
      const ov = ectx.createLinearGradient(0, 128, 0, 752);
      ov.addColorStop(0, 'rgba(11,26,54,0.72)');
      ov.addColorStop(0.55, 'rgba(16,36,74,0.52)');
      ov.addColorStop(1, 'rgba(9,20,40,0.88)');
      ectx.fillStyle = ov;
      ectx.fillRect(36, 128, 468, 624);

      ectx.fillStyle = '#FFD84D';
      ectx.font = '900 26px Nunito, system-ui, sans-serif';
      ectx.textAlign = 'center';
      ectx.fillText('🏆 CHAMPION STAGE', W / 2, 188);

      ectx.fillStyle = '#FFFFFF';
      ectx.font = '900 40px Nunito, system-ui, sans-serif';
      ectx.fillText(finishInfo.winnerLabel, W / 2, 246, 420);

      const slots = [
        { rank: 1, x: 118, yBase: 716, ph: 162, pw: 128, mSize: 108 },
        { rank: 0, x: 270, yBase: 716, ph: 210, pw: 156, mSize: 136 },
        { rank: 2, x: 422, yBase: 716, ph: 142, pw: 122, mSize: 102 },
      ];
      for (const s of slots) {
        const st = finishInfo.standings[s.rank];
        if (!st) continue;
        const pl = plinths[s.rank];
        const sp = critterSprites[s.rank];
        if (pl) ectx.drawImage(pl, s.x - s.pw / 2, s.yBase - s.ph, s.pw, s.ph);
        if (sp) ectx.drawImage(sp, s.x - s.mSize / 2, s.yBase - s.ph - s.mSize * 0.72, s.mSize, s.mSize);
        drawRoundedBox(ectx, s.x - 62, s.yBase - 46, 124, 34, 12);
        ectx.fillStyle = 'rgba(14,29,61,0.92)';
        ectx.fill();
        ectx.strokeStyle = s.rank === 0 ? '#FFC94A' : '#60A5FA';
        ectx.lineWidth = 2;
        ectx.stroke();
        ectx.fillStyle = s.rank === 0 ? '#FFD84D' : '#FFFFFF';
        ectx.font = '900 16px Nunito, system-ui, sans-serif';
        ectx.fillText('#' + (s.rank + 1) + ' ' + st.label, s.x, s.yBase - 23, 112);
      }
      ectx.restore();
      drawRoundedBox(ectx, 36, 128, 468, 624, 28);
      ectx.strokeStyle = '#FFC94A';
      ectx.lineWidth = 4;
      ectx.stroke();
    }

    // Footer CTA
    ectx.fillStyle = '#BAE6FD';
    ectx.font = '800 20px Nunito, system-ui, sans-serif';
    ectx.textAlign = 'center';
    ectx.fillText('Play FREE 3D Marble Races • dumhawk.com/critter-derby', W / 2, 830);
  }

  function triggerDownload(url, filename) {
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => { try { URL.revokeObjectURL(url); } catch (_) {} }, 15000);
  }

  function savePngFallback() {
    drawFrame(totalFrames - 1);
    const url = exportCanvas.toDataURL('image/png');
    triggerDownload(url, 'critter-derby-settle-it-9x16.png');
    if (statusEl) statusEl.textContent = strings.clipFallback;
    clipExporting = false;
  }

  if (typeof MediaRecorder !== 'function' || typeof exportCanvas.captureStream !== 'function') {
    savePngFallback();
    return;
  }
  const mimes = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'];
  const mimeType = mimes.find((m) => MediaRecorder.isTypeSupported?.(m)) || '';
  if (!mimeType) {
    savePngFallback();
    return;
  }

  try {
    drawFrame(0);
    const stream = exportCanvas.captureStream(30);
    const recorder = new MediaRecorder(stream, { mimeType });
    const chunks = [];
    let done = false;
    recorder.ondataavailable = (e) => { if (e.data?.size) chunks.push(e.data); };
    recorder.onerror = () => { if (!done) { done = true; savePngFallback(); } };
    recorder.onstop = () => {
      if (done) return;
      done = true;
      clipExporting = false;
      if (!chunks.length) { savePngFallback(); return; }
      const ext = mimeType.includes('mp4') ? 'mp4' : 'webm';
      const blob = new Blob(chunks, { type: mimeType });
      triggerDownload(URL.createObjectURL(blob), 'critter-derby-settle-it-9x16.' + ext);
      if (statusEl) statusEl.textContent = strings.clipReady;
    };
    recorder.start();
    let f = 1;
    function stepExport() {
      if (done) return;
      if (f < totalFrames) {
        drawFrame(f++);
        requestAnimationFrame(stepExport);
      } else {
        try { recorder.stop(); } catch (_) { if (!done) { done = true; savePngFallback(); } }
      }
    }
    requestAnimationFrame(stepExport);
  } catch (_) {
    savePngFallback();
  }
}

// Bind viewport controls & expose bridge to inline Settle It! controller
const stageWrap = id('stageWrap');
if (stageWrap && typeof ResizeObserver === 'function') {
  new ResizeObserver(() => resizeCanvas()).observe(stageWrap);
}
id('track')?.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  keepLight = true;
  showEngineError('WebGL context lost');
});
id('settleAudioBtn')?.addEventListener('click', () => {
  sound.toggle();
  syncAudioUi();
});
id('settleCamBtn')?.addEventListener('click', () => {
  camIdx = (camIdx + 1) % CAMERA_MODES.length;
  syncCameraUi();
  if (attached && engine) {
    engine.mode(CAMERA_MODES[camIdx][0]);
    sound.play('ui_tap');
  }
});
syncAudioUi();
syncCameraUi();

window.__settle3D = {
  startRace: startRace3D,
  abandonRace: abandonRace3D,
  exportClip: exportClip3D,
};
if (typeof window.__onSettle3DReady === 'function') {
  window.__onSettle3DReady(window.__settle3D);
}
