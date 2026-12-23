'use strict';
/* ===== FÓSFORO: simulación ===== */
let G = null, HASH = null;
const HC = 4, HN = Math.ceil(MAP / HC);
const DX = [1,-1,0,0,1,1,-1,-1], DZ = [0,0,1,-1,1,-1,1,-1];

const cellOf = v => v < 0 ? 0 : v >= MAP ? MAP - 1 : v | 0;
const ci = (x, z) => cellOf(z) * MAP + cellOf(x);
function blockedCell(cx, cz) { if (cx < 0 || cz < 0 || cx >= MAP || cz >= MAP) return true; const i = cz * MAP + cx, t = G.terr[i]; return t === 1 || t === 2 || G.bb[i] > 0; }
function blockedAt(x, z) { if (x < 0 || z < 0) return true; return blockedCell(x | 0, z | 0); }
function ev(o) { if (G.ev.length < 500) G.ev.push(o); }
function msg(team, text, kind) { ev({ t: 'msg', team, text, kind: kind || 'info' }); }
function snd(n, x, z) { ev({ t: 'snd', n, x, z }); }

/* ---------- Terreno ---------- */
function distSeg(px, pz, ax, az, bx, bz) { const dx = bx - ax, dz = bz - az; let t = ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz); t = t < 0 ? 0 : t > 1 ? 1 : t; return Math.hypot(px - (ax + dx * t), pz - (az + dz * t)); }
function nearSiteDist(x, z) { return SD[cellOf(z) * MAP + cellOf(x)]; }
function genTerrain() {
  const seed = G.o.seed, n1 = makeNoise(seed), n2 = makeNoise(seed ^ 0x5bd1e995), N = MAP * MAP, T = G.terr;
  const prot = (x, z) => PM[cellOf(z) * MAP + cellOf(x)] === 1;
  for (let i = 0; i < N / 2; i++) {
    const x = i % MAP, z = (i / MAP) | 0, px = x + .5, pz = z + .5; let v;
    if (x < 2 || z < 2 || x >= MAP - 2 || z >= MAP - 2) v = 2;
    else {
      const n = n1(px * .055, pz * .055, 4), m = n2(px * .08, pz * .08, 3);
      if (prot(px, pz)) v = (m > .7 && nearSiteDist(px, pz) > 12) ? 3 : 0;
      else if (n > .62) v = 2; else if (n < .32) v = 1; else v = m > .68 ? 3 : 0;
    }
    T[i] = v; T[N - 1 - i] = v;
  }
  // conectividad
  const seen = new Uint8Array(N), q = [], s0 = cellOf(SITES[0][1]) * MAP + cellOf(SITES[0][0]);
  q.push(s0); seen[s0] = 1;
  while (q.length) { const c = q.pop(), cx = c % MAP, cz = (c / MAP) | 0; for (let k = 0; k < 4; k++) { const nx = cx + DX[k], nz = cz + DZ[k]; if (nx < 0 || nz < 0 || nx >= MAP || nz >= MAP) continue; const n = nz * MAP + nx; if (seen[n] || T[n] === 1 || T[n] === 2) continue; seen[n] = 1; q.push(n); } }
  for (let i = 0; i < N; i++) if (!seen[i] && (T[i] === 0 || T[i] === 3)) T[i] = 2;
  buildHeights(n1);
}
function buildHeights(n1, hgt) {
  const N = MAP * MAP, T = G.terr;
  const CH = new Float32Array(N);
  for (let z = 0; z < MAP; z++) for (let x = 0; x < MAP; x++) {
    const i = z * MAP + x, px = x + .5, pz = z + .5;
    let b = (n1(px * .035 + 9, pz * .035 + 9, 3) - .5) * 2.2 + .5;
    const w = clamp((nearSiteDist(px, pz) - 9) / 7, 0, 1); b = lerp(.2, b, w * w * (3 - 2 * w)); if (hgt) b += hgt[i] * .25;
    if (T[i] === 2) b += 3.2; else if (T[i] === 1) b = -.7;
    CH[i] = b;
  }
  const W = MAP + 1, H = new Float32Array(W * W);
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
    let s = 0, c = 0;
    for (let dj = -1; dj <= 0; dj++) for (let di = -1; di <= 0; di++) { const x = i + di, z = j + dj; if (x < 0 || z < 0 || x >= MAP || z >= MAP) continue; s += CH[z * MAP + x]; c++; }
    H[j * W + i] = s / c;
  }
  G.CH = CH; G.H = H;
}
/* Mapa personalizado: el terreno viene del JSON (sin simetría ni limpieza de zonas aisladas: lo decide quien diseña el mapa) */
function customTerrain(cm) {
  G.terr.set(rleDec(cm.terr, MAP * MAP));
  { // conectividad como en el mapa procedural: lo que no se alcanza desde alguna base inicial pasa a roca (evita recolectores/constructores varados junto a islas)
    const N = MAP * MAP, T = G.terr, seen = new Uint8Array(N), q = [];
    for (const s of [SITES[0], SITES[1]]) { const c = cellOf(s[1]) * MAP + cellOf(s[0]); if (!seen[c]) { seen[c] = 1; q.push(c); } }
    while (q.length) { const c = q.pop(), cx = c % MAP, cz = (c / MAP) | 0; for (let k = 0; k < 4; k++) { const nx = cx + DX[k], nz = cz + DZ[k]; if (nx < 0 || nz < 0 || nx >= MAP || nz >= MAP) continue; const n = nz * MAP + nx; if (seen[n] || T[n] === 1 || T[n] === 2) continue; seen[n] = 1; q.push(n); } }
    for (let i = 0; i < N; i++) if (!seen[i] && (T[i] === 0 || T[i] === 3)) T[i] = 2;
  }
  const hg = cm.hgt ? rleDec(cm.hgt, MAP * MAP, Int8Array) : null;
  buildHeights(makeNoise((cm.seed | 0) || 7), hg);
}
function heightAt(x, z) {
  x = clamp(x, 0, MAP - .001); z = clamp(z, 0, MAP - .001);
  const i = x | 0, j = z | 0, fx = x - i, fz = z - j, W = MAP + 1, H = G.H;
  const a = H[j * W + i], b = H[j * W + i + 1], c = H[(j + 1) * W + i], d = H[(j + 1) * W + i + 1];
  return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
}
function blockRect(e, delta) {
  if (e.def.isGas) return;
  const s = e.size, x0 = Math.round(e.x - s / 2), z0 = Math.round(e.z - s / 2);
  for (let z = z0; z < z0 + s; z++) for (let x = x0; x < x0 + s; x++) if (x >= 0 && z >= 0 && x < MAP && z < MAP) G.bb[z * MAP + x] += delta;
}

/* ---------- Entidades ---------- */
function mkEnt(def, team, x, z) {
  const e = { id: G.nid++, def, kind: def.kind, team, x, z, px: x, pz: z, face: 0, pface: 0, r: def.r || 0, hp: def.hp, maxhp: def.hp, sh: def.sh || 0, maxsh: def.sh || 0,
    dead: false, lastHit: -99, buffs: {}, seen: [false, false], hidden: false, size: 0 };
  G.ents.push(e); G.byId.set(e.id, e); return e;
}
function addRes(type, x, z, amt) {
  const size = type === 'g' ? 3 : 1;
  const e = { id: G.nid++, kind: 'res', res: type, x, z, px: x, pz: z, amt, max: amt, size, r: 0, hp: 1, maxhp: 1, sh: 0, maxsh: 0, dead: false, team: -1, users: [], ref: null,
    face: 0, pface: 0, buffs: {}, seen: [false, false], hidden: false, def: { name: type === 'm' ? 'Cristales' : 'Géiser de plasma', kind: 'res', tags: [], id: type === 'm' ? 'res_m' : 'res_g', hp: 1, cost: { m: 0, g: 0 } } };
  G.ents.push(e); G.byId.set(e.id, e); G.res.push(e); blockRect({ def: {}, size, x, z }, 1); return e;
}
function spawnUnit(id, team, x, z, reserved) {
  const d = DEFS[id], e = mkEnt(d, team, x, z);
  Object.assign(e, { orders: [], path: null, pgx: 0, pgz: 0, cd: 0, auto: null, scanT: G.rng() * .3, energy: d.energy ? 50 : 0, cargo: 0, cargoType: null, mode: 'norm',
    hold: false, sieged: false, trans: 0, stuck: 0, mv: -9, lastRes: null, hot: null, bcd: 0, rally: null });
  if (!reserved) G.teams[team].sup += d.supply;
  freeSpot(e);
  return e;
}
function freeSpot(u) {
  if (u.def.air || !blockedAt(u.x, u.z)) return;
  for (let r = 1; r <= 10; r++) for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2, x = u.x + Math.cos(a) * r, z = u.z + Math.sin(a) * r; if (!blockedAt(x, z)) { u.x = x; u.z = z; u.px = x; u.pz = z; return; } }
}
function spawnBld(id, team, x, z, done) {
  const d = DEFS[id], e = mkEnt(d, team, x, z);
  e.size = d.size; e.done = !!done; e.progress = done ? 1 : 0; e.queue = []; e.rally = null; e.workT = -9; e.powered = true; e.pwT = 0; e.cd = 0; e.scanT = 0; e.auto = null;
  e.larva = 0; e.larvaT = 0; e.builder = null; e.geyser = null;
  if (!done) { e.hp = d.hp * .1; e.sh = d.sh * .1; }
  blockRect(e, 1);
  if (done) onBldDone(e);
  return e;
}
function onBldDone(b) {
  b.done = true; b.progress = 1;
  if (FAC[b.def.faction].larva && b.def.role === 'hall') { b.larva = 3; b.larvaT = 0; }
  recount(G.teams[b.team]);
}
function recount(T) {
  T.bc = {}; let cap = 0;
  for (const e of G.ents) if (!e.dead && e.team === T.id && e.kind === 'bld' && e.done) { T.bc[e.def.role] = (T.bc[e.def.role] || 0) + 1; cap += e.def.supply; if (e.def.key && e.def.key !== e.def.role && !(e.def.provides || []).includes(e.def.key)) T.bc[e.def.key] = (T.bc[e.def.key] || 0) + 1; for (const p of e.def.provides || []) T.bc[p] = (T.bc[p] || 0) + 1; if (e.def.adv) T.bc.adv = (T.bc.adv || 0) + 1; if (e.addon) T.bc[e.addon] = (T.bc[e.addon] || 0) + 1; }
  for (const e of G.ents) if (!e.dead && e.team === T.id && e.kind === 'unit' && e.def.provide) cap += e.def.provide;
  T.cap = Math.min(200, cap);
}
function meetReq(T, reqs) { for (const r of reqs || []) if (!T.bc[r]) return false; return true; }
function reqName(T, reqs) { const F = FAC[T.faction]; for (const r of reqs || []) if (!T.bc[r]) return DEFS[F.blds[r]].name; return ''; }

