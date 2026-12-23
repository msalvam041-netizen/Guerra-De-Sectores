'use strict';
/* ===== FÓSFORO: PLANTILLA COMPLETA (roster) =====
   Amplía las tres facciones con el catálogo completo de unidades y estructuras (estilo StarCraft II).
   Los ids existentes se conservan (los sprites ya asignados siguen funcionando); aquí solo se renombran y se añaden entradas nuevas.
   Claves de registro: FAC[f].units[clave] / FAC[f].blds[clave]. Las claves de edificio se usan en `req`. */

/* ---------- Habilidades nuevas (la mecánica está en ext.js) ---------- */
Object.assign(ABIL, {
  cloak:   { name: 'Camuflaje', key: 'c', kind: 'self', energy: 25, drain: 1, desc: 'Invisible salvo para detectores. Gasta energía continuamente (25 al activar).' },
  snipe:   { name: 'Francotirador', key: 'f', kind: 'target', energy: 50, range: 10, fx: 'snipe', dmg: 170, desc: '170 de daño a una unidad biológica (50 energía).' },
  emp:     { name: 'Pulso EMP', key: 'e', kind: 'point', energy: 75, range: 10, fx: 'aoe', r: 2.5, emp: 100, desc: 'Drena 100 de escudo y energía en un área (75 energía).' },
  jump:    { name: 'Salto', key: 't', kind: 'point', range: 8, cd: 10, fx: 'blink', desc: 'Salta hasta 8 casillas (enfriamiento 10 s).' },
  tjump:   { name: 'Salto táctico', key: 't', kind: 'point', range: 30, cd: 50, fx: 'blink', desc: 'Teletransporte de largo alcance (enfriamiento 50 s).' },
  yamato:  { name: 'Cañón Yamato', key: 'y', kind: 'target', range: 10, cd: 40, fx: 'snipe', dmg: 240, any: true, needs: 'abil', desc: '240 de daño a un objetivo (enfriamiento 40 s). Requiere tecnología.' },
  lockon:  { name: 'Fijar blanco', key: 't', kind: 'target', range: 7, cd: 14, fx: 'dot', dps: 8, dur: 7, desc: '8 de daño por segundo durante 7 s al objetivo fijado.' },
  xform:   { name: 'Transformar', key: 'z', kind: 'self', desc: 'Cambia de modo (2 s).' },
  morph:   { name: 'Metamorfosis', key: 'g', kind: 'self', desc: 'Se transforma en una unidad avanzada.' },
  boost:   { name: 'Turbo', key: 't', kind: 'self', cd: 14, fx: 'buff', buff: 'boost', dur: 4, desc: 'Velocidad x2 durante 4 s.' },
  unload:  { name: 'Descargar', key: 'd', kind: 'self', desc: 'Descarga todas las unidades transportadas.' },
  autoturret: { name: 'Torreta automática', key: 't', kind: 'point', energy: 50, range: 5, fx: 'summon', unit: 'cn_autoturret', desc: 'Despliega una torreta temporal (10 s).' },
  antiarmor:  { name: 'Misil antiblindaje', key: 'e', kind: 'point', energy: 75, range: 9, fx: 'aoe', r: 3, debuff: 'armorbreak', dur: 20, desc: '-3 de armadura en un área durante 20 s.' },
  interfere:  { name: 'Matriz de interferencia', key: 'f', kind: 'target', energy: 75, range: 9, fx: 'stun', dur: 8, mechOnly: true, desc: 'Inutiliza una unidad mecánica 8 s.' },
  scan:    { name: 'Escáner', key: 't', kind: 'bpoint', energy: 50, range: 999, fx: 'scan', r: 13, dur: 12, desc: 'Revela una zona (y detecta) durante 12 s.' },
  mule:    { name: 'Suministro orbital', key: 'e', kind: 'bself', energy: 50, fx: 'mule', desc: 'Entrega 225 cristales.' },
  chrono:  { name: 'Impulso cronológico', key: 't', kind: 'btarget', energy: 50, fx: 'chrono', desc: 'Acelera +50% un edificio durante 20 s.' },
  inject:  { name: 'Inyectar larvas', key: 'e', kind: 'target', energy: 25, range: 4, fx: 'inject', desc: 'Un criadero genera 3 larvas tras 29 s.' },
  locusts: { name: 'Langostas', key: 't', kind: 'self', cd: 43, fx: 'locusts', desc: 'Lanza 2 langostas temporales (18 s).' },
  fungal:  { name: 'Hongo', key: 't', kind: 'point', energy: 75, range: 10, fx: 'aoe', r: 2.5, dmg: 30, debuff: 'root', dur: 3, desc: 'Inmoviliza y daña a las unidades en el área.' },
  neural:  { name: 'Parásito neural', key: 'f', kind: 'target', energy: 100, range: 9, fx: 'mind', dur: 11, desc: 'Controla una unidad enemiga 11 s.' },
  abduct:  { name: 'Secuestro', key: 't', kind: 'target', energy: 75, range: 9, fx: 'pull', desc: 'Arrastra una unidad hasta el Víbora.' },
  cloud:   { name: 'Nube cegadora', key: 'e', kind: 'point', energy: 100, range: 11, fx: 'aoe', r: 2.2, debuff: 'blind', dur: 10, desc: 'Las unidades en el área solo atacan cuerpo a cuerpo.' },
  consume: { name: 'Consumir', key: 'f', kind: 'self', fx: 'consume', desc: 'Drena 50 de vida de un edificio propio cercano: +50 energía.' },
  bile:    { name: 'Bilis corrosiva', key: 't', kind: 'point', range: 9, cd: 7, fx: 'aoe', r: 1.6, dmg: 60, delay: 2.2, any: true, desc: '60 de daño en área tras 2.2 s.' },
  nova:    { name: 'Nova de purificación', key: 't', kind: 'point', range: 13, cd: 21, fx: 'aoe', r: 1.7, dmg: 145, delay: 2.1, desc: '145 de daño en área tras 2.1 s.' },
  psistorm: { name: 'Tormenta psiónica', key: 't', kind: 'point', energy: 75, range: 9, fx: 'zone', r: 1.8, dps: 28, dur: 2.9, desc: '80 de daño durante 2.9 s en un área.' },
  feedback: { name: 'Retroalimentación', key: 'f', kind: 'target', energy: 50, range: 10, fx: 'feedback', desc: 'Quema la energía del objetivo y le inflige la mitad como daño.' },
  merge:   { name: 'Fusión de Arconte', key: 'g', kind: 'self', fx: 'merge', desc: 'Se funde con otro templario cercano en un Arconte.' },
  prismatic: { name: 'Alineación prismática', key: 't', kind: 'self', cd: 43, fx: 'buff', buff: 'prism', dur: 14, desc: '+10 de daño contra blindados durante 14 s.' },
  revelation: { name: 'Revelación', key: 't', kind: 'point', energy: 50, range: 11, fx: 'scan', r: 7, dur: 14, local: true, desc: 'Revela y detecta una zona durante 14 s.' },
});
ABIL.transfuse.ally = true; ABIL.inject.ally = true;
ABIL.heal.desc = 'Cura automáticamente a unidades biológicas cercanas.';

