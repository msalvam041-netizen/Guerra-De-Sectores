'use strict';
/* ===== FÓSFORO: fauna hostil del planeta (equipo 2, neutral) =====
   Individuos y manadas con roles: emboscada, escaramuza (kiting), rebaño (huye herido), bandada aérea y jefe territorial.
   Solo atacan si se las molesta: daño recibido, o invadir su radio de alarma. Toda la manada reacciona a la vez. */
function defWild(id, name, p) {
  const d = Object.assign({ id, name, faction: 'wild', role: 'wild', kind: 'unit', hp: 50, sh: 0, armor: 0, speed: 3, sight: 10, r: .45, supply: 0, time: 0, tags: ['bio'], air: false, atk: null, req: [], abil: [], energy: 0, worker: false, note: '', cost: { m: 0, g: 0 }, wild: true }, p);
  DEFS[id] = d; return d;
}
defWild('wl_skitter', 'Reptador de arena', { hp: 30, speed: 4.8, sight: 9, r: .34, tags: ['light', 'bio'], atk: A(6, .6, .55, { proj: 'melee' }), beh: 'ambush', disturb: 4.5, leash: 26, bounty: 6, note: 'Se entierra y embosca en manada.' });
defWild('wl_spitter', 'Escupidor ácido', { hp: 60, speed: 3.2, sight: 11, r: .42, tags: ['light', 'bio'], atk: A(9, 6, 1.1, { air: true, proj: 'spine', spd: 28 }), beh: 'skirm', disturb: 8, leash: 24, bounty: 12, note: 'Escupe a distancia y retrocede si le alcanzan.' });
defWild('wl_brute', 'Pastor colosal', { hp: 340, armor: 1, speed: 2.5, sight: 9, r: .8, tags: ['armored', 'bio'], atk: A(20, 1.3, 1.3, { proj: 'melee', splash: 1.2 }), beh: 'herd', disturb: 0, leash: 22, bounty: 28, note: 'Herbívoro dócil. Si se le agrede, el rebaño carga; huye si está muy herido.' });
defWild('wl_glider', 'Planeador', { hp: 65, speed: 4.3, sight: 12, r: .5, air: true, tags: ['light', 'bio', 'air'], atk: A(7, 5, .9, { air: true, proj: 'spine', spd: 30 }), beh: 'flock', disturb: 9, leash: 30, bounty: 14, note: 'Bandada aérea territorial.' });
defWild('wl_titan', 'Titán de roca', { hp: 950, armor: 2, speed: 2.3, sight: 11, r: 1.1, tags: ['armored', 'bio'], atk: A(38, 1.7, 1.8, { proj: 'melee', splash: 2.2 }), beh: 'boss', disturb: 6.5, leash: 30, bounty: 130, note: 'Jefe territorial. Se enfurece por debajo de la mitad de vida.' });

