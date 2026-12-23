'use strict';
/* ===== FÓSFORO: IA ===== */
function aiInit(T, diff) {
  const nnMode = diff === 4; if (nnMode) diff = 2;
  T.ai = { diff, every: [2.5, 1.5, 1, .5][diff], acc: 0, thresh: [14, 22, 30, 36][diff], wave: 0, attacking: false, peak: 0, def: 0, stage: null, lastExp: 0, started: 0,
    scoutU: null, visited: new Set(), huntSite: null, amb: { st: 'none', pt: null, until: 0, ids: [] }, fleeAt: [0, .2, .3, .35][diff], clear: null, retreatT: 0, log: { orders: 0, bad: 0 } };
  T.bonus = [.85, 1, 1.15, 1.45][diff];
  if (nnMode && RL_NET) { T.ai.nn = { net: RL_NET.net, allow: RL_NET.allow || null, horizon: RL_NET.horizon || 600, atkMin: RL_NET.atkMin || 0 }; T.ai.every = 1; T.bonus = 1; T.ai.nnMode = true; }
  else if (nnMode) T.ai.nnMode = true;
}
/* La IA solo conoce lo que su niebla le deja ver: unidades visibles ahora y edificios ya avistados. */
const aiHostile = (T, e) => !e.dead && e.team !== T.id && e.team >= 0 && (e.team < 2 || (e.wild && e.wild.st === 'hunt')) && (e.kind === 'unit' || e.kind === 'bld') && !e.hidden;
const aiSeesNow = (T, e) => visibleTo(T.id, e);
const aiKnownBld = (T, e) => !e.dead && e.kind === 'bld' && e.team >= 0 && e.team !== T.id && (e.seen[T.id] || visibleTo(T.id, e));
function aiForHostile(T, x, z, r, fn) { forNear(x, z, r, e => { if (aiHostile(T, e) && aiSeesNow(T, e) && Math.hypot(e.x - x, e.z - z) <= r) fn(e); }); }
function aiStrength(list) { let s = 0; for (const u of list) s += (u.def.supply || .5) * (.5 + .5 * (u.hp + u.sh) / (u.maxhp + u.maxsh)); return s; }
function aiOrder(T, u, o) { if (o.t === 'attack' || o.t === 'amove') { /* auditoría: la orden debe apoyarse en información visible */ const t = o.tgt ? G.byId.get(o.tgt) : null; T.ai.log.orders++; if (t && !(visibleTo(T.id, t) || (t.kind === 'bld' && t.seen[T.id]))) T.ai.log.bad++; } giveOrder([u], o); }
function aiPlaceSpot(T, d, anchor, opts) {
  const mid = [MAP / 2, MAP / 2], ang = Math.atan2(mid[1] - anchor.z, mid[0] - anchor.x);
  let best = null, bs = 1e9;
  const R = 26, resNear = G.res.filter(r => Math.abs(r.x - anchor.x) < R + 8 && Math.abs(r.z - anchor.z) < R + 8);
  for (let dz = -R; dz <= R; dz += 1) for (let dx = -R; dx <= R; dx += 1) {
    const r = Math.hypot(dx, dz); if (r < d.size / 2 + 4.5 || r > R) continue;
    const [x, z] = snapPos(d, anchor.x + dx, anchor.z + dz);
    let near = 1e9; for (const rs of resNear) near = Math.min(near, Math.hypot(x - rs.x, z - rs.z));
    if (near < 5.5) continue;
    if (canPlace(T, d, x, z, { ai: true, gap: 1 })) continue;
    const da = Math.abs(((Math.atan2(dz, dx) - ang + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
    const s = Math.abs(r - (opts && opts.far || 10)) + da * 2 + G.rng() * 2;
    if (s < bs) { bs = s; best = [x, z]; }
  }
  return best;
}
/* ---------- Mejoras de estrategia (economía multi-base, guarnición, defensa organizada) ---------- */
function aiResLeft(x, z, r) { let s = 0; for (const q of G.res) if (q.res === 'm' && q.amt > 0 && Math.abs(q.x - x) < r + 1 && Math.abs(q.z - z) < r + 1 && Math.hypot(q.x - x, q.z - z) <= r) s += q.amt; return s; }
const aiIsStatic = b => b.kind === 'bld' && (b.def.role === 'turret' || b.def.garrison);
// centro con menos defensas fijas (y más avanzado hacia el frente) donde colocar la siguiente torreta/búnker
function aiDefAnchor(T, halls, blds, main) {
  const sts = blds.filter(aiIsStatic); let best = main, bs = 1e9;
  for (const h of halls) {
    const n = sts.filter(b => Math.hypot(b.x - h.x, b.z - h.z) < 18).length;
    const sc = n * 10 + Math.hypot(h.x - MAP / 2, h.z - MAP / 2) / MAP * 6 + (aiResLeft(h.x, h.z, 14) < 250 ? 15 : 0);
    if (sc < bs) { bs = sc; best = h; }
  }
  return best;
}
// punto exacto del sitio o, si está obstruido por un edificio, el hueco libre más cercano (≤5 casillas)
function aiHallSpot(T, d, site) {
  if (!canPlace(T, d, site.x, site.z, { ai: true })) return [site.x, site.z];
  let best = null, bd = 1e9;
  for (let dz = -5; dz <= 5; dz++) for (let dx = -5; dx <= 5; dx++) {
    const r = Math.hypot(dx, dz); if (r > 5.2 || r >= bd) continue;
    const [x, z] = snapPos(d, site.x + dx, site.z + dz);
    if (!canPlace(T, d, x, z, { ai: true })) { bd = r; best = [x, z]; }
  }
  return best;
}
// yacimiento de minerales explorado más cercano sin enemigos ni fauna conocidos alrededor (para recolectores sin base útil)
// Carga por cristal: obreros con orden de recolección (camino, espera o minando) sobre cada recurso. Evita que los ociosos de una misma pasada se apilen en el mismo cristal.
function aiResLoad(T) { const m = new Map(); for (const w of G.ents) { if (w.dead || w.team !== T.id || !w.def || !w.def.worker) continue; const o = w.orders[0]; if (o && o.t === 'gather' && o.tgt != null) m.set(o.tgt, (m.get(o.tgt) || 0) + 1); } return m; }
// Como nearestRes(free=false) pero prefiere cristales con menos de `cap` obreros asignados; si todos están al tope, el más cercano.
function aiNearestLoad(x, z, maxd, load, cap) {
  let best = null, bd = 1e18, any = null, ad = maxd * maxd;
  for (const r of G.res) {
    if (r.dead || r.res !== 'm' || r.amt <= 0) continue;
    const d = dist2(x, z, r.x, r.z); if (d >= maxd * maxd) continue;
    if (d < ad) { ad = d; any = r; }
    if ((load.get(r.id) || 0) < cap && d < bd) { bd = d; best = r; }
  }
  return best || any;
}
function aiRemotePatch(T, w, A, o) {
  // o (opcional): { halls, maxD: tope de distancia al centro propio más cercano, near: {x,z,r} solo yacimientos junto a un punto, min: mínimo de mineral restante en 8 casillas }
  let best = null, bd = 1e9;
  for (const q of G.res) {
    if (q.res !== 'm' || q.amt <= 0 || T.vis[ci(q.x, q.z)] === 0) continue;
    const d = dist2(w.x, w.z, q.x, q.z) + (A.load ? 400 * (A.load.get(q.id) || 0) : 0); if (d >= bd) continue; // +400 por obrero ya asignado ≈ 20 casillas de penalización
    if (o) {
      if (o.near && Math.hypot(q.x - o.near.x, q.z - o.near.z) > o.near.r) continue;
      if (o.maxD && o.halls && o.halls.length) { let dh = 1e9; for (const h of o.halls) dh = Math.min(dh, Math.hypot(q.x - h.x, q.z - h.z)); if (dh > o.maxD) continue; }
      if (o.min && aiResLeft(q.x, q.z, 8) < o.min) continue;
    }
    let bad = false; forNear(q.x, q.z, 20, e => { if (e.team !== T.id && aiKnownBld(T, e)) bad = true; });
    if (!bad) for (const e of G.ents) if (e.wild && !e.dead && e.seen[T.id] && Math.abs(e.x - q.x) < 16 && Math.abs(e.z - q.z) < 16) { bad = true; break; }
    if (!bad) { bd = d; best = q; }
  }
  return best;
}
/* ---------- Reparación (solo facciones cuyos trabajadores reparan: build === 'bound') ---------- */
function aiRepCands(c, taken) {
  const cand = [];
  for (const b of c.blds) if (b.done && b.hp < b.maxhp * .85 && !taken.has(b.id)) cand.push({ e: b, pr: (b.def.role === 'hall' ? 3 : aiIsStatic(b) ? 4 : 1) + (1 - b.hp / b.maxhp) * 3 });
  for (const u of c.army) if (u.def.tags.includes('mech') && !u.inside && !u.hidden && u.hp < u.maxhp * .8 && !taken.has(u.id) && (u.def.cost.m || 0) >= 75) cand.push({ e: u, pr: 2 + (1 - u.hp / u.maxhp) * 3 });
  return cand.sort((p, q) => q.pr - p.pr);
}
function aiRepDanger(T, e) { let danger = false; aiForHostile(T, e.x, e.z, 10, h => { if (h.kind === 'unit' && h.def.atk) danger = true; }); return danger; } // no se repara bajo fuego directo
function aiRepair(T, c) {
  const A = T.ai, t = G.t; if (t < (A.repT || 0)) return; A.repT = t + 1.5;
  const reps = c.workers.filter(w => w.orders[0] && w.orders[0].t === 'repair');
  const cap = c.cap || Math.max(3, Math.floor(c.workers.length * .22));
  if (reps.length >= cap || T.m < 8) return;
  const taken = new Set(reps.map(w => w.orders[0].tgt)), cand = aiRepCands(c, taken);
  let n = reps.length, started = 0;
  for (const { e } of cand) {
    if (n >= cap || started >= 3) break;
    if (aiRepDanger(T, e)) continue; // la defensa/ejército primero
    const need = e.kind === 'bld' && e.hp < e.maxhp * .5 ? 2 : 1;
    const ws = c.workers.filter(w => !w.cargo && !w.hidden && w !== A.scoutU && (!w.orders[0] || w.orders[0].t === 'gather') && Math.hypot(w.x - e.x, w.z - e.z) < 40).sort((p, q) => dist2(p.x, p.z, e.x, e.z) - dist2(q.x, q.z, e.x, e.z));
    for (let i = 0; i < need && i < ws.length && n < cap; i++) { giveOrder([ws[i]], { t: 'repair', tgt: e.id }); n++; }
    started++;
  }
}
/* Recolector sin ningún recurso que explotar: en vez de quedarse parado repara lo dañado más cercano (hasta 60 casillas; máx. 2 por objetivo, sin cupo global) */
function aiRepairIdle(T, w, c) {
  const cand = c.repC || (c.repC = aiRepCands(c, new Set())); let best = null, bd = 3600;
  for (const { e } of cand) {
    if (e.dead) continue; const d = dist2(w.x, w.z, e.x, e.z); if (d >= bd) continue;
    let n = 0; for (const q of c.workers) { const o = q.orders[0]; if (o && o.t === 'repair' && o.tgt === e.id) n++; }
    if (n >= 2 || aiRepDanger(T, e)) continue; bd = d; best = e;
  }
  if (!best) return false; giveOrder([w], { t: 'repair', tgt: best.id }); return true;
}
// seguimiento del último intento de expansión: si el centro nunca se levantó o fue destruido, el sitio se descarta un tiempo
function aiExpTrack(T) {
  const A = T.ai, t = G.t; if (!A.expTry) return;
  const x = A.expTry, hb = G.ents.find(e => !e.dead && e.team === T.id && e.kind === 'bld' && e.def.role === 'hall' && dist2(e.x, e.z, x.x, x.z) < 100);
  if (hb) { x.seen = true; if (hb.done) A.expTry = null; }
  else if ((x.seen && t - x.t > 5) || t - x.t > 90) { (A.bad = A.bad || {})[x.i] = t + 240; A.expTry = null; }
}
// sitios de expansión: {best, blockedBy (fauna), cands ordenados por distancia}; solo terreno explorado o cercano
function aiExpSites(T, main, urgent, diff) {
  const A = T.ai, t = G.t; let best = null, bd = 1e9, blockedBy = null; const cands = [];
  const pref = A.expPref && A.expPref.until > t ? A.expPref : null;
  for (const s of G.sites) {
    if (G.ents.some(e => !e.dead && e.kind === 'bld' && e.def.role === 'hall' && dist2(e.x, e.z, s.x, s.z) < 64)) continue;
    if (A.bad && A.bad[s.i] > t) continue;
    const dm = Math.hypot(s.x - main.x, s.z - main.z);
    if (T.vis[ci(s.x, s.z)] === 0 && dm > MAP * (urgent ? .3 : .22)) continue;
    if (diff >= 1 && T.vis[ci(s.x, s.z)] !== 0 && aiResLeft(s.x, s.z, 12) < 600) continue; // sitio ya agotado
    let enemyB = false, wild = null; forNear(s.x, s.z, 22, e => { if (e.kind === 'bld' && e.team !== T.id && aiKnownBld(T, e)) enemyB = true; });
    for (const e of G.ents) if (e.wild && !e.dead && e.seen[T.id] && Math.abs(e.x - s.x) < 18 && Math.abs(e.z - s.z) < 18) { wild = e; break; }
    if (enemyB) continue;
    if (wild) { if (!blockedBy || dm < blockedBy.d) blockedBy = { d: dm, s, e: wild }; continue; }
    const pd = pref ? Math.hypot(s.x - pref.x, s.z - pref.z) : 1e9, k = pd < 28 ? pd - 1000 : dm; // con mineros remotos lejanos: primero el sitio junto a su yacimiento
    cands.push({ s, dm, k }); if (k < bd) { bd = k; best = s; }
  }
  cands.sort((p, q) => p.k - q.k);
  return { best, blockedBy, cands: cands.map(c => c.s) };
}
// ordena construir un centro en el mejor sitio libre (o el hueco libre más cercano); devuelve true si dio la orden
function aiExpand(T, workers, exp) {
  const hd = DEFS[FAC[T.faction].blds.hall], A = T.ai;
  for (const site of exp.cands) {
    const sp = aiHallSpot(T, hd, site); if (!sp) continue;
    const ws = workers.filter(w => !w.orders.some(o => o.t === 'build') && !w.hidden).sort((p, q) => (p.cargo > 0) - (q.cargo > 0) || dist2(p.x, p.z, sp[0], sp[1]) - dist2(q.x, q.z, sp[0], sp[1]));
    if (ws[0] && cmdBuild([ws[0]], hd.id, sp[0], sp[1])) { A.lastExp = G.t; A.expTry = { i: site.i, x: site.x, z: site.z, t: G.t, seen: false }; return true; }
  }
  return false;
}
// guarnición de búnkeres: los biológicos de combate cercanos de `pool` entran hasta llenarlos
function aiGarrison(T, blds, army, pool) {
  const bunks = blds.filter(b => b.def.garrison && b.done), used = new Set();
  const cand = pool.filter(u => u.def.atk && u.def.tags.includes('bio') && !u.def.air && u.def.atk.range >= 4 && !u.orders.some(o => o.t === 'board'));
  for (const b of bunks) {
    let free = b.def.cap - paxUsed(b); for (const u of army) if (u.orders.some(o => o.t === 'board' && o.tgt === b.id)) free -= paxSize(u.def);
    if (free <= 0) continue;
    for (const u of cand.slice().sort((p, q) => dist2(p.x, p.z, b.x, b.z) - dist2(q.x, q.z, b.x, b.z))) { if (free <= 0) break; if (used.has(u.id) || !canBoard(b, u) || paxSize(u.def) > free) continue; used.add(u.id); free -= paxSize(u.def); giveOrder([u], { t: 'board', tgt: b.id }); }
  }
}
function aiBuild(T, role, anchor, workers) {
  const F = FAC[T.faction], d = DEFS[F.blds[role]];
  if (T.m < d.cost.m || T.g < d.cost.g || !meetReq(T, d.req)) return false;
  let spot = null;
  if (d.isGas) {
    let best = null, bd = 1e9; for (const r of G.res) if (r.res === 'g' && !r.ref && r.amt > 0) { const dd = dist2(r.x, r.z, anchor.x, anchor.z); if (dd < bd && dd < 18 * 18) { bd = dd; best = r; } }
    if (!best) return false; spot = [best.x, best.z];
  } else {
    let a = anchor;
    if (F.power && !['hall', 'supply'].includes(role)) { const py = G.ents.filter(e => !e.dead && e.team === T.id && e.def.power && e.done); if (!py.length) return false; a = py[(G.rng() * py.length) | 0]; }
    spot = aiPlaceSpot(T, d, a, { far: role === 'supply' ? 13 : 9 }); if (!spot) return false;
  }
  const ws = workers.filter(w => !w.orders.some(o => o.t === 'build')); if (!ws.length) return false;
  ws.sort((p, q) => (p.cargo > 0) - (q.cargo > 0) || dist2(p.x, p.z, spot[0], spot[1]) - dist2(q.x, q.z, spot[0], spot[1]));
  if (!cmdBuild([ws[0]], d.id, spot[0], spot[1])) return false;
  T.m -= 0; return true;
}

/* ---------- Señuelo contra la fauna (kiting): limpiar zonas de recolección y usarla como escudo ---------- */
// La fauna persigue al objetivo más cercano dentro de su correa (leash) y vuelve a casa al perderlo; una unidad rápida
// puede arrastrarla (a) lejos de nuestros recolectores hacia nuestras defensas, o (b) contra el ejército rival que pasa junto a su campamento.
function aiDecoy(T, c) {
  const A = T.ai, t = G.t, halls = c.halls, workers = c.workers;
  let m = A.dc || null, u = m ? G.byId.get(m.id) : null;
  if (m && (!u || u.dead)) { A.dc = m = null; A.dcOff = t + 45; }
  const wild = []; for (const e of G.ents) if (e.wild && !e.dead && !e.hidden && visibleTo(T.id, e)) wild.push(e);
  const near = wild.filter(e => e.wild.st === 'hunt' && (halls.some(h => Math.hypot(e.x - h.x, e.z - h.z) < 22) || workers.some(w => Math.hypot(e.x - w.x, e.z - w.z) < 14)));
  const pickDecoy = (members) => {
    const sp = Math.max(...members.map(e => e.def.speed)) + .25;
    let best = null; for (const q of c.army) { if (q.inside || q.sieged || q === A.scoutU || (q.hp + q.sh) / (q.maxhp + q.maxsh) < .5 || q.def.speed < sp) continue; if (!best || q.def.speed > best.def.speed) best = q; }
    return best;
  };
  if (!m && t >= (A.dcOff || 0) && t >= (A.dcCool || 0)) {
    if (near.length) {
      const pk = near[0].wild.pack, mem = pk.members.filter(e => !e.dead), d = pickDecoy(mem);
      if (d && mem.length) A.dc = m = { id: d.id, mode: 'clear', pk: pk.id, st: 'go', t0: t, until: t + 30 };
    } else if (c.diff >= 2) {
      // escudo: ≥3 enemigos terrestres visibles junto a un campamento de fauna lejos de nuestras bases
      const foes = []; for (const e of G.ents) if (aiHostile(T, e) && e.team < 2 && e.kind === 'unit' && e.def.atk && !e.def.worker && aiSeesNow(T, e)) foes.push(e);
      if (foes.length >= 3) {
        const seenPk = new Set();
        for (const e of wild) { const pk = e.wild.pack; if (seenPk.has(pk.id)) continue; seenPk.add(pk.id);
          if (halls.some(h => Math.hypot(pk.home.x - h.x, pk.home.z - h.z) < 34)) continue;
          const close = foes.filter(f => Math.hypot(f.x - pk.home.x, f.z - pk.home.z) < e.wild.leash + 2);
          if (close.length < 3) continue;
          const mem = pk.members.filter(q => !q.dead), d = mem.length && pickDecoy(mem);
          if (d && Math.hypot(d.x - pk.home.x, d.z - pk.home.z) < 70) { A.dc = m = { id: d.id, mode: 'shield', pk: pk.id, st: 'go', t0: t, until: t + 35 }; break; }
        }
      }
    }
    if (m) u = G.byId.get(m.id);
  }
  if (!m) return null;
  const pk = G.packs.get(m.pk), mem = pk ? pk.members.filter(e => !e.dead) : [];
  const mv = (x, z) => { const o = u.orders[0]; if (!o || o.t !== 'move' || Math.hypot(o.x - x, o.z - z) > 3) giveOrder([u], { t: 'move', x: clamp(x, 3, MAP - 3), z: clamp(z, 3, MAP - 3) }); };
  if (t > m.until && m.st !== 'back') { if (m.mode === 'clear' && near.length) A.dcOff = t + 60; m.st = 'back'; }
  if (m.st === 'go') {
    if (!mem.length) m.st = 'back';
    else {
      let n = mem[0], nd = 1e9; for (const e of mem) { const d = Math.hypot(e.x - u.x, e.z - u.z); if (d < nd) { nd = d; n = e; } }
      if (nd < 6.5) m.st = 'pull'; else mv(n.x, n.z);
    }
  }
  if (m.st === 'pull') {
    let P = null;
    if (m.mode === 'shield') {
      const foes = []; for (const e of G.ents) if (aiHostile(T, e) && e.team < 2 && e.kind === 'unit' && e.def.atk && aiSeesNow(T, e) && Math.hypot(e.x - pk.home.x, e.z - pk.home.z) < 40) foes.push(e);
      if (foes.length) P = { x: foes.reduce((q, e) => q + e.x, 0) / foes.length, z: foes.reduce((q, e) => q + e.z, 0) / foes.length };
      else m.st = 'back';
    } else {
      const ref = near.length ? near[0] : (mem[0] || { x: pk.home.x, z: pk.home.z });
      const h = halls.slice().sort((p, q) => dist2(p.x, p.z, ref.x, ref.z) - dist2(q.x, q.z, ref.x, ref.z))[0] || c.main;
      const sts = c.blds.filter(b => aiIsStatic(b) && b.done && Math.hypot(b.x - h.x, b.z - h.z) < 30);
      if (sts.length) P = { x: sts.reduce((q, b) => q + b.x, 0) / sts.length, z: sts.reduce((q, b) => q + b.z, 0) / sts.length };
      else { const L = Math.hypot(pk.home.x - h.x, pk.home.z - h.z) || 1, lk = (mem[0] ? mem[0].wild.leash : 24) * .8; P = { x: pk.home.x + (pk.home.x - h.x) / L * lk, z: pk.home.z + (pk.home.z - h.z) / L * lk }; }
      if (!near.length && t - m.t0 > 6) m.st = 'back'; // la zona ya está libre
    }
    if (P && m.st === 'pull') { if (Math.hypot(u.x - P.x, u.z - P.z) < 5) { if (m.mode === 'shield' || !near.length) m.st = 'back'; else mv(P.x + (G.rng() - .5) * 6, P.z + (G.rng() - .5) * 6); } else mv(P.x, P.z); }
  }
  if (m.st === 'back') {
    const st = A.stage || c.main; mv(st.x, st.z);
    if (Math.hypot(u.x - st.x, u.z - st.z) < 8 || t > m.until + 20) { A.dc = null; A.dcCool = t + (m.mode === 'shield' ? 70 : 20); }
  }
  return m;
}
/* Reserva de fondos: en facciones que construyen «en el sitio» el coste se cobra al LLEGAR el obrero. Sin reserva, la IA gastaba ese dinero en
   unidades mientras el obrero caminaba (sobre todo hacia expansiones lejanas), la orden caía en silencio al llegar sin fondos, el sitio se
   marcaba como «malo» 240 s y la economía se quedaba parada. Mientras dura el pensamiento de la IA, los costes de las construcciones ya ordenadas
   y aún no colocadas se descuentan del saldo visible. */
/* Obras abandonadas (facciones que construyen sobre el terreno): si el obrero que construía muere, el edificio queda a medias y nadie lo retomaba
   (bloqueaba el solar o el géiser y contaba como «ya tengo uno»). Se manda al obrero libre más cercano (≤90 casillas) a continuar. */
function aiResumeBuilds(T, workers) {
  if (!FAC[T.faction] || FAC[T.faction].build !== 'bound') return 0;
  const taken = new Set(); for (const w of workers) for (const o of w.orders) if (o.t === 'build' && o.b) taken.add(o.b);
  let n = 0;
  for (const b of G.ents) {
    if (b.dead || b.team !== T.id || b.kind !== 'bld' || b.done || taken.has(b.id)) continue;
    let best = null, bd = 90 * 90;
    for (const w of workers) { if (w.dead || w.hidden || w.orders.some(o => o.t === 'build')) continue; const d = dist2(w.x, w.z, b.x, b.z) + (w.cargo > 0 ? 400 : 0); if (d < bd) { bd = d; best = w; } }
    if (best) { giveOrder([best], { t: 'build', b: b.id }); taken.add(b.id); n++; }
  }
  return n;
}
function aiThink(T) {
  let rm = 0, rg = 0;
  if (T.ai.diff >= 1 && !T.ai.nn && FAC[T.faction].build === 'bound') { // la IA neuronal ya descuenta lo reservado en RL.reserved(): no restarlo dos veces
    for (const w of G.ents) if (!w.dead && w.team === T.id && w.kind === 'unit' && w.def.worker) { const o = w.orders[0]; if (o && o.t === 'build' && !o.b) { const d = DEFS[o.def]; rm += d.cost.m; rg += d.cost.g; } }
    rm = Math.min(rm, Math.max(0, T.m)); rg = Math.min(rg, Math.max(0, T.g)); T.m -= rm; T.g -= rg;
  }
  try { return aiThink0(T); } finally { T.m += rm; T.g += rg; }
}
function aiThink0(T) {
  if (T.ai.nn && T.ai.nn.net) { rlThink(T); return; }
  const A = T.ai, F = FAC[T.faction], diff = A.diff, enemy = G.teams[1 - T.id];
  const mine = G.ents.filter(e => !e.dead && e.team === T.id);
  const blds = mine.filter(e => e.kind === 'bld'), units = mine.filter(e => e.kind === 'unit');
  const workers = units.filter(u => u.def.worker), army = units.filter(u => !u.def.worker && !u.inside && !u.evac && !u.evacBy && !(u.landed > G.t));
  const halls = blds.filter(b => b.def.role === 'hall' && b.done);
  const rt = diff >= 1 && halls.length ? aiRoute(T, halls[0]) : null, airMode = !!(rt && rt.air); // mapa sin ruta terrestre útil al enemigo: guerra aérea y desembarcos
  if (!halls.length) { if (blds.length && workers.length) { /* reconstruir */ const h = DEFS[F.blds.hall]; if (T.m >= h.cost.m) { const w = workers[0]; const s = aiPlaceSpot(T, h, w, { far: 6 }); if (s) cmdBuild([w], h.id, s[0], s[1]); } } return; }
  const main = halls[0];
  const cnt = {}; for (const b of blds) cnt[b.def.role] = (cnt[b.def.role] || 0) + 1;
  aiResumeBuilds(T, workers);
  // construcciones que no llegan a colocarse (solar ocupado por unidades propias, camino imposible…): a los 40 s se cancelan para no bloquear
  // para siempre la cola de suministros/edificios (con el ejército parado en el punto de reunión el bloqueo era permanente)
  for (const w of workers) { const o = w.orders.find(q => q.t === 'build' && !q.b); if (!o) { w.bSince = 0; continue; } if (!w.bSince || w.bSinceO !== o) { w.bSince = G.t; w.bSinceO = o; } else if (G.t - w.bSince > 40) { w.orders = w.orders.filter(q => q !== o); w.path = null; w.bSince = 0; } }
  const pendingB = {}; for (const w of workers) for (const o of w.orders) if (o.t === 'build' && !o.b) { const r = DEFS[o.def].role; pendingB[r] = (pendingB[r] || 0) + 1; }
  const have = r => (cnt[r] || 0) + (pendingB[r] || 0);
  const done = r => T.bc[r] || 0;
  const gasTaken = blds.filter(b => b.def.isGas && b.done).length;
  const supBuilding = blds.some(b => b.def.role === 'supply' && !b.done) || pendingB.supply;
  // --- trabajadores ---
  // bases productivas = con minerales restantes; los centros agotados no cuentan para trabajadores ni expansión
  const t = G.t;
  const hallLeft = new Map(halls.map(h => [h, aiResLeft(h.x, h.z, 14)]));
  const prod = halls.filter(h => hallLeft.get(h) > 250), prodN = prod.length, depleted = halls.length - prodN;
  const lowBase = prod.some(h => hallLeft.get(h) < 2200) || depleted > 0;
  const wantW = Math.min([22, 34, 46, 56][diff], Math.max(1, prodN) * 16 + gasTaken * 3);
  const wq = blds.reduce((s, b) => s + b.queue.filter(q => q.id === F.units.worker).length, 0);
  if (workers.length + wq < wantW && !(diff >= 1 && (A.noWork || 0) >= 3)) for (const h of halls) { if (h.queue.length < 2 && !cmdTrain(h, F.units.worker)) break; }
  // inactivos a minar
  const hallDist = (x, z) => { let d = 1e9; for (const h of halls) d = Math.min(d, Math.hypot(x - h.x, z - h.z)); return d; };
  let remoteN = 0, farN = 0, fx = 0, fz = 0; // mineros remotos y, entre ellos, los que trabajan a >22 casillas de un centro (viajes largos)
  for (const w of workers) { const o = w.orders[0]; if (o && o.t === 'gather') { const q = G.byId.get(o.tgt); if (q && q.res === 'm') { const dh = hallDist(q.x, q.z); if (dh > 15) { remoteN++; if (dh > 22) { farN++; fx += q.x; fz += q.z; } } } } }
  const miners = new Map(); for (const h of halls) miners.set(h, 0);
  for (const w of workers) { const o = w.orders[0]; if (o && o.t === 'gather') { const r = G.byId.get(o.tgt); if (r && r.res === 'm') for (const h of halls) if (Math.hypot(r.x - h.x, r.z - h.z) <= 15) { miners.set(h, miners.get(h) + 1); break; } } }
  if (A.scoutU && A.scoutU.dead) A.scoutOff = G.t + 25;
  // A) órdenes de recolección inválidas (recurso agotado o desaparecido) → el recolector pasa a ocioso y entra en la cascada de esta misma pasada.
  //    El motor solo re-busca a ≤14 casillas del propio recolector; si no hay nada ahí, la orden quedaba colgada.
  if (diff >= 1) for (const w of workers) { const o = w.orders[0]; if (!o || o.t !== 'gather' || w.hidden || w.cargo > 0 || w === A.scoutU) continue; const r = G.byId.get(o.tgt); if (!r || r.dead || r.amt <= 0) { w.orders.length = 0; w.path = null; } }
  // B) mineros remotos que van de camino (sin carga) vuelven a una base productiva si ya hay mineral libre cerca de ella (nuevo centro, patches liberados…)
  const load = aiResLoad(T); A.load = load;
  if (diff >= 1 && prod.length && t - (A.orphT || 0) > 8) {
    A.orphT = t;
    for (const w of workers) {
      const o = w.orders[0]; if (!o || o.t !== 'gather' || o.st === 'mine' || w.cargo > 0 || w.hidden || w === A.scoutU) continue;
      const q = G.byId.get(o.tgt); if (!q || q.res !== 'm' || hallDist(q.x, q.z) <= 20) continue;
      const p = prod.filter(h => miners.get(h) < 14).sort((u, v) => dist2(w.x, w.z, u.x, u.z) - dist2(w.x, w.z, v.x, v.z))[0], r = p && aiNearestLoad(p.x, p.z, 20, load, 2);
      if (r) { giveOrder([w], { t: 'gather', tgt: r.id, st: 'go', tm: 0 }); load.set(r.id, (load.get(r.id) || 0) + 1); miners.set(p, miners.get(p) + 1); remoteN--; }
    }
  }
  // C/D/E) cascada del ocioso: base productiva (radio 14, luego 20) → yacimiento remoto LIMITADO (distancia y cupo; con una expansión en marcha, solo junto a ella) → reparar → esperar
  const expBusy = !!A.expTry || !!pendingB.hall || blds.some(b => b.def.role === 'hall' && !b.done);
  const remoteCap = diff < 1 ? 12 : (expBusy || A.savingPrev) ? 3 : prodN === 0 ? 10 : 5, maxD = 36 + 14 * (MAPK - 1);
  const rc = { workers, blds, army }; let noWork = 0;
  for (const w of workers) if (!w.orders.length && !w.hidden && w !== A.scoutU) {
    if (diff < 1) { // diff 0 conserva el comportamiento original
      const h0 = nearestHall(T.id, w.x, w.z), r0 = h0 && nearestRes(h0.x, h0.z, 'm', 14, false);
      if (r0) giveOrder([w], { t: 'gather', tgt: r0.id, st: 'go', tm: 0 }); continue;
    }
    // ir a la base productiva más cercana y no saturada; si ninguna tiene mineral a ≤14, ampliar a 20
    const order = (prod.length ? prod : halls).slice().sort((p, q) => (Math.hypot(w.x - p.x, w.z - p.z) + 1.5 * Math.max(0, (miners.get(p) || 0) - 16)) - (Math.hypot(w.x - q.x, w.z - q.z) + 1.5 * Math.max(0, (miners.get(q) || 0) - 16)));
    let r = null, hh = null;
    for (const R of [14, 20]) { for (const p of order) { const q = aiNearestLoad(p.x, p.z, R, load, 2); if (q) { r = q; hh = p; break; } } if (r) break; }
    if (r) { giveOrder([w], { t: 'gather', tgt: r.id, st: 'go', tm: 0 }); load.set(r.id, (load.get(r.id) || 0) + 1); if (miners.has(hh)) miners.set(hh, miners.get(hh) + 1); continue; }
    if (remoteN < remoteCap) {
      const near = A.expTry && expBusy ? { x: A.expTry.x, z: A.expTry.z, r: 22 } : null;
      // primero yacimientos a distancia razonable de un centro; si no hay otra cosa, uno lejano (mejor un viaje largo que quedarse parado) y se pide un centro junto a él
      const q = aiRemotePatch(T, w, A, { halls, maxD, near, min: 150 }) || (!near && aiRemotePatch(T, w, A, { min: 150 }));
      if (q) { giveOrder([w], { t: 'gather', tgt: q.id, st: 'go', tm: 0 }); load.set(q.id, (load.get(q.id) || 0) + 1); remoteN++; continue; }
    }
    if (FAC[T.faction].build === 'bound' && aiRepairIdle(T, w, rc)) continue;
    noWork++;
  }
  // un yacimiento abundante lejos de todo centro, o trabajadores sin nada que hacer, piden un centro nuevo junto a ese yacimiento (la IA superior decide y lo ordena)
  A.noWork = noWork;
  const remoteDemand = diff >= 1 && (farN >= 3 || noWork >= 3);
  if (remoteDemand && farN >= 3) A.expPref = { x: fx / farN, z: fz / farN, until: t + 60 };
  // reequilibrio: si una base productiva está infrautilizada y otra saturada, se traslada parte de los recolectores
  if (diff >= 1 && prod.length >= 2 && t - (A.balT || 0) > 12) {
    A.balT = t;
    const lo = prod.slice().sort((p, q) => miners.get(p) - miners.get(q))[0], hi = prod.slice().sort((p, q) => miners.get(q) - miners.get(p))[0];
    if (lo !== hi && miners.get(lo) <= 10 && miners.get(hi) >= miners.get(lo) + 8) {
      const r = nearestRes(lo.x, lo.z, 'm', 14, false);
      const mv = workers.filter(w => { const o = w.orders[0]; if (!o || o.t !== 'gather' || w.cargo) return false; const q = G.byId.get(o.tgt); return q && q.res === 'm' && Math.hypot(q.x - hi.x, q.z - hi.z) <= 15; }).slice(0, Math.min(6, Math.floor((miners.get(hi) - miners.get(lo)) / 2)));
      if (r) for (const w of mv) giveOrder([w], { t: 'gather', tgt: r.id, st: 'go', tm: 0 });
    }
  }
  if (diff >= 1 && FAC[T.faction].build === 'bound') aiRepair(T, { workers, blds, army });
  // gas
  for (const b of blds) if (b.def.isGas && b.done && b.geyser) {
    const g = b.geyser, onGas = workers.filter(w => w.orders[0] && w.orders[0].tgt === g.id).length;
    const glut = diff >= 1 && T.g > 400 && T.m < T.g * .4; // exceso de gas con minerales escasos: los recolectores vuelven a minerales
    if (glut) { const r = nearestRes(b.x, b.z, 'm', 20, false); if (r) for (const w of workers) if (w.orders[0] && w.orders[0].tgt === g.id && !w.cargo) giveOrder([w], { t: 'gather', tgt: r.id, st: 'go', tm: 0 }); continue; }
    if (onGas < 3) { const cand = workers.filter(w => w.orders[0] && w.orders[0].t === 'gather' && w.orders[0].tgt !== g.id && !w.cargo).sort((p, q) => dist2(p.x, p.z, g.x, g.z) - dist2(q.x, q.z, g.x, g.z)); for (let i = 0; i < 3 - onGas && i < cand.length; i++) giveOrder([cand[i]], { t: 'gather', tgt: g.id, st: 'go', tm: 0 }); }
  }
  // --- suministros ---
  const margin = 4 + halls.length * 2 + (done('barracks') + done('factory') + done('airport')) * 1;
  if (F.larva) { const ovq = blds.reduce((s, b) => s + b.queue.filter(q => q.id === F.units.overlord).length, 0); if (T.sup > T.cap - margin - 2 && T.cap < 200 && ovq < (halls.length > 2 ? 2 : 1)) for (const h of halls) if (!cmdTrain(h, F.units.overlord)) break; }
  else if (T.sup > T.cap - margin && T.cap < 200 && !supBuilding && T.m >= DEFS[F.blds.supply].cost.m) aiBuild(T, 'supply', main, workers);
  // --- expansión: elección del sitio (antes de gastar) y ahorro para el centro cuando la base se agota ---
  const expT = [540, 330, 240, 170][diff], hallCost = DEFS[F.blds.hall].cost.m, urgent = diff >= 1 && (lowBase || remoteDemand);
  aiExpTrack(T);
  let expSite = null, saving = false;
  if ((t > expT || urgent) && prodN + (pendingB.hall || 0) < [1, 2, 3, 4][diff] + (urgent ? 1 : 0) && halls.length < 12 && t - A.lastExp > (urgent ? 25 : 60) && workers.length >= (urgent ? 8 : 14)) {
    expSite = aiExpSites(T, main, urgent, diff); const best = expSite.best, blockedBy = expSite.blockedBy;
    // ahorro: con la base agotada o a punto de agotarse, no se gasta en otra cosa hasta poder pagar el centro
    if (best && urgent && (prodN === 0 || army.length >= 8) && T.m < hallCost && !(A.def > t)) saving = true;
    if (!best) expSite = blockedBy ? expSite : null;
  }
  A.savingPrev = saving;
  // --- estructuras ---
  const nb = done('barracks');
  // base (≠ principal) con géiser libre cerca y recursos aún en pie: ahí se coloca la siguiente refinería
  const gasHall = diff >= 1 && nb >= 1 && gasTaken >= 1 ? halls.slice(1).find(h => aiResLeft(h.x, h.z, 14) >= 250 && G.res.some(r => r.res === 'g' && !r.ref && r.amt > 0 && dist2(r.x, r.z, h.x, h.z) < 18 * 18)) : null;
  const rules = [
    ['barracks', () => have('barracks') < 1 && workers.length >= 12],
    ['gas', () => have('gas') < 1 && nb >= 1],
    ['barracks', () => diff >= 1 && have('barracks') < 2 && done('lab') >= 1],
    ['lab', () => have('lab') < 1 && gasTaken >= 1],
    ['factory', () => have('factory') < 1 && done('lab') >= 1 && gasTaken >= 1],
    ['gas', () => have('gas') < 2 && have('factory') >= 1],
    ['airport', () => (diff >= 1 && have('airport') < 1 && done('factory') >= 1) || (airMode && have('airport') < 1 && nb >= 1 && gasTaken >= 1)],
    ['airport', () => airMode && have('airport') < 3 && done('airport') >= 1 && T.m > 350],
    ['factory', () => airMode && have('factory') < 1 && F.units.prism && gasTaken >= 1 && nb >= 1],
    ['gas', () => halls.length >= 2 && have('gas') < 4],
    // refinerías en las bases nuevas (antes solo se buscaban géiseres junto al centro principal)
    ['gas', () => !!gasHall && gasTaken < Math.min(halls.length * 2, 8) && !(pendingB.gas > 0) && T.g < 500, gasHall],
    ['barracks', () => have('barracks') < [1, 2, 3, 4][diff] + (halls.length >= 2 ? 1 : 0) && workers.length >= 24],
    ['factory', () => diff >= 2 && have('factory') < 2 && T.m > 400],
    ['airport', () => diff >= 2 && have('airport') < 2 && T.m > 500],
    ['turret', () => diff >= 1 && have('turret') < Math.min(8, halls.length * (diff >= 2 ? 2 : 1)) && t > 240],
    ['bunker', () => diff >= 1 && !!F.blds.bunker && t > 240 && done('barracks') >= 1 && T.m > 200 && army.length >= 4 && have('bunker') < Math.min(halls.length, diff >= 3 ? 3 : 2)],
  ];
  const defAnchor = diff >= 1 ? aiDefAnchor(T, halls, blds, main) : main;
  const tryExp = () => {
    if (expSite && expSite.best && T.m >= hallCost) return aiExpand(T, workers, expSite);
    if (expSite && !expSite.best && expSite.blockedBy && !A.clear) A.clear = { x: expSite.blockedBy.e.x, z: expSite.blockedBy.e.z, until: t + (urgent ? 150 : 90) };
    return false;
  };
  let built = 0;
  if (urgent && T.m >= hallCost && tryExp()) built++;
  if (saving) built = 1;
  for (const [role, cond, anc] of rules) { if (built) break; if (cond() && aiBuild(T, role, anc || (role === 'turret' || role === 'bunker' ? defAnchor : main), workers)) built++; }
  if (!built && aiTech(T, F, { blds, halls, workers, have, done, gasTaken, diff, t, main, army, cnt })) built++;
  if (!built) tryExp();
  // --- investigación ---
  if (!saving) aiLabResearch(blds, diff);
  // --- producción ---
  const comp = { trooper: 5, brawler: 3, support: 1, tank: 2.2, air: 1.5 };
  const armyCnt = {}; for (const u of army) armyCnt[u.def.id] = (armyCnt[u.def.id] || 0) + 1;
  for (const u of units) if (u.inside && !u.def.worker) armyCnt[u.def.id] = (armyCnt[u.def.id] || 0) + 1;
  for (const b of blds) for (const q of b.queue) if (q.k === 'u') armyCnt[q.id] = (armyCnt[q.id] || 0) + 1;
  if (!saving) aiMorphs(T, F, army, armyCnt, blds);
  // los edificios con unidades de mayor nivel producen primero y, si les falta dinero, reservan para su unidad cara: antes las unidades baratas del cuartel
  // se lo llevaban todo y fábricas/aeropuertos casi nunca producían (ni Inmortales, ni Colosos, ni Thor…).
  const premTier = b => { let m = 0; for (const id of b.def.trains) { const d = DEFS[id]; if (!d.worker && meetReq(T, d.req) && (!d.limit || !armyCnt[d.id])) m = Math.max(m, d.tier || 0); } return m; };
  const prodOrder = diff >= 1 ? blds.map(b => [b, b.done && b.def.trains.length ? premTier(b) : 0]).sort((p, q) => q[1] - p[1]).map(p => p[0]) : blds;
  if (A.resv && (A.resv.until < t || saving)) A.resv = null;
  for (const b of prodOrder) {
    if (!b.done || !b.powered || !b.def.trains.length) continue;
    if (b.def.role === 'hall' && !F.larva) continue;
    if (saving && army.length >= 6) continue;
    if (b.queue.length >= (diff >= 2 ? 3 : 2)) continue;
    const opts = b.def.trains.map(id => DEFS[id]).filter(d => !d.worker && meetReq(T, d.req) && (!d.limit || !armyCnt[d.id]));
    if (!opts.length) continue;
    let tot = 0; const w = opts.map(d => { const x = aiWeight(T, d, army, armyCnt, comp, diff); tot += x; return x; });
    if (tot <= 0) continue;
    let r = G.rng() * tot, pick = opts[0]; for (let i = 0; i < opts.length; i++) { r -= w[i]; if (r <= 0) { pick = opts[i]; break; } }
    if (diff >= 1) {
      const rv = A.resv, cheap = (pick.tier || 0) < 2;
      if (cheap) { if (rv && rv.id !== b.id && (T.m - rv.m < pick.cost.m || T.g - rv.g < pick.cost.g)) continue; } // respeta la reserva de una unidad cara
      else if (T.m < pick.cost.m || T.g < pick.cost.g) {
        if (!(A.resvOff > t) && T.g >= pick.cost.g * .6) { // falta sobre todo mineral: se reserva (máx. 45 s; luego 60 s de pausa para no bloquear la economía)
          if (!rv) A.resv = { id: b.id, m: pick.cost.m, g: pick.cost.g, until: t + 3, t0: t };
          else if (rv.id === b.id) { rv.until = t + 3; rv.m = pick.cost.m; rv.g = pick.cost.g; if (t - rv.t0 > 45) { A.resv = null; A.resvOff = t + 60; } }
        }
        continue;
      }
    }
    if (!cmdTrain(b, pick.id) && A.resv && A.resv.id === b.id) A.resv = null;
    // en Enjambre priorizar trabajadores si hay pocos
  }
  // --- ejército: roles (explorador, defensa, emboscada, ataque) ---
  const stage = A.stage || (A.stage = { x: clamp(main.x + (MAP / 2 - main.x) * .28, 6, MAP - 6), z: clamp(main.z + (MAP / 2 - main.z) * .28, 6, MAP - 6) });
  // punto de reunión defensivo: delante del centro más avanzado (donde están torretas/búnkeres), no un punto fijo
  if (diff >= 1 && halls.length >= 2 && t >= (A.stageT || 0)) {
    A.stageT = t + 15;
    const fr = halls.filter(h => aiResLeft(h.x, h.z, 14) > 250).sort((p, q) => Math.hypot(p.x - MAP / 2, p.z - MAP / 2) - Math.hypot(q.x - MAP / 2, q.z - MAP / 2))[0] || main;
    const sts = blds.filter(b => aiIsStatic(b) && b.done && Math.hypot(b.x - fr.x, b.z - fr.z) < 18);
    const ax = sts.length ? sts.reduce((q, b) => q + b.x, 0) / sts.length : fr.x, az = sts.length ? sts.reduce((q, b) => q + b.z, 0) / sts.length : fr.z;
    const a2 = Math.atan2(MAP / 2 - az, MAP / 2 - ax);
    stage.x = clamp(ax + Math.cos(a2) * 6, 6, MAP - 6); stage.z = clamp(az + Math.sin(a2) * 6, 6, MAP - 6);
  }
  for (const b of blds) if (b.def.trains.length && (b.def.role !== 'hall' || F.larva)) b.rally = { x: stage.x + (G.rng() - .5) * 4, z: stage.z + (G.rng() - .5) * 4 };
  for (const u of army) u.focus = diff >= 1;
  A.peak = Math.max(A.peak, army.reduce((q, u) => q + u.def.supply, 0));
  // explorador: la unidad más barata recorre los sitios aún sin explorar
  if (!A.scoutU || A.scoutU.dead) {
    A.scoutU = null;
    if (diff >= 1) {
      if (t > 40 && army.length >= 2 && t >= (A.scoutOff || 0)) A.scoutU = army.filter(u => !(A.scBad && A.scBad.id === u.id && A.scBad.until > t)).sort((p, q) => q.def.speed - p.def.speed || (q.def.air ? 1 : 0) - (p.def.air ? 1 : 0))[0] || null;
      else if (prodN === 0 && t >= (A.scoutOff || 0)) { const iw = workers.filter(w => !w.orders.length && !w.hidden); if (iw.length >= 3) A.scoutU = iw[0]; }
    } else if (t > 40 && army.length >= 2) A.scoutU = army.slice().sort((p, q) => p.def.supply - q.def.supply || (q.def.air ? 1 : 0) - (p.def.air ? 1 : 0))[0];
  }
  let sc = A.scoutU;
  if (sc && diff >= 1) { // explorador atascado (sin avanzar 25 s con una orden): se cambia de unidad y se aparta ese objetivo un rato
    if (!A.scP || A.scP.id !== sc.id || Math.hypot(sc.x - A.scP.x, sc.z - A.scP.z) > 2.5) A.scP = { id: sc.id, x: sc.x, z: sc.z, t };
    else if (t - A.scP.t > 25 && sc.orders.length && !(sc.fleeUntil > G.t)) { if (A.scT) (A.skipSite = A.skipSite || {})[A.scT.i] = t + 300; A.scBad = { id: sc.id, until: t + 120 }; giveOrder([sc], { t: 'move', x: stage.x, z: stage.z }); A.scoutU = sc = null; A.scP = null; A.scoutOff = t + 1; }
  }
  if (sc) {
    if ((sc.hp + sc.sh) / (sc.maxhp + sc.maxsh) < .4) { giveOrder([sc], { t: 'move', x: stage.x, z: stage.z }); sc.fleeUntil = G.t + 8; }
    else if (!sc.orders.length && !(sc.fleeUntil > G.t)) {
      for (const s of G.sites) if (T.vis[ci(s.x, s.z)] > 0) A.visited.add(s.i);
      let best = null, bd = 1e9; for (const s of G.sites) { if (A.visited.has(s.i) || (A.skipSite && A.skipSite[s.i] > t)) continue; const d = diff >= 1 ? dist2(s.x, s.z, main.x, main.z) + dist2(s.x, s.z, sc.x, sc.z) * .35 : dist2(s.x, s.z, sc.x, sc.z); if (d < bd) { bd = d; best = s; } }
      if (best) { A.scT = best; giveOrder([sc], { t: 'move', x: best.x, z: best.z }); } else { A.scoutU = null; }
    }
  }
  const dcm = diff >= 2 ? aiDecoy(T, { army, halls, workers, blds, main, diff }) : null;
  const lureOn = !!dcm && dcm.mode === 'clear';
  const field = army.filter(u => u !== A.scoutU && !(dcm && u.id === dcm.id));
  const fieldSup = field.reduce((q, u) => q + u.def.supply, 0);
  // defensa: parte del ejército se queda en casa y acude a amenazas
  const byHome = field.slice().sort((p, q) => dist2(p.x, p.z, stage.x, stage.z) - dist2(q.x, q.z, stage.x, stage.z));
  const nDef = diff >= 1 ? Math.floor(field.length * [0, .25, .3, .3][diff]) : 0;
  const defenders = byHome.slice(0, nDef);
  // emboscada: pequeño grupo ligero oculto en la ruta enemiga (solo con información real)
  const amb = A.amb; let ambushers = [];
  if (diff >= 2 && field.length >= 10) {
    ambushers = field.filter(u => !defenders.includes(u) && ['brawler', 'air', 'trooper'].includes(u.def.role)).slice(0, 4);
    let tgtB = null, bd0 = 1e9; for (const e of G.ents) if (aiKnownBld(T, e)) { const d = dist2(e.x, e.z, main.x, main.z); if (d < bd0) { bd0 = d; tgtB = e; } }
    if (tgtB && (amb.st === 'none' || !amb.pt)) { const ang = Math.atan2(tgtB.z - main.z, tgtB.x - main.x), dd = Math.hypot(tgtB.x - main.x, tgtB.z - main.z) * .6, side = (G.rng() < .5 ? 1 : -1) * 11; amb.pt = { x: clamp(main.x + Math.cos(ang) * dd - Math.sin(ang) * side, 8, MAP - 8), z: clamp(main.z + Math.sin(ang) * dd + Math.cos(ang) * side, 8, MAP - 8) }; amb.st = 'go'; }
  }
  const amIds = new Set(ambushers.map(u => u.id));
  if (amb.pt && ambushers.length >= 2) {
    let seen = null; for (const u of ambushers) { if (seen) break; aiForHostile(T, u.x, u.z, 13, e => { if (!seen && e.kind === 'unit' && e.team < 2) seen = e; }); }
    if (amb.st === 'go') { for (const u of ambushers) { if (Math.hypot(u.x - amb.pt.x, u.z - amb.pt.z) > 5) { if (!u.orders.length || u.hold) { u.hold = false; giveOrder([u], { t: 'move', x: amb.pt.x + (G.rng() - .5) * 4, z: amb.pt.z + (G.rng() - .5) * 4 }); } } else if (!u.hold && !u.orders.length) cmdHold([u]); } if (ambushers.every(u => u.hold)) amb.st = 'wait'; }
    else if (amb.st === 'wait') { if (seen) { amb.st = 'strike'; amb.until = t + 10; for (const u of ambushers) { u.hold = false; aiOrder(T, u, { t: 'amove', x: seen.x, z: seen.z, cur: null }); } } }
    else if (amb.st === 'strike' && t > amb.until && !seen) { amb.st = 'go'; }
  }
  // guarnición de búnkeres: los biológicos de combate cercanos entran hasta llenarlos y se reponen si caen
  if (blds.some(b => b.def.garrison && b.done) && t >= (A.garT || 0)) {
    A.garT = t + 2;
    aiGarrison(T, blds, army, (A.attacking ? defenders : field).filter(u => !amIds.has(u.id)));
  }
  // amenazas visibles cerca de nuestros edificios
  let threat = null;
  for (const b of blds) { aiForHostile(T, b.x, b.z, 20, e => { if (!threat && e.kind === 'unit' && !(lureOn && e.team === 2)) threat = e; }); if (threat) break; }
  if (!threat) for (const w of workers) { aiForHostile(T, w.x, w.z, 12, e => { if (!threat && e.kind === 'unit' && e.def.atk && !(lureOn && e.team === 2)) threat = e; }); if (threat) break; }
  const attackers = field.filter(u => !defenders.includes(u) && !amIds.has(u.id) && (!airMode || u.def.air));
  const going = u => !(u.fleeUntil > G.t);
  if (threat) {
    A.def = t + 6;
    // defensa organizada: si el enemigo visible supera a las fuerzas locales, el ejército se repliega bajo torretas/búnkeres; si no, ataca
    let tx = threat.x, tz = threat.z, cover = false;
    if (diff >= 1) {
      const foes = []; aiForHostile(T, threat.x, threat.z, 16, e => { if (e.kind === 'unit' && e.def.atk) foes.push(e); });
      const sts = blds.filter(b => aiIsStatic(b) && b.done && Math.hypot(b.x - threat.x, b.z - threat.z) < 32);
      const ours = field.filter(u => Math.hypot(u.x - threat.x, u.z - threat.z) < 30);
      const statStr = sts.reduce((q, b) => q + (b.def.garrison ? 2 + (b.pax ? b.pax.length : 0) : 3), 0);
      if (sts.length && foes.length && aiStrength(foes) > (aiStrength(ours) + statStr) * 1.15 && Math.hypot(threat.x - main.x, threat.z - main.z) > 8) {
        const c = sts.sort((p, q) => dist2(p.x, p.z, threat.x, threat.z) - dist2(q.x, q.z, threat.x, threat.z))[0], h = nearestHall(T.id, c.x, c.z) || main, L = Math.hypot(h.x - c.x, h.z - c.z) || 1;
        tx = c.x + (h.x - c.x) / L * 3; tz = c.z + (h.z - c.z) / L * 3; cover = true;
      }
    }
    const call = (u) => { const o = u.orders[0]; if (!going(u)) return; if (cover) { if (!o || o.t === 'move' || o.t === 'amove') { if (Math.hypot(u.x - tx, u.z - tz) > 5) giveOrder([u], { t: 'move', x: tx + (G.rng() - .5) * 3, z: tz + (G.rng() - .5) * 3 }); } } else if (!o || o.t === 'move') aiOrder(T, u, { t: 'amove', x: tx, z: tz, cur: null }); };
    for (const u of defenders) call(u);
    if (!A.attacking || halls.some(h => Math.hypot(threat.x - h.x, threat.z - h.z) < 26)) for (const u of attackers) { const o = u.orders[0]; if (!o || (o.t === 'move' && !A.attacking) || cover || A.attacking) call(u); }
  }
  const attSup = attackers.reduce((q, u) => q + u.def.supply, 0);
  if (!A.attacking && attSup >= (airMode ? A.thresh * .5 : A.thresh) && t > [420, 330, 270, 210][diff] && !threat && t > A.retreatT) { A.attacking = true; A.peak = attSup; }
  if (A.attacking) {
    // objetivo: edificio enemigo ya avistado; si no, sitio sin explorar más lejano (el enemigo ocupa los extremos)
    let tgt = null, bd = 1e9;
    for (const e of G.ents) if (aiKnownBld(T, e)) { const d = dist2(e.x, e.z, main.x, main.z); if (d < bd) { bd = d; tgt = e; } }
    let tx, tz;
    if (tgt) { tx = tgt.x; tz = tgt.z; A.huntSite = null; }
    else {
      for (const s of G.sites) if (T.vis[ci(s.x, s.z)] > 0) A.visited.add(s.i);
      if (A.huntSite && A.visited.has(A.huntSite.i)) A.huntSite = null;
      if (!A.huntSite) { let bs = -1; for (const s of G.sites) { if (A.visited.has(s.i) || halls.some(h => dist2(h.x, h.z, s.x, s.z) < 900)) continue; const d = dist2(s.x, s.z, main.x, main.z); if (d > bs) { bs = d; A.huntSite = s; } } }
      const hs = A.huntSite; tx = hs ? hs.x : stage.x; tz = hs ? hs.z : stage.z;
    }
    // prudencia: si lo visible cerca del ejército supera claramente nuestras fuerzas, retirada
    let cx = 0, cz = 0, n = 0; for (const u of attackers) { cx += u.x; cz += u.z; n++; }
    let retreat = false;
    if (n && diff >= 1) { cx /= n; cz /= n; const foes = []; aiForHostile(T, cx, cz, 16, e => { if (e.kind === 'unit' || (e.kind === 'bld' && e.def.atk)) foes.push(e); }); const mine = attackers.filter(u => Math.hypot(u.x - cx, u.z - cz) < 16); if (foes.length && aiStrength(foes) > aiStrength(mine) * 1.7) retreat = true; }
    for (const u of attackers) { const o = u.orders[0]; if (going(u) && (!o || o.t === 'move')) aiOrder(T, u, { t: 'amove', x: tx, z: tz, cur: null }); }
    if (retreat || attSup < A.peak * .35 || attackers.length < 3) { A.attacking = false; A.wave++; A.thresh += retreat ? 2 : [6, 8, 10, 12][diff]; A.peak = 0; A.retreatT = t + 40; for (const u of attackers) giveOrder([u], { t: 'move', x: stage.x, z: stage.z }); }
  } else {
    const esc = diff >= 1 && A.expTry && !threat && attackers.length >= 6 && t - A.expTry.t < 150 ? A.expTry : null; // escolta del ejército mientras se levanta el nuevo centro
    for (const u of field) {
      if (esc && !defenders.includes(u) && !amIds.has(u.id)) { if (Math.hypot(u.x - esc.x, u.z - esc.z) > 12 && (!u.orders.length || u.orders[0].t === 'move')) aiOrder(T, u, { t: 'amove', x: esc.x + (G.rng() - .5) * 6, z: esc.z + (G.rng() - .5) * 6, cur: null }); continue; }
      if (!u.orders.length && !u.hold && !amIds.has(u.id) && Math.hypot(u.x - stage.x, u.z - stage.z) > 9) giveOrder([u], { t: 'move', x: stage.x, z: stage.z });
    }
  }
  // despeje de campamentos de fauna que bloquean una expansión: solo con ejército holgado
  if (A.clear) {
    if (t > A.clear.until || A.attacking || threat) A.clear = null;
    else if (attSup >= Math.min(A.thresh, 40) * (urgent ? .3 : .6)) {
      let tg = null; aiForHostileAny(T, A.clear.x, A.clear.z, 16, e => { if (!tg && e.team === 2) tg = e; });
      for (const u of attackers) { const o = u.orders[0]; if (going(u) && (!o || o.t === 'move' || o.t === 'amove')) { if (tg) aiOrder(T, u, { t: 'attack', tgt: tg.id }); else aiOrder(T, u, { t: 'move', x: A.clear.x, z: A.clear.z }); } }
    }
  }
  aiAbilities(T, army, stage); // habilidades
  aiScan(T, blds, army); aiEvac(T, units);
  if (airMode) aiDrop(T, units, army, blds, threat);
}
/* Habilidades de unidad del ejército (estimulante, asedio, curación, parpadeo… + aiCastExt). Compartido por la IA heurística y la neuronal. */
function aiAbilities(T, army, stage) {
  for (const u of army) {
    let near = false, far = true;
    aiForHostile(T, u.x, u.z, 15, e => { far = false; if (!near && e.kind === 'unit' && Math.hypot(e.x - u.x, e.z - u.z) < 10) near = true; });
    const ab = u.def.abil;
    if (ab.includes('stim') && near && !u.buffs.stim && u.hp > 35) castAbility(u, 'stim');
    if (u.def.atk2 && (ab.includes('siege') || ab.includes('burrow')) && !u.trans) { const sb = ab.includes('siege') ? 'siege' : 'burrow'; if (near && !u.sieged) castAbility(u, sb); else if (far && u.sieged) castAbility(u, sb); }
    aiCastExt(T, u, army, near);
    if (ab.includes('guardian') && near && u.energy >= 75 && !u.buffs.guard) castAbility(u, 'guardian');
    if (ab.includes('transfuse') && u.energy >= 50 && !u.orders.length) { const h = army.find(a => a !== u && a.hp < a.maxhp * .5 && Math.hypot(a.x - u.x, a.z - u.z) < 7); if (h) castAbility(u, 'transfuse', null, h); }
    if (ab.includes('xform') && (u.def.id === 'cn_air' || u.def.id === 'cn_viking_g') && !u.xf && !(u.xfAt > G.t)) { // Vikingo: aterriza si solo hay enemigos terrestres cerca y despega si aparecen aéreos
      let ea = 0, eg = 0; aiForHostile(T, u.x, u.z, 14, e => { if (e.kind !== 'unit') return; if (e.def.air) ea++; else eg++; });
      if ((u.def.id === 'cn_air' && eg >= 3 && ea === 0) || (u.def.id === 'cn_viking_g' && (ea >= 1 || (eg === 0 && far)))) { castAbility(u, 'xform'); u.xfAt = G.t + 12; }
    }
    if (ab.includes('blink') && stage && T.up.abil && near && u.hp < u.maxhp * .4 && u.bcd < G.t) { castAbility(u, 'blink', { x: stage.x, z: stage.z }); }
  }
}
/* ---- Tecnología y composición ampliadas ---- */
function aiWeight(T, d, army, cnt, comp, diff) {
  const n = army.length + 1, c = cnt[d.id] || 0;
  if (!d.atk && !d.atk2) {
    if (d.detect) return army.some(u => u.def.detect) || cnt[d.id] ? 0 : (n > 10 ? 3 : 0);
    if (d.cap) { // transportes: solo en mapas sin ruta terrestre; el Enjambre usa sus Amos Supremos (ya existen para el suministro)
      if (!(T.ai.rt && T.ai.rt.air) || !d.air || d.provide) return 0;
      const gnd = army.filter(u => !u.def.air && u.def.atk).length; return c < Math.min(3, Math.ceil(gnd / 8)) ? (c === 0 && gnd >= 8 ? 8 : 2.5) : 0;
    }
    if (d.healer) return c < n / 10 ? .8 : 0;
    if (d.abil && d.abil.length) return diff >= 2 && c < Math.max(1, n / 12) ? .6 : 0;
    return 0;
  }
  let x = comp[d.role] || (d.tier >= 3 ? 1.1 : d.tier === 2 ? 1.3 : 1.4);
  if (T.ai.rt && T.ai.rt.air) { // sin ruta terrestre: el ejército de tierra solo sirve de defensa y de carga; el resto del suministro va a la flota
    if (d.air) x *= 3; else { x *= .45; const gu = army.filter(u => !u.def.air && !u.def.worker); if (gu.length >= 36 || gu.reduce((q, u) => q + u.def.supply, 0) >= 60) return 0; }
  }
  if (d.role === 'support' && d.healer && c >= Math.max(1, n / 8)) x = 0;
  if (d.role === 'support' && !d.healer) x = c >= Math.max(1, n / 10) ? 0 : .8;
  if (d.id === 'cn_mine') x = .5;
  if (d.id === 'cn_viking_g') x = 0;
  if (d.tier >= 3 && diff < 2) x *= .4;
  return x;
}
function aiMorphs(T, F, army, cnt, blds) {
  if (T.ai.diff < 1 || G.tick % 2) return;
  for (const u of army) {
    const m = u.def.morph; if (!m || u.mph || u.orders.length > 1) continue;
    const id = u.def.id, want = { sw_roach: () => (cnt.sw_roach || 0) >= 6 && (cnt.sw_ravager || 0) < (cnt.sw_roach || 0) / 3, sw_brawler: () => T.ai.diff >= 2 && (cnt.sw_brawler || 0) >= 8 && (cnt.sw_baneling || 0) < 6, sw_trooper: () => (cnt.sw_trooper || 0) >= 5 && (cnt.sw_tank || 0) < 3, sw_corruptor: () => (cnt.sw_corruptor || 0) >= 3 && (cnt.sw_broodlord || 0) < 4 };
    if (want[id] && want[id]()) { castAbility(u, 'morph'); if (u.mph) cnt[m.to] = (cnt[m.to] || 0) + 1; }
  }
  for (const u of G.ents) if (!u.dead && u.team === T.id && u.def.id === 'sw_overlord' && !u.mph && !(G.ents.some(o => !o.dead && o.team === T.id && (o.def.detect && o.kind === 'unit')) ) && T.bc.lair) { castAbility(u, 'morph'); break; }
}
function aiTech(T, F, c) {
  const { blds, halls, have, done, gasTaken, diff, t, main } = c, f = T.faction;
  const mk = (k, cond) => cond && !c.skip && have(k) < 1 && aiBuild(T, k, main, c.workers);
  const hostMorph = (key, to, cond) => { if (!cond) return false; const b = blds.find(x => x.done && !x.morph && !x.addonB && x.def.key === key && !x.queue.length); if (!b) return false; return !cmdMorphBld(b, DEFS[F.blds[to]]); };
  const addon = (host, key, cond) => { if (!cond) return false; const b = blds.find(x => x.done && x.def.key === host && !x.addon && !x.addonB && !x.queue.length); if (!b) return false; return !cmdMorphBld(b, DEFS[F.blds[key]]); };
  const g = gasTaken >= 1, g2 = gasTaken >= 2;
  if (f === 'conclave') {
    if (hostMorph('hall', 'orbital', diff >= 1 && t > 150 && done('barracks') && halls.length >= 1 && !blds.some(b => b.def.key === 'orbital'))) return true;
    if (addon('barracks', 'techlab', diff >= 1 && g && done('factory'))) return true;
    if (addon('factory', 'techlab', g2 && done('techlab') < 2 && diff >= 1)) return true;
    if (addon('airport', 'techlab', g2 && done('techlab') < 3 && diff >= 2)) return true;
    if (addon('barracks', 'reactor', diff >= 2 && g2 && done('reactor') < 1 && done('techlab') >= 1)) return true;
    if (mk('armory', diff >= 2 && done('factory') && g2 && t > 360)) return true;
    if (mk('ghostacad', diff >= 3 && done('barracks') && g2 && t > 520)) return true;
    if (mk('fusion', diff >= 3 && done('airport') && g2 && t > 600)) return true;
  } else if (f === 'swarm') {
    if (hostMorph('hall', 'lair', diff >= 1 && t > 200 && done('barracks') && g && !done('lair'))) return true;
    if (mk('banenest', diff >= 2 && done('barracks') && g && t > 300)) return true;
    if (mk('hydraden', diff >= 1 && done('lair') && g)) return true;
    if (mk('infpit', diff >= 2 && done('lair') && g2 && t > 420)) return true;
    if (hostMorph('lair', 'hive', diff >= 3 && done('infpit') && g2 && t > 600 && !done('hive'))) return true;
    if (mk('ultracav', diff >= 3 && done('hive') && g2)) return true;
    if (hostMorph('airport', 'gspire', diff >= 3 && done('hive') && g2 && !done('gspire'))) return true;
    if (mk('spore', diff >= 1 && t > 360 && done('barracks') && T.m > 250)) return true;
  } else {
    if (mk('forge', diff >= 1 && done('lab') && g && t > 200)) return true;
    if (mk('robobay', diff >= 1 && done('factory') && g2 && t > 300)) return true;
    if (mk('twilight', diff >= 2 && done('lab') && g2 && t > 360)) return true;
    if (mk('templar', diff >= 3 && done('twilight') && g2 && t > 520)) return true;
    if (mk('dark', diff >= 3 && done('twilight') && g2 && t > 520)) return true;
    if (mk('fleet', diff >= 2 && done('airport') && g2 && t > 480)) return true;
    if (mk('battery', diff >= 2 && t > 400 && T.m > 300)) return true;
  }
  // mejoras avanzadas y ayudas de economía
  aiAdvResearch(blds); aiBldAbilities(blds, diff);
  return false;
}
/* Evacuación: un transporte aéreo (Evacam, Prisma; no los que dan suministro) recoge unidades terrestres muy dañadas (<30 % de vida, valor ≥100)
   en combate y lejos de casa, las lleva al centro más cercano y las suelta. Máquina de estados por transporte (tr.evac: 'load' → 'ret') con tiempos límite
   para no dejar nunca unidades dentro: aborta si no carga a nadie en 18 s, descarga si el viaje pasa de 45 s, si el transporte baja del 25 % o a los 70 s. */
/* Ruta terrestre entre las bases iniciales (una vez por partida). El A* de las unidades es la referencia: si no completa el camino
   (río con un único vado lejano, islas…) o el rodeo es > 2,4 veces la distancia directa, la IA pasa a guerra aérea + desembarcos. */
function aiRoute(T, main) {
  const A = T.ai; if (A.rt) return A.rt; if (G.t < 8 || !G.sites) return null;
  const st = G.sites.filter(s => s.start); if (st.length < 2) return A.rt = { air: false };
  const me = st.slice().sort((p, q) => dist2(p.x, p.z, main.x, main.z) - dist2(q.x, q.z, main.x, main.z))[0], en = st.find(s => s !== me);
  const free = (x, z) => { if (!blockedAt(x, z)) return { x, z }; for (let r = 2; r <= 10; r++) for (let k = 0; k < 16; k++) { const xx = x + Math.cos(k * Math.PI / 8) * r, zz = z + Math.sin(k * Math.PI / 8) * r; if (!blockedAt(xx, zz)) return { x: xx, z: zz }; } return null; }; // el centro del salón está dentro de su propio solar (celdas bloqueadas): se parte de un punto libre
  const a0 = free(main.x, main.z), b0 = free(en.x, en.z); if (!a0 || !b0) return A.rt = { air: false };
  const p = astar(a0.x, a0.z, b0.x, b0.z); let L = 0, px = a0.x, pz = a0.z; for (const q of p || []) { L += Math.hypot(q[0] - px, q[1] - pz); px = q[0]; pz = q[1]; }
  const straight = Math.hypot(main.x - en.x, main.z - en.z) || 1, blocked = !p || !!AS.partial;
  return A.rt = { air: blocked || L / straight > 2.4, blocked, ratio: +(L / straight).toFixed(2), en: { x: en.x, z: en.z } };
}
/* Desembarcos: transportes aéreos cargan unidades terrestres libres, vuelan al objetivo enemigo, las sueltan y vuelven. Las unidades
   desembarcadas (u.landed) siguen atacando por su cuenta; los transportes con tr.evac.drop no los toca aiEvac. */
function aiDrop(T, units, army, blds, threat) {
  const A = T.ai, rt = A.rt; if (!rt || !rt.air || !A.stage) return;
  const fr = e => (e.hp + e.sh) / (e.maxhp + e.maxsh), t = G.t, home = x => nearestHall(T.id, x.x, x.z) || A.stage;
  const target = () => { let tg = null, bd = 1e9; for (const e of G.ents) if (aiKnownBld(T, e)) { const d = dist2(e.x, e.z, rt.en.x, rt.en.z); if (d < bd) { bd = d; tg = e; } } return tg ? { x: tg.x, z: tg.z } : rt.en; };
  const trs = units.filter(u => !u.dead && u.def.cap && u.def.air && !u.def.garrison && !u.inside && !u.xf && (!u.def.provide || u.def.id === 'sw_overseer' || units.filter(o => o.def.id === u.def.id).length >= 3));
  const ground = army.filter(u => !u.def.air && u.def.atk && !u.def.worker && !u.def.tags.includes('massive') && !u.inside && u !== A.scoutU);
  const eta = (tr, a, b) => 25 + Math.hypot(a.x - b.x, a.z - b.z) / Math.max(.8, tr.def.speed) * 1.3;
  // zona de desembarco SEGURA: sin defensas enemigas conocidas ni unidades armadas visibles cerca, sobre terreno llano y con camino a pie hasta el objetivo
  const danger = (x, z) => {
    let sc = 0;
    for (const e of G.ents) if (!e.dead && e.team !== T.id && e.team !== 2 && aiKnownBld(T, e) && e.def.atk) sc += Math.hypot(e.x - x, e.z - z) < (e.def.atk.range || 6) + 7 ? 4 : 0;
    aiForHostile(T, x, z, 13, e => { if (e.kind === 'unit' && e.def.atk && !e.def.worker) sc += e.team === 2 ? .5 : 1; else if (e.kind === 'bld' && e.def.atk) sc += 4; });
    return sc;
  };
  const landing = (P, h, tr, avoid) => {
    const base = Math.atan2(h.z - P.z, h.x - P.x); let best = null, bs = 1e9;
    for (const r of [15, 20, 26]) for (let k = 0; k < 16; k++) {
      const a = base + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * Math.PI / 8, x = clamp(P.x + Math.cos(a) * r, 4, MAP - 4), z = clamp(P.z + Math.sin(a) * r, 4, MAP - 4);
      if (blockedAt(x, z) || blockedAt(x + 1.5, z) || blockedAt(x - 1.5, z) || blockedAt(x, z + 1.5) || blockedAt(x, z - 1.5)) continue;
      if (avoid && avoid.some(q => Math.hypot(q.x - x, q.z - z) < 12)) continue;
      const sc = danger(x, z) * 10 + (r - 15) * .3 + Math.abs(k) * .15 + Math.hypot(x - tr.x, z - tr.z) * .02; if (sc < bs) { bs = sc; best = { x, z, sc: danger(x, z) }; }
    }
    return best || { x: clamp(P.x + Math.cos(base) * 18, 4, MAP - 4), z: clamp(P.z + Math.sin(base) * 18, 4, MAP - 4), sc: 99 };
  };
  const release = (tr, ids) => { for (const id of ids) { const c = G.byId.get(id); if (c) { c.evacBy = null; if (!c.dead && !c.inside && c.orders[0] && c.orders[0].t === 'board') c.orders = []; } } tr.evac = null; tr.dropCd = t + 20; };
  let active = 0, landedNow = false;
  for (const tr of trs) {
    const ev = tr.evac; if (ev && !ev.drop) continue;
    if (!ev) {
      if (tr.dropCd > t || fr(tr) < .7 || (tr.pax || []).length || active >= 2 || t < 240) continue;
      const free = ground.filter(u => !u.evacBy && !u.orders.some(o => o.t === 'attack') && Math.hypot(u.x - A.stage.x, u.z - A.stage.z) < 30 && canBoard(tr, u)).sort((a, b) => (b.def.cost.m + (b.def.cost.g || 0)) - (a.def.cost.m + (a.def.cost.g || 0)));
      const pick = []; for (const u of free) { if (pick.length >= 8) break; pick.push(u); }
      if (pick.length < 4 || (threat && pick.length < 8)) continue; // con amenaza en casa solo se sale con un ejército holgado
      const P = target(); tr.evac = { st: 'load', drop: true, t0: t, ids: pick.map(u => u.id), P }; active++;
      let cx = 0, cz = 0; for (const u of pick) { u.evacBy = tr.id; giveOrder([u], { t: 'board', tgt: tr.id }); cx += u.x; cz += u.z; }
      giveOrder([tr], { t: 'move', x: cx / pick.length, z: cz / pick.length });
      continue;
    }
    active++;
    const pax = (tr.pax || []).filter(id => { const c = G.byId.get(id); return c && !c.dead; }).length, P = ev.P, h = home(tr);
    const L = ev.L || (ev.L = landing(P, h, tr));
    if (ev.st === 'load') {
      let waiting = 0; for (const id of ev.ids) { const c = G.byId.get(id); if (c && !c.dead && !c.inside) { waiting++; if (!(c.orders[0] && c.orders[0].t === 'board')) giveOrder([c], { t: 'board', tgt: tr.id }); } }
      if (waiting && !tr.orders.length) { const c = G.byId.get(ev.ids.find(id => { const q = G.byId.get(id); return q && !q.dead && !q.inside; })); if (c) giveOrder([tr], { t: 'move', x: c.x, z: c.z }); }
      if (pax >= 3 && (!waiting || t - ev.t0 > 14)) { ev.st = 'fly'; ev.t1 = t; ev.L = landing(P, h, tr); ev.tmax = eta(tr, tr, ev.L); giveOrder([tr], { t: 'move', x: ev.L.x, z: ev.L.z }); }
      else if (t - ev.t0 > 30) { if (pax) { unloadAll(tr); } release(tr, ev.ids); }
    } else if (ev.st === 'fly') {
      if (fr(tr) < .35 || t - ev.t1 > ev.tmax) { ev.st = 'back'; ev.t1 = t; giveOrder([tr], { t: 'move', x: h.x, z: h.z }); continue; }
      if (G.tick % 15 === 0 && danger(L.x, L.z) > 0 && Math.hypot(tr.x - L.x, tr.z - L.z) < 40) { // la zona se ha vuelto hostil: se busca otra; si no hay ninguna limpia, se aborta y vuelven a casa con la carga
        (ev.bad = ev.bad || []).push({ x: L.x, z: L.z }); const L2 = landing(P, h, tr, ev.bad);
        if (L2.sc > 0 || ev.bad.length > 3) { ev.st = 'back'; ev.t1 = t; giveOrder([tr], { t: 'move', x: h.x, z: h.z }); continue; }
        ev.L = L2; giveOrder([tr], { t: 'move', x: L2.x, z: L2.z }); continue;
      }
      if (Math.hypot(tr.x - L.x, tr.z - L.z) < 3.5) {
        const ids = (tr.pax || []).slice(); unloadAll(tr);
        for (const id of ids) { const c = G.byId.get(id); if (!c || c.dead) continue; c.evacBy = null; c.landed = t + 900; giveOrder([c], { t: 'amove', x: P.x, z: P.z, cur: null }); }
        ev.st = 'back'; ev.t1 = t; giveOrder([tr], { t: 'move', x: h.x, z: h.z });
      } else if (!tr.orders.length) giveOrder([tr], { t: 'move', x: L.x, z: L.z });
    } else {
      if ((tr.pax || []).length && Math.hypot(tr.x - h.x, tr.z - h.z) < 6) unloadAll(tr);
      if (Math.hypot(tr.x - h.x, tr.z - h.z) < 6 || t - ev.t1 > 90) { if ((tr.pax || []).length) unloadAll(tr); release(tr, ev.ids); }
      else if (!tr.orders.length) giveOrder([tr], { t: 'move', x: h.x, z: h.z });
    }
  }
  for (const u of G.ents) if (u.evacBy && !u.inside && u.team === T.id) { const tr = G.byId.get(u.evacBy); if (!tr || tr.dead || !tr.evac || !tr.evac.drop || !tr.evac.ids.includes(u.id)) { if (!tr || tr.dead || !tr.evac) u.evacBy = null; } }
  // las unidades ya desembarcadas siguen buscando edificios enemigos
  for (const u of units) if (u.landed > t && !u.dead && !u.inside && !u.orders.length) { const P = target(); aiOrder(T, u, { t: 'amove', x: P.x, z: P.z, cur: null }); }
}
function aiEvac(T, units) {
  const A = T.ai; if (A.diff < 2 || !A.stage) return;
  const fr = e => (e.hp + e.sh) / (e.maxhp + e.maxsh), all = units.filter(u => !u.dead && !u.def.worker && !u.inside);
  const homeOf = (x, z) => nearestHall(T.id, x, z) || A.stage;
  const release = (tr, ids) => { for (const id of ids) { const c = G.byId.get(id); if (c) { c.evacBy = null; if (!c.dead && !c.inside && c.orders[0] && c.orders[0].t === 'board') c.orders = []; } } tr.evac = null; tr.evacCd = G.t + 10; };
  const finish = tr => { const ids = tr.evac.ids.slice(); if ((tr.pax || []).length) unloadAll(tr); release(tr, ids); };
  for (const tr of all) {
    if (!tr.def.cap || !tr.def.air || tr.def.provide) continue;
    const ev = tr.evac; if (ev && ev.drop) continue;
    if (!ev) {
      if (tr.evacCd > G.t || tr.xf || fr(tr) < .5 || (tr.pax || []).length) continue;
      const h0 = homeOf(tr.x, tr.z); let best = null, bd = 1e9;
      for (const u of all) {
        if (u.def.air || u.evacBy || !u.def.atk || u.def.tags.includes('massive') || fr(u) >= .3 || u.def.cost.m + (u.def.cost.g || 0) < 100) continue;
        if (Math.hypot(u.x - h0.x, u.z - h0.z) < 15 || !canBoard(tr, u)) continue;
        const d = Math.hypot(u.x - tr.x, u.z - tr.z); if (d < 22 && d < bd) { best = u; bd = d; }
      }
      if (!best) continue;
      let hostile = false; aiForHostile(T, best.x, best.z, 14, () => { hostile = true; }); if (!hostile) continue;
      tr.evac = { st: 'load', t0: G.t, ids: [best.id] }; best.evacBy = tr.id;
      giveOrder([tr], { t: 'move', x: best.x, z: best.z }); giveOrder([best], { t: 'board', tgt: tr.id });
      continue;
    }
    const pax = (tr.pax || []).filter(id => { const c = G.byId.get(id); return c && !c.dead; }).length;
    if (G.t - ev.t0 > 70 || (ev.st === 'ret' && fr(tr) < .25)) { finish(tr); continue; }
    if (ev.st === 'load') {
      for (const u of all) if (ev.ids.length < 4 && !u.def.air && !u.evacBy && u.def.atk && !u.def.tags.includes('massive') && fr(u) < .3 && u.def.cost.m + (u.def.cost.g || 0) >= 100 && Math.hypot(u.x - tr.x, u.z - tr.z) < 8 && canBoard(tr, u)) {
        ev.ids.push(u.id); u.evacBy = tr.id; giveOrder([u], { t: 'board', tgt: tr.id });
      }
      let waiting = 0;
      for (const id of ev.ids) { const c = G.byId.get(id); if (c && !c.dead && !c.inside) { waiting++; if (!(c.orders[0] && c.orders[0].t === 'board')) giveOrder([c], { t: 'board', tgt: tr.id }); } }
      if (waiting && !tr.orders.length) { const c = G.byId.get(ev.ids.find(id => { const q = G.byId.get(id); return q && !q.dead && !q.inside; })); if (c) giveOrder([tr], { t: 'move', x: c.x, z: c.z }); }
      if (pax && (!waiting || G.t - ev.t0 > 10)) { ev.st = 'ret'; ev.t1 = G.t; const h = homeOf(tr.x, tr.z); giveOrder([tr], { t: 'move', x: h.x, z: h.z }); }
      else if (!pax && G.t - ev.t0 > 18) release(tr, ev.ids);
    } else {
      const h = homeOf(tr.x, tr.z);
      if (Math.hypot(tr.x - h.x, tr.z - h.z) < 5 || G.t - ev.t1 > 45) finish(tr);
      else if (!tr.orders.length) giveOrder([tr], { t: 'move', x: h.x, z: h.z });
    }
  }
  for (const u of G.ents) if (u.evacBy && !u.inside) { const tr = G.byId.get(u.evacBy); if (!tr || tr.dead || !tr.evac || !tr.evac.ids.includes(u.id)) u.evacBy = null; }
}
/* Escaneo del Comando Orbital: solo contra un atacante que no vemos (unidades que pierden vida sin ningún enemigo visible cerca y sin detector propio). */
function aiScan(T, blds, army) {
  const A = T.ai; if (A.diff < 2) return;
  let blind = null;
  for (const u of army) { const hp = u.hp + (u.sh || 0); if (u.scanHp !== undefined && hp < u.scanHp - 2 && !blind) { let any = false; aiForHostile(T, u.x, u.z, 16, () => { any = true; }); if (!any) blind = u; } u.scanHp = hp; }
  if (!blind || G.t < (A.scanAt || 0) || army.some(a => a.def.detect && Math.hypot(a.x - blind.x, a.z - blind.z) < 12)) return;
  const orb = blds.filter(b => b.done && b.def.abil && b.def.abil.includes('scan') && (b.energy || 0) >= ABIL.scan.energy);
  if (orb.length && cmdBldAbility([orb[0]], 'scan', { x: blind.x, z: blind.z })) A.scanAt = G.t + 15;
}
function aiAdvResearch(blds) { for (const b of blds) if (b.def.adv && b.done && !b.queue.length) for (const k of ['xwpn', 'xarm']) if (!cmdResearch(b, k)) break; }
function aiBldAbilities(blds, diff) {
  for (const b of blds) if (b.done && b.def.abil && b.def.abil.length && (b.energy || 0) >= 50 && diff >= 1) {
    if (b.def.abil.includes('mule') && (b.energy >= 100 || diff < 2)) cmdBldAbility([b], 'mule'); // con dif ≥ 2 se deja una reserva de 50 de energía para el escaneo (aiScan)
    if (b.def.abil.includes('chrono')) { const tg = blds.find(x => x.done && x.queue.length && x.def.trains.length); if (tg) cmdBldAbility([b], 'chrono', null, tg); }
  }
}
function aiLabResearch(blds, diff) {
  for (const b of blds) if (b.def.role === 'lab' && b.done && b.queue.length === 0) {
    const order = diff >= 1 ? ['wpn', 'arm', 'abil'] : ['wpn', 'arm'];
    for (const k of order) { if (!cmdResearch(b, k)) break; }
  }
}
/* Mantenimiento de la IA neuronal: la red solo decide macro (21 acciones); mejoras, habilidades, MULE/Cronoimpulso y mutaciones las ejecuta
   esta rutina con las mismas reglas que la heurística (misma dificultad efectiva). Se limita a 2 veces/s y se llama desde rlThink (juego, liga) y desde train/env.js. */
/* Tecnología básica de la IA neuronal: laboratorio y Comando Orbital cuando la economía es estable (como haría un humano). */
function aiBasicTech(T, blds, units, roles) {
  const F = FAC[T.faction], t = G.t, A = T.ai; if (t < 150 || t < (A.techT || 0)) return; A.techT = t + 3;
  const okRole = r => !roles || roles.includes(r), has = k => blds.some(b => b.def.key === k && !b.dead);
  const workers = units.filter(u => u.def.worker && !u.inside), halls = blds.filter(b => b.done && b.def.role === 'hall');
  if (!halls.length || workers.length < 8) return;
  const gas = blds.filter(b => b.def.isGas && b.done).length, pend = k => workers.some(w => w.orders.some(o => o.t === 'build' && DEFS[o.def] && DEFS[o.def].key === k));
  if (T.faction === 'conclave' && okRole('tech') && t > 150 && blds.some(b => b.done && b.def.key === 'barracks') && !blds.some(b => b.def.key === 'orbital' || (b.morph && b.morph.to === 'orbital'))) {
    const h = halls.find(x => x.def.key === 'hall' && !x.morph && !x.queue.length && !x.addonB);
    if (h && T.m >= 200 && !cmdMorphBld(h, DEFS[F.blds.orbital])) return;
  }
  if (okRole('lab') && !has('lab') && !pend('lab') && gas >= 1 && T.m >= 250 && workers.length >= 10) {
    const main = halls[0]; if (aiBuild(T, 'lab', main, workers) && T.rl) { for (const w of workers) for (const o of w.orders) if (o.t === 'build' && !o.b && o.rlT == null) o.rlT = G.t; }
  }
}
function aiUpkeepNN(T, o) {
  const A = T.ai; if (!A || G.t < (A.upT || 0)) return; A.upT = G.t + .45; o = o || {}; const roles = o.roles;
  const mine = G.ents.filter(e => !e.dead && e.team === T.id), blds = mine.filter(e => e.kind === 'bld'), units = mine.filter(e => e.kind === 'unit');
  const army = units.filter(u => !u.def.worker && !u.inside && !u.evac && !u.evacBy), saving = !!(T.rl && T.rl.saveT0 != null), canLab = !roles || roles.includes('lab');
  if (army.length) { aiAbilities(T, army, A.stage); aiScan(T, blds, army); }
  aiEvac(T, units);
  if (!saving && canLab) { aiLabResearch(blds, A.diff); aiAdvResearch(blds); }
  aiBldAbilities(blds, A.diff);
  if (!saving && canLab && A.diff >= 1) aiBasicTech(T, blds, units, roles);
  if (!saving && army.length) {
    const cnt = {}; for (const u of army) cnt[u.def.id] = (cnt[u.def.id] || 0) + 1;
    for (const u of units) if (u.inside && !u.def.worker) cnt[u.def.id] = (cnt[u.def.id] || 0) + 1;
    for (const b of blds) for (const q of b.queue) if (q.k === 'u') cnt[q.id] = (cnt[q.id] || 0) + 1;
    aiMorphs(T, FAC[T.faction], army, cnt, blds);
  }
}
/* Habilidades de unidad (solo con información visible) */
function aiCastExt(T, u, army, near) {
  const ab = u.def.abil; if (!ab.length || u.dead || u.inside || u.xf || u.mph) return;
  const diff = T.ai.diff;
  if (ab.includes('inject') && u.energy >= 25 && !u.orders.length) { const h = G.ents.find(e => !e.dead && e.team === T.id && e.kind === 'bld' && e.done && e.def.role === 'hall' && !e.injectAt); if (h) { castAbility(u, 'inject', null, h); return; } }
  if (u.def.id === 'et_ht' && !u.orders.length) { const p = army.find(a => a !== u && a.def.id === 'et_ht' && Math.hypot(a.x - u.x, a.z - u.z) < 12 && !a.orders.length); if (p && (T.ai.attacking || diff >= 3)) { castAbility(u, 'merge'); return; } }
  if (u.def.burrowHide && u.def.atk2) return;
  if (!near) { if (u.cloakOn && u.energy < 30) u.cloakOn = false; return; }
  if (u.def.id === 'cn_mine' || u.def.id === 'sw_tank') return;
  const foes = []; aiForHostile(T, u.x, u.z, 14, e => { if (e.kind === 'unit' || (e.kind === 'bld' && e.def.atk)) foes.push(e); });
  if (!foes.length) return;
  const nearest = foes.slice().sort((a, b) => dist2(a.x, a.z, u.x, u.z) - dist2(b.x, b.z, u.x, u.z))[0];
  const clusterOf = (e0, r) => { let n = 0, cx = 0, cz = 0; for (const e of foes) if (Math.hypot(e.x - e0.x, e.z - e0.z) < r) { n++; cx += e.x; cz += e.z; } return { n, x: cx / Math.max(1, n), z: cz / Math.max(1, n) }; };
  for (const aid of ab) {
    const A2 = ABIL[aid]; if (!A2 || A2.passive || !acdOk(u, aid) || (A2.energy && u.energy < A2.energy) || (A2.needs && !T.up[A2.needs])) continue;
    const rng = A2.range || 8;
    if (aid === 'cloak') { if (!u.cloakOn && u.energy >= 60 && u.hp < u.maxhp * .9) castAbility(u, aid); continue; }
    if (A2.kind === 'self') { if (aid === 'locusts' || aid === 'prismatic' || aid === 'boost') castAbility(u, aid); continue; }
    if (A2.kind === 'target') {
      const tg = foes.filter(e => e.kind === 'unit' && Math.hypot(e.x - u.x, e.z - u.z) < rng + 2 && (aid !== 'snipe' || e.def.tags.includes('bio')) && (aid !== 'interfere' || e.def.tags.includes('mech')) && (aid !== 'feedback' || e.energy > 40) && !(aid === 'neural' && e.def.tags.includes('massive')) && !(aid === 'abduct' && e.def.tags.includes('massive')))
        .sort((a, b) => (b.hp + b.sh) - (a.hp + a.sh))[0];
      if (tg && (aid !== 'yamato' || tg.hp + tg.sh > 120)) { castAbility(u, aid, null, tg); return; }
    } else if (A2.kind === 'point') {
      if (aid === 'tjump' || aid === 'jump' || aid === 'revelation' || aid === 'blink') continue;
      const cl = clusterOf(nearest, 3), need = (aid === 'bile' || aid === 'nova' || aid === 'autoturret') ? 1 : 3;
      if (cl.n >= need && Math.hypot(cl.x - u.x, cl.z - u.z) < rng + 2) { castAbility(u, aid, { x: cl.x, z: cl.z }); return; }
    }
  }
}
function aiForHostileAny(T, x, z, r, fn) { forNear(x, z, r, e => { if (!e.dead && e.team === 2 && !e.hidden && visibleTo(T.id, e) && Math.hypot(e.x - x, e.z - z) <= r) fn(e); }); }

/* Microgestión rápida (6 veces/s): huida de unidades heridas, retirada de obreros y retroceso de unidades a distancia. */
function aiMicro(T) {
  const A = T.ai, diff = A.diff; if (diff < 1 || !A.stage) return;
  const home = nearestHall(T.id, A.stage.x, A.stage.z) || A.stage;
  for (const u of G.ents) {
    if (u.dead || u.team !== T.id || u.kind !== 'unit' || u.sieged || u.trans > 0 || u.inside || (A.dc && A.dc.id === u.id)) continue;
    if (u.fleeUntil > G.t || u.evacBy) continue;
    const frac = (u.hp + u.sh) / (u.maxhp + u.maxsh);
    if (u.def.worker) {
      let danger = null; aiForHostile(T, u.x, u.z, 7, e => { if (!danger && e.kind === 'unit' && e.def.atk && !e.def.worker) danger = e; });
      if (danger) { const dx = u.x - danger.x, dz = u.z - danger.z, L = Math.hypot(dx, dz) || 1; u.fleeUntil = G.t + 5; giveOrder([u], { t: 'move', x: clamp(u.x + dx / L * 9, 3, MAP - 3), z: clamp(u.z + dz / L * 9, 3, MAP - 3) }); }
      continue;
    }
    if (!u.def.atk) continue;
    let foe = null, foeD = 1e9; aiForHostile(T, u.x, u.z, 10, e => { if (e.kind === 'unit') { const d = distEnt(u, e); if (d < foeD) { foeD = d; foe = e; } } });
    if (!foe) continue;
    if (frac < A.fleeAt && !(u.def.faction === 'swarm' && frac > .1 && false)) { u.fleeUntil = G.t + 7; giveOrder([u], { t: 'move', x: home.x + (G.rng() - .5) * 4, z: home.z + (G.rng() - .5) * 4 }); continue; }
    const a = u.def.atk;
    if (diff >= 2 && a.range >= 5.5 && foeD < 2.4 && u.cd > .15 && (foe.def.atk && foe.def.atk.range < 2.5)) { // retroceder y disparar
      const dx = u.x - foe.x, dz = u.z - foe.z, L = Math.hypot(dx, dz) || 1, bx = u.x + dx / L * 2.6, bz = u.z + dz / L * 2.6;
      if (!blockedAt(bx, bz) && u.def.air !== undefined) { const o0 = u.orders[0]; if (o0 && o0.kite) { o0.x = bx; o0.z = bz; } else u.orders.unshift({ t: 'move', x: bx, z: bz, kite: true }); } // sin apilar retiradas: se actualiza la que ya está en curso
    }
  }
}
