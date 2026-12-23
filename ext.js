'use strict';
/* ===== FÓSFORO: MECÁNICAS EXTENDIDAS (habilidades, morfeo, anexos, camuflaje, transporte, Nydus) ===== */
const BLINDC = new WeakMap();
function blindAtk(a) { let b = BLINDC.get(a); if (!b) { b = Object.assign({}, a, { range: 1.5 }); BLINDC.set(a, b); } return b; }
const ENEMY = (u, e) => e.team >= 0 && e.team !== u.team && !e.dead;

/* ---------- Cambios de definición ---------- */
function setDef(u, id) {
  const T = G.teams[u.team], o = u.def, d = DEFS[id];
  const rh = u.hp / u.maxhp, rs = u.maxsh ? u.sh / u.maxsh : 1;
  T.sup += d.supply - o.supply;
  u.def = d; u.maxhp = d.hp; u.hp = Math.max(1, d.hp * rh); u.maxsh = d.sh || 0; u.sh = u.maxsh * rs; u.r = d.r || u.r;
  u.sieged = false; u.trans = 0; u.cloakOn = false; u.xf = null; u.mph = null; u.path = null;
  if (d.energy && !u.energy) u.energy = 50;
  if (d.provide !== o.provide) recount(T);
  ev({ t: 'fx', n: 'ring', x: u.x, z: u.z, s: 1.6 });
}
function switchTeam(u, team) {
  const o = G.teams[u.team], n = G.teams[team]; o.sup -= u.def.supply; n.sup += u.def.supply; u.team = team; u.orders = []; u.path = null; u.auto = null;
}

/* ---------- Transporte ---------- */
const paxSize = d => Math.max(1, Math.round(d.supply || 1));
function paxUsed(tr) { let s = 0; for (const id of tr.pax || []) { const c = G.byId.get(id); if (c && !c.dead) s += paxSize(c.def); } return s; }
function canBoard(tr, u) {
  if (!tr.def.cap || tr.dead || u.dead || u.def.air || u.inside || tr === u || tr.team !== u.team) return false;
  if (tr.kind === 'bld' && !tr.done) return false;
  if (tr.def.garrison && (!u.def.tags.includes('bio') || u.def.worker)) return false;
  if (u.def.tags.includes('massive')) return false;
  return paxUsed(tr) + paxSize(u.def) <= tr.def.cap;
}
function boardUnit(tr, u) { (tr.pax = tr.pax || []).push(u.id); u.inside = tr.id; u.hidden = true; u.orders = []; u.path = null; u.x = tr.x; u.z = tr.z; u.px = u.x; u.pz = u.z; }
function unloadAll(tr) {
  for (const id of tr.pax || []) { const c = G.byId.get(id); if (!c || c.dead) continue; c.inside = null; c.hidden = false; c.x = tr.x + (G.rng() - .5) * 2; c.z = tr.z + (G.rng() - .5) * 2 + (tr.size ? tr.size / 2 + .8 : 0); c.px = c.x; c.pz = c.z; freeSpot(c); }
  tr.pax = [];
}