function newGame(o) {
  G = { o, rng: mulberry32(o.seed + 1), t: 0, tick: 0, ents: [], byId: new Map(), nid: 1, proj: [], fx: [], ev: [], res: [], towers: [], winner: -1, over: false,
    terr: new Uint8Array(MAP * MAP), bb: new Uint8Array(MAP * MAP), teams: [], sites: [], pathBudget: 8, nextCheck: 0 };
  if (o.custom) { if (o.custom.size !== MAP) throw new Error('El mapa personalizado es de ' + o.custom.size + ' casillas y el juego está en ' + MAP); customLayout(o.custom); customTerrain(o.custom); }
  else if (o.mini) { miniLayout(o); miniTerrain(); } else { genLayout(o.seed | 0); genTerrain(); }
  HASH = []; for (let i = 0; i < HN * HN; i++) HASH.push([]);
  G.teams = [0, 1].map(id => ({ id, faction: id === 0 ? o.pf : o.ef, m: o.startM || 400, g: 0, sup: 0, cap: 0, up: { wpn: 0, arm: 0, abil: 0, xwpn: 0, xarm: 0 }, bc: {}, vis: new Uint8Array(MAP * MAP),
    ai: null, bonus: 1, st: { made: 0, lost: 0, kills: 0, gathered: 0, built: 0 }, researching: {}, alertT: 0, human: id === 0 && !o.aiBoth }));
  G.teams.push({ id: 2, faction: 'wild', m: 0, g: 0, sup: 0, cap: 999, up: { wpn: 0, arm: 0, abil: 0 }, bc: {}, vis: new Uint8Array(1), ai: null, bonus: 1, st: { made: 0, lost: 0, kills: 0, gathered: 0, built: 0 }, researching: {}, alertT: 0, human: false, wild: true });
  G.packs = new Map(); G.npack = 1;
  SITES.forEach((s, i) => G.sites.push({ x: s[0], z: s[1], i, center: G.siteFlags ? !!G.siteFlags[i] : i === 6, start: i < 2 }));
  // recursos
  if (o.custom) {
    // recursos colocados a mano en el editor; a0 = dirección media de los cristales cercanos (los obreros nacen en el lado opuesto)
    if (o.scn !== 'sk') for (const r of (o.custom.res || [])) {
      const x = Math.floor(r.x) + .5, z = Math.floor(r.z) + .5;
      if (r.t === 'g') addRes('g', x, z, r.a || 1500); else if (!blockedAt(x, z)) addRes('m', x, z, r.a || 1200);
    }
    for (const s of G.sites) {
      let cx = 0, cz = 0, n = 0; for (const r of G.res) if (r.res === 'm' && dist2(r.x, r.z, s.x, s.z) < 200) { cx += r.x - s.x; cz += r.z - s.z; n++; }
      s.a0 = n ? Math.atan2(cz, cx) : Math.atan2(MAP / 2 - s.z, MAP / 2 - s.x) + Math.PI;
    }
  } else
  for (const s of (o.scn === 'sk' ? [] : G.sites)) {
    const a0 = s.center ? 0 : Math.atan2(MAP / 2 - s.z, MAP / 2 - s.x) + Math.PI;
    s.a0 = a0;
    for (let k = 0; k < 8; k++) {
      const a = a0 + (k - 3.5) * .34, r = (o.mini ? 3.7 : 8.2) + (k % 2) * (o.mini ? .5 : .9);
      const x = Math.floor(s.x + Math.cos(a) * r) + .5, z = Math.floor(s.z + Math.sin(a) * r) + .5;
      if (!blockedAt(x, z)) addRes('m', x, z, (k < 4 ? 900 : 1200) * (o.mini ? (o.resMul || .5) : 1));
    }
    for (const sg of [-1, 1]) {
      const gr = o.mini ? 4.6 : 8.6, a = a0 + sg * 1.6, x = Math.floor(s.x + Math.cos(a) * gr) + .5, z = Math.floor(s.z + Math.sin(a) * gr) + .5;
      let ok = true; for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) if (blockedAt(x + dx, z + dz)) ok = false;
      if (ok) addRes('g', x, z, 1500);
    }
  }
  for (const t of TOWERS) {
    let x = t[0] + .5, z = t[1] + .5;
    for (let r = 0; r < 8 && blockedAt(x, z); r++) { x = t[0] + (G.rng() - .5) * r * 2; z = t[1] + (G.rng() - .5) * r * 2; }
    const e = { id: G.nid++, kind: 'tower', x, z, px: x, pz: z, owner: -1, team: -1, r: 1, size: 0, hp: 1, maxhp: 1, sh: 0, maxsh: 0, dead: false, face: 0, pface: 0, buffs: {}, seen: [false, false], hidden: false,
      def: { name: 'Torre de vigía', kind: 'tower', tags: [], id: 'tower', hp: 1, cost: { m: 0, g: 0 } } };
    G.ents.push(e); G.byId.set(e.id, e); G.towers.push(e);
  }
  // bases iniciales
  [[0, 0], [1, 1]].forEach(([tid, si]) => {
    const T = G.teams[tid], F = FAC[T.faction], s = G.sites[si];
    if (o.scn === 'sk') return;
    const h = spawnBld(F.blds.hall, tid, s.x, s.z, true);
    T.sup = 0; recount(T);
    if (F.larva) { spawnUnit(F.units.overlord, tid, s.x + 5, s.z - 5); recount(T); }
    const mins = G.res.filter(r => r.res === 'm' && dist2(r.x, r.z, s.x, s.z) < 150);
    for (let k = 0; k < 8; k++) {
      const a = s.a0 + Math.PI + (k - 3.5) * .5, u = spawnUnit(F.units.worker, tid, s.x + Math.cos(a) * 4.2, s.z + Math.sin(a) * 4.2);
      const m = mins[k % Math.max(1, mins.length)]; if (m) giveOrder([u], { t: 'gather', tgt: m.id, st: 'go', tm: 0 });
    }
    if (typeof aiInit === 'function' && (tid === 1 || o.aiBoth)) aiInit(T, tid === 0 ? (o.diff0 == null ? 1 : o.diff0) : o.diff);
    T.vis.fill(0);
  });
  if (o.wild !== false) { if (o.custom) { if (typeof spawnCustomWild === 'function') spawnCustomWild(o.custom); } else if (typeof spawnWildlife === 'function') spawnWildlife(); }
  updateVision();
  return G;
}

/* ---------- Hash espacial ---------- */
function buildHash() {
  for (let i = 0; i < HASH.length; i++) HASH[i].length = 0;
  for (const e of G.ents) { if (e.dead || (e.kind !== 'unit' && e.kind !== 'bld')) continue; const cx = clamp((e.x / HC) | 0, 0, HN - 1), cz = clamp((e.z / HC) | 0, 0, HN - 1); HASH[cz * HN + cx].push(e); }
}
function forNear(x, z, r, fn) {
  const m = r + 2.5, x0 = clamp(((x - m) / HC) | 0, 0, HN - 1), x1 = clamp(((x + m) / HC) | 0, 0, HN - 1), z0 = clamp(((z - m) / HC) | 0, 0, HN - 1), z1 = clamp(((z + m) / HC) | 0, 0, HN - 1);
  for (let cz = z0; cz <= z1; cz++) for (let cx = x0; cx <= x1; cx++) { const l = HASH[cz * HN + cx]; for (let i = 0; i < l.length; i++) { const e = l[i]; if (!e.dead) fn(e); } }
}
function distEnt(a, b) {
  if (b.size) { const h = b.size / 2, dx = Math.max(Math.abs(a.x - b.x) - h, 0), dz = Math.max(Math.abs(a.z - b.z) - h, 0); return Math.hypot(dx, dz) - (a.r || 0); }
  return Math.hypot(a.x - b.x, a.z - b.z) - (a.r || 0) - (b.r || 0);
}
function visibleTo(team, e) { if (e.team === team || team === 2) return true; if (G.teams[team].vis[ci(e.x, e.z)] !== 2) return false; return !e.cloaked || (e.det && e.det[team] > G.t); }

