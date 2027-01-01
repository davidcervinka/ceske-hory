import * as THREE from 'three';
import type { Layer, Nordic, SceneApi, SceneState, ViewId, XZ } from '../shared/types.ts';
import { clamp, damp, Kit, makeUniforms, propMaterial, smooth, type Uniforms } from './common.ts';
import { loadData, type SceneData } from './data.ts';
import { computeSky, newSky, SkyDome } from './sky.ts';
import { ShadowField } from './shadow.ts';
import { buildTerrain } from './terrain.ts';
import { decodeHouses, decodeTrees, Forest, glowMaterial, Village } from './plants.ts';
import { Lifts, Pistes, Skiers } from './routes.ts';
import { Clouds, Precipitation, WindDarts } from './weather.ts';
import { createNordicLayer, type NordicLayer } from './bezky.ts';
import { Rig, type Shot } from './camera.ts';

export type Quality = 'high' | 'mid' | 'low';
/** url = adresa souboru s daty střediska, views = pohledy podle src/strediska */
export interface SceneOptions { url: (file: string) => string; views: Record<string, Shot>; quality?: Quality; intro?: boolean; onLost?: () => void }
export interface SceneStats { fps: number; ms: number; calls: number; triangles: number; trees: number; dpr: number; quality: Quality; loadMs: number }
export interface SceneHandle extends SceneApi { stats(): SceneStats }

/** trees = podíl stromů, parts = kolik dílů (scripts/common.py DILY) k tomu stačí stáhnout */
const TIERS = {
  high: { dpr: 2, trees: 1, parts: 3, stride: 1, shadow: 2048, slab: 34000, near: 9000, skiers: 140 },
  mid: { dpr: 1.5, trees: .6, parts: 2, stride: 1, shadow: 2048, slab: 20000, near: 5600, skiers: 110 },
  low: { dpr: 1.5, trees: .34, parts: 1, stride: 2, shadow: 1024, slab: 11000, near: 3200, skiers: 70 },
} as const;
const HOUR = 3600e3, TEAL = new THREE.Color(.05, .60, .56), ORANGE = new THREE.Color(.95, .52, .10), RED = new THREE.Color(.89, .19, .17);

function detect(): Quality {
  const touch = matchMedia('(pointer: coarse)').matches, mem = (navigator as { deviceMemory?: number }).deviceMemory ?? 8, cpu = navigator.hardwareConcurrency ?? 8;
  if (touch) return cpu >= 6 && mem >= 4 ? 'mid' : 'low'; return cpu < 4 || mem < 4 ? 'low' : 'high';
}

interface World { d: SceneData; U: Uniforms; rig: Rig; shadow: ShadowField; forest: Forest; pistes: Pistes; lifts: Lifts; skiers: Skiers; rain: Precipitation; clouds: Clouds; darts: WindDarts; nordic: NordicLayer; lampSize: THREE.BufferAttribute }