function wildOk(x, z) { return x > 3 && z > 3 && x < MAP - 3 && z < MAP - 3 && !blockedAt(x, z) && !blockedAt(x + .8, z) && !blockedAt(x - .8, z) && !blockedAt(x, z + .8) && !blockedAt(x, z - .8); }
function wildSpawn(id, pack, x, z) {
  const d = DEFS[id];
  for (let k = 0; k < 14; k++) { if (d.air ? true : wildOk(x, z)) break; x += (G.rng() - .5) * 3; z += (G.rng() - .5) * 3; }
  if (!d.air && !wildOk(x, z)) return null;
  const u = spawnUnit(id, 2, x, z, true);
  u.wild = { pack, home: { x, z }, beh: d.beh, st: 'idle', t: 1 + G.rng() * 4, wp: null, tgt: null, lost: 0, scanT: G.rng() * .4, leash: d.leash, disturb: d.disturb, rest: false, idleT: 0 };
  if (d.beh === 'ambush') u.hidden = true;
  pack.members.push(u); return u;
}
function wildPack(x, z, list, spread) {
  const pack = { id: G.npack++, home: { x, z }, members: [], alertT: -99, tgtTeam: -1, tgtId: -1 };
  let n = 0;
  for (const id of list) { const a = G.rng() * Math.PI * 2, r = 1 + G.rng() * (spread || 3); if (wildSpawn(id, pack, x + Math.cos(a) * r, z + Math.sin(a) * r)) n++; }
  if (n) G.packs.set(pack.id, pack); return pack;
}
const many = (id, n) => Array(n).fill(id);
function partnerSite(i) { if (i < 2) return 1 - i; if (i === 6) return 6; if (i < 6) return i < 4 ? i + 2 : i - 2; return (i % 2 === 1) ? i + 1 : i - 1; }
/* Fauna de un mapa personalizado: solo las manadas colocadas en el editor (sin simetría ni aleatoriedad añadida) */
function spawnCustomWild(cm) {
  for (const p of (cm.wild || [])) { const list = (p.u || []).filter(id => DEFS[id] && DEFS[id].kind === 'unit'); if (list.length) wildPack(p.x, p.z, list, p.s || 3); }
}
function spawnWildlife() {
  const K = MAPK, rn = () => G.rng(), ri = (a, b) => a + ((rn() * (b - a + 1)) | 0);
  const st = G.sites, safe = 36 + 8 * K, farFrom = (x, z) => Math.min(Math.hypot(x - st[0].x, z - st[0].z), Math.hypot(x - st[1].x, z - st[1].z));
  const tierOf = (x, z) => clamp(farFrom(x, z) / (MAP * .36), 0, 1);
  const comp = (tier, center) => {
    const r = rn();
    if (center) return [...many('wl_titan', 2), ...many('wl_spitter', 4), ...many('wl_skitter', 3)];
    if (tier < .4) return r < .4 ? many('wl_skitter', ri(4, 6)) : r < .7 ? many('wl_brute', ri(2, 3)) : many('wl_glider', ri(2, 3));
    if (tier < .75) return r < .35 ? [...many('wl_spitter', 3), ...many('wl_skitter', 3)] : r < .7 ? ['wl_titan', ...many('wl_brute', 2)] : [...many('wl_glider', 3), ...many('wl_spitter', 2)];
    return r < .6 ? ['wl_titan', ...many('wl_spitter', 3), ...many('wl_skitter', 3)] : ['wl_titan', ...many('wl_brute', 2), ...many('wl_glider', 2)];
  };
  const mir = (x, z) => [MAP - x, MAP - z], seen = new Set();
  // campamentos en expansiones (simétricos)
  for (const s of st) {
    if (s.i < 2 || s.i === 2 || s.i === 4 || seen.has(s.i)) continue;
    const j = partnerSite(s.i); seen.add(s.i); seen.add(j);
    if (s.center) { const a = rn() * 6.28, x = s.x + Math.cos(a) * 12, z = s.z + Math.sin(a) * 12; wildPack(x, z, comp(1, true), 4); continue; }
    if (farFrom(s.x, s.z) < safe) continue;
    if (rn() < .22) continue;
    const list = comp(tierOf(s.x, s.z)), a = rn() * 6.28, rr = 11 + rn() * 3, x = s.x + Math.cos(a) * rr, z = s.z + Math.sin(a) * rr, m = mir(x, z);
    wildPack(x, z, list, 3); wildPack(m[0], m[1], list, 3);
  }
  // manadas errantes
  const roam = Math.round(K * K * .9 + 1);
  for (let k = 0; k < roam; k++) {
    let x = 0, z = 0, ok = false;
    for (let t = 0; t < 40 && !ok; t++) { x = 8 + rn() * (MAP - 16); z = 8 + rn() * (MAP - 16); ok = farFrom(x, z) > safe && wildOk(x, z) && Math.hypot(x - MAP / 2, z - MAP / 2) > 14; const m = mir(x, z); if (ok && farFrom(m[0], m[1]) <= safe) ok = false; }
    if (!ok) continue;
    const r = rn(), tier = tierOf(x, z);
    const list = r < .4 ? many('wl_brute', ri(2, 4)) : r < .65 ? many('wl_skitter', ri(3, 5)) : r < .82 ? many('wl_glider', ri(2, 3)) : r < .95 ? many('wl_spitter', ri(2, 3)) : (tier > .45 ? ['wl_titan'] : many('wl_brute', 2));
    const m = mir(x, z); wildPack(x, z, list, 3); wildPack(m[0], m[1], list, 3);
  }
}