/* ---------- Visión ---------- */
const CIRC = {};
function circ(r) { if (CIRC[r]) return CIRC[r]; const a = []; for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) if (dx * dx + dz * dz <= r * r + r * .5) a.push([dx, dz]); return CIRC[r] = a; }
function markVis(v, x, z, r) { const c = circ(Math.round(r)), cx = x | 0, cz = z | 0; for (let i = 0; i < c.length; i++) { const nx = cx + c[i][0], nz = cz + c[i][1]; if (nx >= 0 && nz >= 0 && nx < MAP && nz < MAP) v[nz * MAP + nx] = 2; } }
function updateVision() {
  for (let k = 0; k < 2; k++) { const v = G.teams[k].vis; for (let i = 0; i < v.length; i++) if (v[i] === 2) v[i] = 1; }
  for (const e of G.ents) { if (e.dead || e.team < 0 || e.team > 1 || (e.kind !== 'unit' && e.kind !== 'bld')) continue; markVis(G.teams[e.team].vis, e.x, e.z, e.kind === 'bld' ? (e.done ? e.def.sight : 3) : e.def.sight); }
  for (const t of G.towers) if (t.owner >= 0) markVis(G.teams[t.owner].vis, t.x, t.z, 16);
  extVision();
  for (const e of G.ents) { if (e.dead || e.team < 0 || (e.kind !== 'unit' && e.kind !== 'bld')) continue; for (let k = 0; k < 2; k++) if (k !== e.team && G.teams[k].vis[ci(e.x, e.z)] === 2) e.seen[k] = true; }
}

/* ---------- Pathfinding ---------- */
const AS = { g: new Float32Array(MAP * MAP), f: new Float32Array(MAP * MAP), from: new Int32Array(MAP * MAP), st: new Uint32Array(MAP * MAP), cl: new Uint32Array(MAP * MAP), stamp: 0 };
function los(x0, z0, x1, z1, w) {
  const dx = x1 - x0, dz = z1 - z0, d = Math.hypot(dx, dz), n = Math.max(1, Math.ceil(d / .4)), nx = -dz / (d || 1) * w, nz = dx / (d || 1) * w;
  for (let i = 0; i <= n; i++) { const t = i / n, x = x0 + dx * t, z = z0 + dz * t; if (blockedAt(x, z) || blockedAt(x + nx, z + nz) || blockedAt(x - nx, z - nz)) return false; }
  return true;
}
function astar(x0, z0, x1, z1) {
  const W = MAP, sx = cellOf(x0), sz = cellOf(z0); let gx = cellOf(x1), gz = cellOf(z1);
  if (blockedCell(gx, gz)) {
    let found = false;
    for (let r = 1; r <= 8 && !found; r++) for (let dz = -r; dz <= r && !found; dz++) for (let dx = -r; dx <= r; dx++) { if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue; if (!blockedCell(gx + dx, gz + dz)) { gx += dx; gz += dz; found = true; break; } }
    if (!found) return null;
  }
  const stamp = ++AS.stamp, s = sz * W + sx, g = gz * W + gx, heap = [];
  const oct = (ax, az) => { const a = Math.abs(ax - gx), b = Math.abs(az - gz); return a + b - .5858 * Math.min(a, b); };
  const push = i => { heap.push(i); let k = heap.length - 1; while (k > 0) { const p = (k - 1) >> 1; if (AS.f[heap[p]] <= AS.f[heap[k]]) break; const t = heap[p]; heap[p] = heap[k]; heap[k] = t; k = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let k = 0; for (;;) { const l = 2 * k + 1, r = l + 1; let m = k; if (l < heap.length && AS.f[heap[l]] < AS.f[heap[m]]) m = l; if (r < heap.length && AS.f[heap[r]] < AS.f[heap[m]]) m = r; if (m === k) break; const t = heap[m]; heap[m] = heap[k]; heap[k] = t; k = m; } } return top; };
  const HW = MAP > 128 ? 1.35 : 1, CAP = 7000 + 4500 * (MAPK - 1);
  AS.g[s] = 0; AS.f[s] = HW * oct(sx, sz); AS.st[s] = stamp; AS.from[s] = -1; push(s);
  let best = s, bh = oct(sx, sz), it = 0;
  while (heap.length && it++ < CAP) {
    const c = pop(); if (AS.cl[c] === stamp) continue; AS.cl[c] = stamp;
    if (c === g) { best = g; break; }
    const cx = c % W, cz = (c / W) | 0, hh = oct(cx, cz); if (hh < bh) { bh = hh; best = c; }
    for (let k = 0; k < 8; k++) {
      const nx = cx + DX[k], nz = cz + DZ[k]; if (blockedCell(nx, nz)) continue;
      if (k >= 4 && (blockedCell(cx + DX[k], cz) || blockedCell(cx, cz + DZ[k]))) continue;
      const n = nz * W + nx; if (AS.cl[n] === stamp) continue;
      const cost = AS.g[c] + (k < 4 ? 1 : 1.4142) * (G.terr[n] === 3 ? 1.4 : 1);
      if (AS.st[n] !== stamp || cost < AS.g[n]) { AS.st[n] = stamp; AS.g[n] = cost; AS.from[n] = c; AS.f[n] = cost + HW * oct(nx, nz); push(n); }
    }
  }
  AS.partial = best !== g;
  const cells = []; for (let c = best; c !== -1 && c !== undefined; c = AS.from[c]) cells.push(c);
  cells.reverse();
  const pts = cells.map(c => [(c % W) + .5, ((c / W) | 0) + .5]);
  if (best === g && !blockedAt(x1, z1) && cellOf(x1) === gx && cellOf(z1) === gz) pts[pts.length - 1] = [x1, z1];
  const out = []; let a = [x0, z0], i = 0;
  while (i < pts.length) { let j = i; while (j + 1 < pts.length && los(a[0], a[1], pts[j + 1][0], pts[j + 1][1], .3)) j++; out.push(pts[j]); a = pts[j]; i = j + 1; }
  return out;
}
function planPath(u, tx, tz) {
  u.pgx = tx; u.pgz = tz;
  if (los(u.x, u.z, tx, tz, .3)) { u.path = [[tx, tz]]; return true; }
  if (G.pathBudget <= 0) { u.path = null; return false; }
  if (u.rpT > G.t) { u.path = [[tx, tz]]; return true; }
  G.pathBudget--;
  const ap = astar(u.x, u.z, tx, tz); u.path = ap || [[tx, tz]]; u.unreach = (!ap || AS.partial) ? G.t : 0; return true;
}
function angLerp(a, b, t) { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return a + d * Math.min(1, t); }
function unitSpeed(u) {
  const d = u.def, T = G.teams[u.team]; let sp = d.speed * (u.spdMul || 1);
  if (u.buffs.stim) sp *= 1.5; if (u.buffs.boost) sp *= 2; if (u.buffs.root) sp = 0;
  if (d.faction === 'swarm' && T.up.abil && !d.air && d.role !== 'worker') sp *= 1.3;
  if (!d.air && G.terr[ci(u.x, u.z)] === 3) sp *= .72;
  return sp;
}
// devuelve 1 si llegó
function steerTo(u, tx, tz, dt, stop) {
  const d = u.def; let dist = Math.hypot(tx - u.x, tz - u.z);
  if (dist <= stop) return 1;
  let wx = tx, wz = tz;
  if (!d.air) {
    if (!u.path || dist2(u.pgx, u.pgz, tx, tz) > 2.25) { if (!planPath(u, tx, tz)) return 0; }
    while (u.path.length > 1 && Math.hypot(u.path[0][0] - u.x, u.path[0][1] - u.z) < .45) u.path.shift();
    if (u.path.length === 1 && dist > 3 && Math.hypot(u.path[0][0] - u.x, u.path[0][1] - u.z) < .9 && Math.hypot(u.path[0][0] - tx, u.path[0][1] - tz) > 3) { u.rpT = G.t + 1.2; u.path = null; if (!planPath(u, tx, tz)) return 0; }
    if (u.path.length) { wx = u.path[0][0]; wz = u.path[0][1]; }
  }
  const ddx = wx - u.x, ddz = wz - u.z, dd = Math.hypot(ddx, ddz) || 1, step = Math.min(unitSpeed(u) * dt, dd);
  let nx = u.x + ddx / dd * step, nz = u.z + ddz / dd * step;
  if (!d.air && blockedAt(nx, nz)) {
    if (!blockedAt(nx, u.z)) nz = u.z; else if (!blockedAt(u.x, nz)) nx = u.x;
    else { u.stuck += dt; u.blkT = (u.blkT || 0) + dt; if (u.stuck > .4) { u.path = null; u.stuck = 0; } return 0; }
  }
  u.blkT = 0; u.x = nx; u.z = nz; u.mv = G.tick;
  u.face = angLerp(u.face, Math.atan2(ddx, ddz), dt * 12);
  return 0;
}

