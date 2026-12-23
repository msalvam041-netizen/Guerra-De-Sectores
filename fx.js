'use strict';
/* ===== FÓSFORO: efectos de combate, trayectorias visuales y monitor de cámara =====
   Solo dibujo: no cambia la simulación (el entrenamiento y el daño son los mismos). */
const FX = { on: true, parts: [], free: [], decals: [], decalFree: [], shots: [], camT: 0, maxParts: 140, maxDecals: 40 };

/* altura a la que se VE una entidad (las aéreas se dibujan a +3) */
FX.aimY = e => e.kind === 'bld' ? Math.min(2.2, .6 + e.size * .35) : e.def && e.def.air ? 3 : .8;
FX.seen = (x, z) => G.o.spectate || G.teams[0].vis[ci(x, z)] === 2;

/* ---------- partículas ---------- */
FX.tex = function (kind) {
  const c = FX.texCache || (FX.texCache = {}); if (c[kind]) return c[kind];
  const cv = document.createElement('canvas'); cv.width = cv.height = 64; const x = cv.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  const st = kind === 'glow' ? [[0, 'rgba(255,255,255,1)'], [.35, 'rgba(255,255,255,.7)'], [1, 'rgba(255,255,255,0)']]
    : kind === 'smoke' ? [[0, 'rgba(255,255,255,.75)'], [.6, 'rgba(255,255,255,.35)'], [1, 'rgba(255,255,255,0)']]
      : [[0, 'rgba(0,0,0,.8)'], [.55, 'rgba(0,0,0,.5)'], [1, 'rgba(0,0,0,0)']];
  for (const [o, col] of st) g.addColorStop(o, col);
  x.fillStyle = g; x.fillRect(0, 0, 64, 64); return (c[kind] = new THREE.CanvasTexture(cv));
};
FX.spawn = function (kind, color, x, y, z, o) {
  if (!FX.on || FX.parts.length >= FX.maxParts) return;
  let p = FX.free.pop();
  if (!p) { p = { s: new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false })) }; R.scene.add(p.s); }
  const m = p.s.material; m.map = FX.tex(kind); m.color.setHex(color); m.blending = kind === 'glow' ? THREE.AdditiveBlending : THREE.NormalBlending; m.needsUpdate = true;
  p.s.visible = true; p.s.position.set(x, y, z); p.t = 0; p.dur = o.dur; p.s0 = o.size; p.s1 = o.end != null ? o.end : o.size; p.a = o.alpha != null ? o.alpha : 1;
  p.vx = o.vx || 0; p.vy = o.vy || 0; p.vz = o.vz || 0; p.g = o.g || 0;
  FX.parts.push(p);
};
FX.burst = function (n, color, x, y, z, speed, size, dur) {
  for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, v = speed * (.4 + Math.random() * .6); FX.spawn('glow', color, x, y, z, { dur: dur * (.6 + Math.random() * .6), size, end: size * .2, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: speed * (.3 + Math.random()), g: 14 }); }
};
FX.scorch = function (x, z, size) {
  if (!FX.on) return;
  let d = FX.decals.length >= FX.maxDecals ? FX.decals.shift() : FX.decalFree.pop();
  if (!d) { d = { m: new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: FX.tex('scorch'), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 })) }; R.scene.add(d.m); }
  d.t = 0; d.m.visible = true; d.m.scale.set(size, 1, size); d.m.position.set(x, heightAt(x, z) + .1, z); d.m.rotation.y = Math.random() * 6.28; FX.decals.push(d);
};
FX.update = function (dt) {
  for (let i = FX.parts.length - 1; i >= 0; i--) {
    const p = FX.parts[i]; p.t += dt; const k = p.t / p.dur;
    if (k >= 1) { p.s.visible = false; FX.free.push(p); FX.parts.splice(i, 1); continue; }
    p.vy -= p.g * dt; const q = p.s.position; q.x += p.vx * dt; q.y += p.vy * dt; q.z += p.vz * dt;
    p.s.scale.setScalar(p.s0 + (p.s1 - p.s0) * k); p.s.material.opacity = p.a * (1 - k);
  }
  for (let i = FX.decals.length - 1; i >= 0; i--) {
    const d = FX.decals[i]; d.t += dt;
    if (d.t > 24) { d.m.visible = false; FX.decalFree.push(d); FX.decals.splice(i, 1); continue; }
    d.m.material.opacity = Math.min(1, (24 - d.t) / 8) * .75;
  }
};
FX.reset = function () {
  for (const p of FX.parts) { p.s.visible = false; FX.free.push(p); } FX.parts.length = 0;
  for (const d of FX.decals) { d.m.visible = false; FX.decalFree.push(d); } FX.decals.length = 0;
  FX.shots.length = 0;
};