/* ---------- comportamiento ---------- */
function wildAlert(e, own) {
  if (!own || own.team === 2 || own.team < 0) return;
  const w = e.wild, pack = w.pack;
  pack.alertT = G.t; pack.tgtTeam = own.team; pack.tgtId = own.id;
  for (const m of pack.members) {
    if (m.dead || m.wild.st === 'flee') continue;
    const mw = m.wild;
    if (mw.st !== 'hunt') { mw.st = 'hunt'; mw.lost = 0; mw.wp = null; m.path = null; if (mw.beh === 'ambush') m.buffs.stim = 2.5; }
    m.hidden = false; mw.tgt = own.id;
  }
}
function wildDied(e, own) {
  const pack = e.wild.pack, i = pack.members.indexOf(e); if (i >= 0) pack.members.splice(i, 1);
  const T = own && own.team >= 0 && own.team < 2 ? G.teams[own.team] : null;
  if (T && e.def.bounty) { T.m += e.def.bounty; if (T.human) msg(T.id, '+' + e.def.bounty + ' cristales (' + e.def.name + ')', 'ok'); }
}
function wildPick(u, w) {
  const pack = w.pack, a = atkOf(u); let best = null, bs = 1e9;
  const home = w.home;
  forNear(u.x, u.z, 15, e => {
    if (e.team < 0 || e.team > 1 || e.hidden || !canHit(a, e)) return;
    if (Math.hypot(e.x - home.x, e.z - home.z) > w.leash + 6) return;
    const d = distEnt(u, e); if (d > 15) return;
    let s = d + prio(e) * 3; if (e.id === pack.tgtId) s -= 8; else if (e.team === pack.tgtTeam) s -= 2; if (s < bs) { bs = s; best = e; }
  });
  return best;
}
function wildBegin(u, st) { const w = u.wild; w.st = st; w.tgt = null; w.wp = null; u.path = null; w.lost = 0; w.t = 1; }
function updWild(u, dt) {
  const d = u.def, w = u.wild, home = w.home;
  u.cd = Math.max(0, u.cd - dt); u.spdMul = 1;
  for (const k in u.buffs) { u.buffs[k] -= dt; if (u.buffs[k] <= 0) delete u.buffs[k]; }
  const dh = Math.hypot(u.x - home.x, u.z - home.z);
  if (w.rest || w.st === 'return') u.hp = Math.min(u.maxhp, u.hp + (w.st === 'return' || dh < 4 ? .07 : .02) * u.maxhp * dt);
  else if (G.t - u.lastHit > 8) u.hp = Math.min(u.maxhp, u.hp + .01 * u.maxhp * dt);
  if (w.rest && u.hp >= u.maxhp * .75) w.rest = false;
  if (w.beh === 'boss' && w.st === 'hunt' && u.hp < u.maxhp * .5) u.buffs.stim = .5;
  switch (w.st) {
    case 'idle': {
      w.scanT -= dt;
      if (w.scanT <= 0) {
        w.scanT = .3 + G.rng() * .15;
        if (w.disturb > 0 && !w.rest) {
          let who = null; forNear(u.x, u.z, w.disturb, e => { if (!who && e.team >= 0 && e.team < 2 && !e.hidden && distEnt(u, e) <= w.disturb) who = e; });
          if (who) { wildAlert(u, { team: who.team, id: who.id }); return; }
        }
      }
      if (w.beh === 'ambush') { w.idleT += dt; if (!u.hidden && w.idleT > 2.5) u.hidden = true; return; }
      if (w.wp) { u.spdMul = .45; w.t -= dt; if (steerTo(u, w.wp.x, w.wp.z, dt, .6) || w.t <= 0) { w.wp = null; w.t = 2 + G.rng() * 6; } }
      else { w.t -= dt; if (w.t <= 0) { const R = w.beh === 'flock' ? 12 : w.beh === 'herd' ? 7 : 4, a = G.rng() * 6.28, r = G.rng() * R, x = home.x + Math.cos(a) * r, z = home.z + Math.sin(a) * r; if (d.air || wildOk(x, z)) { w.wp = { x, z }; w.t = 9; } else w.t = 1; } }
      return;
    }
    case 'hunt': {
      w.idleT = 0; u.hidden = false;
      let t = w.tgt ? G.byId.get(w.tgt) : null;
      if (!t || t.dead || t.team > 1 || t.team < 0 || t.hidden || !canHit(atkOf(u), t)) t = null;
      w.scanT -= dt;
      if (!t || w.scanT <= 0) { w.scanT = .35; const nt = wildPick(u, w); if (nt) { t = nt; w.tgt = nt.id; } }
      if (!t) { w.lost += dt; if (w.lost > 3.5) wildBegin(u, 'return'); return; }
      w.lost = 0;
      if (dh > w.leash) { wildBegin(u, 'return'); return; }
      const fleeAt = w.beh === 'herd' ? .3 : w.beh === 'flock' ? .35 : w.beh === 'skirm' ? .2 : 0;
      if (fleeAt && u.hp < u.maxhp * fleeAt) { wildBegin(u, 'flee'); return; }
      const a = atkOf(u), de = distEnt(u, t);
      if (w.beh === 'skirm' && de < 3.2 && !t.def.air) { // escaramuza: retrocede mientras dispara
        const dx = u.x - t.x, dz = u.z - t.z, L = Math.hypot(dx, dz) || 1, bx = u.x + dx / L * 3, bz = u.z + dz / L * 3;
        if (!blockedAt(bx, bz)) steerTo(u, bx, bz, dt, .3);
        if (u.cd <= 0 && de <= a.range) fire(u, t, a); return;
      }
      attackTgt(u, t, dt, true); return;
    }
    case 'flee': {
      u.spdMul = 1.3; u.hidden = false;
      if (steerTo(u, home.x, home.z, dt, 2.5)) { w.st = 'idle'; w.rest = true; w.t = 1; w.wp = null; }
      return;
    }
    case 'return': {
      u.spdMul = 1.15;
      if (steerTo(u, home.x, home.z, dt, 2)) { w.st = 'idle'; w.rest = u.hp < u.maxhp * .75; w.t = 2; w.wp = null; w.idleT = 0; }
      return;
    }
  }
}