/* ---------- Combate ---------- */
const atkOf = u => { const a = u.sieged ? (u.def.atk2 || (u.def.noBurAtk ? null : u.def.atk)) : u.def.atk; return a && u.buffs.blind && a.range > 1.6 ? blindAtk(a) : a; };
function canHit(a, t) { if (t.def.air) return !!a.air; return !!a.gnd; }
function acqRange(u) { const a = atkOf(u); return Math.min(u.def.sight, Math.max(a.range + 3, 7)); }
function prio(e) { if (e.kind === 'bld') return e.def.atk ? 0 : 3; if (e.def.atk && !e.def.worker) return 0; return e.def.worker ? 1 : 2; }
function findTarget(u, range) {
  const a = atkOf(u); if (!a) return null;
  let best = null, bs = 1e9;
  forNear(u.x, u.z, range, e => {
    if (e.team === u.team || e.team < 0 || e.hidden || !canHit(a, e) || !visibleTo(u.team, e)) return;
    if (e.team === 2 && u.team !== 2 && !(e.wild && e.wild.st === 'hunt')) return;
    if (u.team === 2 && e.team === 2) return;
    const d = distEnt(u, e); if (d > range) return;
    let s = d + prio(e) * 6; if (u.focus) s -= (1 - (e.hp + e.sh) / (e.maxhp + e.maxsh)) * 5; if (s < bs) { bs = s; best = e; }
  });
  return best;
}
function dmgCalc(own, t, a) {
  let dmg = a.dmg * (1 + .1 * (own.wl + (own.tier >= 2 ? (own.xl || 0) : 0)));
  if (own.pb && t.def.tags.includes('armored')) dmg += 10;
  if (a.bonus.shield && t.sh > 0) dmg += a.bonus.shield;
  for (const tg of t.def.tags) if (a.bonus[tg]) dmg += a.bonus[tg];
  dmg -= (t.def.armor || 0) + (t.team >= 0 ? G.teams[t.team].up.arm + (t.def.tier >= 2 ? (G.teams[t.team].up.xarm || 0) : 0) : 0) - (t.buffs.armorbreak ? 3 : 0);
  if (t.buffs.guard && a.range > 2.5) dmg -= 2;
  return Math.max(.5, dmg);
}
function applyHit(own, t, a) {
  if (t.dead) return;
  if (a.splash) { splash(own, t.x, t.z, a, t); return; }
  hurt(t, dmgCalc(own, t, a), own);
}
function splash(own, x, z, a, primary) {
  ev({ t: 'fx', n: 'boom', x, z, s: a.splash });
  forNear(x, z, a.splash, e => {
    if (e.team === own.team || e.team < 0 || !canHit(a, e)) return;
    const d = Math.hypot(e.x - x, e.z - z) - (e.size ? e.size / 2 : e.r);
    if (d > a.splash) return;
    hurt(e, dmgCalc(own, e, a) * (d < a.splash * .5 ? 1 : .5), own);
  });
}
function hurt(e, amt, own) {
  if (e.dead) return;
  e.lastHit = G.t;
  if (e.wild && own) wildAlert(e, own);
  if (e.sh > 0) { const s = Math.min(e.sh, amt); e.sh -= s; amt -= s; }
  e.hp -= amt;
  if (e.team === 0 && G.teams[0].human && G.t >= G.teams[0].alertT) { G.teams[0].alertT = G.t + 7; ev({ t: 'alert', x: e.x, z: e.z }); msg(0, e.kind === 'bld' ? '¡Estructuras bajo ataque!' : '¡Unidades bajo ataque!', 'warn'); }
  if (e.kind === 'unit' && !e.def.worker && !e.auto && !e.orders.length && own && G.byId.get(own.id)) e.auto = own.id;
  if (e.hp <= 0) die(e, own);
}
function die(e, own) {
  if (e.dead) return;
  e.dead = true; const T = e.team >= 0 ? G.teams[e.team] : null; extDie(e);
  if (T) { T.st.lost++; if (own && own.team >= 0 && own.team !== e.team) G.teams[own.team].st.kills++; }
  if (e.kind === 'unit') { if (T) T.sup -= e.def.supply; if (e.wild) { wildDied(e, own); } if (T && T.human && e.def.worker && e.orders.some(o => o.t === 'build' && o.b)) msg(e.team, 'Obra sin terminar: manda otro recolector (clic derecho sobre el edificio)', 'warn'); }
  else if (e.kind === 'bld') {
    blockRect(e, -1);
    if (e.geyser) e.geyser.ref = null;
    if (e.def.isGas) for (const r of G.res) if (r.ref === e) r.ref = null;
    if (T) { for (const q of e.queue) if (q.k === 'u') T.sup -= DEFS[q.id].supply; else T.researching[q.id] = false; recount(T); }
    if (e.team === 0 && G.teams[0].human) msg(0, 'Estructura destruida: ' + e.def.name, 'warn');
  }
  ev({ t: 'fx', n: e.kind === 'bld' ? 'bigboom' : 'boom', x: e.x, z: e.z, s: e.kind === 'bld' ? e.size : 1 });
  snd(e.kind === 'bld' ? 'bigboom' : 'boom', e.x, e.z);
}
function fire(u, t, a) {
  const T = G.teams[u.team];
  u.cd = a.cd / (u.buffs.stim ? 1.5 : 1);
  u.face = Math.atan2(t.x - u.x, t.z - u.z);
  const own = { team: u.team, id: u.id, wl: T.up.wpn, xl: T.up.xwpn || 0, tier: u.def.tier || 0, pb: !!u.buffs.prism };
  if (a.proj === 'melee') { applyHit(own, t, a); snd('melee', u.x, u.z); ev({ t: 'fx', n: 'hit', x: t.x, z: t.z }); if (a.suicide) die(u, null); return; }
  G.proj.push({ x: u.x, z: u.z, h: u.def.air ? 2.2 : (u.kind === 'bld' ? 2.2 : 1), t: t.id, tx: t.x, tz: t.z, th: t.def.air ? 2.2 : .9, a, own, type: a.proj, spd: a.spd, life: 0 });
  snd(a.proj === 'shell' ? 'cannon' : 'shot', u.x, u.z);
}
function updProj(dt) {
  for (let i = G.proj.length - 1; i >= 0; i--) {
    const p = G.proj[i], t = G.byId.get(p.t);
    if (t && !t.dead) { p.tx = t.x; p.tz = t.z; p.th = t.def.air ? 2.2 : .9; }
    const dx = p.tx - p.x, dz = p.tz - p.z, d = Math.hypot(dx, dz), st = p.spd * dt; p.life += dt;
    p.h += (p.th - p.h) * Math.min(1, st / Math.max(d, .1));
    if (d <= st + .15 || p.life > 4) {
      if (p.a.splash) splash(p.own, p.tx, p.tz, p.a, t); else if (t && !t.dead) { applyHit(p.own, t, p.a); ev({ t: 'fx', n: 'hit', x: p.tx, z: p.tz }); }
      G.proj.splice(i, 1);
    } else { p.x += dx / d * st; p.z += dz / d * st; }
  }
}
// ataca t; devuelve 0 no pudo, 1 acercándose, 2 en rango
function attackTgt(u, t, dt, chase) {
  const a = atkOf(u); if (!a) return 0;
  const de = distEnt(u, t);
  if (de > a.range) {
    if (!chase) return 0;
    steerTo(u, t.x, t.z, dt, a.range * .85 + u.r + (t.size ? t.size / 2 : t.r)); return 1;
  }
  u.face = angLerp(u.face, Math.atan2(t.x - u.x, t.z - u.z), dt * 14);
  if (u.cd <= 0) fire(u, t, a);
  return 2;
}

