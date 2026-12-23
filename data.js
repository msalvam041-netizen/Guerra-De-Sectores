'use strict';
/* ===== FÓSFORO: datos del juego ===== */
const MAP = (function () { try { const v = +localStorage.getItem('fosforo_map'); if ([16, 32, 48, 64, 128, 256, 384, 512, 640].includes(v)) return v; } catch (e) {} return 256; })();
const STEP = 1 / 30, MAPK = MAP / 128;
const HOT = ['q','w','e','r','a','s','d','f','z','x','c','v'];
const TEAMCOL = [0x39ff88, 0xff6a2b, 0xe8e04a], TEAMCSS = ['#39ff88', '#ff6a2b', '#e8e04a'];
let SITES = [], EDGES = [], TOWERS = [], SD = null, PM = null;
/* Disposición mínima para entrenamiento (mapas de 16 a 64 casillas): dos bases en esquinas opuestas */
function miniLayout(o) {
  const c = MAP / 2, off = Math.max(5, Math.round(MAP * .22)), a = [off, off], b = [MAP - off, MAP - off];
  SITES = o.swapStart ? [b, a] : [a, b]; EDGES = [[0, 1]]; TOWERS = [];
  SD = new Float32Array(MAP * MAP).fill(99); PM = new Uint8Array(MAP * MAP);
}
function miniTerrain() {
  const N = MAP * MAP, T = G.terr; for (let i = 0; i < N; i++) { const x = i % MAP, z = (i / MAP) | 0; T[i] = (x < 2 || z < 2 || x >= MAP - 2 || z >= MAP - 2) ? 2 : 0; }
  G.CH = new Float32Array(N).fill(.3); G.H = new Float32Array((MAP + 1) * (MAP + 1)).fill(.3);
}

/* ===== Mapas personalizados (editor.html) =====
   Formato JSON v1: { fosforo_map:1, name, size, terr:"v:n,v:n,…" (RLE por filas; 0 suelo, 1 abismo/agua, 2 risco, 3 terreno lento),
   hgt:"v:n,…" (opcional, desplazamiento de altura en cuartos de casilla), sites:[{x,z,k:'s0'|'s1'|'e'|'c'}], res:[{t:'m'|'g',x,z,a?}],
   towers:[[x,z]], wild:[{x,z,u:['wl_brute',…]}] } */