/* ---------- trayectorias ---------- */
/* posición dibujada de un proyectil: sale de la altura real del que dispara y llega a la altura visible del blanco */
FX.path = function (p, alpha) {
  const t = G.byId.get(p.t);
  if (!p.v) {
    const u = G.byId.get(p.own.id), sx = u ? u.x : p.x, sz = u ? u.z : p.z;
    p.v = { sx, sz, sy: heightAt(sx, sz) + (u ? FX.aimY(u) : p.h), d0: Math.max(.5, Math.hypot(p.tx - sx, p.tz - sz)), ty: heightAt(p.tx, p.tz) + p.th, rad: 0, fresh: true };
  }
  const v = p.v; if (t && !t.dead) { v.ty = heightAt(p.tx, p.tz) + FX.aimY(t); v.rad = t.kind === 'bld' ? t.size * .4 : 0; }
  const dx = p.tx - p.x, dz = p.tz - p.z, d = Math.hypot(dx, dz) || 1e-4;
  const back = p.life > 0 ? Math.min(p.spd * STEP * (1 - alpha), p.spd * p.life) : 0; // interpolación entre ticks, como las unidades
  const x = p.x - dx / d * back, z = p.z - dz / d * back, left = Math.hypot(p.tx - x, p.tz - z);
  const total = Math.max(.1, v.d0 - v.rad), k = clamp(1 - (left - v.rad) / total, 0, 1);
  const arc = p.type === 'shell' ? Math.min(2.2, v.d0 * .16) : p.type === 'missile' ? Math.min(1, v.d0 * .07) : 0;
  const at = q => v.sy + (v.ty - v.sy) * q + Math.sin(q * Math.PI) * arc;
  // en edificios el impacto se dibuja en la fachada, no en el centro
  const ex = p.tx - dx / d * v.rad, ez = p.tz - dz / d * v.rad, hidden = left < v.rad;
  const k2 = Math.min(1, k + .05), x2 = x + (ex - x) * .1, z2 = z + (ez - z) * .1;
  FX.shots.push({ tx: p.tx, tz: p.tz, x: ex, y: v.ty, z: ez });
  return { x: hidden ? ex : x, y: at(k), z: hidden ? ez : z, x2, y2: at(k2), z2, hidden };
};
/* fogonazo al disparar y estela mientras vuela */
FX.trail = function (p, q, dt) {
  if (p.v.fresh) {
    p.v.fresh = false;
    const dx = p.tx - p.v.sx, dz = p.tz - p.v.sz, d = Math.hypot(dx, dz) || 1;
    if (FX.seen(p.v.sx, p.v.sz)) FX.spawn('glow', p.type === 'beam' ? 0x7ae8ff : p.type === 'spine' ? 0xd9ff3d : 0xffc860, p.v.sx + dx / d * .7, p.v.sy, p.v.sz + dz / d * .7, { dur: .09, size: p.type === 'shell' ? 1.8 : 1, end: .4 });
  }
  if (q.hidden) return;
  p.v.tr = (p.v.tr || 0) + dt;
  if (p.type === 'missile' && p.v.tr > .035) { p.v.tr = 0; FX.spawn('smoke', 0xb8c4bc, q.x, q.y, q.z, { dur: .5, size: .28, end: .9, alpha: .7, vy: .4 }); }
  else if (p.type === 'shell' && p.v.tr > .05) { p.v.tr = 0; FX.spawn('glow', 0xff9a2e, q.x, q.y, q.z, { dur: .22, size: .55, end: .1 }); }
};
/* rayos: línea continua desde la boca hasta la cabeza del disparo */
FX.beams = [];
FX.beam = function (i, p, q, visible) {
  let m = FX.beams[i];
  if (!m) { if (!visible) return; m = FX.beams[i] = new THREE.Mesh(BOX, new THREE.MeshBasicMaterial({ color: 0x9cf0ff, transparent: true, opacity: .8, blending: THREE.AdditiveBlending, depthWrite: false })); R.scene.add(m); }
  m.visible = visible; if (!visible) return;
  const a = new THREE.Vector3(p.v.sx, p.v.sy, p.v.sz), b = new THREE.Vector3(q.x, q.y, q.z), len = a.distanceTo(b);
  m.position.copy(a).add(b).multiplyScalar(.5); m.lookAt(b); m.scale.set(.09, .09, Math.max(.01, len));
};