/* ---------- Órdenes ---------- */
function giveOrder(units, o, queued) {
  for (const u of units) {
    if (u.dead || u.kind !== 'unit') continue;
    if (u.hidden && !u.inside && !u.wild && u.def.worker) u.hidden = false; // un recolector de gas que recibe otra orden sale del extractor (si no, quedaba oculto e inútil)
    const c = Object.assign({}, o);
    if (queued && u.orders.length) u.orders.push(c); else { u.orders = [c]; u.path = null; u.auto = null; u.hold = false; }
  }
}
function nearBlockedTerr(x, z) { const cx = x | 0, cz = z | 0; for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) { const a = cx + i, b = cz + j; if (a < 0 || b < 0 || a >= MAP || b >= MAP) continue; const t = G.terr[b * MAP + a]; if (t === 1 || t === 2) return true; } return false; }
function nextOrder(u) {
  const o = u.orders.shift(); u.path = null;
  if (o && o.t === 'patrol') u.orders.push({ t: 'patrol', x: o.x0, z: o.z0, x0: o.x, z0: o.z });
}
function nearestHall(team, x, z) {
  let best = null, bd = 1e9;
  for (const e of G.ents) if (!e.dead && e.team === team && e.kind === 'bld' && e.done && e.def.drop) { const d = dist2(x, z, e.x, e.z); if (d < bd) { bd = d; best = e; } }
  return best;
}
function nearestRes(x, z, type, maxd, free) {
  let best = null, bd = maxd * maxd;
  for (const r of G.res) {
    if (r.dead || r.res !== type || r.amt <= 0) continue;
    if (type === 'g' && !(r.ref && r.ref.done && !r.ref.dead)) continue;
    if (free && r.users.length >= (type === 'g' ? 3 : 1)) continue;
    const d = dist2(x, z, r.x, r.z); if (d < bd) { bd = d; best = r; }
  }
  return best;
}
function cmdRight(units, x, z, ent, queued) {
  const mv = [], at = [], wk = [];
  const team = units.length ? units[0].team : 0;
  for (const u of units) if (!u.dead) { if (u.kind === 'bld') { if (u.def.trains.length) { u.rally = ent && ent.kind === 'res' ? { res: ent.id, x: ent.x, z: ent.z } : { x, z }; } continue; } (u.def.worker ? wk : mv).push(u); if (u.def.worker) mv.push(u); }
  const us = units.filter(u => u.kind === 'unit' && !u.dead); if (!us.length) return;
  if (ent && ent.kind !== 'tower' && ent.team >= 0 && ent.team !== team && !ent.hidden) {
    for (const u of us) { if (atkOf(u) && canHit(atkOf(u), ent)) giveOrder([u], { t: 'attack', tgt: ent.id }, queued); else giveOrder([u], { t: 'move', x: ent.x, z: ent.z }, queued); }
    return;
  }
  if (ent && ent.kind === 'res') {
    for (const u of us) { if (u.def.worker) giveOrder([u], { t: 'gather', tgt: ent.id, st: 'go', tm: 0 }, queued); else giveOrder([u], { t: 'move', x: ent.x, z: ent.z }, queued); }
    return;
  }
  if (ent && ent.team === team && ent.kind === 'bld') {
    for (const u of us) {
      if (ent.done && ent.def.nydus && !u.def.air && !u.def.worker) { giveOrder([u], { t: 'nydus', tgt: ent.id }, queued); continue; }
      if (ent.def.cap && canBoard(ent, u)) { giveOrder([u], { t: 'board', tgt: ent.id }, queued); continue; }
      if (u.def.worker && !ent.done && FAC[u.def.faction].build === 'bound') giveOrder([u], { t: 'build', b: ent.id }, queued);
      else if (u.def.worker && u.cargo > 0 && ent.def.drop) giveOrder([u], { t: 'ret' }, queued);
      else if (u.def.worker && FAC[u.def.faction].build === 'bound' && ent.hp < ent.maxhp && ent.done) giveOrder([u], { t: 'repair', tgt: ent.id }, queued);
      else giveOrder([u], { t: 'move', x: ent.x, z: ent.z + ent.size / 2 + 1.2 }, queued);
    }
    return;
  }
  if (ent && ent.team === team && ent.kind === 'unit') {
    for (const u of us) {
      if (ent.def.cap && canBoard(ent, u)) { giveOrder([u], { t: 'board', tgt: ent.id }, queued); continue; }
      if (u.def.worker && FAC[u.def.faction].build === 'bound' && ent.def.tags.includes('mech') && ent.hp < ent.maxhp && ent !== u) giveOrder([u], { t: 'repair', tgt: ent.id }, queued);
      else if (ent !== u) giveOrder([u], { t: 'follow', tgt: ent.id }, queued);
    }
    return;
  }
  giveOrder(us, { t: 'move', x, z }, queued);
  spreadFormation(us, x, z, queued);
}
function spreadFormation(us, x, z, queued) {
  if (us.length < 2 || queued) return;
  const n = us.length, cols = Math.ceil(Math.sqrt(n)), sp = 1.15;
  us.forEach((u, i) => { const o = u.orders[0]; if (!o || o.t !== 'move') return; const cx = i % cols, cz = (i / cols) | 0; const tx = x + (cx - (cols - 1) / 2) * sp, tz = z + (cz - (n / cols - 1) / 2) * sp; if (!blockedAt(tx, tz)) { o.x = tx; o.z = tz; } });
}
function cmdAttackMove(units, x, z, queued) {
  const us = units.filter(u => u.kind === 'unit' && !u.dead);
  giveOrder(us, { t: 'amove', x, z, cur: null }, queued);
  spreadFormation(us, x, z, queued);
  for (const u of us) { const o = u.orders[0]; if (o && o.t === 'amove' && !queued) { /* formación */ } }
}
function cmdStop(units) { for (const u of units) if (u.kind === 'unit') { u.orders = []; u.path = null; u.auto = null; u.hold = false; } }
function cmdHold(units) { for (const u of units) if (u.kind === 'unit') { u.orders = []; u.path = null; u.auto = null; u.hold = true; } }
function cmdPatrol(units, x, z) { for (const u of units) if (u.kind === 'unit' && !u.dead) giveOrder([u], { t: 'patrol', x, z, x0: u.x, z0: u.z }); }

/* ---------- Construcción ---------- */
function geyserNear(x, z) { let b = null, bd = 9; for (const r of G.res) if (r.res === 'g' && !r.ref && dist2(x, z, r.x, r.z) < bd) { bd = dist2(x, z, r.x, r.z); b = r; } return b; }
function powerNear(T, x, z) { for (const e of G.ents) if (!e.dead && e.team === T.id && e.kind === 'bld' && e.done && e.def.power && dist2(x, z, e.x, e.z) <= 6.5 * 6.5) return true; return false; }
function canPlace(T, d, x, z, o) {
  o = o || {}; const F = FAC[d.faction];
  if (d.isGas) { const g = geyserNear(x, z); if (!g) return 'Debe ir sobre un géiser'; if (!o.ai && T.vis[ci(g.x, g.z)] === 0) return 'Zona inexplorada'; return null; }
  const s = d.size, x0 = Math.round(x - s / 2), z0 = Math.round(z - s / 2), gp = o.gap || 0;
  if (x0 < 1 || z0 < 1 || x0 + s > MAP - 1 || z0 + s > MAP - 1) return 'Fuera del mapa';
  for (let cz = z0 - gp; cz < z0 + s + gp; cz++) for (let cx = x0 - gp; cx < x0 + s + gp; cx++) {
    const inside = cx >= x0 && cx < x0 + s && cz >= z0 && cz < z0 + s;
    if (cx < 0 || cz < 0 || cx >= MAP || cz >= MAP) continue;
    const i = cz * MAP + cx;
    if (inside) { if (G.terr[i] === 1 || G.terr[i] === 2) return 'Terreno no apto'; if (!o.ai && T.vis[i] === 0) return 'Zona inexplorada'; }
    if (G.bb[i]) return 'Obstruido';
  }
  if (F.power && !['hall', 'supply'].includes(d.role) && !powerNear(T, x, z)) return 'Requiere energía de un Pilón';
  return null;
}
function snapPos(d, x, z) { return d.size % 2 === 0 ? [Math.round(x), Math.round(z)] : [Math.floor(x) + .5, Math.floor(z) + .5]; }
function cmdBuild(units, defId, x, z, queued) {
  const d = DEFS[defId], ws = units.filter(u => u.kind === 'unit' && u.def.worker && !u.dead); if (!ws.length) return false;
  let w = ws[0], bd = 1e9; for (const u of ws) { const dd = dist2(u.x, u.z, x, z) + u.orders.length * 400; if (dd < bd) { bd = dd; w = u; } }
  let px = x, pz = z;
  if (d.isGas) { const g = geyserNear(x, z); if (!g) return false; px = g.x; pz = g.z; }
  else [px, pz] = snapPos(d, x, z);
  giveOrder([w], { t: 'build', def: defId, x: px, z: pz, b: null }, queued);
  return true;
}
function cancelBuild(b) {
  if (b.done) return; const T = G.teams[b.team];
  T.m += b.def.cost.m * .75; T.g += b.def.cost.g * .75;
  if (b.builder) { const w = G.byId.get(b.builder); if (w && !w.dead) w.orders = w.orders.filter(o => o.b !== b.id); }
  b.dead = true; blockRect(b, -1); if (b.geyser) b.geyser.ref = null; recount(T);
  ev({ t: 'fx', n: 'boom', x: b.x, z: b.z, s: 1 });
}