function rleDec(str, n, Arr) {
  const out = new (Arr || Uint8Array)(n); let p = 0;
  if (str) for (const tok of String(str).split(',')) { const k = tok.indexOf(':'), v = +tok.slice(0, k), c = +tok.slice(k + 1); if (!(c > 0)) continue; for (let i = 0; i < c && p < n; i++) out[p++] = v; }
  return out;
}
function rleEnc(a) {
  const o = []; let i = 0; while (i < a.length) { let j = i + 1; while (j < a.length && a[j] === a[i]) j++; o.push(a[i] + ':' + (j - i)); i = j; } return o.join(',');
}
const CUSTOM_SIZES = [16, 32, 48, 64, 128, 256, 384, 512, 640];
/* Devuelve null si el mapa es jugable, o un texto con el primer problema grave */
function customCheck(cm) {
  if (!cm || cm.fosforo_map !== 1) return 'No es un mapa de Fósforo (v1)';
  if (!CUSTOM_SIZES.includes(cm.size)) return 'Tamaño no soportado: ' + cm.size;
  const N = cm.size * cm.size, T = rleDec(cm.terr, N);
  let tot = 0; for (const tok of String(cm.terr || '').split(',')) tot += +tok.slice(tok.indexOf(':') + 1) || 0;
  if (tot !== N) return 'El terreno no coincide con el tamaño (' + tot + ' ≠ ' + N + ')';
  const S = cm.sites || [], s0 = S.filter(s => s.k === 's0'), s1 = S.filter(s => s.k === 's1');
  if (s0.length !== 1 || s1.length !== 1) return 'Hace falta exactamente una base inicial del bando 1 y otra del bando 2';
  for (const s of [s0[0], s1[0]]) { const c = (s.z | 0) * cm.size + (s.x | 0); if (s.x < 0 || s.z < 0 || s.x >= cm.size || s.z >= cm.size || T[c] === 1 || T[c] === 2) return 'Una base inicial está sobre terreno bloqueado'; }
  if (!(cm.res || []).some(r => r.t === 'm' && Math.hypot(r.x - s0[0].x, r.z - s0[0].z) < 16) || !(cm.res || []).some(r => r.t === 'm' && Math.hypot(r.x - s1[0].x, r.z - s1[0].z) < 16)) return 'Cada base inicial necesita cristales a menos de 16 casillas';
  return null;
}
function customLayout(cm) {
  const S = cm.sites, a = S.find(s => s.k === 's0'), b = S.find(s => s.k === 's1'), rest = S.filter(s => s !== a && s !== b);
  SITES = [[a.x, a.z], [b.x, b.z], ...rest.map(s => [s.x, s.z])]; G.siteFlags = [0, 0, ...rest.map(s => s.k === 'c' ? 1 : 0)];
  EDGES = []; TOWERS = (cm.towers || []).map(t => [t[0] | 0, t[1] | 0]);
  SD = new Float32Array(MAP * MAP).fill(99); PM = new Uint8Array(MAP * MAP);
  for (const s of SITES) { const R = 21, sx = Math.round(s[0]), sz = Math.round(s[1]); for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const X = sx + i, Z = sz + j; if (X < 0 || Z < 0 || X >= MAP || Z >= MAP) continue; const d = Math.hypot(i, j), k = Z * MAP + X; if (d < SD[k]) SD[k] = d; } }
}
/* Disposición procedural simétrica (punto central): bases en extremos opuestos aleatorios, expansiones, torres */
function genLayout(seed) {
  const r = mulberry32(((seed | 0) ^ 0x9e3779b9) + 17), K = MAPK, c = MAP / 2, S = [];
  const mir = p => [MAP - p[0], MAP - p[1]], rd = p => [Math.round(p[0]), Math.round(p[1])];
  const cl = (v, a, b) => v < a ? a : v > b ? b : v;
  const th = r() * Math.PI * 2, dx = Math.cos(th), dz = Math.sin(th), t = (c - 22) / Math.max(Math.abs(dx), Math.abs(dz));
  let a = rd([c + dx * t, c + dz * t]), b = mir(a);
  if (r() < .5) { const q = a; a = b; b = q; }
  S.push(a, b);
  for (const [st, other] of [[a, b], [b, a]]) {
    const phi = Math.atan2(c - st[1], c - st[0]), sg = r() < .5 ? 1 : -1, d1 = 34 + 5 * (K - 1) * 1.6, d2 = d1 * 1.9;
    const p1 = rd([cl(st[0] + Math.cos(phi + sg * .55) * d1, 16, MAP - 16), cl(st[1] + Math.sin(phi + sg * .55) * d1, 16, MAP - 16)]);
    const p2 = rd([cl(st[0] + Math.cos(phi - sg * .35) * d2, 16, MAP - 16), cl(st[1] + Math.sin(phi - sg * .35) * d2, 16, MAP - 16)]);
    if (st === a) { S.push(p1, p2); } else { S.push(mir(S[2]), mir(S[3])); }
  }
  S.push([c, c]);
  const minD = 36 + 14 * (K - 1);
  for (let k = 0; k < 7000; k++) {
    const p = rd([16 + r() * (MAP - 32), 16 + r() * (MAP - 32)]), q = mir(p); let ok = Math.hypot(p[0] - q[0], p[1] - q[1]) >= minD;
    for (let i = 0; ok && i < S.length; i++) if (Math.hypot(S[i][0] - p[0], S[i][1] - p[1]) < minD || Math.hypot(S[i][0] - q[0], S[i][1] - q[1]) < minD) ok = false;
    if (ok) S.push(p, q);
  }
  const E = new Set(), add = (i, j) => { if (i !== j) E.add(i < j ? i + ',' + j : j + ',' + i); }, n = S.length, dd = (i, j) => Math.hypot(S[i][0] - S[j][0], S[i][1] - S[j][1]);
  const inT = new Uint8Array(n); inT[0] = 1;
  for (let k = 1; k < n; k++) { let bi = -1, bj = -1, bd = 1e9; for (let i = 0; i < n; i++) if (inT[i]) for (let j = 0; j < n; j++) if (!inT[j] && dd(i, j) < bd) { bd = dd(i, j); bi = i; bj = j; } inT[bj] = 1; add(bi, bj); }
  for (let i = 0; i < n; i++) { const o = []; for (let j = 0; j < n; j++) if (j !== i) o.push([dd(i, j), j]); o.sort((p, q) => p[0] - q[0]); for (let k = 0; k < 2; k++) if (o[k] && o[k][0] < minD * 1.9) add(i, o[k][1]); }
  const edges = [...E].map(e => e.split(',').map(Number)), tw = [], np = 2 + Math.round(2.5 * (K - 1));
  for (let k = 0; tw.length < np * 2 && k < 4000; k++) {
    const p = rd([10 + r() * (MAP - 20), 10 + r() * (MAP - 20)]), q = mir(p); let ok = Math.hypot(p[0] - q[0], p[1] - q[1]) > 24;
    for (let i = 0; ok && i < S.length; i++) if (Math.hypot(S[i][0] - p[0], S[i][1] - p[1]) < 16 || Math.hypot(S[i][0] - q[0], S[i][1] - q[1]) < 16) ok = false;
    for (let i = 0; ok && i < tw.length; i++) if (Math.hypot(tw[i][0] - p[0], tw[i][1] - p[1]) < 20) ok = false;
    if (ok) tw.push(p, q);
  }
  SITES = S; EDGES = edges; TOWERS = tw;
  SD = new Float32Array(MAP * MAP).fill(99); PM = new Uint8Array(MAP * MAP);
  const stamp = (x, z, rad, f) => { const R = Math.ceil(rad); for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const X = Math.round(x) + i, Z = Math.round(z) + j; if (X < 0 || Z < 0 || X >= MAP || Z >= MAP) continue; f(Z * MAP + X, Math.hypot(i, j)); } };
  for (const s of S) { stamp(s[0], s[1], 21, (k, d) => { if (d < SD[k]) SD[k] = d; if (d < 15) PM[k] = 1; }); }
  for (const e of edges) { const A = S[e[0]], B = S[e[1]], L = Math.ceil(Math.hypot(B[0] - A[0], B[1] - A[1])); for (let i = 0; i <= L; i += 2) { const f = i / L; stamp(A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f, 4.6, (k, d) => { if (d < 4.5) PM[k] = 1; }); } }
}
const ROLES_U = ['worker','trooper','brawler','support','tank','air'];
const ROLES_B = ['hall','supply','gas','barracks','factory','airport','lab','turret'];

