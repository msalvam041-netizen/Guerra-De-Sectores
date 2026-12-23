'use strict';
/* ===== FÓSFORO: base de sprites (.sprdb, formato SPRDB_V1 de SpriteDB Studio) =====
 * Asignación entidad -> tabla, por prioridad:
 *   1) db.bindings[entidad]  (string con la tabla, o {table, anchor, size, scale, ground})
 *   2) notes.entity          (JSON en el campo "notes" de cualquier registro de la tabla)
 *   3) nombre de la tabla igual al id de la entidad
 * Entidades: ids de DEFS (unidades y edificios), res_m, res_g, tower, proj_*, fx_*
 */
const SPR = { on: false, ok: false, loading: null, name: '', ent: {}, info: null, smooth: true, bias: 2.5, geo: null };
const SPR_EXTRA = ['res_m', 'res_g', 'tower', 'proj_bullet', 'proj_shell', 'proj_missile', 'proj_spine', 'proj_beam', 'fx_boom', 'fx_bigboom', 'fx_hit', 'fx_ring'];
const sprKeys = () => Object.keys(DEFS).concat(SPR_EXTRA);

function sprDefaults(k) {
  const d = DEFS[k];
  if (d) return d.kind === 'unit' ? { anchor: [.5, .66], size: 2.2 + (d.r || .4) * 3 } : { anchor: [.5, .64], size: d.size * 1.9 };
  if (k === 'res_m') return { anchor: [.5, .7], size: 2.2 };
  if (k === 'res_g') return { anchor: [.5, .6], size: 3.4 };
  if (k === 'tower') return { anchor: [.5, .85], size: 3.4 };
  if (k.indexOf('proj_') === 0) return { anchor: [.5, .5], size: 1.2 };
  return { anchor: [.5, .5], size: 1, ground: k === 'fx_ring' };
}
function sprNotes(s) { if (typeof s !== 'string') return null; s = s.trim(); if (s[0] !== '{') return null; try { const o = JSON.parse(s); return o && typeof o === 'object' ? o : null; } catch (e) { return null; } }

function sprParse(db) {
  if (!db || typeof db !== 'object' || !db.tables || typeof db.tables !== 'object' || Array.isArray(db.tables)) throw new Error('No es un contenedor .sprdb válido: falta "tables"');
  const keys = new Set(sprKeys()), map = {}, T = db.tables, bind = db.bindings && typeof db.bindings === 'object' ? db.bindings : {};
  const rowsOf = n => Array.isArray(T[n]) ? T[n].filter(r => r && typeof r.dataUrl === 'string' && r.dataUrl.indexOf('data:image/') === 0) : [];
  const metaOf = rows => { for (const r of rows) { const m = sprNotes(r.notes); if (m) return m; } return {}; };
  for (const n of Object.keys(T)) {
    const rows = rowsOf(n); if (!rows.length) continue;
    const m = metaOf(rows), k = m.entity && keys.has(m.entity) ? m.entity : keys.has(n) ? n : null;
    if (k && !map[k]) map[k] = { table: n, rows, meta: m };
  }
  for (const k of Object.keys(bind)) {
    if (!keys.has(k)) continue;
    const b = bind[k], tn = typeof b === 'string' ? b : b && b.table, rows = tn ? rowsOf(tn) : [];
    if (!rows.length) continue;
    map[k] = { table: tn, rows, meta: Object.assign({}, metaOf(rows), b && typeof b === 'object' ? b : {}) };
  }
  return map;
}