export function createScene(canvas: HTMLCanvasElement, opts: SceneOptions): SceneHandle {
  const quality = opts.quality ?? detect(), tier = TIERS[quality], t0 = performance.now(), still = matchMedia('(prefers-reduced-motion: reduce)');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', stencil: false });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.toneMapping = THREE.NoToneMapping; renderer.info.autoReset = false;
  const scene = new THREE.Scene(), dome = new SkyDome(), sky = newSky(); scene.add(dome.mesh);
  const progress: ((p: number) => void)[] = [], frames = new Set<() => void>(), tones: ((t: 'light' | 'dark') => void)[] = []; let pickCb: ((id: string | null) => void) | null = null;
  let W = 1, H = 1, dpr = 1, maxDpr = Math.min(tier.dpr, devicePixelRatio || 1), treeK: number = tier.trees, raf = 0, dead = false, dirty = 3, toneNow: 'light' | 'dark' = 'light', loadMs = 0;
  let want: SceneState | null = null, nordicData: Nordic | null = null, layer: Layer = 'sjezdovky', tourPick: { id: string; pts: XZ[] }[] = [], selected: string | null = null, hovered: string | null = null;
  let pendingView: { v: ViewId; animate: boolean } | null = null, pendingCam: string | null = null, pendingPad: Parameters<SceneApi['setPadding']>[0] | null = null, world: World | null = null;
  const cur = { time: 0, precip: 0, line: 0, wx: 0, wz: 0, gust: 0, cloud: 0, low: 0, vis: 30000, fogAt: 0, fogK: 0, fresh: 0, depth: [0, 1, 2, 3].map(() => [0, 0] as [number, number]), lamps: 0, dim: 1, init: false };

  let shade: () => ShadowField;
  const ready = loadData(opts.url, tier.parts, p => progress.forEach(f => f(p * .9))).then(async d => {
    if (dead) return; await new Promise(r => setTimeout(r));
    const mast = towerAt(d)?.at; if (mast) d.houses = d.houses.filter(h => Math.hypot(h[0] - mast[0], h[1] - mast[1]) > 8);   // místo krabice stojí věž
    const g = d.ground, U = makeUniforms(g, d.mask1, d.mask2), trees = decodeTrees(d.trees, g), rig = new Rig(canvas, g, opts.views), all = new Float32Array(trees.conifer.length + trees.leaf.length);
    all.set(trees.conifer); all.set(trees.leaf, trees.conifer.length); resize(U, rig);
    shade = () => new ShadowField(renderer, U, all, decodeHouses(d.houses, g), tier.shadow); const shadow = shade(), forest = new Forest(U, trees, g), pistes = new Pistes(U, d.net, g), lifts = new Lifts(U, d.net, g), skiers = new Skiers(U, d.net, tier.skiers);
    const rain = new Precipitation(U, tier.slab, tier.near, g.toY(g.hMax)), clouds = new Clouds(U), darts = new WindDarts(U, quality === 'low' ? 70 : 110), nordic = createNordicLayer(U, g), lamps = buildLamps(U, d);
    scene.add(buildTerrain(U, g, tier.stride), forest.group, new Village(U, d).group, pistes.group, lifts.group, skiers.mesh, rain.group, clouds.mesh, darts.mesh, landmark(U, d), lamps.group, nordic.group);
    world = { d, U, rig, shadow, forest, pistes, lifts, skiers, rain, clouds, darts, nordic, lampSize: lamps.size };
    if (pendingPad) rig.padding(pendingPad, true); if (nordicData) nordic.setData(nordicData); nordic.setActive(layer !== 'sjezdovky');
    const cam = pendingCam ? rig.decode(pendingCam) : null, first = cam ?? rig.fitted(pendingView?.v ?? 'areal');
    if (cam || opts.intro === false || still.matches || (pendingView && !pendingView.animate)) rig.go(first, false);
    else { rig.go({ ...first, dist: Math.min(first.dist * 1.9, 12000 * rig.k), az: first.az - 34, pitch: first.pitch + 9 }, false); rig.go(first, true, 4.2); }
    applyState(); bindPointer(); await renderer.compileAsync(scene, rig.camera).catch(() => {});
    if (dead) return; last = performance.now(); step(1 / 60); loadMs = performance.now() - t0; progress.forEach(f => f(1)); loop();
  });

  function resize(U = world?.U, rig = world?.rig): void {
    W = canvas.clientWidth || innerWidth; H = canvas.clientHeight || innerHeight; dpr = maxDpr; renderer.setPixelRatio(dpr); renderer.setSize(W, H, false);
    if (rig && U) { rig.resize(W, H); setPx(U, rig, W, H, dpr); } dirty = 3;
  }
  function setPx(U: Uniforms, r: Rig, w: number, h: number, ratio: number): void { U.uRes.value.set(w, h); U.uPx.value = 2 * Math.tan(r.camera.fov * Math.PI / 360) / h; U.uRatio.value = ratio; dome.mat.uniforms.uAspect!.value = w / h; }
  const ro = new ResizeObserver(() => { if (canvas.clientWidth !== W || canvas.clientHeight !== H) { resize(); if (world) step(0); } }); ro.observe(canvas);

  function applyState(): void {
    if (!world || !want) return; const s = want, w = world;
    for (const i of w.pistes.items) i.target = s.open[i.id] ? 1 : 0;
    for (const l of w.lifts.items) l.target = s.open[l.id] && s.running ? 1 : 0;
    w.skiers.open = s.open; w.d.net.lamps.forEach((l, i) => w.lampSize.setX(i, s.evening && l.lights.some(id => s.open[id]) ? 74 : 0)); w.lampSize.needsUpdate = true;
    if (!cur.init) snap(s); dirty = Math.max(dirty, 90);
  }
  function snap(s: SceneState): void {
    const a = (s.windDir + 180) * Math.PI / 180; Object.assign(cur, { time: s.time, precip: s.precip, line: clamp(s.snowLine, 300, 1700), wx: Math.sin(a) * s.windKmh / 3.6, wz: -Math.cos(a) * s.windKmh / 3.6, gust: s.gustKmh, cloud: s.cloud, low: s.cloudLow, vis: Math.max(s.visibility ?? 25000, 80), fogAt: s.fog.base, fogK: s.fog.density, fresh: s.freshSnowCm, lamps: s.evening ? 1 : 0, init: true }); depthOf(s, 1);
    for (const i of world!.pistes.items) i.uOpen.value = i.target; for (const l of world!.lifts.items) l.k = l.target;
  }
  function depthOf(s: SceneState, k: number): void { const l = s.snowDepth.length ? s.snowDepth : [{ elevation: 0, cm: 0 }]; for (let i = 0; i < 4; i++) { const q = l[Math.min(i, l.length - 1)]!, c = cur.depth[i]!; c[0] = q.elevation + (i >= l.length ? i : 0); c[1] += (q.cm - c[1]) * k; } }

  let last = performance.now(), clock = 0, slow = 0, began = 0, avg = 16.7, lastDraw = { calls: 0, triangles: 0 };
  function follow(s: SceneState, dt: number): void {
    const k = (a: number, b: number, t: number) => damp(a, b, t, dt); let gap = s.time - cur.time;
    // skok o dny: datum hned, hodina plynule nejkratší cestou
    if (Math.abs(gap) > 14 * HOUR) { cur.time += Math.round(gap / (24 * HOUR)) * 24 * HOUR; gap = s.time - cur.time; }
    cur.time += gap * (1 - Math.exp(-dt / .28));
    const a = (s.windDir + 180) * Math.PI / 180, v = s.windKmh / 3.6; cur.wx = k(cur.wx, Math.sin(a) * v, .6); cur.wz = k(cur.wz, -Math.cos(a) * v, .6); cur.gust = k(cur.gust, s.gustKmh, .5);
    cur.precip = k(cur.precip, s.precip, .3); cur.line = k(cur.line, clamp(s.snowLine, 300, 1700), .45); cur.cloud = k(cur.cloud, s.cloud, .6); cur.low = k(cur.low, s.cloudLow, .6);
    cur.vis = Math.exp(k(Math.log(cur.vis), Math.log(Math.max(s.visibility ?? 25000, 80)), .6)); cur.fogAt = cur.fogK < .02 ? s.fog.base : k(cur.fogAt, s.fog.base, .7); cur.fogK = k(cur.fogK, s.fog.density, .6); cur.fresh = k(cur.fresh, s.freshSnowCm, .6); cur.lamps = k(cur.lamps, s.evening ? 1 : 0, .3); depthOf(s, 1 - Math.exp(-dt / .5));
  }
  const lum = (q: THREE.Color) => q.r * .3 + q.g * .59 + q.b * .11;
  function step(dt: number): void {
    const w = world!, U = w.U, rig = w.rig, g = w.d.ground, move = !still.matches; clock += move ? dt : 0; if (rig.update(dt)) dirty = Math.max(dirty, 2);
    if (want) follow(want, dt);
    computeSky(cur.time || Date.now(), w.d.meta.center.lat, w.d.meta.center.lon, cur.cloud, sky); const c = sky.colors, D = dome.mat.uniforms, dist = rig.distance;
    U.uTime.value = clock; U.uSunDir.value.copy(sky.lightDir); U.uSunCol.value.copy(c.sun); U.uAmbSky.value.copy(c.amb); U.uAmbGnd.value.copy(c.gnd); U.uFill.value.copy(c.fill); U.uNight.value = sky.night; U.uLamps.value = cur.lamps * smooth(.12, .6, sky.night);
    U.uFogCol.value.copy(c.bot).lerp(c.mid, .55); U.uTreeSnow.value = clamp(Math.sqrt(Math.max(cur.fresh, 0) / 22), 0, .92); cur.depth.forEach((q, i) => U.uSnow.value[i]!.set(q[0], q[1]));
    U.uWind.value.set(cur.wx, cur.wz); if (move) U.uFlow.value.addScaledVector(U.uWind.value, dt);
    // na běžkách je hřeben cílem pohledu: mlha je tam o kousek řidší, stopy a trasy jsou čitelné vždycky
    const veil = .86 + .14 * smooth(.35, 1, cur.dim);
    U.uFog.value.set(g.toY(cur.fogAt), cur.fogK * veil, (1 - smooth(1500, 24000, cur.vis)) * .52 * veil + clamp(cur.precip / 6, 0, 1) * .16, dist * .8);
    // obloha
    D.top!.value.copy(c.top); D.mid!.value.copy(c.mid); D.bot!.value.copy(c.bot); D.glow!.value.copy(c.glow); D.uTime!.value = clock; const clear = 1 - smooth(.35, .8, cur.cloud), sv = D.uSun!.value as THREE.Vector4, mv = D.uMoon!.value as THREE.Vector4, low = smooth(2, 14, sky.sunAlt);
    const sf = rig.skyPoint(sky.sunAz, sky.sunAlt, sv); sv.w = sf ? smooth(-3.5, -1.5, sky.sunAlt) * clear : 0; sv.z = sf ? smooth(-9, 1, sky.sunAlt) * (.25 + .75 * clear) : 0; (D.uSunTint!.value as THREE.Color).setRGB(1, .80 + .14 * low, .36 + .34 * low);
    const mf = rig.skyPoint(sky.moonAz, Math.min(sky.moonAlt, 24), mv); mv.w = mf ? smooth(-1, 2, sky.moonAlt) * (1 - smooth(-5, 1, sky.sunAlt)) * clear : 0; mv.z = sky.moonLit; D.uPhase!.value = sky.moonPhase; D.uStars!.value = (1 - smooth(-13, -6, sky.sunAlt)) * (1 - smooth(.2, .75, cur.cloud)); D.uYaw!.value = rig.shot().az * Math.PI / 180; D.uHor!.value = damp(D.uHor!.value as number, clamp(rig.horizon(), -.6, .6), .2, Math.max(dt, .001));
    const L = lum(c.top) * .7 + lum(c.mid) * .3, tn = toneNow === 'light' ? (L < .50 ? 'dark' : 'light') : (L > .56 ? 'light' : 'dark'); if (tn !== toneNow) { toneNow = tn; tones.forEach(f => f(tn)); }
    // život
    const run = !!want?.running, ski = layer === 'sjezdovky'; cur.dim = damp(cur.dim, ski ? 1 : .35, .28, dt); w.pistes.dim.value = cur.dim;
    w.pistes.update(dt); w.lifts.update(dt, clock, g, move); w.skiers.update(move ? dt : 0, g, run && dist < 5200); w.forest.update(rig.camera.position); w.nordic.update(dt, Date.now());
    const wind = Math.hypot(cur.wx, cur.wz), R = w.rain.u; R.uLean.value.set(cur.wx, cur.wz).multiplyScalar(1 / 9).clampLength(0, 1.5); R.uLine.value = cur.line; R.uTarget.value.copy(rig.controls.target); R.uDist.value = Math.min(dist, 2600); w.rain.update(dt, cur.precip, move);
    const C = w.clouds.u; C.uCover.value = smooth(.04, 1, cur.cloud) * .98; if (move) C.uShift.value.addScaledVector(U.uWind.value, dt * 2.2); C.uTarget.value = dist; C.uRain.value = clamp(cur.precip / 2, 0, 1); w.clouds.mesh.visible = C.uCover.value > .02;
    const A = w.darts.u; A.uDist.value = clamp(dist, 500, 4200); A.uC.value.set(rig.controls.target.x, rig.controls.target.z); if (move) A.uShift.value.addScaledVector(U.uWind.value, dt * (3 + dist * .0012)); if (wind > .05) A.uDir.value.set(cur.wx, cur.wz).normalize();
    A.uK.value = (smooth(.4, 5, wind) * .75 + .25 * smooth(20, 60, cur.gust)) * (.5 + .5 * smooth(.35, 1, cur.dim)); A.uCol.value.copy(TEAL).lerp(ORANGE, smooth(46, 52, cur.gust)).lerp(RED, smooth(61, 67, cur.gust)).multiplyScalar(1 - sky.night * .12);
    renderer.info.reset(); w.shadow.update(renderer, sky.lightDir); renderer.render(scene, rig.camera); lastDraw = { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles };
    frames.forEach(f => f());
  }
  // telefon: v klidu stačí 30 snímků za sekundu; při doteku, letu kamery a změně počasí naplno. 30 je i strop úsporného režimu iPhonu, proto se kvalita ubírá až pod 26.
  const calm = matchMedia('(pointer: coarse)').matches, limit = calm ? 38 : 24;
  function loop(): void {
    if (dead) return; raf = requestAnimationFrame(loop); if (document.hidden || !world) { last = performance.now(); return; }
    const now = performance.now(), ms = now - last, busy = !calm || dirty > 0; if (!busy && ms < 26) return; last = now; if (still.matches && dirty <= 0) { if (world.rig.update(ms / 1000)) dirty = 3; else return; } dirty--;
    step(Math.min(ms / 1000, .1)); if (busy && ms < 2000) avg += (Math.min(ms, 250) - avg) * (1 - Math.exp(-ms / 330));   // delší pauza = uspaná karta, ne pomalá grafika
    // pomalé zařízení: ubereme nejdřív rozlišení, pak stromy
    began ||= now; if (busy && now - began > 3000) { slow = avg > limit ? slow + ms : 0; if (slow > 1500) { slow = 0; avg = 17; if (maxDpr > 1.05) { maxDpr = Math.max(1, maxDpr - .35); resize(); } else if (treeK > .22) world.forest.setFraction((treeK *= .7) / tier.trees); } }
  }

  /* ---------- výběr myší ---------- */
  function hit(x: number, y: number, radius: number): string | null {
    const w = world!; let best: string | null = null, bd = radius;
    const seg = (id: string, pts: XZ[], lift: number, bonus: number, lim: number) => {
      const stride = Math.max(1, Math.floor(pts.length / 60)); let px = NaN, py = 0;
      for (let i = 0; i < pts.length; i += stride) {
        const p = w.rig.project(pts[i]!, lift); if (!p.visible) { px = NaN; continue; }
        if (!Number.isNaN(px)) { const dx = p.x - px, dy = p.y - py, t = clamp(((x - px) * dx + (y - py) * dy) / (dx * dx + dy * dy || 1), 0, 1), d = Math.hypot(px + dx * t - x, py + dy * t - y); if (d < lim && d - bonus < bd) { bd = d - bonus; best = id; } } px = p.x; py = p.y;
      }
    };
    if (layer === 'skialp') { for (const t of tourPick) seg(t.id, t.pts, 2, 0, radius); return best; }
    const soft = layer === 'bezky' ? .35 : 1; for (const p of w.pistes.pick) seg(p.id, p.pts, 2, 0, radius * soft); for (const l of w.lifts.pick) seg(l.id, l.pts, l.lift, 1, radius * soft); return best;
  }
  function paint(): void { if (!world) return; for (const i of world.pistes.items) i.hi = i.id === selected || i.id === hovered ? 1 : 0; for (const l of world.lifts.items) l.hiT = l.id === selected || l.id === hovered ? 1 : 0; dirty = Math.max(dirty, 40); }
  let down: { x: number; y: number; t: number } | null = null, moveQ: PointerEvent | null = null; const off: (() => void)[] = [];
  function bindPointer(): void {
    const on = <K extends keyof HTMLElementEventMap>(t: K, f: (e: HTMLElementEventMap[K]) => void) => { const o = { passive: true }; canvas.addEventListener(t, f, o); off.push(() => canvas.removeEventListener(t, f)); };
    const xy = (e: PointerEvent) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] as const; };
    on('pointerdown', e => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; dirty = 60; });
    on('pointerup', e => { if (down && (e.pointerType === 'touch' ? !world!.rig.dragged : Math.hypot(e.clientX - down.x, e.clientY - down.y) < 6) && performance.now() - down.t < 500) pickCb?.(hit(...xy(e), e.pointerType === 'touch' ? 24 : 13)); down = null; });
    on('pointermove', e => {
      dirty = Math.max(dirty, 30); if (e.pointerType !== 'mouse' || e.buttons) return; if (!moveQ) requestAnimationFrame(() => { if (moveQ && !dead) { const h = hit(...xy(moveQ), 11); if (h !== hovered) { hovered = h; canvas.style.cursor = h ? 'pointer' : 'grab'; paint(); } } moveQ = null; }); moveQ = e;
    });
    on('pointerleave', () => { hovered = null; paint(); }); on('wheel', () => { dirty = 60; }); canvas.style.cursor = 'grab';
  }
  // telefon grafiku na pozadí občas zahodí; three.js si po návratu nahraje všechno sám, jen textury stínů se musí spočítat znovu
  let wake = 0; const lost = () => { clearTimeout(wake); wake = window.setTimeout(() => { if (document.hidden) lost(); else opts.onLost?.(); }, 4000); };
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); lost(); });
  canvas.addEventListener('webglcontextrestored', () => { clearTimeout(wake); if (world) world.shadow = shade(); dirty = 90; });
  const setView = (v: ViewId, animate = true) => { pendingView = { v, animate }; if (world) { world.rig.go(world.rig.fitted(v), animate && !still.matches); dirty = 5; } };

  return {
    drive: (x, y, zoom) => { world?.rig.drive(x, y, zoom); dirty = Math.max(dirty, 30); },
    ready, onProgress: cb => { progress.push(cb); }, setState: s => { want = s; applyState(); }, setView,
    focus: id => {
      if (!world) return; const tour = tourPick.filter(t => t.id === id).flatMap(t => t.pts);
      if (tour.length) { const mid = (k: 0 | 1) => (Math.min(...tour.map(p => p[k])) + Math.max(...tour.map(p => p[k]))) / 2; world.rig.go(world.rig.line({ x: mid(0), z: mid(1), lift: 0, dist: 6000, az: opts.views.trasy?.az ?? 0, pitch: 42 }, tour), !still.matches, 1.6); dirty = 5; return; }
      const { net } = world.d, rig = world.rig, cat = id.startsWith('rolba:') ? world.nordic.position(id.slice(6)) : null, spot = id.startsWith('misto:') ? id.slice(6).split(',').map(Number) as XZ : null, at = cat ?? spot ?? (id.startsWith('kamera:') ? net.cameras.find(c => c.id === id.slice(7))?.at : null); let s: Shot;
      if (at) s = { x: at[0], z: at[1], lift: 24, dist: cat ? 900 : spot ? 1500 : 620, az: cat ? -60 : spot ? 55 : -13, pitch: 26 };
      else {
        const pts = net.pistes.find(p => p.id === id)?.lines.flat() ?? net.lifts.find(l => l.id === id)?.line.slice().reverse(); if (!pts?.length) return; let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (const [x, z] of pts) { a = Math.min(a, x); b = Math.max(b, x); c = Math.min(c, z); d = Math.max(d, z); }
        const top = pts[0]!, bot = pts.at(-1)!, az = Math.atan2(bot[0] - top[0], -(bot[1] - top[1])) * 180 / Math.PI; s = { x: (a + b) / 2, z: (c + d) / 2, lift: 30, dist: clamp(Math.hypot(b - a, d - c) * 1.75, 460, 2600) * (W / H < 1 ? 1.35 : 1), az: az - 16, pitch: 25 };
      }
      rig.go(s, !still.matches, 1.6); dirty = 5;
    },
    highlight: id => { selected = id; paint(); },
    setPadding: p => { pendingPad = p; world?.rig.padding(p, false); dirty = Math.max(dirty, 30); },
    project: (at, lift = 0) => world ? world.rig.project(at, lift) : { x: 0, y: 0, visible: false, distance: 0 },
    onFrame: cb => { frames.add(cb); return () => { frames.delete(cb); }; }, onPick: cb => { pickCb = cb; }, tone: () => toneNow, onTone: cb => { tones.push(cb); },
    getCamera: () => world ? world.rig.code() : pendingCam ?? '', setCamera: code => { pendingCam = code; const s = world?.rig.decode(code); if (s) { world!.rig.go(s, false); dirty = 5; } },
    setNordic: d => { nordicData = d; tourPick = (d?.sections ?? []).filter(s => typeof s.id === 'string').map(s => ({ id: String(s.id), pts: s.line.map(([x, z]): XZ => [x, z]) })); world?.nordic.setData(d); dirty = Math.max(dirty, 5); }, setLayer: l => { layer = l; world?.nordic.setActive(l !== 'sjezdovky'); dirty = Math.max(dirty, 90); },
    capture: async (w, h) => {
      await ready; const { rig, U } = world!, cam = rig.camera, out = document.createElement('canvas'), css = Math.max(1, Math.min(w, h) / 640); out.width = w; out.height = h;
      renderer.setPixelRatio(1); renderer.setSize(w, h, false); cam.clearViewOffset(); cam.aspect = w / h; cam.fov = w / h < .9 ? 40 : 32; cam.updateProjectionMatrix(); setPx(U, rig, w / css, h / css, css);
      renderer.render(scene, cam); out.getContext('2d')!.drawImage(canvas, 0, 0); resize(); renderer.render(scene, cam); return out;
    },
    stats: () => ({ fps: 1000 / avg, ms: avg, calls: lastDraw.calls, triangles: lastDraw.triangles, trees: world?.forest.drawn ?? 0, dpr, quality, loadMs }),
    dispose: () => { dead = true; cancelAnimationFrame(raf); ro.disconnect(); off.forEach(f => f()); world?.rig.dispose(); world?.shadow.dispose(); scene.traverse(o => { const m = o as THREE.Mesh; m.geometry?.dispose?.(); for (const x of Array.isArray(m.material) ? m.material : [m.material]) x?.dispose?.(); }); renderer.dispose(); },
  };
}