/* ---------- Habilidades ---------- */
function acdOk(u, aid) { return !(u.acd && u.acd[aid] > G.t); }
function extCast(u, aid, pt, ent) {
  const A2 = ABIL[aid]; if (!A2) return;
  if (A2.needs && !G.teams[u.team].up[A2.needs]) return;
  if (A2.kind === 'target' || A2.kind === 'point') {
    if (A2.kind === 'target' && !ent) return; if (A2.kind === 'point' && !pt) return;
    giveOrder([u], { t: 'cast2', a: aid, tgt: ent ? ent.id : 0, x: pt ? pt.x : ent.x, z: pt ? pt.z : ent.z }); return;
  }
  doAbility(u, aid, null, null);
}
function updCast(u, o, dt) {
  const A2 = ABIL[o.a], t = o.tgt ? G.byId.get(o.tgt) : null;
  if (A2.kind === 'target' && (!t || t.dead)) { nextOrder(u); return; }
  const x = t ? t.x : o.x, z = t ? t.z : o.z, rng = A2.range || 6;
  if (Math.hypot(x - u.x, z - u.z) - (t && t.size ? t.size / 2 : 0) > rng) { steerTo(u, x, z, dt, rng * .85); return; }
  doAbility(u, o.a, t, { x, z }); nextOrder(u);
}
function aoeHit(u, A2, x, z) {
  ev({ t: 'fx', n: 'boom', x, z, s: A2.r });
  forNear(x, z, A2.r + 1, e => {
    if (!ENEMY(u, e) || (e.kind !== 'unit' && e.kind !== 'bld') || e.hidden) return;
    if (Math.hypot(e.x - x, e.z - z) - (e.size ? e.size / 2 : e.r) > A2.r) return;
    if (A2.dmg) hurt(e, A2.dmg, { team: u.team, id: u.id });
    if (A2.emp) { e.sh = Math.max(0, e.sh - A2.emp); if (e.energy) e.energy = Math.max(0, e.energy - A2.emp); }
    if (A2.debuff) e.buffs[A2.debuff] = A2.dur;
  });
}
function doAbility(u, aid, t, pt) {
  const A2 = ABIL[aid], T = G.teams[u.team];
  if (!acdOk(u, aid)) return;
  if (A2.energy && aid !== 'cloak' && u.energy < A2.energy) return;
  const spend = () => { if (A2.energy) u.energy -= A2.energy; if (A2.cd) (u.acd = u.acd || {})[aid] = G.t + A2.cd; snd('buff', u.x, u.z); };
  switch (A2.fx || aid) {
    case 'cloak': if (u.cloakOn) u.cloakOn = false; else if (u.energy >= 25) { u.energy -= 25; u.cloakOn = true; } return;
    case 'xform': { const d = DEFS[u.def.xform]; if (!d || (u.def.xformReq && !meetReq(T, u.def.xformReq))) return; u.xf = { to: d.id, t: 2 }; u.orders = []; u.path = null; return; }
    case 'morph': {
      const m = u.def.morph; if (!m || u.mph) return; const d = DEFS[m.to];
      if (!meetReq(T, m.req) || T.m < m.cost.m || T.g < (m.cost.g || 0) || T.sup + d.supply - u.def.supply > T.cap + 1e-6) return;
      T.m -= m.cost.m; T.g -= m.cost.g || 0; u.mph = { to: m.to, t: m.time }; u.orders = []; u.path = null; u.sieged = false; return;
    }
    case 'unload': unloadAll(u); return;
    case 'blink': {
      const dx = pt.x - u.x, dz = pt.z - u.z, d = Math.hypot(dx, dz) || 1, m = Math.min(A2.range, d);
      for (let k = m; k > 0; k -= .5) { const x = u.x + dx / d * k, z = u.z + dz / d * k; if (u.def.air || !blockedAt(x, z)) { ev({ t: 'fx', n: 'ring', x: u.x, z: u.z, s: 1.2 }); u.x = x; u.z = z; u.px = x; u.pz = z; u.path = null; spend(); ev({ t: 'fx', n: 'ring', x, z, s: 1.2 }); break; } }
      return;
    }
    case 'snipe': if (!t || (!A2.any && !t.def.tags.includes('bio'))) return; spend(); ev({ t: 'fx', n: 'hit', x: t.x, z: t.z }); hurt(t, A2.dmg, { team: u.team, id: u.id }); return;
    case 'dot': if (!t) return; spend(); (G.dots = G.dots || []).push({ e: t, dps: A2.dps, until: G.t + A2.dur, own: { team: u.team, id: u.id } }); return;
    case 'stun': if (!t || t.kind !== 'unit' || (A2.mechOnly && !t.def.tags.includes('mech'))) return; spend(); t.buffs.stun = A2.dur; t.orders = []; t.path = null; return;
    case 'summon': { spend(); const s = spawnUnit(A2.unit, u.team, pt.x, pt.z); s.born = G.t; return; }
    case 'aoe': spend(); if (A2.delay) (G.fxq = G.fxq || []).push({ t: G.t + A2.delay, run: () => aoeHit(u, A2, pt.x, pt.z) }); else aoeHit(u, A2, pt.x, pt.z); return;
    case 'zone': spend(); (G.zones = G.zones || []).push({ team: u.team, own: { team: u.team, id: u.id }, x: pt.x, z: pt.z, r: A2.r, dps: A2.dps, until: G.t + A2.dur }); ev({ t: 'fx', n: 'ring', x: pt.x, z: pt.z, s: A2.r * 1.5 }); return;
    case 'feedback': if (!t || t.kind !== 'unit' || !(t.energy > 0)) return; spend(); hurt(t, t.energy * .5, { team: u.team, id: u.id }); t.energy = 0; return;
    case 'mind': if (!t || t.kind !== 'unit' || t.def.tags.includes('massive') || t.team >= 2) return; spend(); t.mindOwner = t.team; t.mindUntil = G.t + A2.dur; switchTeam(t, u.team); return;
    case 'pull': if (!t || t.kind !== 'unit' || t.def.tags.includes('massive')) return; spend(); t.x = u.x + 1.6; t.z = u.z; t.px = t.x; t.pz = t.z; t.path = null; t.buffs.stun = .6; freeSpot(t); return;
    case 'consume': { let b = null, bd = 64; for (const e of G.ents) if (!e.dead && e.team === u.team && e.kind === 'bld' && e.done && e.hp > 80 && dist2(e.x, e.z, u.x, u.z) < bd) { bd = dist2(e.x, e.z, u.x, u.z); b = e; } if (!b) return; b.hp -= 50; u.energy = Math.min(200, u.energy + 50); ev({ t: 'fx', n: 'ring', x: b.x, z: b.z, s: 2 }); return; }
    case 'locusts': spend(); for (let i = 0; i < 2; i++) { const s = spawnUnit('sw_locust', u.team, u.x + Math.sin(u.face) * 2 + i * .6, u.z + Math.cos(u.face) * 2); s.born = G.t; giveOrder([s], { t: 'amove', x: u.x + Math.sin(u.face) * 14, z: u.z + Math.cos(u.face) * 14, cur: null }); } return;
    case 'buff': spend(); u.buffs[A2.buff] = A2.dur; return;
    case 'merge': {
      let p = null, bd = 144; for (const e of G.ents) if (!e.dead && e !== u && e.team === u.team && e.kind === 'unit' && (e.def.id === 'et_ht' || e.def.id === 'et_dt') && !e.inside && dist2(e.x, e.z, u.x, u.z) < bd) { bd = dist2(e.x, e.z, u.x, u.z); p = e; }
      if (!p) return; removeSilently(p); p.dead = true; setDef(u, 'et_archon'); u.hp = u.maxhp; u.sh = u.maxsh; return;
    }
    case 'scan': spend(); (G.scans = G.scans || []).push({ team: u.team, x: pt.x, z: pt.z, r: A2.r, until: G.t + A2.dur }); ev({ t: 'fx', n: 'ring', x: pt.x, z: pt.z, s: A2.r }); return;
    case 'inject': if (!t || t.kind !== 'bld' || t.team !== u.team || t.def.role !== 'hall' || t.injectAt) return; spend(); t.injectAt = G.t + 29; ev({ t: 'fx', n: 'ring', x: t.x, z: t.z, s: 3 }); return;
  }
}
/* habilidades de edificio */
function cmdBldAbility(blds, aid, pt, ent) {
  const A2 = ABIL[aid];
  for (const b of blds) {
    if (b.dead || !b.done || !b.def.abil || !b.def.abil.includes(aid) || (b.energy || 0) < A2.energy) continue;
    const T = G.teams[b.team];
    if (A2.fx === 'mule') { T.m += 225; T.st.gathered += 225; ev({ t: 'fx', n: 'ring', x: b.x, z: b.z, s: 3 }); }
    else if (A2.fx === 'scan') { if (!pt) continue; (G.scans = G.scans || []).push({ team: b.team, x: pt.x, z: pt.z, r: A2.r, until: G.t + A2.dur }); ev({ t: 'fx', n: 'ring', x: pt.x, z: pt.z, s: A2.r }); }
    else if (A2.fx === 'chrono') { if (!ent || ent.team !== b.team || ent.kind !== 'bld') continue; ent.buffs.chrono = 20; ev({ t: 'fx', n: 'ring', x: ent.x, z: ent.z, s: 3 }); }
    b.energy -= A2.energy; snd('buff', b.x, b.z); return true;
  }
  return false;
}