/* ---------- impactos y explosiones ---------- */
/* dónde dibujar un efecto de la simulación (que solo trae x,z): donde acabó el disparo o a la altura de lo que hay allí */
FX.impact = function (n, x, z) {
  if (n === 'ring') return null;
  for (let i = FX.shots.length - 1; i >= 0; i--) { const s = FX.shots[i]; if (Math.abs(s.tx - x) < .7 && Math.abs(s.tz - z) < .7) return s; }
  for (const v of R.vis.values()) { const e = v.e; if ((e.kind === 'unit' || e.kind === 'bld') && Math.abs(e.x - x) < .05 && Math.abs(e.z - z) < .05) return { x, z, y: heightAt(x, z) + FX.aimY(e) }; }
  return null;
};
FX.explode = function (n, x, y, z, s) {
  const ground = y - heightAt(x, z) < 2.6;
  if (n === 'hit') { FX.burst(4, 0xffe08a, x, y, z, 3, .22, .25); return; }
  if (n !== 'boom' && n !== 'bigboom') return;
  const big = n === 'bigboom', r = Math.min(4, big ? s * .9 : Math.max(.8, s * .6));
  FX.spawn('glow', 0xffd27a, x, y, z, { dur: big ? .35 : .2, size: r * 2, end: r * 3.2 });
  FX.burst(big ? 18 : 8, 0xff8a2a, x, y, z, big ? 7 : 4.5, big ? .5 : .32, big ? .9 : .55);
  for (let i = 0; i < (big ? 9 : 3); i++) FX.spawn('smoke', 0x4a524c, x + (Math.random() - .5) * r, y, z + (Math.random() - .5) * r, { dur: (big ? 2.4 : 1.1) * (.7 + Math.random() * .6), size: r * .7, end: r * 2, alpha: .65, vy: .8 + Math.random() });
  if (ground) FX.scorch(x, z, r * (big ? 2.6 : 1.8));
};

/* ---------- monitor en vivo de la selección ---------- */
FX.monitor = function (dt) {
  const cv = document.getElementById('cam'); if (!cv || !cv.offsetParent) return;
  FX.camT -= dt; if (FX.camT > 0) return; FX.camT = 1 / 12; // 12 imágenes por segundo para no cargar la GPU
  const c = cv.getContext('2d'), e = FX.target, W = cv.width, H = cv.height;
  c.fillStyle = '#010804'; c.fillRect(0, 0, W, H);
  if (!e || e.dead || !S.opts.cam || !entShown(e)) return;
  const cam = FX.cam || (FX.cam = new THREE.PerspectiveCamera(40, 1, .5, 200));
  const size = e.kind === 'bld' || e.kind === 'res' || e.kind === 'tower' ? e.size : (e.r || .4) * 2;
  const d = e.kind === 'unit' ? 4.5 + size * 2.6 : 5 + size * 2.4, a = 56 * Math.PI / 180;
  const x = lerp(e.px != null ? e.px : e.x, e.x, FX.alpha), z = lerp(e.pz != null ? e.pz : e.z, e.z, FX.alpha), y = heightAt(x, z) + (e.kind === 'unit' && e.def.air ? 3 : .7);
  cam.position.set(x, y + Math.sin(a) * d, z + Math.cos(a) * d); cam.lookAt(x, y, z);
  const r = R.renderer, pr = r.getPixelRatio(), side = Math.min(R.w, R.h, Math.round(W / pr));
  r.setScissorTest(true); r.setViewport(0, 0, side, side); r.setScissor(0, 0, side, side); r.render(R.scene, cam);
  const px = Math.floor(side * pr); c.drawImage(r.domElement, 0, r.domElement.height - px, px, px, 0, 0, W, H); // se copia antes de dibujar la escena principal
  r.setScissorTest(false); r.setViewport(0, 0, R.w, R.h);
  // esquinas que enmarcan al objetivo (siempre está en el centro)
  const m = W * .5, q = W * .2, l = W * .07; c.strokeStyle = '#fff'; c.lineWidth = 2; c.beginPath();
  for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { c.moveTo(m + sx * q, m + sy * (q - l)); c.lineTo(m + sx * q, m + sy * q); c.lineTo(m + sx * (q - l), m + sy * q); } c.stroke();
};