function mulberry32(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
function makeNoise(seed){
  const r = mulberry32(seed|0), P = new Float32Array(65536);
  for (let i = 0; i < P.length; i++) P[i] = r();
  const lat = (x, y) => P[((y & 255) << 8) | (x & 255)];
  const sm = t => t * t * (3 - 2 * t);
  const vn = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), fx = sm(x - xi), fy = sm(y - yi);
    const a = lat(xi, yi), b = lat(xi + 1, yi), c = lat(xi, yi + 1), d = lat(xi + 1, yi + 1);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
  return (x, y, oct) => { oct = oct || 4; let v = 0, a = .5, f = 1, s = 0; for (let i = 0; i < oct; i++) { v += a * vn(x * f, y * f); s += a; a *= .5; f *= 2; } return v / s; };
}
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const dist2 = (ax, az, bx, bz) => { const dx = ax - bx, dz = az - bz; return dx * dx + dz * dz; };

const DEFS = {}, FAC = {}, UPG = {}, ABIL = {};

/* ---- Habilidades ---- */
ABIL.stim = { name: 'Estimulante', key: 't', kind: 'self', needs: 'abil', desc: 'Sacrifica 10 de vida: +50% velocidad y cadencia durante 11 s.' };
ABIL.siege = { name: 'Modo asedio', key: 'e', kind: 'self', desc: 'Se despliega: mayor alcance, daño en área, no puede moverse.' };
ABIL.burrow = { name: 'Enterrarse', key: 'e', kind: 'self', desc: 'Se entierra: gran alcance y daño en área, inmóvil.' };
ABIL.transfuse = { name: 'Transfusión', key: 't', kind: 'target', energy: 50, range: 7, desc: 'Cura 75 de vida a un aliado (50 energía).' };
ABIL.guardian = { name: 'Escudo guardián', key: 't', kind: 'self', energy: 75, desc: 'Aliados cercanos reciben -2 de daño a distancia durante 11 s.' };
ABIL.blink = { name: 'Parpadeo', key: 't', kind: 'point', needs: 'abil', range: 7, cd: 8, desc: 'Se teletransporta hasta 7 casillas (enfriamiento 8 s).' };
ABIL.heal = { name: 'Curación', passive: true, desc: 'Cura automáticamente a unidades biológicas cercanas.' };