/* ---------- Morfeo de edificios y anexos ---------- */
function morphOptions(b) { const F = FAC[b.def.faction], o = []; for (const k in F.blds) { const d = DEFS[F.blds[k]]; if (d && d.morphFrom && d.morphFrom === b.def.key) o.push(d); } return o; }
function addonOptions(b) { const F = FAC[b.def.faction], o = []; if (b.addon || b.addonB) return o; for (const k in F.blds) { const d = DEFS[F.blds[k]]; if (d && d.addon && d.hostBlds.includes(b.def.key)) o.push(d); } return o; }
function canMorphBld(b, d) {
  const T = G.teams[b.team]; if (!b.done) return 'En construcción'; if (b.morph || b.addonB) return 'Ocupado';
  if (b.queue.length) return 'Vacía la cola primero'; if (!meetReq(T, d.req)) return 'Requiere: ' + reqName(T, d.req);
  if (T.m < d.cost.m) return 'Cristales insuficientes'; if (T.g < d.cost.g) return 'Plasma insuficiente'; return null;
}
function cmdMorphBld(b, d) {
  const e = canMorphBld(b, d); if (e) return e; const T = G.teams[b.team]; T.m -= d.cost.m; T.g -= d.cost.g;
  if (d.addon) b.addonB = { key: d.key, t: 0, T: d.time }; else b.morph = { id: d.id, t: 0, T: d.time }; return null;
}
function extBld(b, dt) {
  const d = b.def, T = G.teams[b.team];
  for (const k in b.buffs) { b.buffs[k] -= dt; if (b.buffs[k] <= 0) delete b.buffs[k]; }
  if (!b.done) return;
  if (d.energy || (d.abil && d.abil.length)) { if (b.energy == null) b.energy = 50; b.energy = Math.min(200, b.energy + .7 * dt); }
  if (b.morph) {
    b.morph.t += dt * (b.buffs.chrono ? 1.5 : 1);
    if (b.morph.t >= b.morph.T) {
      const nd = DEFS[b.morph.id], rh = b.hp / b.maxhp; b.morph = null; b.def = nd; b.maxhp = nd.hp; b.hp = nd.hp * rh; b.maxsh = nd.sh || 0; b.sh = b.maxsh;
      if (nd.energy || (nd.abil && nd.abil.length)) b.energy = Math.max(b.energy || 0, 50);
      recount(T); if (T.human) { msg(b.team, nd.name + ' completado', 'ok'); snd('built', b.x, b.z); }
    }
  }
  if (b.addonB) { b.addonB.t += dt; if (b.addonB.t >= b.addonB.T) { b.addon = b.addonB.key; b.addonB = null; recount(T); if (T.human) { msg(b.team, DEFS[FAC[T.faction].blds[b.addon]].name + ' completado', 'ok'); snd('built', b.x, b.z); } } }
  if (b.injectAt && G.t >= b.injectAt) { b.injectAt = 0; b.larva = Math.min(19, b.larva + 3); ev({ t: 'fx', n: 'ring', x: b.x, z: b.z, s: 3 }); }
  if (d.aura === 'shield' && b.energy > 5) {
    b.auraT = (b.auraT || 0) - dt;
    if (b.auraT <= 0) { b.auraT = .5; let best = null, bs = 0; forNear(b.x, b.z, 6, e => { if (e.team === b.team && e.maxsh && e !== b && e.maxsh - e.sh > bs) { bs = e.maxsh - e.sh; best = e; } }); if (best) { const h = Math.min(bs, 25, b.energy * 3); best.sh += h; b.energy -= h / 3; } }
  }
  if (d.garrison && b.pax && b.pax.length) {
    b.scanT -= dt;
    for (const id of b.pax) { const c = G.byId.get(id); if (!c || c.dead) continue; c.x = b.x; c.z = b.z; c.cd = Math.max(0, c.cd - dt); const a = atkOf(c); if (!a || c.cd > 0) continue; const t = b.scanT <= 0 ? findTarget(c, a.range + 1) : null; if (t) fire(c, t, a); }
    if (b.scanT <= 0) b.scanT = .3;
  }
}