/* ---------- Constructores ---------- */
const xU = (f, key, id, name, p) => { const d = defUnit(f, key, id, name, p); d.key = key; return d; };
const xB = (f, key, id, name, p) => { const d = defBld(f, p.role || key, id, name, p); const base = FAC[f]._base[d.role]; if (base) FAC[f].blds[d.role] = base; FAC[f].blds[key] = id; d.key = key; return d; };
for (const f in FAC) { FAC[f]._base = Object.assign({}, FAC[f].blds); for (const k in FAC[f].blds) DEFS[FAC[f].blds[k]].key = k; for (const k in FAC[f].units) DEFS[FAC[f].units[k]].key = k; }

/* ---------- Renombres y ajustes de las entradas existentes ---------- */
const adj = (id, p, name) => { const d = DEFS[id]; if (name) d.name = name; Object.assign(d, p); return d; };
/* CÓNCLAVE (Terran) */
adj('cn_worker', {}, 'VCE');
adj('cn_trooper', {}, 'Marine');
adj('cn_brawler', { abil: ['stim'], req: ['techlab'], tier: 1, note: 'Persecutor: letal contra blindados. Requiere Laboratorio Tecnológico.' }, 'Persecutor');
adj('cn_support', { healer: true, tier: 1 }, 'Médico');
adj('cn_tank', { req: ['techlab'], tier: 2, note: 'Tanque de Asedio. Modo asedio: 13 alcance y área. Requiere Laboratorio Tecnológico.' }, 'Tanque de Asedio');
adj('cn_air', { atk: A(14, 9, 1, { air: true, gnd: false, proj: 'missile', spd: 26 }), abil: ['xform'], xform: 'cn_viking_g', hp: 135, tier: 1, note: 'Caza antiaéreo. Puede aterrizar y combatir en tierra.' }, 'Vikingo');
adj('cn_barracks', {}, 'Barracones'); adj('cn_lab', { note: 'Mejoras de infantería.' }, 'Bahía de Ingeniería');
adj('cn_airport', {}, 'Puerto Estelar'); adj('cn_turret', {}, 'Torreta de Misiles');
/* ENJAMBRE (Zerg) */
adj('sw_worker', {}, 'Zángano');
adj('sw_trooper', { atk: A(12, 5.5, .6, { air: true, proj: 'spine', spd: 30 }), req: ['hydraden'], hp: 90, cost: { m: 100, g: 50, }, abil: ['morph'], morph: { to: 'sw_tank', cost: { m: 50, g: 100 }, time: 18, req: ['hydraden', 'lair'] }, tier: 1, note: 'Hidralisco: ataque a distancia contra tierra y aire.' }, 'Hidralisco');
adj('sw_brawler', { abil: ['morph'], morph: { to: 'sw_baneling', cost: { m: 25, g: 25 }, time: 8, req: ['banenest'] }, req: ['barracks'], tier: 1, note: 'Zergling: barato y muy rápido. Puede mutar en Uetzi.' }, 'Zergling');
adj('sw_support', { abil: ['transfuse', 'inject'], req: ['barracks'], nolarva: true, tier: 1, note: 'Reina: cura e inyecta larvas. No usa larvas.' }, 'Reina');
adj('sw_tank', { atk: null, req: [], noTrain: true, morphFrom: 'sw_trooper', burrowHide: true, supply: 3, tier: 2, abil: ['burrow'], note: 'Merodeador: solo ataca enterrado (alcance 10, daño en línea). Mutación de Hidralisco.' }, 'Merodeador');
adj('sw_air', { req: ['airport'], tier: 1 }, 'Mutalisco');
adj('sw_supply', { noBuild: true }, 'Ovario');
adj('sw_gas', {}, 'Extractor'); adj('sw_hall', {}, 'Criadero');
adj('sw_barracks', {}, 'Reserva de Reproducción'); adj('sw_factory', { req: ['barracks'] }, 'Madriguera de Cucarachas');
adj('sw_airport', { req: ['lair'] }, 'Espiral'); adj('sw_lab', {}, 'Cámara de Evolución'); adj('sw_turret', { note: 'Reptador Lanzafuerzas: espina contra tierra.' , atk: A(25, 7, 1.32, { air: false, proj: 'spine' }) }, 'Reptador Lanzafuerzas');
/* ETERÍOS (Protoss) */
adj('et_worker', {}, 'Sonda'); adj('et_brawler', {}, 'Fanático'); adj('et_trooper', { tier: 1 }, 'Acechador');
adj('et_support', { tier: 1 }, 'Centinela'); adj('et_tank', { req: ['robobay'], tier: 2 }, 'Coloso'); adj('et_air', { tier: 1 }, 'Fénix');
adj('et_barracks', {}, 'Acceso'); adj('et_factory', { req: ['lab'] }, 'Instalación Robótica'); adj('et_airport', { req: ['lab'] }, 'Puerto Estelar');
adj('et_lab', {}, 'Núcleo Cibernético'); adj('et_turret', { req: ['forge'] }, 'Cañón de Fotones');