/* ---- Mejoras ---- */
UPG.wpn = { name: 'Armas', max: 3, cost: [[100,100],[175,175],[250,250]], time: [60,75,90], req: [['lab'],['factory'],['airport']], desc: '+10% de daño por nivel.' };
UPG.arm = { name: 'Blindaje', max: 3, cost: [[100,100],[175,175],[250,250]], time: [60,75,90], req: [['lab'],['factory'],['airport']], desc: '+1 de armadura por nivel.' };
UPG.abil = { name: 'Tecnología', max: 1, cost: [[100,100]], time: [50], req: [['lab']], desc: '' };

/* ---- Constructores de definiciones ---- */
function A(dmg, range, cd, o) { return Object.assign({ dmg, range, cd, bonus: {}, air: false, gnd: true, splash: 0, proj: 'bullet', spd: 34 }, o || {}); }
function defUnit(f, role, id, name, p) {
  const d = Object.assign({ id, name, faction: f, role, kind: 'unit', hp: 50, sh: 0, armor: 0, speed: 3, sight: 9, r: .4, supply: 1, time: 15, tags: [], air: false, atk: null, req: [], abil: [], energy: 0, worker: role === 'worker', note: '' }, p);
  d.cost = Object.assign({ m: 0, g: 0 }, p.cost || {});
  DEFS[id] = d; FAC[f].units[role] = id; return d;
}
function defBld(f, role, id, name, p) {
  const d = Object.assign({ id, name, faction: f, role, kind: 'bld', size: 3, hp: 800, sh: 0, armor: 1, sight: 7, time: 30, supply: 0, req: [], atk: null, note: '', tags: ['armored', 'structure'] }, p);
  d.cost = Object.assign({ m: 0, g: 0 }, p.cost || {});
  DEFS[id] = d; FAC[f].blds[role] = id; return d;
}
const RR = { worker: .35, trooper: .38, brawler: .4, support: .4, tank: .7, air: .6 };

/* ================= CÓNCLAVE ================= */
FAC.conclave = { id: 'conclave', name: 'CÓNCLAVE', sub: 'Ingeniería humana', col: '#4fb4ff', build: 'bound', power: false, larva: false,
  desc: 'Ejército industrial y flexible. Los operarios construyen en el sitio y pueden reparar máquinas y edificios. Tanques desplegables y estimulantes de combate.',
  up: { wpn: 'Munición de plasma', arm: 'Placas reactivas', abil: 'Estimulante' }, units: {}, blds: {} };