/* ---------- Producción ---------- */
function canQueue(b, id) {
  const T = G.teams[b.team], d = DEFS[id];
  if (!b.done) return 'Edificio en construcción';
  if (!b.powered) return 'Sin energía';
  if (b.queue.length >= 5) return 'Cola llena';
  if (b.morph || b.addonB) return 'Mejorando…';
  if (d.limit && (G.ents.some(e => !e.dead && e.team === b.team && e.def === d) || G.ents.some(e => !e.dead && e.team === b.team && e.kind === 'bld' && e.queue.some(q => q.id === d.id)))) return 'Límite alcanzado';
  if (!meetReq(T, d.req)) return 'Requiere: ' + reqName(T, d.req);
  if (T.m < d.cost.m) return 'Cristales insuficientes';
  if (T.g < d.cost.g) return 'Plasma insuficiente';
  if (!d.provide && d.supply > 0 && T.sup + d.supply > T.cap + 1e-6) return 'Suministros insuficientes';
  if (FAC[T.faction].larva && b.def.role === 'hall' && !d.nolarva && b.larva <= 0) return 'Sin larvas disponibles';
  return null;
}
function cmdTrain(b, id) {
  const err = canQueue(b, id); if (err) return err;
  const T = G.teams[b.team], d = DEFS[id];
  T.m -= d.cost.m; T.g -= d.cost.g; T.sup += d.supply;
  const it = { k: 'u', id, t: 0, T: d.time, larva: false };
  if (FAC[T.faction].larva && b.def.role === 'hall' && !d.nolarva) { b.larva--; it.larva = true; }
  b.queue.push(it); return null;
}
function canResearch(b, key) {
  const T = G.teams[b.team], U = UPG[key], lv = T.up[key];
  if (!b.done) return 'Edificio en construcción'; if (!b.powered) return 'Sin energía';
  if (lv >= U.max) return 'Completado'; if (T.researching[key]) return 'En investigación';
  if (b.queue.length >= 5) return 'Cola llena';
  const c = U.cost[lv]; if (!meetReq(T, U.req[lv])) return 'Requiere: ' + reqName(T, U.req[lv]);
  if (T.m < c[0]) return 'Cristales insuficientes'; if (T.g < c[1]) return 'Plasma insuficiente';
  return null;
}
function cmdResearch(b, key) {
  const err = canResearch(b, key); if (err) return err;
  const T = G.teams[b.team], lv = T.up[key], c = UPG[key].cost[lv];
  T.m -= c[0]; T.g -= c[1]; T.researching[key] = true;
  b.queue.push({ k: 'r', id: key, t: 0, T: UPG[key].time[lv] }); return null;
}
function cmdCancelQueue(b, idx) {
  const it = b.queue[idx]; if (!it) return; const T = G.teams[b.team];
  if (it.k === 'u') { const d = DEFS[it.id]; T.m += d.cost.m; T.g += d.cost.g; T.sup -= d.supply; if (it.larva) b.larva = Math.min(3, b.larva + 1); }
  else { const c = UPG[it.id].cost[T.up[it.id]]; T.m += c[0]; T.g += c[1]; T.researching[it.id] = false; }
  b.queue.splice(idx, 1);
}
function spawnFromBld(b, it) {
  const T = G.teams[b.team], d = DEFS[it.id], s = b.size / 2 + 1;
  const tgt = b.rally; let a = tgt ? Math.atan2(tgt.z - b.z, tgt.x - b.x) : Math.PI / 2;
  let x = b.x + Math.cos(a) * s, z = b.z + Math.sin(a) * s; if (d.air) { /* ok */ }
  const u = spawnUnit(it.id, b.team, x, z, true); T.st.made++; if (d.provide) recount(T);
  if (d.worker && !(tgt && tgt.res)) { const r = nearestRes(b.x, b.z, 'm', 16, false); if (r) giveOrder([u], { t: 'gather', tgt: r.id, st: 'go', tm: 0 }); }
  else if (tgt) {
    if (tgt.res && d.worker) { const r = G.byId.get(tgt.res); if (r && !r.dead) giveOrder([u], { t: 'gather', tgt: r.id, st: 'go', tm: 0 }); else giveOrder([u], { t: 'move', x: tgt.x, z: tgt.z }); }
    else giveOrder([u], { t: 'move', x: tgt.x, z: tgt.z });
  }
  if (b.team === 0 && T.human) snd('ready', b.x, b.z);
}
function updBld(b, dt) {
  const d = b.def, T = G.teams[b.team], F = FAC[d.faction];
  if (G.t >= b.pwT) { b.pwT = G.t + .5; b.powered = !F.power || ['hall', 'supply', 'gas'].includes(d.role) || powerNear(T, b.x, b.z); }
  if (b.cd > 0) b.cd -= dt;
  if (!b.done) {
    if (b.builder != null && G.t - b.workT > 2) { const bw = G.byId.get(b.builder); if (!bw || bw.dead) b.builder = null; } // el constructor murió: la obra queda libre
    const active = F.build !== 'bound' || (G.t - b.workT < .2);
    if (active) { b.progress += dt / d.time; b.hp = Math.min(d.hp, b.hp + d.hp * .9 * dt / d.time); b.sh = Math.min(d.sh, b.sh + d.sh * .9 * dt / d.time); if (b.progress >= 1) { onBldDone(b); if (b.team === 0 && T.human) { snd('built', b.x, b.z); msg(0, d.name + ' completado', 'ok'); } T.st.built++; } }
    return;
  }
  extBld(b, dt);
  if (d.faction === 'swarm') { b.hp = Math.min(b.maxhp, b.hp + .4 * dt); }
  if (d.sh && G.t - b.lastHit > 7) b.sh = Math.min(d.sh, b.sh + 2 * dt);
  if (F.larva && d.role === 'hall') { if (b.larva < 3) { b.larvaT += dt; if (b.larvaT >= 11) { b.larvaT = 0; b.larva++; } } else b.larvaT = 0; }
  if (b.powered && b.queue.length && !b.morph) {
    const lim = b.addon === 'reactor' ? 2 : 1; let act = 0;
    for (let i = 0; i < b.queue.length; i++) {
      const it = b.queue[i]; if (!it.larva) { if (act >= lim) continue; act++; } it.t += dt * (b.buffs.chrono ? 1.5 : 1);
      if (it.t >= it.T) {
        b.queue.splice(i, 1); i--;
        if (it.k === 'u') spawnFromBld(b, it);
        else { T.up[it.id]++; T.researching[it.id] = false; if (T.human) { msg(b.team, 'Investigación completada: ' + (it.id === 'abil' ? F.up.abil : (F.up[it.id] || F.advName[it.id])), 'ok'); snd('ready', b.x, b.z); } }
      }
    }
  }
  if (d.atk && b.powered) {
    b.scanT -= dt;
    if (b.auto) { const t = G.byId.get(b.auto); if (!t || t.dead || distEnt(b, t) > d.atk.range || !visibleTo(b.team, t)) b.auto = null; }
    if (!b.auto && b.scanT <= 0) { b.scanT = .3; const t = findTarget(b, d.atk.range); if (t) b.auto = t.id; }
    if (b.auto) { const t = G.byId.get(b.auto); if (t && b.cd <= 0) fire(b, t, d.atk); }
  }
}
function atkOfB(b) { return b.def.atk; }

/* ---------- Habilidades ---------- */
function cmdAbility(units, aid, pt, ent) {
  for (const u of units) { if (u.dead || u.kind !== 'unit' || !u.def.abil.includes(aid)) continue; castAbility(u, aid, pt, ent); }
}
function castAbility(u, aid, pt, ent) {
  const T = G.teams[u.team];
  switch (aid) {
    case 'stim': if (!T.up.abil || u.buffs.stim || u.hp <= 11) return; u.hp -= 10; u.buffs.stim = 11; ev({ t: 'fx', n: 'ring', x: u.x, z: u.z, s: 1.2 }); snd('buff', u.x, u.z); break;
    case 'siege': case 'burrow': if (u.trans > 0) return; u.trans = 2; u.path = null; snd('buff', u.x, u.z); break;
    case 'guardian': if (u.energy < 75) return; u.energy -= 75; forNear(u.x, u.z, 5, e => { if (e.team === u.team && e.kind === 'unit') e.buffs.guard = 11; }); ev({ t: 'fx', n: 'ring', x: u.x, z: u.z, s: 5 }); snd('buff', u.x, u.z); break;
    case 'transfuse': if (ent && ent.team === u.team && !ent.dead && ent.kind !== 'res') giveOrder([u], { t: 'cast', a: 'transfuse', tgt: ent.id }); break;
    case 'blink': {
      if (!T.up.abil || u.bcd > G.t || !pt) return;
      const dx = pt.x - u.x, dz = pt.z - u.z, d = Math.hypot(dx, dz) || 1, m = Math.min(7, d);
      for (let k = m; k > 0; k -= .5) { const x = u.x + dx / d * k, z = u.z + dz / d * k; if (!blockedAt(x, z)) { ev({ t: 'fx', n: 'ring', x: u.x, z: u.z, s: 1.2 }); u.x = x; u.z = z; u.px = x; u.pz = z; u.path = null; u.bcd = G.t + 8; ev({ t: 'fx', n: 'ring', x, z, s: 1.2 }); snd('buff', x, z); break; } }
      break;
    }
    default: extCast(u, aid, pt, ent);
  }
}