/* ================= CÓNCLAVE: unidades nuevas ================= */
(function () {
  const f = 'conclave';
  xU(f, 'reaper', 'cn_reaper', 'Segador', { hp: 60, speed: 5, sight: 9, r: .38, supply: 1, cost: { m: 50, g: 50 }, time: 22, tags: ['light', 'bio'], atk: A(9, 5, .8), abil: ['jump'], at: 'barracks', tier: 1, shape: 'inf', note: 'Explorador veloz con salto.' });
  xU(f, 'ghost', 'cn_ghost', 'Fantasma', { hp: 100, speed: 3.1, sight: 11, r: .4, supply: 2, cost: { m: 150, g: 125 }, time: 29, tags: ['light', 'bio', 'psionic'], energy: 200, atk: A(10, 6, 1.07, { air: true, bonus: { light: 10 } }), abil: ['cloak', 'snipe', 'emp'], req: ['ghostacad', 'techlab'], at: 'barracks', tier: 2, shape: 'inf', note: 'Agente de operaciones especiales: camuflaje, francotirador y EMP.' });
  xU(f, 'hellion', 'cn_hellion', 'Erebion', { hp: 90, speed: 4.2, sight: 9, r: .5, supply: 2, cost: { m: 100 }, time: 21, tags: ['light', 'mech'], atk: A(8, 5, 1.5, { bonus: { light: 6 }, splash: .9, proj: 'flame', spd: 22 }), abil: ['xform'], xform: 'cn_hellbat', xformReq: ['armory'], at: 'factory', tier: 1, shape: 'buggy', note: 'Vehículo incendiario rápido. Con Arsenal puede transformarse en Murciélago.' });
  xU(f, 'hellbat', 'cn_hellbat', 'Murciélago', { hp: 135, speed: 3.2, sight: 9, r: .6, supply: 2, cost: { m: 100 }, time: 21, tags: ['light', 'bio', 'mech'], atk: A(18, 2, 1.4, { bonus: { light: 12 }, splash: 1.3, proj: 'flame', spd: 22 }), abil: ['xform'], xform: 'cn_hellion', req: ['armory'], at: 'factory', tier: 1, shape: 'walker', note: 'Lanzallamas de corto alcance, muy resistente.' });
  xU(f, 'mine', 'cn_mine', 'Mina Viuda', { hp: 90, speed: 3.1, sight: 7, r: .45, supply: 2, cost: { m: 75, g: 25 }, time: 29, tags: ['light', 'mech'], atk: null, atk2: A(125, 5, 29, { air: true, splash: 1.7, bonus: { shield: 35 }, proj: 'missile', spd: 30 }), abil: ['burrow'], burrowHide: true, noBurAtk: false, at: 'factory', tier: 1, shape: 'mine', note: 'Se entierra (invisible) y dispara un misil devastador cada 29 s.' });
  xU(f, 'cyclone', 'cn_cyclone', 'Ciclón', { hp: 180, armor: 1, speed: 4.4, sight: 10, r: .65, supply: 3, cost: { m: 150, g: 100 }, time: 30, tags: ['armored', 'mech'], atk: A(18, 6, .8, { air: true, proj: 'missile', spd: 26 }), abil: ['lockon'], req: ['techlab'], at: 'factory', tier: 2, shape: 'buggy', note: 'Vehículo ágil. Fijar blanco inflige daño continuo.' });
  xU(f, 'thor', 'cn_thor', 'Thor', { hp: 400, armor: 2, speed: 2.6, sight: 10, r: .95, supply: 6, cost: { m: 300, g: 200 }, time: 43, tags: ['armored', 'mech', 'massive'], atk: A(30, 7, .9, { air: true, splash: .7, proj: 'shell', spd: 22 }), req: ['armory', 'techlab'], at: 'factory', tier: 3, shape: 'heavy', note: 'Mecha gigante. Fuerte contra tierra y aire.' });
  xU(f, 'vikingg', 'cn_viking_g', 'Vikingo (tierra)', { hp: 135, speed: 3.15, sight: 10, r: .6, supply: 2, cost: { m: 150, g: 75 }, time: 30, tags: ['armored', 'mech'], atk: A(12, 6, .9, { air: false, proj: 'bullet' }), abil: ['xform'], xform: 'cn_air', noTrain: true, tier: 1, shape: 'walker', note: 'Modo asalto: combate en tierra.' });
  xU(f, 'liberator', 'cn_liberator', 'Libertador', { hp: 180, speed: 4.7, sight: 11, r: .65, supply: 3, cost: { m: 150, g: 125 }, time: 32, tags: ['armored', 'mech', 'air'], air: true, atk: A(6, 5, .86, { air: true, gnd: false, splash: .8, proj: 'missile', spd: 28 }), atk2: A(75, 10, 1.14, { gnd: true, air: false, proj: 'shell', spd: 26 }), abil: ['siege'], at: 'airport', tier: 2, shape: 'wing', note: 'Antiaéreo en área. Modo defensor: 75 de daño a tierra a 10 de alcance.' });
  xU(f, 'banshee', 'cn_banshee', 'Átropos', { hp: 140, speed: 3.85, sight: 10, r: .6, supply: 3, cost: { m: 150, g: 100 }, time: 30, tags: ['light', 'mech', 'air'], air: true, energy: 200, atk: A(12, 6, .9, { air: false, proj: 'missile', spd: 28 }), abil: ['cloak'], req: ['techlab'], at: 'airport', tier: 2, shape: 'wing', note: 'Cazabombardero camuflable. Solo ataca tierra.' });
  xU(f, 'bc', 'cn_bc', 'Crucero de Batalla', { hp: 550, armor: 3, speed: 2.6, sight: 12, r: 1, supply: 6, cost: { m: 400, g: 300 }, time: 64, tags: ['armored', 'mech', 'air', 'massive'], air: true, energy: 200, atk: A(16, 6, .32, { air: true, proj: 'beam', spd: 40 }), abil: ['yamato', 'tjump'], req: ['fusion', 'techlab'], at: 'airport', tier: 3, shape: 'ship', note: 'Capital de la flota. Cañón Yamato y salto táctico.' });
  xU(f, 'medivac', 'cn_medivac', 'Evacam', { hp: 150, armor: 1, speed: 3.5, sight: 11, r: .6, supply: 2, cost: { m: 100, g: 100 }, time: 30, tags: ['armored', 'mech', 'air'], air: true, energy: 200, atk: null, abil: ['heal', 'boost', 'unload'], healer: true, cap: 8, at: 'airport', tier: 1, shape: 'wing', note: 'Transporta 8 unidades terrestres y cura biológicas.' });
  xU(f, 'raven', 'cn_raven', 'Cuervo', { hp: 140, speed: 3.9, sight: 11, r: .55, supply: 2, cost: { m: 100, g: 150 }, time: 30, tags: ['light', 'mech', 'air'], air: true, energy: 200, detect: 11, atk: null, abil: ['autoturret', 'antiarmor', 'interfere'], req: ['techlab'], at: 'airport', tier: 2, shape: 'wing', note: 'Detector. Torretas automáticas, misil antiblindaje, interferencia.' });
  xU(f, 'autoturret', 'cn_autoturret', 'Torreta automática', { hp: 150, armor: 1, speed: .01, sight: 8, r: .5, supply: 0, cost: {}, time: 1, tags: ['armored', 'mech'], atk: A(18, 6, .57, { air: true, proj: 'bullet' }), life: 10, noTrain: true, immobile: true, shape: 'turretu' });
  /* ---- Estructuras ---- */
  xB(f, 'bunker', 'cn_bunker', 'Búnker', { size: 3, hp: 400, armor: 1, sight: 10, time: 29, cost: { m: 100 }, req: ['barracks'], cap: 4, garrison: true, shape: 'bunker', note: 'Aloja 4 unidades biológicas que disparan desde dentro (+1 alcance).' });
  xB(f, 'sensor', 'cn_sensor', 'Torre Sensor', { size: 2, hp: 200, armor: 0, sight: 26, time: 18, cost: { m: 125, g: 100 }, req: ['lab'], shape: 'tower', note: 'Gran radio de visión.' });
  xB(f, 'armory', 'cn_armory', 'Arsenal', { hp: 750, time: 46, cost: { m: 150, g: 100 }, req: ['factory'], adv: true, shape: 'block', note: 'Mejoras avanzadas. Requerido por Thor y Murciélago.' });
  xB(f, 'ghostacad', 'cn_ghostacad', 'Academia Fantasma', { hp: 900, time: 29, cost: { m: 150, g: 50 }, req: ['barracks'], shape: 'dome', note: 'Desbloquea al Fantasma.' });
  xB(f, 'fusion', 'cn_fusion', 'Núcleo de Fusión', { hp: 750, time: 46, cost: { m: 150, g: 150 }, req: ['airport'], shape: 'dome', note: 'Desbloquea al Crucero de Batalla.' });
  xB(f, 'orbital', 'cn_orbital', 'Comando Orbital', { role: 'hall', provides: ['orbital'], morphFrom: 'hall', size: 4, hp: 1500, sight: 11, time: 25, cost: { m: 150 }, req: ['barracks'], supply: 15, drop: true, energy: true, abil: ['scan', 'mule'], shape: 'hall', note: 'Mejora del Centro de Mando: Escáner y suministro orbital.' });
  xB(f, 'fortress', 'cn_fortress', 'Fortaleza Planetaria', { role: 'hall', provides: ['fortress'], morphFrom: 'hall', size: 4, hp: 1500, armor: 3, sight: 11, time: 36, cost: { m: 150, g: 150 }, req: ['lab'], supply: 15, drop: true, atk: A(40, 6.5, 2, { air: false, splash: 1.2, proj: 'shell', spd: 24 }), shape: 'hall', note: 'Mejora defensiva del Centro de Mando.' });
  xB(f, 'techlab', 'cn_techlab', 'Laboratorio Tecnológico', { addon: true, hostBlds: ['barracks', 'factory', 'airport'], hp: 400, time: 18, cost: { m: 50, g: 25 }, note: 'Anexo: desbloquea unidades avanzadas.' });
  xB(f, 'reactor', 'cn_reactor', 'Reactor', { addon: true, hostBlds: ['barracks', 'factory', 'airport'], hp: 400, time: 36, cost: { m: 50, g: 50 }, note: 'Anexo: produce dos unidades a la vez.' });
  FAC[f].extraBuild = ['bunker', 'sensor', 'armory', 'ghostacad', 'fusion'];
})();