(function () {
  const f = 'conclave';
  defUnit(f,'worker','cn_worker','Operario',{ hp:45, speed:3, sight:8, r:RR.worker, cost:{m:50}, time:12, tags:['light','bio','worker'], atk:A(5,.7,1.5,{proj:'melee'}), note:'Recolecta, construye y repara.' });
  defUnit(f,'trooper','cn_trooper','Fusilero',{ hp:55, speed:3.1, sight:9, r:RR.trooper, cost:{m:50}, time:14, tags:['light','bio'], atk:A(7,5.5,.85,{air:true}), abil:['stim'], note:'Infantería básica. Dispara a tierra y aire.' });
  defUnit(f,'brawler','cn_brawler','Asaltante',{ hp:125, armor:1, speed:3, sight:9, r:RR.brawler, supply:2, cost:{m:100,g:25}, time:21, tags:['armored','bio'], atk:A(10,5.5,1.5,{bonus:{armored:10}}), note:'Letal contra blindados. Solo tierra.' });
  defUnit(f,'support','cn_support','Médico',{ hp:60, speed:3.4, sight:9, r:RR.support, supply:2, cost:{m:100,g:75}, time:21, tags:['light','bio'], energy:200, abil:['heal'], req:['lab'], note:'Cura unidades biológicas con energía.' });
  defUnit(f,'tank','cn_tank','Tanque Aries',{ hp:175, armor:1, speed:2.6, sight:11, r:RR.tank, supply:3, cost:{m:150,g:125}, time:32, tags:['armored','mech'], atk:A(15,7,1,{bonus:{armored:10},proj:'shell',spd:20}), atk2:A(40,13,2,{bonus:{armored:30},splash:1.4,proj:'shell',spd:22}), abil:['siege'], req:['factory'], note:'Artillería. Modo asedio: 13 alcance y área.' });
  defUnit(f,'air','cn_air','Cóndor',{ hp:140, speed:4, sight:10, r:RR.air, supply:2, cost:{m:150,g:100}, time:30, tags:['armored','mech','air'], air:true, atk:A(12,6,1,{air:true,proj:'missile',spd:24}), req:['airport'], note:'Cañonera aérea. Ataca tierra y aire.' });
  defBld(f,'hall','cn_hall','Centro de Mando',{ size:4, hp:1500, sight:11, time:71, cost:{m:400}, supply:15, drop:true });
  defBld(f,'supply','cn_supply','Depósito',{ size:2, hp:400, time:21, cost:{m:100}, supply:8 });
  defBld(f,'gas','cn_gas','Refinería',{ size:3, hp:500, time:21, cost:{m:75}, isGas:true });
  defBld(f,'barracks','cn_barracks','Cuartel',{ hp:1000, time:46, cost:{m:150}, req:['hall'] });
  defBld(f,'factory','cn_factory','Fábrica',{ hp:1250, time:43, cost:{m:150,g:100}, req:['barracks'] });
  defBld(f,'airport','cn_airport','Puerto Estelar',{ hp:1300, time:36, cost:{m:150,g:100}, req:['factory'] });
  defBld(f,'lab','cn_lab','Laboratorio',{ hp:850, time:25, cost:{m:150,g:100}, req:['barracks'] });
  defBld(f,'turret','cn_turret','Torreta de Misiles',{ size:2, hp:300, sight:10, time:18, cost:{m:100}, req:['barracks'], atk:A(12,7,.9,{air:true}) });
})();

/* ================= ENJAMBRE ================= */
FAC.swarm = { id: 'swarm', name: 'ENJAMBRE', sub: 'Biomasa adaptativa', col: '#d36bff', build: 'morph', power: false, larva: true,
  desc: 'Todas las unidades nacen de larvas del Criadero (máx. 3, una nueva cada 11 s). Los edificios consumen un Zángano. Todo se regenera lentamente.',
  up: { wpn: 'Garras afiladas', arm: 'Caparazón quitinoso', abil: 'Metabolismo' }, units: {}, blds: {} };