const plain = (g: THREE.BufferGeometry, U: Uniforms, n: number) => { g.setAttribute('aGrey', new THREE.InstancedBufferAttribute(new Float32Array(Math.max(n, 1)), 1)); const m = new THREE.InstancedMesh(g, propMaterial(U), Math.max(n, 1)); m.count = n; m.frustumCulled = false; return m; };

function buildLamps(U: Uniforms, d: SceneData): { group: THREE.Group; size: THREE.BufferAttribute } {
  const L = d.net.lamps, n = L.length, group = new THREE.Group(), poles = plain(new Kit().box(.9, 20, .9, 0, 10, 0, '#4a5568').box(3.4, 1.3, 2.2, 0, 20.2, .6, '#2a3344').build(), U, n), m = new THREE.Matrix4(), pos = new Float32Array(n * 3);
  L.forEach((l, i) => { const y = d.ground.at(...l.at); poles.setMatrixAt(i, m.makeTranslation(l.at[0], y - 1, l.at[1])); pos.set([l.at[0], y + 20, l.at[1]], i * 3); });
  const g = new THREE.BufferGeometry(), size = new THREE.BufferAttribute(new Float32Array(n), 1); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aS', size);
  const glow = new THREE.Points(g, glowMaterial(U, 'uLamps', .50, '1.0, .74, .40')); glow.frustumCulled = false; glow.renderOrder = 7; group.add(poles, glow); return { group, size };
}