/* ================= ENJAMBRE: unidades nuevas ================= */
(function () {
  const f = 'swarm';
  xU(f, 'overlord', 'sw_overlord', 'Amo Supremo', { hp: 200, armor: 0, speed: 1, sight: 11, r: .8, supply: 0, provide: 8, cost: { m: 100 }, time: 18, tags: ['armored', 'bio', 'air'], air: true, atk: null, abil: ['morph', 'unload'], morph: { to: 'sw_overseer', cost: { m: 50, g: 50 }, time: 12, req: ['lair'] }, cap: 8, at: 'hall', shape: 'orb', note: 'Proporciona 8 de suministros y transporta unidades.' });
  xU(f, 'overseer', 'sw_overseer', 'Supervisor', { hp: 200, speed: 2.6, sight: 13, r: .75, supply: 0, provide: 8, cost: { m: 50, g: 50 }, time: 12, tags: ['armored', 'bio', 'air'], air: true, atk: null, detect: 11, abil: ['unload'], cap: 8, noTrain: true, morphFrom: 'sw_overlord', shape: 'orb', note: 'Detector veloz.' });
  xU(f, 'roach', 'sw_roach', 'Cucaracha', { hp: 145, armor: 1, speed: 3.15, sight: 9, r: .55, supply: 2, cost: { m: 75, g: 25 }, time: 19, tags: ['armored', 'bio'], atk: A(16, 4, 1.43, { proj: 'spine', spd: 30 }), abil: ['burrow', 'morph'], morph: { to: 'sw_ravager', cost: { m: 25, g: 75 }, time: 9, req: ['factory'] }, req: ['factory'], at: 'hall', burrowHide: true, noBurAtk: true, regenBur: 7, tier: 1, shape: 'beast', note: 'Resistente; se cura rápido enterrada. Puede mutar en Devastador.' });
  xU(f, 'ravager', 'sw_ravager', 'Devastador', { hp: 120, speed: 3.85, sight: 9, r: .55, supply: 3, cost: { m: 100, g: 100 }, time: 9, tags: ['bio'], atk: A(16, 6, 1.14, { air: true, proj: 'spine', spd: 30 }), abil: ['bile'], noTrain: true, morphFrom: 'sw_roach', tier: 2, shape: 'beast', note: 'Bilis corrosiva: daño en área a distancia.' });
  xU(f, 'baneling', 'sw_baneling', 'Uetzi', { hp: 30, speed: 3.5, sight: 8, r: .35, supply: .5, cost: { m: 50, g: 25 }, time: 8, tags: ['bio'], atk: A(16, .7, 1, { proj: 'melee', splash: 2.2, suicide: true, bonus: { light: 19, structure: 60 } }), noTrain: true, morphFrom: 'sw_brawler', tier: 1, shape: 'blob', note: 'Explota al contacto: gran daño en área, letal contra ligeros.' });
  xU(f, 'corruptor', 'sw_corruptor', 'Corruptor', { hp: 200, armor: 2, speed: 4.7, sight: 10, r: .7, supply: 2, cost: { m: 150, g: 100 }, time: 29, tags: ['armored', 'bio', 'air', 'massive'], air: true, atk: A(14, 6, 1.36, { air: true, gnd: false, bonus: { massive: 6 }, proj: 'spine', spd: 30 }), abil: ['morph'], morph: { to: 'sw_broodlord', cost: { m: 150, g: 150 }, time: 24, req: ['gspire'] }, req: ['airport'], at: 'hall', tier: 2, shape: 'wing', note: 'Antiaéreo pesado. Puede mutar en Señor de la Prole.' });
  xU(f, 'broodlord', 'sw_broodlord', 'Señor de la Prole', { hp: 225, armor: 1, speed: 2, sight: 12, r: .9, supply: 4, cost: { m: 300, g: 250 }, time: 24, tags: ['armored', 'bio', 'air', 'massive'], air: true, atk: A(20, 10, 1.8, { air: false, proj: 'spine', spd: 24 }), noTrain: true, morphFrom: 'sw_corruptor', tier: 3, shape: 'ship', note: 'Bombardeo de asedio aéreo a tierra.' });
  xU(f, 'ultralisk', 'sw_ultralisk', 'Ultralisco', { hp: 500, armor: 2, speed: 3.9, sight: 9, r: .95, supply: 6, cost: { m: 275, g: 200 }, time: 39, tags: ['armored', 'bio', 'massive'], atk: A(35, 1.3, .61, { proj: 'melee', splash: 1.2 }), req: ['ultracav'], at: 'hall', tier: 3, shape: 'beast', note: 'Bestia colosal. Su ataque golpea en área.' });
  xU(f, 'infestor', 'sw_infestor', 'Infestador', { hp: 90, speed: 3.15, sight: 10, r: .5, supply: 2, cost: { m: 100, g: 150 }, time: 36, tags: ['armored', 'bio', 'psionic'], energy: 200, atk: null, abil: ['fungal', 'neural', 'burrow'], burrowHide: true, req: ['infpit'], at: 'hall', tier: 2, shape: 'beast', note: 'Hongo y Parásito neural.' });
  xU(f, 'swarmhost', 'sw_swarmhost', 'Gestador', { hp: 160, armor: 1, speed: 3.15, sight: 10, r: .7, supply: 3, cost: { m: 100, g: 75 }, time: 29, tags: ['armored', 'bio'], atk: null, abil: ['locusts'], req: ['infpit'], at: 'hall', tier: 2, shape: 'beast', note: 'Lanza langostas temporales gratuitas.' });
  xU(f, 'locust', 'sw_locust', 'Langosta', { hp: 50, speed: 3.1, sight: 8, r: .4, supply: 0, cost: {}, time: 1, tags: ['light', 'bio'], atk: A(10, 3, .43, { proj: 'spine', spd: 30 }), life: 18, noTrain: true, shape: 'bug' });
  xU(f, 'viper', 'sw_viper', 'Víbora', { hp: 150, armor: 1, speed: 4.1, sight: 11, r: .6, supply: 3, cost: { m: 100, g: 200 }, time: 29, tags: ['armored', 'bio', 'air', 'psionic'], air: true, energy: 200, atk: null, abil: ['abduct', 'cloud', 'consume'], req: ['hive'], at: 'hall', tier: 3, shape: 'wing', note: 'Secuestro, Nube cegadora y Consumir.' });
  /* ---- Estructuras ---- */
  xB(f, 'spore', 'sw_spore', 'Reptador Lanzazarcillos', { size: 2, hp: 400, sight: 10, time: 18, cost: { m: 75 }, req: ['barracks'], atk: A(15, 7, .61, { air: true, gnd: false, proj: 'spine', spd: 30, bonus: { bio: 15 } }), detect: 11, shape: 'crawler', note: 'Defensa antiaérea y detector.' });
  xB(f, 'banenest', 'sw_banenest', 'Nido de Uetzis', { hp: 850, time: 29, cost: { m: 100, g: 50 }, req: ['barracks'], shape: 'pit', note: 'Permite mutar Uetzis.' });
  xB(f, 'hydraden', 'sw_hydraden', 'Cubil de Hidraliscos', { hp: 850, time: 29, cost: { m: 100, g: 100 }, req: ['lair'], shape: 'pit', note: 'Desbloquea Hidralisco y Merodeador.' });
  xB(f, 'infpit', 'sw_infpit', 'Foso de Infestación', { hp: 850, time: 36, cost: { m: 100, g: 100 }, req: ['lair'], adv: true, shape: 'pit', note: 'Infestador, Gestador, mejoras avanzadas.' });
  xB(f, 'ultracav', 'sw_ultracav', 'Caverna de Ultraliscos', { hp: 850, time: 46, cost: { m: 150, g: 200 }, req: ['hive'], shape: 'pit', note: 'Desbloquea al Ultralisco.' });
  xB(f, 'gspire', 'sw_gspire', 'Gran Espiral', { role: 'airport', provides: ['gspire'], morphFrom: 'airport', hp: 850, time: 71, cost: { m: 100, g: 150 }, req: ['hive'], shape: 'spire', note: 'Mejora de la Espiral: permite al Señor de la Prole.' });
  xB(f, 'lair', 'sw_lair', 'Guarida', { role: 'hall', provides: ['lair'], morphFrom: 'hall', size: 4, hp: 2000, sight: 11, time: 57, cost: { m: 150, g: 100 }, req: ['barracks'], supply: 6, drop: true, shape: 'hall', note: 'Mejora del Criadero: tecnología nivel 2.' });
  xB(f, 'hive', 'sw_hive', 'Colmena', { role: 'hall', provides: ['lair', 'hive'], morphFrom: 'lair', size: 4, hp: 2500, sight: 11, time: 71, cost: { m: 200, g: 150 }, req: ['infpit'], supply: 6, drop: true, shape: 'hall', note: 'Mejora de la Guarida: tecnología nivel 3.' });
  xB(f, 'nydusnet', 'sw_nydusnet', 'Red Nydus', { size: 3, hp: 850, time: 36, cost: { m: 150, g: 150 }, req: ['lair'], nydus: true, shape: 'worm', note: 'Entrada de túneles: clic derecho con unidades terrestres para teletransportarlas a otra entrada.' });
  xB(f, 'nydusworm', 'sw_nydusworm', 'Gusano Nydus', { size: 2, hp: 300, armor: 1, time: 14, cost: { m: 75, g: 75 }, req: ['nydusnet'], nydus: true, shape: 'worm', note: 'Salida de túnel construible sobre terreno visible.' });
  FAC[f].extraBuild = ['spore', 'banenest', 'hydraden', 'infpit', 'ultracav', 'nydusnet', 'nydusworm'];
  FAC[f].morphBld = ['lair', 'hive', 'gspire'];
})();