(function () {
  const f = 'swarm';
  defUnit(f,'worker','sw_worker','Zángano',{ hp:40, speed:2.9, sight:8, r:RR.worker, cost:{m:50}, time:12, tags:['light','bio','worker'], atk:A(5,.7,1.5,{proj:'melee'}), note:'Recolecta y se transforma en edificio.' });
  defUnit(f,'trooper','sw_trooper','Hidraspino',{ hp:80, speed:3.3, sight:9, r:RR.trooper, supply:2, cost:{m:100,g:50}, time:24, tags:['light','bio'], atk:A(9,5.5,.7,{air:true,proj:'spine',spd:30}), req:['barracks'], note:'Ataque rápido a tierra y aire.' });
  defUnit(f,'brawler','sw_brawler','Rastrero',{ hp:35, speed:4.4, sight:8, r:RR.brawler, supply:.5, cost:{m:25}, time:17, tags:['light','bio'], atk:A(5,.6,.5,{proj:'melee'}), req:['barracks'], note:'Barato y muy rápido. Cuerpo a cuerpo.' });
  defUnit(f,'support','sw_support','Reina',{ hp:175, armor:1, speed:2, sight:10, r:RR.support, supply:2, cost:{m:150}, time:36, tags:['bio'], energy:200, atk:A(9,5,.7,{air:true,proj:'spine'}), abil:['transfuse'], req:['lab'], note:'Transfusión cura 75 a un aliado.' });
  defUnit(f,'tank','sw_tank','Colmillo',{ hp:200, armor:1, speed:2.8, sight:10, r:RR.tank, supply:3, cost:{m:175,g:150}, time:34, tags:['armored','bio'], atk:A(14,6,1.2,{proj:'spine'}), atk2:A(36,10,1.4,{bonus:{armored:12},splash:1.6,proj:'spine',spd:40}), abil:['burrow'], req:['factory'], note:'Enterrado: 10 alcance y daño en área.' });
  defUnit(f,'air','sw_air','Mutacuervo',{ hp:120, speed:4.6, sight:10, r:RR.air, supply:2, cost:{m:100,g:100}, time:24, tags:['light','bio','air'], air:true, atk:A(9,3.5,1.1,{air:true,proj:'spine'}), req:['airport'], note:'Volador rápido y frágil.' });
  defBld(f,'hall','sw_hall','Criadero',{ size:4, hp:1250, sight:11, time:71, cost:{m:300}, supply:6, drop:true });
  defBld(f,'supply','sw_supply','Ovario',{ size:2, hp:300, time:18, cost:{m:100}, supply:8 });
  defBld(f,'gas','sw_gas','Biorrefinería',{ size:3, hp:500, time:21, cost:{m:25}, isGas:true });
  defBld(f,'barracks','sw_barracks','Estanque de Desove',{ hp:850, time:46, cost:{m:150}, req:['hall'] });
  defBld(f,'factory','sw_factory','Nido Profundo',{ hp:850, time:43, cost:{m:150,g:100}, req:['barracks'] });
  defBld(f,'airport','sw_airport','Aguja Alada',{ hp:850, time:36, cost:{m:200,g:150}, req:['factory'] });
  defBld(f,'lab','sw_lab','Cámara Genética',{ hp:750, time:25, cost:{m:150,g:100}, req:['barracks'] });
  defBld(f,'turret','sw_turret','Colonia de Espinas',{ size:2, hp:300, sight:10, time:18, cost:{m:100}, req:['barracks'], atk:A(14,7,1.1,{proj:'spine'}) });
})();

/* ================= ETERIOS ================= */
FAC.ether = { id: 'ether', name: 'ETERIOS', sub: 'Tecnología psiónica', col: '#ffd24a', build: 'warp', power: true, larva: false,
  desc: 'Unidades y edificios con escudos regenerables. Los edificios (salvo Nexo y Pilón) necesitan un campo de energía de un Pilón. Las sondas solo inician la teleportación.',
  up: { wpn: 'Armas de fotones', arm: 'Escudo de plasma', abil: 'Parpadeo' }, units: {}, blds: {} };