/** Vysílače na vrcholech. Stojí tam, kde je na mapě vrchol toho jména, `off` je posun od něj k ose věže; výšky jsou skutečné metry krát svislé převýšení mapy (1,6). */
type Tube = (pts: [number, number][], color: string) => unknown;
type Shape = (tube: Tube, k: Kit) => void;
const TOWERS: Record<string, { off: XZ; shape: Shape }> = {
  // rotační hyperboloid od okraje terasy až po anténu, 94 m
  'Ještěd': { off: [0, 0], shape: tube => {
    const H = 150, r = (y: number) => 2.2 + 21.8 * Math.pow(1 - y / H, 3.1);
    const ring = (a: number, b: number, color: string, n = 5, out = 0) => tube(Array.from({ length: n + 1 }, (_, i) => { const y = a + (b - a) * i / n; return [r(y) + out, y]; }), color);
    ring(-14, 8, '#aab4c0'); ring(8, 13, '#2b3546', 1, .3); ring(13, 20, '#c9d1da', 2); ring(20, 25, '#2b3546', 1, .3); ring(25, 104, '#d7dde4', 12); ring(104, 138, '#eef2f6'); tube([[1.1, 138], [.8, H], [0, H + 2]], '#d8433b');
  } },
  // kulatá spodní stavba s červeným lemem, betonový dřík, koš s vyhlídkou v 73 m a červenobílý ocelový nástavec, celkem 146,5 m
  'Praděd': { off: [7, 18], shape: (tube, k) => {
    const red = '#c8372f', white = '#eef2f6';
    // tři přízemní křídla, směry a délka podle půdorysu v OSM
    for (const a of [-48, 71, 190]) { const m = new THREE.Matrix4().makeRotationY(-a * Math.PI / 180); k.add(new THREE.BoxGeometry(30, 20, 15).translate(26, 0, 0), '#d5dae0', m).add(new THREE.BoxGeometry(31, 2.4, 16).translate(26, 11, 0), red, m).add(new THREE.BoxGeometry(29.6, 1, 14.6).translate(26, 12.5, 0), '#f4f7fb', m); }
    tube([[17, -14], [17, 8]], '#aab4c0'); tube([[17, 8], [19.5, 11], [19.5, 21], [17.5, 24]], '#dfe4ea'); tube([[17.5, 24], [16.5, 28]], red); tube([[16.5, 28], [5, 29]], '#5b6675'); tube([[5, 28], [4.2, 60], [3.9, 100]], '#c3cbd4');
    tube([[3.9, 98], [7.6, 106]], '#aab4c0'); tube([[7.6, 106], [8, 110]], '#2b3546'); tube([[8, 110], [8.8, 116]], '#c9d1da'); tube([[8.8, 116], [8.8, 120]], '#2b3546'); tube([[8.8, 120], [7.4, 124], [2.6, 125]], '#aab4c0'); tube([[5.6, 129], [6.4, 130], [2.6, 131]], '#5b6675');
    for (let i = 0; i < 9; i++) tube([[2.7 - i * .06, 125 + i * 8.6], [2.64 - i * .06, 133.6 + i * 8.6]], i % 2 ? red : white);
    for (let i = 0; i < 4; i++) tube([[1.3, 202 + i * 8], [1.3, 210 + i * 8]], i % 2 ? white : red); tube([[1.3, 234], [0, 236]], red);
  } },
};
const towerAt = (d: SceneData): { at: XZ; shape: Shape } | null => {
  for (const p of d.net.places) { const t = p.kind === 'vrchol' ? TOWERS[p.name] : undefined; if (t) return { at: [p.at[0] + t.off[0], p.at[1] + t.off[1]], shape: t.shape }; } return null;
};
function tower(U: Uniforms, d: SceneData, { at: [x, z], shape }: { at: XZ; shape: Shape }): THREE.Object3D {
  const k = new Kit(); shape((pts, color) => k.add(new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), 28), color), k);
  const m = plain(k.build(), U, 1); m.setMatrixAt(0, new THREE.Matrix4().makeTranslation(x, d.ground.at(x, z), z)); return m;
}
/** vysílač na vrcholu, jinak dřevěná rozhledna (Velká Deštná) */
function landmark(U: Uniforms, d: SceneData): THREE.Object3D {
  const top = towerAt(d); if (top) return tower(U, d, top);
  const p = d.net.places.find(q => q.name.startsWith('Rozhledna')); if (!p) return new THREE.Group(); const k = new Kit(), H = 44, wood = '#8a5a3c', corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const;
  for (const [x, z] of corners) k.box(1.5, H, 1.5, x * 5.2, H / 2, z * 5.2, wood, z * -.045, x * .045).box(.9, 7, .9, x * 5.4, H + 3.4, z * 5.4, wood); for (let i = 1; i <= 5; i++) k.box(12.6 - i * .7, .9, 12.6 - i * .7, 0, i * 7.6, 0, i % 2 ? '#a9714c' : wood);
  k.box(12, 1.1, 12, 0, H - .5, 0, '#a9714c').box(12.4, 2.2, .5, 0, H + 1.6, 6, wood).box(12.4, 2.2, .5, 0, H + 1.6, -6, wood).box(.5, 2.2, 12.4, 6, H + 1.6, 0, wood).box(.5, 2.2, 12.4, -6, H + 1.6, 0, wood).box(14, .8, 14, 0, H + 7, 0, '#f4f7fb');
  const m = plain(k.build(), U, 1); m.setMatrixAt(0, new THREE.Matrix4().makeTranslation(p.at[0], d.ground.at(...p.at) - 1, p.at[1])); return m;
}