/* ================= ETERÍOS: unidades nuevas ================= */
(function () {
  const f = 'ether';
  xU(f, 'adept', 'et_adept', 'Adepta', { hp: 70, sh: 70, speed: 3.5, sight: 9, r: .4, supply: 2, cost: { m: 100, g: 25 }, time: 27, tags: ['light', 'bio'], atk: A(10, 4, 1.61, { bonus: { light: 12 }, proj: 'beam', spd: 40 }), req: ['lab'], at: 'barracks', tier: 1, shape: 'crystal', note: 'Letal contra unidades ligeras.' });
  xU(f, 'darktemplar', 'et_dt', 'Templario Oscuro', { hp: 40, sh: 80, speed: 3.9, sight: 8, r: .4, supply: 2, cost: { m: 125, g: 125 }, time: 32, tags: ['light', 'bio', 'psionic'], atk: A(45, .7, 1.21, { proj: 'melee' }), cloaked: true, req: ['dark'], at: 'barracks', tier: 2, shape: 'crystal', note: 'Asesino permanentemente camuflado.' });
  xU(f, 'hightemplar', 'et_ht', 'Alto Templario', { hp: 40, sh: 40, speed: 2.8, sight: 10, r: .4, supply: 2, cost: { m: 50, g: 150 }, time: 39, tags: ['light', 'bio', 'psionic'], energy: 200, atk: null, abil: ['psistorm', 'feedback', 'merge'], req: ['templar'], at: 'barracks', tier: 2, shape: 'psi', note: 'Tormenta psiónica, Retroalimentación y fusión en Arconte.' });
  xU(f, 'archon', 'et_archon', 'Arconte', { hp: 10, sh: 350, speed: 3.9, sight: 9, r: .8, supply: 4, cost: { m: 100, g: 300 }, time: 9, tags: ['psionic', 'massive'], atk: A(25, 3, 1.25, { air: true, bonus: { bio: 10 }, splash: 1, proj: 'beam', spd: 40 }), noTrain: true, tier: 3, shape: 'orb', note: 'Fusión de dos templarios. Daño en área.' });
  xU(f, 'immortal', 'et_immortal', 'Inmortal', { hp: 200, sh: 100, armor: 1, speed: 3.15, sight: 9, r: .7, supply: 4, cost: { m: 275, g: 100 }, time: 39, tags: ['armored', 'mech'], atk: A(20, 6, 1.04, { air: false, bonus: { armored: 30 }, proj: 'beam', spd: 40 }), at: 'factory', tier: 2, shape: 'mech', note: 'Destructor de blindados.' });
  xU(f, 'observer', 'et_observer', 'Observador', { hp: 40, sh: 20, speed: 2.6, sight: 11, r: .4, supply: 1, cost: { m: 25, g: 75 }, time: 21, tags: ['light', 'mech', 'air'], air: true, atk: null, cloaked: true, detect: 11, at: 'factory', tier: 1, shape: 'orb', note: 'Detector camuflado.' });
  xU(f, 'disruptor', 'et_disruptor', 'Disruptor', { hp: 100, sh: 100, speed: 3.15, sight: 10, r: .6, supply: 3, cost: { m: 150, g: 150 }, time: 36, tags: ['armored', 'mech'], atk: null, abil: ['nova'], req: ['robobay'], at: 'factory', tier: 2, shape: 'mech', note: 'Nova de purificación.' });
  xU(f, 'prism', 'et_prism', 'Prisma de Transposición', { hp: 100, sh: 40, speed: 4.15, sight: 10, r: .6, supply: 2, cost: { m: 250 }, time: 36, tags: ['armored', 'mech', 'air'], air: true, atk: null, abil: ['unload'], cap: 8, at: 'factory', tier: 1, shape: 'orb', note: 'Transporta 8 unidades terrestres.' });
  xU(f, 'voidray', 'et_voidray', 'Mantarraya', { hp: 150, sh: 100, speed: 3.85, sight: 10, r: .7, supply: 4, cost: { m: 250, g: 150 }, time: 37, tags: ['armored', 'mech', 'air'], air: true, atk: A(6, 6, .36, { air: true, bonus: { armored: 4 }, proj: 'beam', spd: 40 }), abil: ['prismatic'], at: 'airport', tier: 2, shape: 'wing', note: 'Rayo prismático contra blindados.' });
  xU(f, 'oracle', 'et_oracle', 'Oráculo', { hp: 100, sh: 60, speed: 4, sight: 10, r: .6, supply: 3, cost: { m: 150, g: 150 }, time: 29, tags: ['armored', 'mech', 'air'], air: true, energy: 200, atk: A(15, 4, .61, { air: false, bonus: { light: 7 }, proj: 'beam', spd: 40 }), abil: ['revelation'], at: 'airport', tier: 1, shape: 'wing', note: 'Hostiga trabajadores y revela zonas.' });
  xU(f, 'tempest', 'et_tempest', 'Tempestad', { hp: 200, sh: 150, armor: 2, speed: 3.15, sight: 12, r: .9, supply: 5, cost: { m: 250, g: 175 }, time: 43, tags: ['armored', 'mech', 'air', 'massive'], air: true, atk: A(40, 10, 2.36, { air: true, bonus: { massive: 20 }, proj: 'missile', spd: 20 }), req: ['fleet'], at: 'airport', tier: 3, shape: 'ship', note: 'Artillería aérea de gran alcance.' });
  xU(f, 'carrier', 'et_carrier', 'Portanaves', { hp: 300, sh: 150, armor: 2, speed: 2.6, sight: 12, r: 1, supply: 6, cost: { m: 350, g: 250 }, time: 64, tags: ['armored', 'mech', 'air', 'massive'], air: true, atk: A(40, 8, 1.1, { air: true, proj: 'beam', spd: 40 }), req: ['fleet'], at: 'airport', tier: 3, shape: 'ship', note: 'Lanza enjambres de interceptores.' });
  xU(f, 'mothership', 'et_mothership', 'Nave Nodriza', { hp: 350, sh: 350, armor: 2, speed: 2, sight: 13, r: 1.2, supply: 8, cost: { m: 400, g: 400 }, time: 71, tags: ['armored', 'mech', 'air', 'massive'], air: true, atk: A(6, 7, .36, { air: true, splash: .5, proj: 'beam', spd: 40 }), req: ['fleet'], at: 'hall', limit: 1, tier: 3, shape: 'ship', note: 'Nave insignia. Solo puede haber una.' });
  /* ---- Estructuras ---- */
  xB(f, 'battery', 'et_battery', 'Batería de Escudos', { size: 2, hp: 150, sh: 150, sight: 9, time: 29, cost: { m: 100 }, req: ['lab'], aura: 'shield', energy: true, shape: 'tower', note: 'Restaura escudos de aliados cercanos.' });
  xB(f, 'forge', 'et_forge', 'Forja', { hp: 400, sh: 400, time: 29, cost: { m: 150 }, req: ['hall'], adv: true, shape: 'block', note: 'Mejoras avanzadas y Cañones de Fotones.' });
  xB(f, 'twilight', 'et_twilight', 'Consejo Crepuscular', { hp: 500, sh: 500, time: 36, cost: { m: 150, g: 100 }, req: ['lab'], shape: 'dome', note: 'Desbloquea tecnología de templarios.' });
  xB(f, 'templar', 'et_templar', 'Archivos Templarios', { hp: 500, sh: 500, time: 36, cost: { m: 150, g: 200 }, req: ['twilight'], shape: 'dome', note: 'Desbloquea al Alto Templario.' });
  xB(f, 'dark', 'et_dark', 'Santuario Oscuro', { hp: 500, sh: 500, time: 46, cost: { m: 150, g: 150 }, req: ['twilight'], shape: 'dome', note: 'Desbloquea al Templario Oscuro.' });
  xB(f, 'robobay', 'et_robobay', 'Bahía Robótica', { hp: 450, sh: 450, time: 46, cost: { m: 150, g: 150 }, req: ['factory'], shape: 'block', note: 'Desbloquea Coloso y Disruptor.' });
  xB(f, 'fleet', 'et_fleet', 'Baliza de la Flota', { hp: 500, sh: 500, time: 43, cost: { m: 300, g: 200 }, req: ['airport'], shape: 'dome', note: 'Desbloquea Tempestad, Portanaves y Nave Nodriza.' });
  FAC[f].extraBuild = ['battery', 'forge', 'twilight', 'templar', 'dark', 'robobay', 'fleet'];
  DEFS.et_hall.abil = ['chrono'];
})();
DEFS.cn_orbital.abil = ['scan', 'mule']; DEFS.cn_hall.abil = [];
FAC.conclave.blds.adv = 'cn_armory'; FAC.swarm.blds.adv = 'sw_infpit'; FAC.ether.blds.adv = 'et_forge';
DEFS.sw_gas.isGas = true;
/* Mejoras avanzadas (para unidades de nivel 2 y 3) */
UPG.xwpn = { name: 'Armas avanzadas', max: 3, cost: [[150, 150], [225, 225], [300, 300]], time: [70, 85, 100], req: [['adv'], ['adv'], ['adv']], adv: true, desc: '+10% de daño por nivel a unidades de nivel 2 y 3.' };
UPG.xarm = { name: 'Blindaje avanzado', max: 3, cost: [[150, 150], [225, 225], [300, 300]], time: [70, 85, 100], req: [['adv'], ['adv'], ['adv']], adv: true, desc: '+1 de armadura por nivel a unidades de nivel 2 y 3.' };
FAC.conclave.advName = { xwpn: 'Munición pesada', xarm: 'Blindaje de vehículo' };
FAC.swarm.advName = { xwpn: 'Mutación ofensiva', xarm: 'Caparazón' };
FAC.ether.advName = { xwpn: 'Conductos de plasma', xarm: 'Escudos de tierra' };