function sprImg(url) { return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('imagen ilegible')); i.src = url; }); }
function sprPatch(sh) {
  sh.uniforms.fogTex = R.fogU; sh.uniforms.mapSize = { value: MAP };
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP=(modelMatrix*vec4(0.0,0.0,0.0,1.0)).xyz;')
    .replace('#include <project_vertex>', '#include <project_vertex>\ngl_Position.z -= ' + SPR.bias.toFixed(2) + ' / gl_Position.w;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;\nuniform sampler2D fogTex;\nuniform float mapSize;')
    .replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.rgb*=texture2D(fogTex,vWP.xz/mapSize).r;');
}
function sprMat(tex, soft) {
  const m = new THREE.MeshBasicMaterial(soft ? { map: tex, transparent: true, depthWrite: false, alphaTest: .01, side: THREE.DoubleSide } : { map: tex, alphaTest: .45, side: THREE.DoubleSide });
  m.onBeforeCompile = sprPatch; return m;
}
function sprFilter(t) { t.magFilter = t.minFilter = SPR.smooth ? THREE.LinearFilter : THREE.NearestFilter; t.needsUpdate = true; }
SPR.setFilter = function (smooth) { SPR.smooth = smooth; for (const k in SPR.ent) for (const f of SPR.ent[k].all) sprFilter(f.tex); };

SPR.load = async function (db, name) {
  const map = sprParse(db), keys = Object.keys(map);
  if (!keys.length) throw new Error('Ninguna tabla se puede asignar a un elemento del juego (usa notes.entity, bindings o el id como nombre de tabla)');
  if (!SPR.geo) SPR.geo = new THREE.PlaneGeometry(1, 1);
  const ent = {}, jobs = []; let frames = 0, bad = 0;
  for (const k of keys) {
    const m = map[k], mt = m.meta, df = sprDefaults(k), okA = Array.isArray(mt.anchor) && mt.anchor.length === 2 && mt.anchor.every(v => Number.isFinite(+v));
    const spr = { key: k, table: m.table, anchor: okA ? [+mt.anchor[0], +mt.anchor[1]] : df.anchor, size: (+mt.size > 0 ? +mt.size : df.size) * (+mt.scale > 0 ? +mt.scale : 1),
      ground: mt.ground != null ? !!mt.ground : !!df.ground, soft: k.indexOf('fx_') === 0 || k.indexOf('proj_') === 0, all: [], byState: {} };
    m.rows.forEach(r => {
      const f = { angle: Number.isFinite(+r.angle) ? +r.angle : 0, state: String(r.state || 'default'), tex: null, mat: null }; spr.all.push(f);
      jobs.push(sprImg(r.dataUrl).then(img => { const t = new THREE.Texture(img); t.generateMipmaps = false; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; sprFilter(t); f.tex = t; f.mat = sprMat(t, spr.soft); }).catch(() => { bad++; }));
    });
    ent[k] = spr;
  }
  await Promise.all(jobs);
  for (const k of Object.keys(ent)) {
    const s = ent[k]; s.all = s.all.filter(f => f.mat); if (!s.all.length) { delete ent[k]; continue; }
    s.all.forEach(f => { (s.byState[f.state] = s.byState[f.state] || []).push(f); }); frames += s.all.length;
  }
  for (const k in SPR.ent) for (const f of SPR.ent[k].all) { f.tex.dispose(); f.mat.dispose(); }
  SPR.ent = ent; SPR.ok = Object.keys(ent).length > 0; SPR.name = name || 'base.sprdb';
  SPR.info = { tables: Object.keys(db.tables).length, bound: Object.keys(ent).length, frames, bad, missing: sprKeys().filter(k => !ent[k]) };
  return SPR.info;
};
SPR.loadURL = function (url) {
  SPR.loading = fetch(url).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then(db => SPR.load(db, url)).catch(e => { SPR.ok = false; SPR.err = String(e.message || e); return null; });
  return SPR.loading;
};

SPR.frame = function (s, state, ang) {
  const list = s.byState[state] || s.byState.idle || s.byState.default || s.all;
  if (list.length === 1) return list[0];
  let best = list[0], bd = 1e9;
  for (const f of list) { const d = Math.abs((((f.angle - ang) % 360) + 540) % 360 - 180); if (d < bd) { bd = d; best = f; } }
  return best;
};
SPR.mesh = function (s) { const m = new THREE.Mesh(SPR.geo, s.all[0].mat); m.frustumCulled = false; return m; };