/* ---------- Unidades ---------- */
function removeSilently(e) {
  e.dead = true; const T = G.teams[e.team]; if (e.kind === 'unit') T.sup -= e.def.supply;
}
function updUnit(u, dt) {
  const d = u.def, T = G.teams[u.team];
  if (extUnitPre(u, dt)) return;
  u.cd = Math.max(0, u.cd - dt);
  for (const k in u.buffs) { u.buffs[k] -= dt; if (u.buffs[k] <= 0) delete u.buffs[k]; }
  if (u.hot) { const h = Math.min(u.hot.left, u.hot.rate * dt); u.hp = Math.min(u.maxhp, u.hp + h); u.hot.left -= h; if (u.hot.left <= 0) u.hot = null; }
  if (d.energy) u.energy = Math.min(200, u.energy + .8 * dt);
  if (d.faction === 'swarm') u.hp = Math.min(u.maxhp, u.hp + .27 * dt);
  if (u.maxsh && G.t - u.lastHit > 7) u.sh = Math.min(u.maxsh, u.sh + 2 * dt);
  if (u.trans > 0) { u.trans -= dt; if (u.trans <= 0) { u.trans = 0; u.sieged = !u.sieged; } return; }
  if (d.healer) healAura(u, dt);
  const o = u.orders[0];
  if (u.sieged && o && ['move', 'amove', 'follow', 'patrol', 'gather', 'build', 'repair'].includes(o.t)) { u.trans = 1.5; u.path = null; return; }
  if (!o) { idleAuto(u, dt); return; }
  /* Destino inalcanzable (isla/lago sin paso): tras 5 s chocando con el terreno se abandona la orden en vez de quedarse en la orilla para siempre */
  if (!d.air && (o.t === 'move' || o.t === 'gather' || o.t === 'follow' || o.t === 'repair' || (o.t === 'build' && !o.b))) {
    if (!u.pg || o.t !== u.pgo || Math.hypot(u.pg.x - u.x, u.pg.z - u.z) > .6) { u.pg = { x: u.x, z: u.z, t: G.t }; u.pgo = o.t; }
    else if (G.t - u.pg.t > 7 && nearBlockedTerr(u.x, u.z)) { const tg = o.tgt ? G.byId.get(o.tgt) : null, tx = tg ? tg.x : o.x, tz = tg ? tg.z : o.z; if (u.unreach && tx !== undefined && Math.hypot(tx - u.x, tz - u.z) > 4.5) u.blkT = 99; }
  }
  if (u.blkT > 5 && !d.air && (o.t === 'move' || o.t === 'gather' || o.t === 'follow' || o.t === 'repair' || (o.t === 'build' && !o.b))) {
    u.blkT = 0; u.pg = null;
    if (o.t === 'gather') { const rr = G.byId.get(o.tgt), ii = rr && rr.users ? rr.users.indexOf(u.id) : -1; if (ii >= 0) rr.users.splice(ii, 1); }
    nextOrder(u); return;
  }
  switch (o.t) {
    case 'move': { const arr = steerTo(u, o.x, o.z, dt, .25); if (arr || (u.stuck > .3 && Math.hypot(o.x - u.x, o.z - u.z) < 3)) nextOrder(u); break; }
    case 'follow': { const t = G.byId.get(o.tgt); if (!t || t.dead) { nextOrder(u); break; } steerTo(u, t.x, t.z, dt, 2.2); if (atkOf(u) && !d.worker) { u.scanT -= dt; if (u.scanT <= 0) { u.scanT = .25; const f = findTarget(u, atkOf(u).range); if (f) attackTgt(u, f, dt, false); } } break; }
    case 'attack': {
      const t = G.byId.get(o.tgt);
      if (!t || t.dead || t.team === u.team || (t.team >= 0 && t.kind !== 'bld' && !visibleTo(u.team, t) && !t.seen[u.team])) { nextOrder(u); break; }
      if (t.kind === 'unit' && !visibleTo(u.team, t)) { nextOrder(u); break; }
      if (!attackTgt(u, t, dt, !u.sieged) && u.sieged) { /* fuera de alcance */ }
      break;
    }
    case 'amove': {
      let t = o.cur ? G.byId.get(o.cur) : null;
      if (t && (t.dead || !visibleTo(u.team, t))) { t = null; o.cur = null; }
      if (!t && atkOf(u) && !d.worker) { u.scanT -= dt; if (u.scanT <= 0) { u.scanT = .15 + G.rng() * .1; const f = findTarget(u, acqRange(u)); if (f) { o.cur = f.id; t = f; } } }
      if (t) attackTgt(u, t, dt, true);
      else { const arr = steerTo(u, o.x, o.z, dt, .4); if (arr || (u.stuck > .3 && Math.hypot(o.x - u.x, o.z - u.z) < 3)) nextOrder(u); }
      break;
    }
    case 'patrol': { const t = findTargetSafe(u); if (t) attackTgt(u, t, dt, true); else if (steerTo(u, o.x, o.z, dt, .4)) nextOrder(u); break; }
    case 'gather': updGather(u, o, dt); break;
    case 'ret': updReturn(u, o, dt); break;
    case 'build': updBuildOrder(u, o, dt); break;
    case 'repair': updRepair(u, o, dt); break;
    case 'cast': {
      const t = G.byId.get(o.tgt); if (!t || t.dead || u.energy < 50) { nextOrder(u); break; }
      if (distEnt(u, t) > 7) { steerTo(u, t.x, t.z, dt, 5); break; }
      if (t.kind === 'unit' && !t.hot) { t.hot = { left: 75, rate: 25 }; u.energy -= 50; ev({ t: 'fx', n: 'ring', x: t.x, z: t.z, s: 1.4 }); snd('buff', t.x, t.z); }
      nextOrder(u); break;
    }
    case 'cast2': updCast(u, o, dt); break;
    case 'board': updBoard(u, o, dt); break;
    case 'nydus': updNydus(u, o, dt); break;
    default: nextOrder(u);
  }
}
function findTargetSafe(u) { const a = atkOf(u); return a && !u.def.worker ? findTarget(u, acqRange(u)) : null; }
function idleAuto(u, dt) {
  const a = atkOf(u), d = u.def;
  if (d.healer && d.role === 'support') { // sigue a heridos
    u.scanT -= dt; if (u.scanT <= 0) { u.scanT = .5; let best = null, bs = 99; forNear(u.x, u.z, 9, e => { if (e.team === u.team && e.kind === 'unit' && e !== u && e.hp < e.maxhp && e.def.tags.includes('bio')) { const s = Math.hypot(e.x - u.x, e.z - u.z); if (s < bs) { bs = s; best = e; } } }); u.healT = best ? best.id : null; }
    const t = u.healT ? G.byId.get(u.healT) : null; if (t && !t.dead && t.hp < t.maxhp && !u.hold) steerTo(u, t.x, t.z, dt, 2); return;
  }
  if (!a || d.worker) return;
  if (u.auto) {
    const t = G.byId.get(u.auto);
    if (!t || t.dead || !visibleTo(u.team, t) || !canHit(a, t) || distEnt(u, t) > acqRange(u) + 4) u.auto = null;
    else { if (u.hold || u.sieged) { if (distEnt(u, t) > a.range) u.auto = null; else attackTgt(u, t, dt, false); } else attackTgt(u, t, dt, true); return; }
  }
  u.scanT -= dt;
  if (u.scanT <= 0) { u.scanT = .2 + G.rng() * .1; const t = findTarget(u, (u.hold || u.sieged) ? a.range : acqRange(u)); if (t) u.auto = t.id; }
}
function healAura(u, dt) {
  if (u.energy < 1) return; let best = null, bs = 2;
  forNear(u.x, u.z, 4, e => { if (e.team === u.team && e.kind === 'unit' && e.hp < e.maxhp && e.def.tags.includes('bio') && e !== u) { const r = e.hp / e.maxhp; if (r < bs && distEnt(u, e) < 3.5) { bs = r; best = e; } } });
  if (best) { const h = Math.min(12 * dt, best.maxhp - best.hp, u.energy * 2); best.hp += h; u.energy -= h * .5; u.healing = G.t; }
}

/* ---- Recolección ---- */
/* Antiatasco de recolectores: separate() puede anular el avance de un recolector atrapado entre otras unidades (u.stuck solo cuenta choques con el terreno,
   así que nunca saltaba). Si en 3 s no avanza ni .6, da un paso lateral de ~1.2 s y vuelve a calcular la ruta. Devuelve true mientras se desplaza de lado. */
