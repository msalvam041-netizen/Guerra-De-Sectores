'use strict';
/* ===== FÓSFORO: interfaz de aprendizaje por refuerzo (compartida por el entrenamiento y el juego) =====
   Acciones macro (la microgestión la resuelve aiMicro; mejoras, habilidades, MULE/Cronoimpulso y mutaciones, aiUpkeepNN de ai.js), observación con niebla
   y una MLP pequeña que se ejecuta en el navegador a partir de un JSON de pesos. */
const RL = (function () {
  const ROLES5 = ['trooper', 'brawler', 'support', 'tank', 'air'];
  const BROLES = ['hall', 'supply', 'barracks', 'lab', 'factory', 'airport', 'gas', 'turret'];
  const ACTIONS = ['noop', 'attack', 'retreat', 'hold',
    'train:worker', 'train:trooper', 'train:brawler', 'train:support', 'train:tank', 'train:air',
    'build:supply', 'build:barracks', 'build:lab', 'build:factory', 'build:airport', 'build:gas', 'build:turret',
    'build:tech', 'build:hall', 'build:bunker', 'explore'];
  /* 17 build:tech: siguiente requisito tecnológico (anexos, Guarida, Lair…) · 18 build:hall: expansión (nuevo centro en el mejor sitio libre explorado, con hueco libre si está obstruido) ·
     19 build:bunker: búnker en el centro menos defendido (solo facciones con guarnición) · 20 explore: envía la unidad más rápida (o un obrero ocioso) al sitio sin explorar más cercano.
     Los índices 0-17 no cambian: una política antigua (net.nobs/net.nact menores) sigue funcionando. */
  const NA = ACTIONS.length, GRID = 4, GAS_EXP = true, SAVE_EXP = true, STANCE_LOCK = 8, SAVE_MAX = 90, REPAIR_FRAC = .1; /* SAVE_EXP: ahorro para expandir (como `saving` de aiThink0); STANCE_LOCK: s sin poder cambiar de postura; SAVE_MAX: s máx. seguidos ahorrando; REPAIR_FRAC: tope de obreros reparando */ /* GAS_EXP=false restaura el comportamiento anterior (solo géiseres del centro principal) */
  const NOBS0 = 6 + 2 + 5 + 8 + 2 + 1 + 5 + 6 + GRID * GRID * 2, NX = 10, NX2 = 8, NOBS = NOBS0 + NX + NX2; /* NOBS0 = 67 originales; NX rasgos de economía/expansión añadidos al final */
  const cl01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
  const classify = d => ROLES5.includes(d.role) ? d.role : d.air ? 'air' : (d.tags.includes('armored') ? 'tank' : d.tier >= 2 ? 'support' : 'trooper');
  const myUnits = T => G.ents.filter(e => !e.dead && e.team === T.id && e.kind === 'unit' && !e.inside);
  const myBlds = T => G.ents.filter(e => !e.dead && e.team === T.id && e.kind === 'bld');
  const armyOf = T => myUnits(T).filter(u => !u.def.worker && (u.def.atk || u.def.atk2));
  function mainHall(T) { return myBlds(T).find(b => b.def.role === 'hall' && b.done) || myBlds(T).find(b => b.def.role === 'hall') || null; }
  function homePt(T) { const h = mainHall(T), s = G.sites[T.id]; return h ? { x: h.x, z: h.z } : { x: s.x, z: s.z }; }
  function enemyId(T) { return 1 - T.id; }

  function obs(T, o) {
    o = o || {}; const F = FAC[T.faction], v = [], eid = enemyId(T), mine = myUnits(T), bl = myBlds(T);
    const army = mine.filter(u => !u.def.worker), wk = mine.filter(u => u.def.worker);
    const asup = army.reduce((s, u) => s + (u.def.supply || .5), 0);
    v.push(Math.min(3, T.m / 1000), Math.min(3, T.g / 1000), T.sup / 200, T.cap / 200, T.cap ? Math.min(1, T.sup / T.cap) : 1, Math.min(1.5, G.t / (o.horizon || 600)));
    v.push(Math.min(2, wk.length / 40), Math.min(2, asup / 100));
    for (const r of ROLES5) v.push(Math.min(2, army.filter(u => classify(u.def) === r).length / 20));
    for (const r of BROLES) v.push(Math.min(2, bl.filter(b => b.def.role === r && b.done).length / 4));
    let q = 0; for (const b of bl) q += b.queue.length; v.push(Math.min(2, q / 10), Math.min(1, bl.filter(b => !b.done).length / 4));
    v.push(army.length ? army.reduce((s, u) => s + (u.hp + u.sh) / (u.maxhp + u.maxsh), 0) / army.length : 1);
    // enemigo visible ahora
    const ev = [], ebk = [];
    for (const e of G.ents) { if (e.dead || e.team !== eid || e.hidden) continue; if (e.kind === 'unit' && visibleTo(T.id, e)) ev.push(e); else if (e.kind === 'bld' && (e.seen[T.id] || visibleTo(T.id, e))) ebk.push(e); }
    for (const r of ROLES5) v.push(Math.min(2, ev.filter(e => classify(e.def) === r).length / 20));
    v.push(Math.min(2, ev.reduce((s, e) => s + (e.def.supply || .5), 0) / 100), Math.min(2, ev.filter(e => e.def.worker).length / 20));
    v.push(Math.min(2, ebk.length / 10), ebk.some(e => e.def.role === 'hall') ? 1 : 0);
    const h = mainHall(T) || homePt(T); let thr = 0; for (const e of ev) if (!e.def.worker && Math.hypot(e.x - h.x, e.z - h.z) < 20) thr = 1;
    v.push(thr);
    let cx = 0, cz = 0; for (const u of army) { cx += u.x; cz += u.z; } const tg = attackTarget(T);
    v.push(army.length && tg ? Math.min(1.5, Math.hypot(cx / army.length - tg.x, cz / army.length - tg.z) / MAP) : 0);
    // rejilla 4x4: ejército propio / enemigo visible
    const gm = new Float32Array(GRID * GRID), ge = new Float32Array(GRID * GRID), cell = MAP / GRID;
    const gi = e => Math.min(GRID - 1, (e.z / cell) | 0) * GRID + Math.min(GRID - 1, (e.x / cell) | 0);
    for (const u of army) gm[gi(u)] += u.def.supply || .5; for (const e of ev) ge[gi(e)] += e.def.supply || .5;
    for (let i = 0; i < GRID * GRID; i++) v.push(Math.min(2, gm[i] / 20));
    for (let i = 0; i < GRID * GRID; i++) v.push(Math.min(2, ge[i] / 20));
    if ((o.nobs || NOBS) > NOBS0) { // rasgos añadidos: bases productivas/agotadas, minerales restantes, ociosos, sitios libres, exploración, búnkeres, defensas, fauna cazando, daño
      const halls = bl.filter(b => b.def.role === 'hall' && b.done), left = halls.map(b => aiResLeft(b.x, b.z, 14)), prod = left.filter(x => x > 250).length;
      const exp = halls.length ? aiExpSites(T, mainHall(T) || halls[0], true, 3) : { cands: [] };
      const bun = bl.filter(b => b.def.garrison && b.done), sts = bl.filter(b => b.done && (b.def.role === 'turret' || b.def.garrison));
      let unk = 0; for (const q of G.sites) if (T.vis[ci(q.x, q.z)] === 0) unk++;
      let hunt = 0; for (const e of G.ents) if (e.wild && !e.dead && !e.hidden && e.wild.st === 'hunt' && visibleTo(T.id, e) && halls.some(b => Math.hypot(e.x - b.x, e.z - b.z) < 22)) { hunt = 1; break; }
      const dn = bl.filter(b => b.done); 
      v.push(Math.min(2, prod / 4), Math.min(2, (halls.length - prod) / 4), Math.min(2, left.reduce((q, x) => q + x, 0) / 8000),
        wk.length ? wk.filter(w => !w.orders.length && !w.hidden).length / wk.length : 0, Math.min(2, exp.cands.length / 4), G.sites.length ? unk / G.sites.length : 0,
        bun.length ? bun.reduce((q, b) => q + paxUsed(b), 0) / bun.reduce((q, b) => q + b.def.cap, 0) : 0, Math.min(2, sts.length / 8), hunt,
        dn.length ? dn.filter(b => b.hp < b.maxhp * .85).length / dn.length : 0);
    }
    if ((o.nobs || NOBS) > NOBS0 + NX) { // memoria: última postura (attack/retreat/hold/ninguna), s desde que se ordenó, ahorrando, s ahorrando, centros en marcha
      const R = T.rl || {}, st = R.st, sv = saveState(T, o); let pend = 0; for (const { o: q } of pendingBuilds(T)) if (DEFS[q.def] && DEFS[q.def].role === 'hall') pend++;
      v.push(st && st.a === 1 ? 1 : 0, st && st.a === 2 ? 1 : 0, st && st.a === 3 ? 1 : 0, st ? 0 : 1, st ? Math.min(1, (G.t - st.t) / 30) : 1, sv ? 1 : 0, sv && R.saveT0 != null ? Math.min(1, (G.t - R.saveT0) / SAVE_MAX) : 0,
        Math.min(1, (bl.filter(b => b.def.role === 'hall' && !b.done).length + pend) / 2));
    }
    return o.nobs && o.nobs < v.length ? v.slice(0, o.nobs) : v;
  }
  function attackTarget(T) {
    let best = null, bd = 1e9; const h = homePt(T);
    for (const e of G.ents) if (!e.dead && e.team === enemyId(T) && !e.hidden) {
      if (e.kind === 'bld' ? !(e.seen[T.id] || visibleTo(T.id, e)) : !(e.kind === 'unit' && visibleTo(T.id, e))) continue;
      const d = dist2(e.x, e.z, h.x, h.z) - (e.kind === 'bld' ? 0 : 200); if (d < bd) { bd = d; best = e; }
    }
    if (best) return { x: best.x, z: best.z };
    const s = G.sites[enemyId(T)]; return s ? { x: s.x, z: s.z } : { x: MAP / 2, z: MAP / 2 };
  }
  function producers(T, id) { return myBlds(T).filter(b => b.done && b.def.trains.includes(id)); }
  /* construcciones pedidas por esta capa y aún sin colocar: reservan sus recursos y bloquean nuevas construcciones durante 25 s;
     pasado ese plazo econ() las cancela (un obrero atascado dejaría órdenes duplicadas sobre el mismo solar/géiser) */
  const BLOCK_S = 25, GAS_S = 60, STALL_S = 8; /* un obrero que va a un géiser pegado al centro puede quedar encajado contra los cristales (>100 s): se detecta parado STALL_S y se cambia de obrero */
  /* extractor: igual que aiBuild (géiser libre más cercano al centro) pero sin elegir a un obrero que se atascó hace poco */
  /* centros que pueden recibir extractores: el principal y, desde la mejora «gas en expansiones», cualquier centro terminado (antes solo el principal → sin gas en mapas con expansiones) */
  function gasHalls(T, main) { return GAS_EXP ? myBlds(T).filter(b => b.def.role === 'hall' && b.done) : [main]; }
  function gasAct(T, main, wk) {
    const d = DEFS[FAC[T.faction].blds.gas]; if (!d || T.m < d.cost.m || T.g < d.cost.g) return false;
    let best = null, bd = 1e9; const hs = gasHalls(T, main);
    for (const r of G.res) if (r.res === 'g' && !r.ref && r.amt > 0) for (const h of hs) { const dd = dist2(r.x, r.z, h.x, h.z); if (dd < bd && dd < 324) { bd = dd; best = r; } }
    if (!best) return false;
    const ws = wk.filter(w => !w.orders.some(o => o.t === 'build') && !(w.rlSkip != null && G.t - w.rlSkip < 120)); if (!ws.length) return false;
    ws.sort((p, q) => (p.cargo > 0) - (q.cargo > 0) || dist2(p.x, p.z, best.x, best.z) - dist2(q.x, q.z, best.x, best.z));
    return cmdBuild([ws[0]], d.id, best.x, best.z);
  }
  function tagPending(T) { for (const { o } of pendingBuilds(T)) if (o.rlT == null) o.rlT = G.t; }
  function pendingBuilds(T) { const r = []; for (const w of myUnits(T)) if (w.def.worker) for (const o of w.orders) if (o.t === 'build' && !o.b) r.push({ w, o }); return r; }
  function reserved(T) { let m = 0, g = 0; for (const { o } of pendingBuilds(T)) { const d = DEFS[o.def]; if (d) { m += d.cost.m; g += d.cost.g; } } return { m, g }; }
  function trainErr(T, role, allow) {
    const F = FAC[T.faction], id = F.units[role]; if (!id || (allow && !allow.includes(role))) return 'no';
    const rv = reserved(T), dd = DEFS[id]; if (dd && (T.m - rv.m < dd.cost.m || T.g - rv.g < dd.cost.g)) return 'no';
    let ok = false; for (const b of producers(T, id)) if (b.queue.length < 2 && !canQueue(b, id)) ok = true; return ok ? null : 'no';
  }
  function buildErr(T, role, allow) {
    const F = FAC[T.faction]; if (allow && !allow.includes(role)) return 'no';
    const id = role === 'supply' && F.larva ? null : F.blds[role]; if (role === 'supply' && F.larva) { const oid = F.units.overlord; return producers(T, oid).some(b => !canQueue(b, oid) && b.queue.length < 2) ? null : 'no'; }
    const d = DEFS[id], rv = reserved(T); if (!d || d.noBuild || T.m - rv.m < d.cost.m || T.g - rv.g < d.cost.g || !meetReq(T, d.req)) return 'no';
    const wk = myUnits(T).filter(u => u.def.worker); if (!wk.length) return 'no';
    if (F.power && !['hall', 'supply', 'gas'].includes(d.role) && !G.ents.some(e => !e.dead && e.team === T.id && e.def.power && e.done)) return 'no'; // sin pilón terminado aiBuild no puede colocar nada
    for (const { o } of pendingBuilds(T)) if (o.rlT != null && (G.t - o.rlT < BLOCK_S || (role === 'gas' && DEFS[o.def] && DEFS[o.def].isGas))) return 'no'; // una construcción a la vez hasta colocarse (dos órdenes elegirían el mismo solar/recursos y una se descartaría en silencio)
    let n = 0; for (const b of myBlds(T)) if (b.def.id === id) n++; for (const w of wk) for (const o of w.orders) if (o.t === 'build' && !o.b && o.def === id) n++;
    const nh = GAS_EXP ? myBlds(T).filter(b => b.def.role === 'hall' && b.done).length : 0, lim = { supply: 99, barracks: 4, lab: 1, factory: 2, airport: 2, gas: GAS_EXP ? Math.min(8, Math.max(4, 2 * nh)) : 4, turret: 4, hall: 12, bunker: 4 }[role] || 2; if (n >= lim) return 'no';
    if (role === 'hall') { const mh = mainHall(T); if (!mh) return 'no'; const ex = aiExpSites(T, mh, true, 3); if (!ex.best || !ex.cands.some(q => aiHallSpot(T, d, q))) return 'no'; }
    if (role === 'supply' && T.cap >= 200) return 'no';
    if (role === 'gas') { const mh = mainHall(T), hs = mh ? gasHalls(T, mh) : []; if (!G.res.some(r => r.res === 'g' && !r.ref && r.amt > 0 && hs.some(h => dist2(r.x, r.z, h.x, h.z) < 324))) return 'no'; }
    return null;
  }

  /* ---- build:tech: requisito tecnológico pendiente de las unidades/edificios permitidos (anexo, morfo o edificio) ---- */
  function techDef(F, k) { if (F.blds[k]) return DEFS[F.blds[k]]; for (const r in F.blds) { const d = DEFS[F.blds[r]]; if (d && d.key === k) return d; } return null; }
  function techPick(T, allow) {
    const F = FAC[T.faction]; if (!allow || !allow.includes('tech')) return null;
    const tg = []; for (const r of ROLES5) if (allow.includes(r) && F.units[r]) tg.push(DEFS[F.units[r]]);
    for (const r of BROLES) if (allow.includes(r) && F.blds[r]) tg.push(DEFS[F.blds[r]]);
    const seen = {}, walk = (k, depth) => {
      if (seen[k] || depth > 3 || meetReq(T, [k])) return null; seen[k] = 1;
      const d = techDef(F, k); if (!d || d.noBuild) return null;
      for (const q of d.req || []) if (!meetReq(T, [q])) { if (BROLES.includes(q) && q !== 'hall') return null; const x = walk(q, depth + 1); if (x) return x; return null; }
      return d;
    };
    for (const u of tg) for (const k of u.req || []) { if (BROLES.includes(k) && k !== 'hall') continue; const d = walk(k, 0); if (d) return d; }
    return null;
  }
  function techHost(T, d) {
    const hostKeys = d.addon ? d.hostBlds : d.morphFrom ? [d.morphFrom] : null; if (!hostKeys) return null;
    return myBlds(T).find(b => hostKeys.includes(b.def.key) && !canMorphBld(b, d)) || null;
  }
  function techErr(T, allow) {
    const d = techPick(T, allow); if (!d) return 'no';
    if (d.addon || d.morphFrom) return techHost(T, d) ? null : 'no';
    const F = FAC[T.faction], role = Object.keys(F.blds).find(r => F.blds[r] === d.id); if (!role) return 'no';
    return buildErr(T, role, (allow || []).concat([role]));
  }
  function techAct(T, allow) {
    const d = techPick(T, allow); if (!d) return;
    if (d.addon || d.morphFrom) { const b = techHost(T, d); if (b) cmdMorphBld(b, d); return; }
    const F = FAC[T.faction], role = Object.keys(F.blds).find(r => F.blds[r] === d.id), main = mainHall(T); if (!role || !main) return;
    if (typeof aiBuild === 'function' && aiBuild(T, role, main, myUnits(T).filter(u => u.def.worker))) tagPending(T);
  }
  /* ---- explore: exploración dirigida (misma idea que el explorador de aiThink) ---- */
  function exploreUnit(T) {
    const R = T.rl || (T.rl = {}), cur = R.sc && G.byId.get(R.sc); if (cur && !cur.dead) return cur;
    const army = armyOf(T).filter(u => !u.inside).sort((p, q) => q.def.speed - p.def.speed);
    if (army.length) return army[0];
    return myUnits(T).filter(u => u.def.worker && !u.orders.length && !u.hidden)[0] || null;
  }
  function exploreSite(T, u) {
    const h = homePt(T), R = T.rl || {}; let best = null, bd = 1e9;
    for (const q of G.sites) { if (T.vis[ci(q.x, q.z)] !== 0 || (R.skip && R.skip[q.i] > G.t)) continue; const d = dist2(q.x, q.z, h.x, h.z) + dist2(q.x, q.z, u.x, u.z) * .35; if (d < bd) { bd = d; best = q; } }
    return best;
  }
  function exploreErr(T) { const u = exploreUnit(T); return u && exploreSite(T, u) ? null : 'no'; }
  function exploreAct(T) {
    const u = exploreUnit(T); if (!u) return; const q = exploreSite(T, u); if (!q) return;
    const R = T.rl || (T.rl = {}); R.sc = u.id; R.tgt = q; giveOrder([u], { t: 'move', x: q.x, z: q.z }); u.hold = false;
  }
  /* ahorro para expandir (misma lógica que aiThink0): hace falta ampliar (base agotándose o ociosos) o ya pasó el minuto 4, hay sitio válido, no hay amenaza y falta dinero para el centro.
     Mientras dura, la máscara quita unidades de combate y construcciones caras; solo se permiten obreros, suministro, gas, centro y explorar. Se suelta tras SAVE_MAX s seguidos. */
  function saveState(T, o) {
    o = o || {}; const R = T.rl || (T.rl = {}), t = G.t;
    if (!SAVE_EXP || (o.roles && !o.roles.includes('hall'))) { R.saveT0 = null; return false; }
    const F = FAC[T.faction], d = DEFS[F.blds.hall], mh = mainHall(T); if (!d || !mh || t < 120) { R.saveT0 = null; return false; }
    if (R.saveOff && t < R.saveOff) return false;
    const bl = myBlds(T), halls = bl.filter(b => b.def.role === 'hall'), done = halls.filter(b => b.done); let pend = 0; for (const { o: q } of pendingBuilds(T)) if (DEFS[q.def] && DEFS[q.def].role === 'hall') pend++;
    const idle = myUnits(T).filter(u => u.def.worker && !u.orders.length && !u.hidden).length, low = done.some(h => aiResLeft(h.x, h.z, 14) < 2200), urgent = low || idle >= 3;
    let yes = (t > 240 || urgent) && halls.length + pend < (urgent ? 4 : 3);
    if (yes) { let as = 0; for (const u of armyOf(T)) as += u.def.supply || .5; if (!(as >= 4 || done.every(h => aiResLeft(h.x, h.z, 14) < 250))) yes = false; }
    if (yes) { const e = G.ents; for (const x of e) if (!x.dead && x.kind === 'unit' && x.team === enemyId(T) && !x.def.worker && !x.hidden && Math.hypot(x.x - mh.x, x.z - mh.z) < 20 && visibleTo(T.id, x)) { yes = false; break; } }
    if (yes) { const ex = aiExpSites(T, mh, true, 3); if (!ex.best || !ex.cands.some(q => aiHallSpot(T, d, q))) yes = false; }
    if (yes) { const rv = reserved(T); if (T.m - rv.m >= d.cost.m) yes = false; }
    if (!yes) { R.saveT0 = null; return false; }
    if (R.saveT0 == null) R.saveT0 = t;
    if (t - R.saveT0 > SAVE_MAX) { R.saveOff = t + 60; R.saveT0 = null; return false; }
    return true;
  }
  function mask(T, o) {
    o = o || {}; const allow = o.roles, m = new Uint8Array(NA), army = armyOf(T);
    m[0] = 1; if (army.length) { m[2] = m[3] = 1; let as = 0; for (const u of army) as += u.def.supply || .5; if (as >= (o.atkMin || 0)) m[1] = 1; } // attack solo con un mínimo de ejército (evita oleadas sueltas); retreat/hold siempre
    for (let a = 4; a < NA; a++) { const [k, r] = ACTIONS[a].split(':'); if (k === 'train') m[a] = trainErr(T, r, allow) ? 0 : 1; else if (k === 'explore') m[a] = (allow && !allow.includes('explore')) || exploreErr(T) ? 0 : 1; else if (k === 'build') m[a] = (r === 'tech' ? techErr(T, allow) : buildErr(T, r, allow)) ? 0 : 1; }
    const R = T.rl, st = R && R.st;
    if (army.length && st && G.t - st.t < STANCE_LOCK) { for (let i = 1; i <= 3; i++) if (i !== st.a) m[i] = 0; if (!m[st.a]) m[2] = m[3] = 1; } // compromiso de postura: sin saltar entre attack/retreat/hold durante STANCE_LOCK s (se suelta si attack deja de ser válida)
    if (saveState(T, o)) { // obreros solo hasta el objetivo de h0 (16 por base productiva + 3 por refinería): sin tope, entrenar obreros sin parar tampoco deja juntar el dinero
      const bl = myBlds(T), wk = myUnits(T).filter(u => u.def.worker).length, prodN = bl.filter(b => b.def.role === 'hall' && b.done && aiResLeft(b.x, b.z, 14) > 250).length, gas = bl.filter(b => b.def.isGas && b.done).length, wq = bl.reduce((q, b) => q + b.queue.filter(x => FAC[T.faction].units.worker === (x.id || x)).length, 0), full = wk + wq >= Math.max(1, prodN) * 16 + gas * 3;
      for (let a = 4; a < NA; a++) { const [k, r] = ACTIONS[a].split(':'); if ((k === 'train' && (r !== 'worker' || full)) || (k === 'build' && !['supply', 'gas', 'hall'].includes(r))) m[a] = 0; } }
    return m;
  }
  function act(T, a, o) {
    const [k, r] = ACTIONS[a].split(':'), F = FAC[T.faction];
    if (k === 'noop') return;
    if (k === 'attack' || k === 'retreat' || k === 'hold') {
      const army = armyOf(T); if (!army.length) return;
      { const R = T.rl || (T.rl = {}); if (!R.st || R.st.a !== a) R.st = { a, t: G.t }; }
      if (k === 'hold') { cmdHold(army); return; }
      const tg = k === 'attack' ? attackTarget(T) : homePt(T);
      for (const u of army) { const o = u.orders[0]; if (o && (o.t === 'amove' || o.t === 'move') && Math.hypot(o.x - tg.x, o.z - tg.z) < 3 && (k === 'attack') === (o.t === 'amove')) continue; if (k === 'attack') giveOrder([u], { t: 'amove', x: tg.x, z: tg.z, cur: null }); else giveOrder([u], { t: 'move', x: tg.x, z: tg.z }); u.hold = false; }
      return;
    }
    if (k === 'train') { const id = F.units[r]; const ps = producers(T, id).sort((p, q) => p.queue.length - q.queue.length); for (const b of ps) if (!cmdTrain(b, id)) return; return; }
    if (k === 'build' && r === 'tech') { techAct(T, o && o.roles); return; }
    if (k === 'explore') { exploreAct(T); return; }
    if (k === 'build') {
      if (r === 'supply' && F.larva) { const id = F.units.overlord; for (const b of producers(T, id)) if (!cmdTrain(b, id)) return; return; }
      const main = mainHall(T); if (!main) return; const wk = myUnits(T).filter(u => u.def.worker); if (typeof aiResumeBuilds === 'function') aiResumeBuilds(T, wk);
      if (r === 'gas') { if (gasAct(T, main, wk)) tagPending(T); }
      else if (r === 'hall') { if (aiExpand(T, wk, aiExpSites(T, main, true, 3))) tagPending(T); }
      else {
        const anchor = (r === 'turret' || r === 'bunker') ? aiDefAnchor(T, myBlds(T).filter(b => b.def.role === 'hall' && b.done), myBlds(T), main) : main;
        if (typeof aiBuild === 'function' && aiBuild(T, r, anchor, wk)) tagPending(T);
      }
    }
  }
  /* economía automática: obreros ociosos minan y los extractores se dotan */
  function econ(T) {
    const wk = myUnits(T).filter(u => u.def.worker);
    for (const { w, o } of pendingBuilds(T)) {
      if (o.rlT == null) continue;
      const p = w.rlP; if (!p || p.o !== o || Math.hypot(w.x - p.x, w.z - p.z) > .5) w.rlP = { o, x: w.x, z: w.z, t: G.t };
      const stuck = G.t - w.rlP.t >= STALL_S, late = G.t - o.rlT >= (DEFS[o.def] && DEFS[o.def].isGas ? GAS_S : BLOCK_S * 2);
      if (stuck || late) { w.orders = w.orders.filter(x => x !== o); w.rlSkip = G.t; } // orden atascada: se cancela (aún no había gasto) y el obrero vuelve a minar; no se le reasigna en 120 s
    }
    const A = T.ai || (T.ai = {}), bl = myBlds(T), halls = bl.filter(b => b.def.role === 'hall' && b.done), prod = halls.filter(b => aiResLeft(b.x, b.z, 14) > 250);
    let remoteN = 0; for (const w of wk) { const o = w.orders[0]; if (o && o.t === 'gather') { const q = G.byId.get(o.tgt); if (q && q.res === 'm' && !halls.some(b => Math.hypot(q.x - b.x, q.z - b.z) <= 15)) remoteN++; } }
    for (const w of wk) if (!w.orders.length && !w.hidden) { // ociosos: base productiva más cercana; si no queda ninguna, yacimiento explorado más cercano (hasta 12)
      const pool = prod.length ? prod : halls, h = pool.slice().sort((p, q) => dist2(p.x, p.z, w.x, w.z) - dist2(q.x, q.z, w.x, w.z))[0] || nearestHall(T.id, w.x, w.z), rs = h && nearestRes(h.x, h.z, 'm', 14, false);
      if (rs) giveOrder([w], { t: 'gather', tgt: rs.id, st: 'go', tm: 0 });
      else if (remoteN < 12) { const q = aiRemotePatch(T, w, A); if (q) { giveOrder([w], { t: 'gather', tgt: q.id, st: 'go', tm: 0 }); remoteN++; } }
    }
    const R = T.rl || (T.rl = {}), sc = R.sc && G.byId.get(R.sc); // explorador atascado 25 s: se cancela su orden y se aparta ese sitio un rato
    if (sc && !sc.dead && sc.orders.length) { if (!R.p || R.p.id !== sc.id || Math.hypot(sc.x - R.p.x, sc.z - R.p.z) > 2.5) R.p = { id: sc.id, x: sc.x, z: sc.z, t: G.t }; else if (G.t - R.p.t > 25) { if (R.tgt) (R.skip = R.skip || {})[R.tgt.i] = G.t + 300; sc.orders = []; R.p = null; R.sc = null; } }
    if (FAC[T.faction].build === 'bound' && typeof aiRepair === 'function') aiRepair(T, { workers: wk, blds: bl, army: armyOf(T), cap: Math.max(2, Math.floor(wk.length * REPAIR_FRAC)) });
    if (G.t >= (A.garT || 0) && bl.some(b => b.def.garrison && b.done)) { A.garT = G.t + 2; aiGarrison(T, bl, armyOf(T), armyOf(T).filter(u => !u.orders.length || u.hold || u.orders[0].t === 'move')); }
    if (typeof aiDecoy === 'function') { const main = mainHall(T); if (main) aiDecoy(T, { army: armyOf(T), halls, workers: wk, blds: bl, main, diff: 3 }); }
    for (const b of myBlds(T)) if (b.def.isGas && b.done && b.geyser) {
      const g = b.geyser, on = wk.filter(w => w.orders[0] && w.orders[0].tgt === g.id).length;
      if (on < 3) { const c = wk.filter(w => w.orders[0] && w.orders[0].t === 'gather' && w.orders[0].tgt !== g.id && !w.cargo).sort((p, q) => dist2(p.x, p.z, g.x, g.z) - dist2(q.x, q.z, g.x, g.z)); for (let i = 0; i < 3 - on && i < c.length; i++) giveOrder([c[i]], { t: 'gather', tgt: g.id, st: 'go', tm: 0 }); }
    }
    const h = mainHall(T), st = h ? { x: h.x + (MAP / 2 - h.x) * .2, z: h.z + (MAP / 2 - h.z) * .2 } : null;
    if (st) for (const b of myBlds(T)) if (b.def.trains.length && !b.def.isGas && !(b.def.role === 'hall' && !FAC[T.faction].larva && false)) { if (!(b.rally && b.rally.res)) b.rally = b.def.role === 'hall' ? b.rally : { x: st.x, z: st.z }; }
  }

  /* ---- MLP en JS: {layers:[{W:[[out][in]],b:[out]}], mask:true} ---- */
  function forward(net, x, m, greedy) {
    let h = Float32Array.from(x);
    for (let l = 0; l < net.layers.length; l++) {
      const L = net.layers[l], out = new Float32Array(L.b.length);
      for (let i = 0; i < out.length; i++) { let s = L.b[i]; const w = L.W[i]; for (let j = 0; j < h.length; j++) s += w[j] * h[j]; out[i] = l < net.layers.length - 1 ? Math.tanh(s) : s; }
      h = out;
    }
    let best = 0, bv = -1e30; for (let i = 0; i < h.length; i++) { if (m && !m[i]) continue; if (h[i] > bv) { bv = h[i]; best = i; } }
    if (greedy === false || (greedy === undefined && net.sample)) { /* muestreo del softmax enmascarado: es la política con la que se entrena (la voraz puede quedarse en 'noop') */
      const rnd = (typeof G !== 'undefined' && G.rng) ? G.rng : Math.random; let z = 0; const e = new Float64Array(h.length);
      for (let i = 0; i < h.length; i++) { if (m && !m[i]) continue; e[i] = Math.exp(h[i] - bv); z += e[i]; }
      let u = rnd() * z; for (let i = 0; i < h.length; i++) { if (!e[i]) continue; u -= e[i]; if (u <= 0) return i; }
    }
    return best;
  }
  return { ACTIONS, NA, NOBS, NOBS0, obs, mask, act, econ, forward, armyOf, attackTarget, classify, myUnits, myBlds, mainHall, homePt };
})();
var RL_NET = null; /* se rellena al cargar models/policy.json */
/* IA neuronal en el juego: se llama desde aiThink cuando T.ai.nn existe */
function rlThink(T) {
  const A = T.ai; if (!A.nn || !A.nn.net) return;
  if (!A.stage) { const s = G.sites[T.id]; A.stage = { x: s.x + (MAP / 2 - s.x) * .25, z: s.z + (MAP / 2 - s.z) * .25 }; }
  RL.econ(T);
  const o = { roles: A.nn.allow || null, horizon: A.nn.horizon || 600, atkMin: A.nn.atkMin || 0, nobs: A.nn.net.nobs || RL.NOBS0 };
  const a = RL.forward(A.nn.net, RL.obs(T, o), RL.mask(T, o));
  RL.act(T, a, o);
  aiUpkeepNN(T, o); // mejoras, habilidades, MULE/Cronoimpulso y mutaciones (la red solo decide macro)
}