/* entidad -> billboard (la cámara no gira, así que la base es constante) */
SPR.place = function (v, e) {
  const s = v.sp, sm = v.sm, g = v.g; g.rotation.y = 0; g.scale.set(1, 1, 1);
  let state = 'idle', ang = 0, k = 1;
  if (e.kind === 'unit') ang = ((e.face * 180 / Math.PI) % 360 + 360) % 360;
  else if (e.kind === 'bld') { if (!e.done) { if (s.byState.construction) state = 'construction'; else k = .15 + .85 * e.progress; } }
  else if (e.kind === 'res') { const r = e.amt / e.max; if (s.byState.full && s.byState.half && s.byState.low) state = r > .66 ? 'full' : r > .33 ? 'half' : 'low'; else k = e.res === 'm' ? .45 + .55 * r : 1; }
  else if (e.kind === 'tower') state = e.owner < 0 ? 'neutral' : 'team' + e.owner;
  const f = SPR.frame(s, state, ang); if (sm.material !== f.mat) sm.material = f.mat;
  const S = s.size, b = R.cb, ox = (.5 - s.anchor[0]) * S, oy = (s.anchor[1] - .5) * S * k;
  sm.scale.set(S, S * k, 1); sm.quaternion.copy(R.camera.quaternion);
  sm.position.set(b.rx * ox + b.ux * oy, b.ry * ox + b.uy * oy, b.rz * ox + b.uz * oy);
};

/* proyectiles */
SPR.projPlace = function (i, p, q, s) {
  const pool = R.projS || (R.projS = []); let m = pool[i];
  if (!m) { m = pool[i] = SPR.mesh(s); R.scene.add(m); }
  const f = s.all[0]; if (m.material !== f.mat) m.material = f.mat;
  m.visible = G.teams[0].vis[ci(p.x, p.z)] === 2 || p.own.team === 0 || !!G.o.spectate;
  m.position.set(q.x, q.y, q.z);
  const u = project(q.x, q.y, q.z), w = project(q.x2, q.y2, q.z2), a = Math.atan2(u.y - w.y, w.x - u.x);
  m.quaternion.copy(R.camera.quaternion).multiply(SPR.qz.setFromAxisAngle(SPR.zAxis, a));
  m.scale.set(s.size, s.size, 1);
};
SPR.zAxis = new THREE.Vector3(0, 0, 1); SPR.xAxis = new THREE.Vector3(1, 0, 0); SPR.qz = new THREE.Quaternion();

/* efectos */
SPR.addFx = function (n, x, z, sz, s) {
  const key = 'spr_' + n; let f = (R.fxFree[key] || []).pop();
  if (!f) { f = { m: SPR.mesh(s), kind: key }; R.scene.add(f.m); }
  f.sp = s; f.t = 0; f.m.visible = true; f.s = sz || 1;
  f.dur = n === 'bigboom' ? .9 : n === 'boom' ? .5 : n === 'hit' ? .18 : .6;
  f.max = n === 'bigboom' ? f.s * 1.9 : n === 'boom' ? Math.max(.9, f.s * 1.1) : n === 'hit' ? .35 : f.s;
  f.m.position.set(x, heightAt(x, z) + (s.ground ? .15 : .9), z);
  R.fxLive.push(f);
};
SPR.updFx = function (f, k) {
  const s = f.sp, seq = s.all, fr = seq[Math.min(seq.length - 1, (k * seq.length) | 0)];
  if (f.m.material !== fr.mat) f.m.material = fr.mat;
  if (s.ground) { f.m.quaternion.setFromAxisAngle(SPR.xAxis, -Math.PI / 2); const q = f.max * 2 * s.size * (.3 + .7 * k); f.m.scale.set(q, q, 1); }
  else { f.m.quaternion.copy(R.camera.quaternion); const q = f.max * 2.2 * s.size; f.m.scale.set(q, q, 1); }
};