/* ---------- Post-proceso ampliado ---------- */
function finalizeRoster() {
  const atDef = { worker: 'hall', trooper: 'barracks', brawler: 'barracks', support: 'barracks', tank: 'factory', air: 'airport' };
  for (const fid in FAC) {
    const F = FAC[fid]; F.trains = {};
    for (const key in F.units) {
      const u = DEFS[F.units[key]];
      u.at = u.at || (fid === 'swarm' ? 'hall' : atDef[key]); u.key = key;
      if (u.noTrain) continue;
      const bid = F._base[u.at] || F.blds[u.at];
      (F.trains[bid] = F.trains[bid] || []).push(u.id);
    }
    // variantes de edificio heredan producción y mejoras de su base
    for (const key in F.blds) {
      if (key === 'adv') continue; const b = DEFS[F.blds[key]]; if (!b || b.kind !== 'bld') continue;
      const baseId = F._base[b.role];
      b.trains = (baseId && F.trains[baseId]) ? F.trains[baseId].slice() : [];
      b.techs = b.role === 'lab' ? ['wpn', 'arm', 'abil'] : [];
      if (b.adv) b.techs = ['xwpn', 'xarm'];
      b.abil = b.abil || [];
    }
    F.buildList = ['hall', 'supply', 'gas', 'barracks', 'lab', 'factory', 'airport', 'turret'].concat(F.extraBuild || []).filter(k => !DEFS[F.blds[k]].noBuild).map(k => F.blds[k]);
    for (const id in DEFS) { const d = DEFS[id]; if (d.faction === fid) { d.req = d.req || []; } }
  }
}
finalizeRoster();