/* ---------- Unidades: hook al inicio de updUnit (devuelve true si ya procesó) ---------- */
function extUnitPre(u, dt) {
  if (u.inside) { const tr = G.byId.get(u.inside); if (!tr || tr.dead) { u.inside = null; u.hidden = false; return false; } u.x = tr.x; u.z = tr.z; return true; }
  const d = u.def;
  if (d.life && u.born == null) u.born = G.t;
  if (d.life && G.t - u.born > d.life) { removeSilently(u); ev({ t: 'fx', n: 'hit', x: u.x, z: u.z }); return true; }
  u.cloaked = !!(d.cloaked || u.cloakOn || (u.sieged && u.trans === 0 && d.burrowHide));
  if (u.cloakOn) { u.energy -= ABIL.cloak.drain * dt; if (u.energy <= 0) { u.energy = 0; u.cloakOn = false; } }
  if (u.sieged && d.regenBur) u.hp = Math.min(u.maxhp, u.hp + d.regenBur * dt);
  if (u.mindUntil && G.t >= u.mindUntil) { switchTeam(u, u.mindOwner); u.mindUntil = 0; }
  if (u.xf) { u.xf.t -= dt; if (u.xf.t <= 0) { const to = u.xf.to; u.xf = null; setDef(u, to); } return true; }
  if (u.mph) { u.mph.t -= dt; if (u.mph.t <= 0) { const to = u.mph.to; u.mph = null; setDef(u, to); } return true; }
  if (u.buffs.stun) return true;
  if (d.immobile) { const a = atkOf(u); u.scanT -= dt; u.cd = Math.max(0, u.cd - dt); if (a && u.scanT <= 0) { u.scanT = .2; const t = findTarget(u, a.range); if (t) { if (u.cd <= 0) fire(u, t, a); } } return true; }
  return false;
}
function updBoard(u, o, dt) {
  const tr = G.byId.get(o.tgt); if (!tr || tr.dead || !canBoard(tr, u)) { nextOrder(u); return; }
  if (distEnt(u, tr) > 1.2) { steerTo(u, tr.x, tr.z, dt, (tr.size ? tr.size / 2 : tr.r) + .8); return; }
  boardUnit(tr, u);
}
function updNydus(u, o, dt) {
  const n = G.byId.get(o.tgt); if (!n || n.dead || !n.done) { nextOrder(u); return; }
  if (distEnt(u, n) > 1.4) { steerTo(u, n.x, n.z, dt, n.size / 2 + .6); return; }
  let ex = null; for (const e of G.ents) if (!e.dead && e.team === u.team && e.kind === 'bld' && e.done && e.def.nydus && e !== n && (!ex || e.id > ex.id)) ex = e;
  if (ex) { u.x = ex.x + (G.rng() - .5) * 2; u.z = ex.z + ex.size / 2 + 1; u.px = u.x; u.pz = u.z; freeSpot(u); ev({ t: 'fx', n: 'ring', x: u.x, z: u.z, s: 1.5 }); }
  nextOrder(u);
}
function extDie(e) {
  if (e.pax && e.pax.length) unloadAll(e);
  if (e.kind === 'unit' && e.def.provide) recount(G.teams[e.team]);
}