(function () {
  const f = 'ether';
  defUnit(f,'worker','et_worker','Sonda',{ hp:20, sh:20, speed:3, sight:8, r:RR.worker, cost:{m:50}, time:12, tags:['light','mech','worker'], atk:A(5,.7,1.5,{proj:'melee'}), note:'Recolecta y teletransporta estructuras.' });
  defUnit(f,'trooper','et_trooper','Acechador',{ hp:80, sh:80, armor:1, speed:3.4, sight:10, r:RR.trooper, supply:2, cost:{m:125,g:50}, time:23, tags:['armored','mech'], atk:A(13,6,1.34,{air:true,bonus:{armored:5},proj:'beam',spd:40}), abil:['blink'], note:'Versátil. Parpadeo requiere tecnología.' });
  defUnit(f,'brawler','et_brawler','Zelote',{ hp:100, sh:50, armor:1, speed:3.2, sight:9, r:RR.brawler, supply:2, cost:{m:100}, time:27, tags:['light','bio'], atk:A(16,.8,.86,{proj:'melee'}), note:'Guerrero cuerpo a cuerpo.' });
  defUnit(f,'support','et_support','Centinela',{ hp:40, sh:40, speed:3.1, sight:10, r:RR.support, supply:2, cost:{m:50,g:100}, time:26, tags:['light','mech'], energy:200, atk:A(6,5,.7,{air:true,proj:'beam',spd:40}), abil:['guardian'], req:['lab'], note:'Escudo guardián reduce daño a distancia.' });
  defUnit(f,'tank','et_tank','Coloso',{ hp:200, sh:150, armor:1, speed:3.1, sight:10, r:RR.tank, supply:6, cost:{m:300,g:200}, time:54, tags:['armored','mech'], atk:A(20,7,1.07,{bonus:{light:10},splash:1.1,proj:'beam',spd:40}), req:['factory'], note:'Rayo de área devastador contra ligeros.' });
  defUnit(f,'air','et_air','Fénix',{ hp:120, sh:60, speed:4.3, sight:10, r:RR.air, supply:2, cost:{m:150,g:100}, time:35, tags:['light','mech','air'], air:true, atk:A(10,5,.8,{air:true,proj:'beam',spd:40}), req:['airport'], note:'Interceptor aéreo.' });
  defBld(f,'hall','et_hall','Nexo',{ size:4, hp:1000, sh:1000, sight:11, time:71, cost:{m:400}, supply:15, drop:true });
  defBld(f,'supply','et_supply','Pilón',{ size:2, hp:200, sh:200, time:18, cost:{m:100}, supply:8, power:true });
  defBld(f,'gas','et_gas','Asimilador',{ size:3, hp:300, sh:300, time:21, cost:{m:75}, isGas:true });
  defBld(f,'barracks','et_barracks','Portal',{ hp:500, sh:500, time:46, cost:{m:150}, req:['hall'] });
  defBld(f,'factory','et_factory','Robótica',{ hp:450, sh:450, time:43, cost:{m:150,g:100}, req:['barracks'] });
  defBld(f,'airport','et_airport','Portal Estelar',{ hp:600, sh:600, time:36, cost:{m:150,g:150}, req:['factory'] });
  defBld(f,'lab','et_lab','Núcleo Cibernético',{ hp:550, sh:550, time:25, cost:{m:150}, req:['barracks'] });
  defBld(f,'turret','et_turret','Cañón de Fotones',{ size:2, hp:150, sh:150, sight:10, time:29, cost:{m:150}, req:['barracks'], atk:A(20,7,.9,{air:true,proj:'beam',spd:40}) });
})();

/* ---- Post-proceso: productores y listas ---- */
(function () {
  const at = { worker: 'hall', trooper: 'barracks', brawler: 'barracks', support: 'barracks', tank: 'factory', air: 'airport' };
  for (const fid in FAC) {
    const F = FAC[fid];
    F.trains = {};
    for (const role of ROLES_U) {
      const u = DEFS[F.units[role]];
      u.at = fid === 'swarm' ? 'hall' : at[role];
      const bid = F.blds[u.at];
      (F.trains[bid] = F.trains[bid] || []).push(u.id);
      u.req = u.req.slice();
    }
    for (const role of ROLES_B) { const b = DEFS[F.blds[role]]; b.trains = F.trains[b.id] || []; b.techs = role === 'lab' ? ['wpn', 'arm', 'abil'] : []; }
    F.buildList = ['hall', 'supply', 'gas', 'barracks', 'lab', 'factory', 'airport', 'turret'].map(r => F.blds[r]);
  }
})();