/* ================= Reequilibrio: defensas y blindados ================= */
(function balancePass() {
  const r5 = v => Math.round(v / 5) * 5;
  // Defensas fijas: inversión de protección. Más alcance (11 > cualquier unidad salvo artillería en asedio),
  // mucha más cadencia, más vida y armadura; atacan tierra y aire (salvo la antiaérea especializada) y detectan.
  const S = (id, p, atk) => { const d = DEFS[id]; if (!d) return; Object.assign(d, p); if (atk) d.atk = atk; d.defense = true; };
  S('cn_turret', { hp: 450, armor: 2, sight: 12, detect: 11, cost: { m: 125, g: 0 }, note: 'Torreta de largo alcance (11) y alta cadencia. Dispara a tierra y aire; detecta invisibles.' }, A(14, 11, .5, { air: true, proj: 'missile', spd: 30 }));
  S('sw_turret', { hp: 500, armor: 2, sight: 12, cost: { m: 100, g: 0 }, note: 'Espina de largo alcance (10) y alta cadencia. Dispara a tierra y aire.' }, A(22, 10, .55, { air: true, proj: 'spine', spd: 34 }));
  S('sw_spore', { hp: 450, armor: 2, sight: 12, detect: 11, cost: { m: 75, g: 0 }, note: 'Antiaérea de largo alcance (11) y cadencia muy alta. Detecta invisibles.' }, A(16, 11, .4, { air: true, gnd: false, proj: 'spine', spd: 34, bonus: { bio: 12 } }));
  S('et_turret', { hp: 200, sh: 200, armor: 1, sight: 12, detect: 11, cost: { m: 150, g: 0 }, note: 'Cañón de largo alcance (11) y alta cadencia. Dispara a tierra y aire. Requiere energía.' }, A(22, 11, .5, { air: true, proj: 'beam', spd: 40 }));
  if (DEFS.cn_fortress) { DEFS.cn_fortress.atk = A(45, 9.5, 1.3, { air: false, splash: 1.2, proj: 'shell', spd: 26 }); DEFS.cn_fortress.defense = true; }
  // Blindados (mecánicos + armored con arma): más caros, más duros, más daño y más alcance.
  // Cuanto mayor el nivel, mayor la mejora; los biológicos y los cuerpo a cuerpo quedan fuera.
  const done = {};
  for (const id in DEFS) {
    const d = DEFS[id];
    if (d.kind !== 'unit' || done[id] || d.defense || d.worker || d.noTrain && !d.morphFrom) continue;
    const tg = d.tags || [];
    if (!tg.includes('mech') || !tg.includes('armored') || tg.includes('bio') || !d.atk && !d.atk2) continue;
    if (d.limit) continue;                       // Nave Nodriza (única) ya es excepcional
    if (d.atk && d.atk.range < 1.5 && !d.atk2) continue;
    done[id] = 1;
    const tier = Math.max(1, d.tier || 1);
    const k = tier >= 3 ? 1.3 : tier === 2 ? 1.25 : 1.2;
    d.cost = { m: r5((d.cost.m || 0) * k), g: r5((d.cost.g || 0) * k) };
    d.hp = Math.round(d.hp * (tier >= 2 ? 1.3 : 1.2));
    if (d.sh) d.sh = Math.round(d.sh * 1.2);
    if (tier >= 2) d.armor = Math.min(4, (d.armor || 0) + 1);
    const dm = tier >= 3 ? 1.25 : 1.2, rg = tier >= 2 ? 1.5 : 1;
    for (const k2 of ['atk', 'atk2']) { const a = d[k2]; if (!a || a.range < 1.5) continue; a.dmg = Math.round(a.dmg * dm * 10) / 10; a.range = Math.round((a.range + rg) * 10) / 10; if (a.bonus) for (const b in a.bonus) a.bonus[b] = Math.round(a.bonus[b] * dm); }
    d.time = Math.round(d.time * 1.1);
  }
})();