/* ---------- Paso global: efectos retardados, zonas, DoT, detección, mejoras ---------- */
function extStep(dt) {
  if (G.fxq) for (let i = G.fxq.length - 1; i >= 0; i--) if (G.t >= G.fxq[i].t) { const f = G.fxq.splice(i, 1)[0]; f.run(); }
  if (G.zones) for (let i = G.zones.length - 1; i >= 0; i--) {
    const z = G.zones[i]; if (G.t >= z.until) { G.zones.splice(i, 1); continue; }
    forNear(z.x, z.z, z.r + 1, e => { if (e.kind === 'unit' && !e.dead && !e.hidden && Math.hypot(e.x - z.x, e.z - z.z) <= z.r) hurt(e, z.dps * dt, z.own); });
  }
  if (G.dots) for (let i = G.dots.length - 1; i >= 0; i--) { const q = G.dots[i]; if (q.e.dead || G.t >= q.until) { G.dots.splice(i, 1); continue; } hurt(q.e, q.dps * dt, q.own); }
  if (G.scans) for (let i = G.scans.length - 1; i >= 0; i--) if (G.t >= G.scans[i].until) G.scans.splice(i, 1);
  if (G.tick % 3 === 0) {
    const mark = (x, z, r, team) => forNear(x, z, r, o => { if (o.cloaked && o.team >= 0 && o.team !== team && Math.hypot(o.x - x, o.z - z) <= r) (o.det = o.det || [0, 0, 0])[team] = G.t + .7; });
    for (const e of G.ents) if (!e.dead && e.def && e.def.detect && !e.inside && (e.kind === 'unit' || (e.kind === 'bld' && e.done)) && e.team >= 0) mark(e.x, e.z, e.def.detect, e.team);
    if (G.scans) for (const s of G.scans) mark(s.x, s.z, s.r, s.team);
  }
}
function extVision() { if (G.scans) for (const s of G.scans) markVis(G.teams[s.team].vis, s.x, s.z, s.r); }