function gatherUnstick(u, o, dt) {
  if (o.sd) {
    if (G.t < o.sd.t && Math.hypot(o.sd.x - u.x, o.sd.z - u.z) > .3) { steerTo(u, o.sd.x, o.sd.z, dt, .25); return true; }
    o.sd = null; o.pp = { x: u.x, z: u.z, t: G.t }; u.path = null; return false;
  }
  if (!o.pp || Math.hypot(o.pp.x - u.x, o.pp.z - u.z) > .6) { o.pp = { x: u.x, z: u.z, t: G.t }; return false; }
  if (G.t - o.pp.t < 3) return false;
  o.nst = (o.nst || 0) + 1; o.pp = { x: u.x, z: u.z, t: G.t }; u.path = null;
  const a0 = G.rng() * Math.PI * 2;
  for (let k = 0; k < 8; k++) {
    const a = a0 + k * Math.PI / 4, x = u.x + Math.cos(a) * 1.6, z = u.z + Math.sin(a) * 1.6;
    if (!blockedAt(x, z) && los(u.x, u.z, x, z, .3)) { o.sd = { x, z, t: G.t + 1.5 }; return true; }
  }
  return false;
}
function updGather(u, o, dt) {
  const T = G.teams[u.team];
  let r = G.byId.get(o.tgt);
  if (o.st === 'go' && u.cargo > 0) o.st = 'ret';
  const free = () => { const i = r && r.users.indexOf(u.id); if (r && i >= 0) r.users.splice(i, 1); };
  if (o.st === 'go' || o.st === 'wait') {
    if (!r || r.dead || r.amt <= 0 || (r.res === 'g' && !(r.ref && r.ref.done && !r.ref.dead))) {
      const nr = nearestRes(u.x, u.z, r ? r.res : 'm', 14, false) || nearestRes(u.x, u.z, 'm', 14, false);
      if (nr) { o.tgt = nr.id; r = nr; } else { nextOrder(u); return; }
    }
    u.lastRes = r.id;
    const cap = r.res === 'g' ? 3 : 1;
    if (distEnt(u, r) > .45) {
      if (gatherUnstick(u, o, dt)) return;
      steerTo(u, r.x, r.z, dt, r.size / 2 + u.r + .2);
      if (distEnt(u, r) > .45 && o.nst >= 2) { const alt = nearestRes(u.x, u.z, r.res, 14, true); if (alt && alt !== r) { o.tgt = alt.id; o.nst = 0; o.pp = null; u.path = null; } } // atascado dos veces: prueba otro recurso
      return;
    }
    o.pp = null; o.nst = 0;
    r.users = r.users.filter(id => { const w = G.byId.get(id); return w && !w.dead && w.orders[0] && w.orders[0].st === 'mine' && w.orders[0].tgt === r.id; });
    if (r.users.length >= cap && r.users.indexOf(u.id) < 0) {
      const alt = nearestRes(u.x, u.z, r.res, 9, true); if (alt && alt !== r) { o.tgt = alt.id; return; }
      o.tm += dt; if (o.tm > 3) { o.tm = 0; } return;
    }
    r.users.push(u.id); o.st = 'mine'; o.tm = 0; if (r.res === 'g') u.hidden = true; return;
  }
  if (o.st === 'mine') {
    if (!r || r.dead) { u.hidden = false; o.st = 'go'; return; }
    o.tm += dt;
    const need = r.res === 'g' ? 2 : 2.8;
    u.face = angLerp(u.face, Math.atan2(r.x - u.x, r.z - u.z), dt * 8);
    if (o.tm >= need) {
      const take = Math.min(r.res === 'g' ? 4 : 5, r.amt); r.amt -= take; u.cargo = take; u.cargoType = r.res; o.st = 'ret'; o.tm = 0; u.hidden = false;
      free(); if (r.amt <= 0) { r.dead = true; blockRect({ def: {}, size: r.size, x: r.x, z: r.z }, -1); if (r.ref) r.ref = null; }
    }
    return;
  }
  if (o.st === 'ret') updReturn(u, o, dt);
}
function updReturn(u, o, dt) {
  const T = G.teams[u.team];
  if (u.cargo <= 0) { if (o.t === 'ret') { const r = u.lastRes && G.byId.get(u.lastRes); if (r && !r.dead) { u.orders[0] = { t: 'gather', tgt: r.id, st: 'go', tm: 0 }; } else nextOrder(u); } else o.st = 'go'; return; }
  const h = nearestHall(u.team, u.x, u.z); if (!h) { if (o.t === 'ret') nextOrder(u); return; }
  if (distEnt(u, h) > .6) { if (o.t === 'gather' && gatherUnstick(u, o, dt)) return; steerTo(u, h.x, h.z, dt, h.size / 2 + u.r + .3); return; }
  if (o.t === 'gather') { o.pp = null; o.nst = 0; }
  const amt = u.cargo * T.bonus; if (u.cargoType === 'g') T.g += amt; else T.m += amt; T.st.gathered += amt; u.cargo = 0; u.cargoType = null;
  if (o.t === 'gather') { o.st = 'go'; o.tm = 0; }
}
function updBuildOrder(u, o, dt) {
  const F = FAC[u.def.faction], T = G.teams[u.team];
  if (o.b) {
    const bd = G.byId.get(o.b);
    if (!bd || bd.dead) { nextOrder(u); return; }
    if (bd.done) { finishBuilder(u, bd); return; }
    if (distEnt(u, bd) > .9) { steerTo(u, bd.x, bd.z, dt, bd.size / 2 + u.r + .5); return; }
    bd.workT = G.t; bd.builder = u.id; u.face = angLerp(u.face, Math.atan2(bd.x - u.x, bd.z - u.z), dt * 8); return;
  }
  const d = DEFS[o.def], need = d.size / 2 + 1.3;
  if (Math.hypot(o.x - u.x, o.z - u.z) > need) { steerTo(u, o.x, o.z, dt, need - .3); return; }
  const err = canPlace(T, d, o.x, o.z, { ai: true }) || (meetReq(T, d.req) ? null : 'Requiere: ' + reqName(T, d.req)); // el requisito puede haberse perdido durante el trayecto
  if (err || T.m < d.cost.m || T.g < d.cost.g) { if (T.human) msg(u.team, err || (T.m < d.cost.m ? 'Cristales insuficientes' : 'Plasma insuficiente'), 'warn'); nextOrder(u); return; }
  T.m -= d.cost.m; T.g -= d.cost.g;
  const nb = spawnBld(d.id, u.team, o.x, o.z, false);
  if (d.isGas) { const g = geyserNear(o.x, o.z); if (g) { g.ref = nb; nb.geyser = g; } }
  snd('place', o.x, o.z);
  if (F.build === 'bound') { o.b = nb.id; nb.builder = u.id; }
  else if (F.build === 'morph') { removeSilently(u); }
  else nextOrder(u);
}
function finishBuilder(u, bd) {
  nextOrder(u);
  if (u.orders.length) return;
  if (bd.def.isGas && bd.geyser) { giveOrder([u], { t: 'gather', tgt: bd.geyser.id, st: 'go', tm: 0 }); return; }
  const r = (u.lastRes && G.byId.get(u.lastRes)) || nearestRes(u.x, u.z, 'm', 30, false);
  if (r && !r.dead) giveOrder([u], { t: 'gather', tgt: r.id, st: 'go', tm: 0 });
}
function updRepair(u, o, dt) {
  const t = G.byId.get(o.tgt), T = G.teams[u.team];
  if (!t || t.dead || t.hp >= t.maxhp) { nextOrder(u); return; }
  if (distEnt(u, t) > .9) { steerTo(u, t.x, t.z, dt, (t.size ? t.size / 2 : t.r) + u.r + .5); return; }
  const dh = Math.min(t.maxhp - t.hp, t.maxhp / (t.def.time || 30) * dt), f = dh / t.maxhp, cm = t.def.cost.m * .25 * f, cg = t.def.cost.g * .25 * f;
  if (T.m < cm || T.g < cg) { if (T.human) msg(u.team, 'Recursos insuficientes para reparar', 'warn'); nextOrder(u); return; }
  T.m -= cm; T.g -= cg; t.hp += dh; u.face = angLerp(u.face, Math.atan2(t.x - u.x, t.z - u.z), dt * 8);
}

/* ---------- Torres y separación ---------- */
function updTowers() {
  for (const t of G.towers) {
    let team = -1, mixed = false;
    forNear(t.x, t.z, 3.5, e => { if (e.kind === 'unit' && e.team < 2 && !e.def.air && Math.hypot(e.x - t.x, e.z - t.z) < 3.5) { if (team < 0) team = e.team; else if (team !== e.team) mixed = true; } });
    if (team >= 0 && !mixed && t.owner !== team) { t.owner = team; if (team === 0 && G.teams[0].human) { msg(0, 'Torre de vigía capturada', 'ok'); snd('buff', t.x, t.z); } }
  }
}
function separate() {
  for (const e of G.ents) {
    if (e.dead || e.kind !== 'unit' || e.hidden) continue;
    const air = e.def.air, mvA = e.mv >= G.tick - 1;
    forNear(e.x, e.z, 1.3, v => {
      if (v.kind !== 'unit' || v.id <= e.id || v.hidden || !!v.def.air !== !!air) return;
      let dx = v.x - e.x, dz = v.z - e.z, d = Math.hypot(dx, dz); const m = e.r + v.r;
      if (d >= m) return; if (d < .001) { dx = G.rng() - .5; dz = G.rng() - .5; d = Math.hypot(dx, dz); }
      const mvB = v.mv >= G.tick - 1, push = (m - d), wa = mvA ? .3 : 1, wb = mvB ? .3 : 1, s = wa + wb, nx = dx / d, nz = dz / d;
      const ax = e.x - nx * push * wb / s, az = e.z - nz * push * wb / s, bx = v.x + nx * push * wa / s, bz = v.z + nz * push * wa / s;
      if (air || !blockedAt(ax, az)) { e.x = ax; e.z = az; } if (air || !blockedAt(bx, bz)) { v.x = bx; v.z = bz; }
    });
    if (!air && blockedAt(e.x, e.z)) freeSpot(e);
  }
}

/* ---------- Bucle ---------- */
function step(dt) {
  if (G.over) return;
  G.tick++; G.t += dt; G.pathBudget = MAP > 256 ? 4 : 8;
  for (const e of G.ents) { e.px = e.x; e.pz = e.z; e.pface = e.face; }
  buildHash();
  if (G.tick % 8 === 0) updateVision();
  const n = G.ents.length;
  for (let i = 0; i < n; i++) { const e = G.ents[i]; if (e.dead) continue; if (e.kind === 'unit') { if (e.wild) updWild(e, dt); else updUnit(e, dt); } else if (e.kind === 'bld') updBld(e, dt); }
  updProj(dt); extStep(dt);
  if (G.tick % 5 === 0) for (const T of G.teams) if (T.ai && typeof aiMicro === 'function') aiMicro(T);
  if (G.tick % 6 === 0) updTowers();
  separate();
  if (G.tick % 15 === 0) {
    for (const T of G.teams) if (T.ai && typeof aiThink === 'function') aiTick(T);
    if (G.tick % 30 === 0) for (let k = 0; k < 2; k++) recount(G.teams[k]);
  }
  let w = false;
  for (let i = G.ents.length - 1; i >= 0; i--) if (G.ents[i].dead) { const e = G.ents[i]; G.byId.delete(e.id); G.ents.splice(i, 1); if (e.kind === 'res') { const k = G.res.indexOf(e); if (k >= 0) G.res.splice(k, 1); } w = true; }
  if (G.t >= G.nextCheck) {
    G.nextCheck = G.t + 1;
    const alive = [0, 0]; for (const e of G.ents) if (e.team >= 0 && e.team < 2 && !e.dead && (G.o.scn === 'sk' ? (e.kind === 'unit' && (e.def.atk || e.def.atk2) && !e.def.worker) : e.kind === 'bld')) alive[e.team]++;
    if (!alive[0] || !alive[1]) { G.over = true; G.winner = alive[0] ? 0 : 1; ev({ t: 'over', winner: G.winner }); }
  }
}
function aiTick(T) { T.ai.acc = (T.ai.acc || 0) + .5; if (T.ai.acc >= T.ai.every) { T.ai.acc = 0; aiThink(T); } }
