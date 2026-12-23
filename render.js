'use strict';
/* ===== FÓSFORO: render three.js ===== */
const R = { ready: false, cam: { x: 30, z: 100, zoom: 30 }, vis: new Map(), models: {}, fxFree: {}, fxLive: [], projM: [], quality: 1 };
const PAL = {
  conclave: { body: 0x9db2c6, dark: 0x35475a, acc: 0xffa53d },
  swarm:    { body: 0x9a45c8, dark: 0x3d1a54, acc: 0xd9ff3d },
  ether:    { body: 0xf0cc62, dark: 0x4f3f18, acc: 0x5ce1ff },
  wild:     { body: 0xb59a5c, dark: 0x4a3b22, acc: 0xff7a3a }
};
let BOX, CYL, CONE, SPH, OCT;

function initRender(canvas) {
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  r.setClearColor(0x010804, 1);
  R.renderer = r;
  R.scene = new THREE.Scene();
  R.camera = new THREE.PerspectiveCamera(40, 1, .5, 500 + MAP * 1.5);
  R.scene.add(new THREE.AmbientLight(0x9affc0, .62));
  const sun = new THREE.DirectionalLight(0xfff4e0, .85); sun.position.set(-30, 60, 25); R.scene.add(sun);
  R.scene.add(new THREE.HemisphereLight(0x66ffaa, 0x113322, .25));
  BOX = new THREE.BoxGeometry(1, 1, 1); CYL = new THREE.CylinderGeometry(.5, .5, 1, 10); CONE = new THREE.ConeGeometry(.5, 1, 6); SPH = new THREE.SphereGeometry(.5, 9, 7); OCT = new THREE.OctahedronGeometry(.5);
  R.fogData = new Uint8Array(MAP * MAP * 4); R.fogCur = new Float32Array(MAP * MAP);
  R.fogTex = new THREE.DataTexture(R.fogData, MAP, MAP, THREE.RGBAFormat); R.fogTex.minFilter = R.fogTex.magFilter = THREE.LinearFilter; R.fogTex.generateMipmaps = false; R.fogTex.needsUpdate = true;
  R.fogU = { value: R.fogTex };
  R.matBody = fogPatch(new THREE.MeshPhongMaterial({ vertexColors: true, flatShading: true, shininess: 10 }));
  R.matCloak = fogPatch(new THREE.MeshPhongMaterial({ vertexColors: true, flatShading: true, shininess: 10, transparent: true, opacity: .35 }));
  R.matTeam = TEAMCOL.map(c => fogPatch(new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: .85 })));
  R.matTeamSolid = TEAMCOL.map(c => fogPatch(new THREE.MeshBasicMaterial({ color: c })));
  R.ray = new THREE.Raycaster(); R.v3 = new THREE.Vector3();
  R.ready = true;
}
function fogPatch(mat) {
  mat.onBeforeCompile = sh => {
    sh.uniforms.fogTex = R.fogU; sh.uniforms.mapSize = { value: MAP };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP=(modelMatrix*vec4(transformed,1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;\nuniform sampler2D fogTex;\nuniform float mapSize;').replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.rgb*=texture2D(fogTex,vWP.xz/mapSize).r;');
  };
  return mat;
}
function resizeRender(w, h) { if (!R.ready) return; R.renderer.setSize(w, h, false); R.camera.aspect = w / h; R.camera.updateProjectionMatrix(); R.w = w; R.h = h; }

/* ---------- geometría fusionada ---------- */
function P(g, c, x, y, z, sx, sy, sz, rx, ry, rz) { return { g, c, x, y, z, sx, sy, sz, rx, ry, rz }; }
function mergeParts(parts) {
  const pos = [], nor = [], col = [], m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color(), nm = new THREE.Matrix3(), v = new THREE.Vector3();
  for (const pt of parts) {
    const g = pt.g.index ? pt.g.toNonIndexed() : pt.g;
    e.set(pt.rx || 0, pt.ry || 0, pt.rz || 0); q.setFromEuler(e); p.set(pt.x || 0, pt.y || 0, pt.z || 0); s.set(pt.sx || 1, pt.sy || 1, pt.sz || 1);
    m.compose(p, q, s); nm.getNormalMatrix(m); c.set(pt.c);
    const pa = g.attributes.position, na = g.attributes.normal;
    for (let i = 0; i < pa.count; i++) {
      v.fromBufferAttribute(pa, i).applyMatrix4(m); pos.push(v.x, v.y, v.z);
      v.fromBufferAttribute(na, i).applyMatrix3(nm).normalize(); nor.push(v.x, v.y, v.z);
      col.push(c.r, c.g, c.b);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return geo;
}

/* ---------- modelos ---------- */
function wildParts(d) {
  const o = [], add = (...a) => o.push(P(...a)), B = 0xb59a5c, D = 0x4a3b22, X = 0xff7a3a, G2 = 0x9cff4a;
  switch (d.id) {
    case 'wl_skitter': add(SPH, B, 0, .28, 0, .55, .3, .9); add(SPH, D, 0, .3, .5, .3, .24, .3); for (let i = -1; i <= 1; i += 2) for (let k = 0; k < 2; k++) add(CONE, D, i * .32, .16, -.15 + k * .4, .08, .34, .08, 0, 0, -i * 1.0); add(CONE, X, 0, .3, -.55, .1, .5, .1, -1.3); break;
    case 'wl_spitter': add(SPH, B, 0, .55, 0, .7, .6, 1.0); add(SPH, D, 0, .8, .5, .4, .4, .45); add(OCT, G2, 0, .75, -.45, .35, .4, .35); add(CONE, X, .15, 1.0, .55, .08, .25, .08, .6); add(CONE, X, -.15, 1.0, .55, .08, .25, .08, .6); for (let i = -1; i <= 1; i += 2) add(CYL, D, i * .28, .25, .2, .1, .5, .1); break;
    case 'wl_brute': add(SPH, B, 0, 1.0, 0, 1.5, 1.2, 2.0); add(SPH, D, 0, 1.2, 1.1, .75, .65, .8); add(CONE, 0xe8dcc0, .4, 1.7, 1.0, .14, .6, .14, .5, 0, -.6); add(CONE, 0xe8dcc0, -.4, 1.7, 1.0, .14, .6, .14, .5, 0, .6); for (let i = -1; i <= 1; i += 2) for (let k = 0; k < 2; k++) add(CYL, D, i * .5, .4, -.6 + k * 1.1, .3, .8, .3); for (let i = 0; i < 3; i++) add(CONE, X, 0, 1.75, -.5 + i * .5, .2, .4, .2); break;
    case 'wl_glider': add(OCT, B, 0, 0, 0, .45, .3, 1.0); add(BOX, D, .75, 0, -.1, 1.1, .05, .6, 0, 0, .2); add(BOX, D, -.75, 0, -.1, 1.1, .05, .6, 0, 0, -.2); add(CONE, X, 0, 0, .55, .12, .4, .12, 1.57); add(CONE, D, 0, 0, -.6, .1, .5, .1, -1.57); break;
    case 'wl_titan': add(SPH, 0x7d6c4a, 0, 1.7, 0, 2.5, 2.2, 2.8); add(SPH, D, 0, 2.3, 1.5, 1.2, 1.0, 1.2); add(BOX, 0x8b7a58, 1.35, 2.0, .2, .9, 1.5, 1.0, 0, 0, .3); add(BOX, 0x8b7a58, -1.35, 2.0, .2, .9, 1.5, 1.0, 0, 0, -.3); for (let i = 0; i < 5; i++) add(CONE, X, (i - 2) * .5, 3.1, -.6, .3, .9, .3); for (let i = -1; i <= 1; i += 2) for (let k = 0; k < 2; k++) add(CYL, D, i * .9, .6, -.9 + k * 1.7, .6, 1.3, .6); add(SPH, X, 0, 2.4, 2.05, .25, .25, .25); break;
  }
  return o;
}

/* ---------- modelos genéricos por forma (roster ampliado) ---------- */
function shapeUnit(d) {
  const f = d.faction, pal = PAL[f], B = pal.body, D = pal.dark, X = pal.acc, o = [], add = (...a) => o.push(P(...a));
  const sw = f === 'swarm', et = f === 'ether', k = Math.max(.6, d.r / .5), h = d.air ? 0 : 0;
  const armed = !!(d.atk || d.atk2);
  switch (d.shape) {
    case 'inf': add(BOX, B, 0, .6, 0, .5, .6, .35); add(SPH, D, 0, 1.05, 0, .3, .3, .3); add(BOX, D, .28, .65, .32, .1, .1, .75); add(BOX, X, 0, .65, -.22, .35, .35, .1); add(BOX, D, 0, .2, 0, .4, .35, .3); break;
    case 'crystal': add(OCT, B, 0, .95, 0, .5, 1.4, .5); add(OCT, X, .3, 1.1, .1, .14, .5, .14); add(OCT, X, -.3, 1.1, .1, .14, .5, .14); add(BOX, D, 0, .3, 0, .35, .6, .3); add(BOX, X, .34, .8, .3, .06, .06, .7); break;
    case 'psi': add(CONE, B, 0, .8, 0, .6, 1.6, .6); add(SPH, X, 0, 1.75, 0, .32, .32, .32); add(OCT, X, .4, 1.2, .1, .15, .45, .15); add(OCT, X, -.4, 1.2, .1, .15, .45, .15); break;
    case 'buggy': add(BOX, B, 0, .45, 0, .8, .4, 1.3); add(CYL, D, .5, .3, .5, .35, .22, .35, 0, 0, 1.57); add(CYL, D, -.5, .3, .5, .35, .22, .35, 0, 0, 1.57); add(CYL, D, .5, .3, -.5, .35, .22, .35, 0, 0, 1.57); add(CYL, D, -.5, .3, -.5, .35, .22, .35, 0, 0, 1.57); add(BOX, X, 0, .8, .1, .3, .25, .5); add(BOX, D, 0, .8, .7, .1, .1, .6); break;
    case 'walker': add(BOX, B, 0, 1.0, 0, .8, .8, .6); add(BOX, D, .3, .4, 0, .2, .8, .25); add(BOX, D, -.3, .4, 0, .2, .8, .25); add(SPH, D, 0, 1.6, 0, .4, .35, .4); add(BOX, X, 0, 1.1, .4, .5, .3, .15); add(BOX, D, .4, 1.1, .5, .12, .12, .8); break;
    case 'heavy': add(BOX, D, .5, .55, 0, .45, 1.1, .6); add(BOX, D, -.5, .55, 0, .45, 1.1, .6); add(BOX, B, 0, 1.7, 0, 1.4, 1.2, .9); add(SPH, D, 0, 2.5, 0, .55, .45, .55); add(BOX, X, .85, 1.9, .2, .45, .45, .9); add(BOX, X, -.85, 1.9, .2, .45, .45, .9); add(BOX, D, 0, 2.0, -.5, .8, .6, .3); break;
    case 'mine': add(SPH, B, 0, .3, 0, .6, .4, .6); add(CONE, X, 0, .55, 0, .15, .35, .15); for (let i = 0; i < 3; i++) { const a = i * 2.09; add(CONE, D, Math.cos(a) * .35, .12, Math.sin(a) * .35, .08, .3, .08, 0, 0, 1.2); } break;
    case 'mech': add(BOX, D, .5, .3, 0, .3, .55, 1.3); add(BOX, D, -.5, .3, 0, .3, .55, 1.3); add(BOX, B, 0, .75, 0, .9, .6, 1.2); add(SPH, X, 0, 1.2, .1, .4, .35, .4); if (armed) add(BOX, D, 0, 1.2, .8, .12, .12, .8); break;
    case 'turretu': add(CYL, D, 0, .3, 0, .6, .6, .6); add(SPH, B, 0, .8, 0, .5, .4, .5); add(BOX, X, 0, .85, .45, .12, .12, .7); break;
    case 'beast': add(SPH, B, 0, .6 * k, 0, .9 * k, .7 * k, 1.5 * k); add(SPH, D, 0, .75 * k, .85 * k, .5 * k, .45 * k, .55 * k); for (let i = -1; i <= 1; i += 2) { add(CONE, X, i * .3 * k, 1.1 * k, -.2 * k, .15 * k, .6 * k, .15 * k, 0, 0, -i * .4); add(CYL, D, i * .45 * k, .25 * k, .4 * k, .16 * k, .5 * k, .16 * k); add(CYL, D, i * .45 * k, .25 * k, -.4 * k, .16 * k, .5 * k, .16 * k); } add(CONE, X, 0, .7 * k, -.9 * k, .12 * k, .6 * k, .12 * k, -1.2); break;
    case 'bug': add(SPH, B, 0, .35, 0, .5, .35, .7); add(SPH, D, 0, .4, .4, .25, .22, .25); add(CONE, X, .2, .3, -.2, .08, .4, .08, 0, 0, .7); add(CONE, X, -.2, .3, -.2, .08, .4, .08, 0, 0, -.7); break;
    case 'blob': add(SPH, B, 0, .3, 0, .6, .55, .6); add(SPH, X, 0, .4, .1, .35, .3, .35); for (let i = 0; i < 4; i++) { const a = i * 1.57; add(CONE, D, Math.cos(a) * .3, .2, Math.sin(a) * .3, .08, .25, .08, Math.sin(a) * 1.2, 0, -Math.cos(a) * 1.2); } break;
    case 'orb': if (sw) { add(SPH, B, 0, 0, 0, 1.5 * k, 1.1 * k, 1.5 * k); for (let i = 0; i < 3; i++) add(CONE, D, (i - 1) * .4 * k, -.5 * k, .2, .1, .9, .1, 3.1); add(SPH, X, 0, .1, .6 * k, .3, .25, .3); } else { add(SPH, B, 0, 0, 0, .8 * k, .8 * k, .8 * k); add(OCT, X, 0, 0, 0, .4 * k, .9 * k, .4 * k); add(CYL, D, 0, 0, 0, 1.1 * k, .05, 1.1 * k); } break;
    case 'wing': if (sw) { add(OCT, B, 0, 0, 0, 1.0 * k, .35, 1.3 * k); add(CONE, X, .7 * k, 0, 0, .18, .8 * k, .18, 0, 0, -1.5); add(CONE, X, -.7 * k, 0, 0, .18, .8 * k, .18, 0, 0, 1.5); add(CONE, D, 0, 0, -.8 * k, .12, .6, .12, -1.5); } else if (et) { add(OCT, B, 0, 0, 0, .7 * k, 1.8 * k, .7 * k, 1.5); add(BOX, X, 0, 0, 0, 1.8 * k, .05, .5 * k); add(OCT, X, 0, 0, .7 * k, .2, .3, .2); } else { add(CONE, B, 0, 0, 0, .55 * k, 1.8 * k, .55 * k, 1.5707); add(BOX, D, 0, 0, -.15, 2.0 * k, .06, .6 * k); add(BOX, X, 0, .2, -.7 * k, .06, .5, .4); add(BOX, D, 0, -.15, .3, .3, .3, .6); } break;
    case 'ship': if (sw) { add(SPH, B, 0, 0, 0, 1.2 * k, .9 * k, 2.4 * k); add(CONE, X, 0, 0, 1.3 * k, .5, .8, .5, 1.57); for (let i = -1; i <= 1; i += 2) add(CONE, D, i * .8 * k, 0, -.2, .25, 1.2 * k, .25, 0, 0, -i * 1.3); } else if (et) { add(OCT, B, 0, 0, 0, 1.2 * k, 2.4 * k, 1.2 * k, 1.5); add(BOX, X, 0, 0, 0, 3 * k, .08, .8 * k); add(OCT, X, 0, 0, 1.2 * k, .35, .5, .35); add(OCT, D, .9 * k, 0, -.5 * k, .35, 1.1, .35, 1.5); add(OCT, D, -.9 * k, 0, -.5 * k, .35, 1.1, .35, 1.5); } else { add(BOX, B, 0, 0, 0, 1.2 * k, .8 * k, 3 * k); add(BOX, D, 0, .55 * k, -.3, .8 * k, .4 * k, 1.5 * k); add(BOX, X, 0, .1, 1.5 * k, .6 * k, .4 * k, .5 * k); add(BOX, D, 1.0 * k, -.1, -.3, .45, .45, 1.6 * k); add(BOX, D, -1.0 * k, -.1, -.3, .45, .45, 1.6 * k); } break;
    default: add(BOX, B, 0, .6, 0, .6, .8, .5); add(SPH, X, 0, 1.2, 0, .3, .3, .3);
  }
  if (!d.air) o.unshift(P(CYL, 0x000000, 0, .03, 0, d.r * 2.6, .02, d.r * 2.6));
  return o;
}
function shapeBld(d) {
  const f = d.faction, pal = PAL[f], B = pal.body, D = pal.dark, X = pal.acc, o = [], add = (...a) => o.push(P(...a));
  const sw = f === 'swarm', et = f === 'ether', s = d.size * .92;
  const bulk = (c, w, h, y) => { y = y || 0; if (sw) add(SPH, c, 0, y + h / 2, 0, w * 1.08, h * 1.15, w * 1.08); else if (et) add(OCT, c, 0, y + h / 2, 0, w * .85, h * 1.3, w * .85); else add(BOX, c, 0, y + h / 2, 0, w, h, w); };
  add(BOX, D, 0, .12, 0, s * 1.05, .24, s * 1.05);
  switch (d.shape) {
    case 'block': bulk(B, s * .85, 1.8, .2); add(BOX, X, 0, 2.2, 0, s * .5, .3, s * .5); add(CYL, D, s * .3, 2.6, -s * .2, .2, 1, .2); break;
    case 'dome': bulk(B, s * .75, 1.2, .2); add(SPH, X, 0, 1.9, 0, s * .6, s * .5, s * .6); add(CYL, D, 0, 2.5, 0, .1, 1, .1); break;
    case 'tower': add(CYL, D, 0, 1.2, 0, s * .45, 2.4, s * .45); add(SPH, X, 0, 2.7, 0, s * .5, s * .4, s * .5); add(CYL, B, 0, 3.4, 0, .08, 1.2, .08); break;
    case 'bunker': bulk(B, s * .9, 1.0, .2); add(BOX, D, 0, 1.3, 0, s * .6, .4, s * .6); add(BOX, X, 0, .8, s * .45, s * .5, .2, .08); break;
    case 'pit': add(CYL, B, 0, .5, 0, s * .8, 1.0, s * .8); add(CYL, D, 0, 1.1, 0, s * .5, .3, s * .5); for (let i = 0; i < 6; i++) { const a = i * 1.05; add(CONE, X, Math.cos(a) * s * .35, 1.4, Math.sin(a) * s * .35, .22, 1.2, .22); } break;
    case 'spire': add(CONE, B, 0, 1.8, 0, s * .6, 3.6, s * .6); for (let i = 0; i < 4; i++) { const a = i * 1.57; add(CONE, X, Math.cos(a) * s * .4, 1.2, Math.sin(a) * s * .4, .22, 1.8, .22, Math.sin(a) * .3, 0, -Math.cos(a) * .3); } break;
    case 'crawler': add(CYL, D, 0, .5, 0, s * .6, 1.0, s * .6); add(SPH, B, 0, 1.3, 0, s * .5, s * .6, s * .5); add(CONE, X, 0, 2.0, 0, .2, 1.1, .2); for (let i = 0; i < 3; i++) { const a = i * 2.09; add(CONE, D, Math.cos(a) * s * .35, .3, Math.sin(a) * s * .35, .12, .8, .12, Math.sin(a) * .6, 0, -Math.cos(a) * .6); } break;
    case 'worm': add(CYL, D, 0, .25, 0, s * .9, .5, s * .9); for (let i = 0; i < 6; i++) { const a = i * 1.05; add(CONE, B, Math.cos(a) * s * .35, .9, Math.sin(a) * s * .35, .35, 1.8, .35, Math.sin(a) * .3, 0, -Math.cos(a) * .3); } add(SPH, X, 0, .6, 0, s * .4, .3, s * .4); break;
    case 'hall': bulk(B, s * .85, 2.8, .2); if (sw) { for (let i = 0; i < 5; i++) { const a = i * 1.26; add(CONE, X, Math.cos(a) * s * .3, 3.2, Math.sin(a) * s * .3, .3, 1.1, .3); } } else { add(CYL, X, 0, 3.6, 0, .25, 1.4, .25); add(BOX, X, s * .3, 1.2, s * .43, s * .25, 1.1, .08); } if (d.key === 'orbital') add(CYL, X, 0, 3.2, 0, s * .6, .12, s * .6); if (d.key === 'fortress') { add(BOX, D, 0, 3.1, 0, s * .8, .4, s * .8); add(BOX, X, 0, 3.4, s * .3, .2, .2, s * .5); } if (d.key === 'lair' || d.key === 'hive') for (let i = 0; i < 4; i++) add(CONE, D, Math.cos(i * 1.57) * s * .45, 2.3, Math.sin(i * 1.57) * s * .45, .35, 1.6 + (d.key === 'hive' ? 1 : 0), .35); break;
    default: bulk(B, s * .8, 1.5, .2); add(BOX, X, 0, 2.0, 0, s * .4, .3, s * .4);
  }
  return o;
}
function unitParts(d) {
  if (d.faction === 'wild') { const o = wildParts(d); if (!d.air) o.unshift(P(CYL, 0x000000, 0, .03, 0, d.r * 2.6, .02, d.r * 2.6)); return o; }
  if (d.shape) return shapeUnit(d);
  const f = d.faction, r = d.r, pal = PAL[f], B = pal.body, D = pal.dark, X = pal.acc, role = d.role, out = [];
  const add = (...a) => out.push(P(...a));
  const sw = f === 'swarm', et = f === 'ether';
  switch (role) {
    case 'worker':
      if (sw) { add(SPH, B, 0, .3, 0, .55, .42, .8); add(CONE, X, 0, .5, .38, .2, .35, .2, 1.3); add(CONE, D, .2, .15, -.2, .1, .3, .1, 0, 0, .8); add(CONE, D, -.2, .15, -.2, .1, .3, .1, 0, 0, -.8); }
      else if (et) { add(OCT, B, 0, .6, 0, .5, .85, .5); add(SPH, X, 0, .6, 0, .22, .22, .22); }
      else { add(BOX, B, 0, .35, 0, .5, .5, .4); add(SPH, D, 0, .75, 0, .34, .3, .34); add(BOX, X, 0, .45, -.28, .4, .4, .2); add(BOX, D, .3, .35, .25, .1, .1, .5); }
      break;
    case 'trooper':
      if (sw) { add(SPH, B, 0, .5, 0, .55, .6, 1.0); add(SPH, D, 0, .75, .5, .35, .35, .35); for (let i = -1; i <= 1; i++) add(CONE, X, i * .18, .9, -.2, .1, .4, .1, -.4); }
      else if (et) { add(OCT, B, 0, .95, 0, .55, 1.5, .55); add(CYL, X, 0, .55, 0, .95, .06, .95); add(BOX, D, .3, .9, .3, .08, .08, .7); }
      else { add(BOX, B, 0, .6, 0, .5, .6, .35); add(SPH, D, 0, 1.05, 0, .3, .3, .3); add(BOX, D, .28, .65, .32, .12, .12, .7); add(BOX, X, 0, .62, -.22, .4, .4, .12); add(BOX, D, 0, .2, 0, .4, .35, .3); }
      break;
    case 'brawler':
      if (sw) { add(SPH, B, 0, .35, 0, .75, .5, .95); add(CONE, X, .34, .3, .55, .16, .55, .16, 1.5, 0, -.2); add(CONE, X, -.34, .3, .55, .16, .55, .16, 1.5, 0, .2); add(SPH, D, 0, .45, .45, .32, .3, .32); }
      else if (et) { add(BOX, B, 0, .75, 0, .45, 1.0, .3); add(SPH, X, 0, 1.4, 0, .28, .28, .28); add(BOX, X, .36, .75, .3, .06, .06, .8); add(BOX, X, -.36, .75, .3, .06, .06, .8); }
      else { add(BOX, B, 0, .65, 0, .7, .8, .5); add(BOX, D, .45, .95, 0, .25, .25, .35); add(BOX, D, -.45, .95, 0, .25, .25, .35); add(SPH, D, 0, 1.2, 0, .32, .3, .32); add(BOX, D, .3, .7, .45, .16, .16, .9); }
      break;
    case 'support':
      if (sw) { add(SPH, B, 0, .75, 0, 1.0, 1.1, 1.0); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; add(CONE, X, Math.cos(a) * .35, 1.35, Math.sin(a) * .35, .14, .45, .14); } }
      else if (et) { add(OCT, B, 0, 1, 0, .5, .95, .5); add(OCT, X, .4, 1.35, 0, .22, .35, .22); add(OCT, X, -.4, 1.35, 0, .22, .35, .22); }
      else { add(BOX, B, 0, .5, 0, .5, .7, .4); add(SPH, D, 0, .98, 0, .3, .3, .3); add(BOX, X, 0, .66, .22, .3, .08, .04); add(BOX, X, 0, .66, .22, .08, .3, .04); }
      break;
    case 'tank':
      if (sw) { add(SPH, B, 0, .75, 0, 1.5, 1.1, 1.9); for (let i = -1; i <= 1; i++) { add(CONE, X, i * .4, 1.3, -.1, .16, .6, .16); } add(SPH, D, 0, .8, 1, .6, .55, .6); add(CONE, D, .6, .3, .5, .2, .7, .2, 0, 0, .9); add(CONE, D, -.6, .3, .5, .2, .7, .2, 0, 0, -.9); }
      else if (et) { for (let i = 0; i < 3; i++) { const a = i * Math.PI * 2 / 3; add(CONE, D, Math.cos(a) * .55, .6, Math.sin(a) * .55, .22, 1.2, .22, Math.sin(a) * .5, 0, -Math.cos(a) * .5); } add(SPH, B, 0, 1.5, 0, 1.0, .9, 1.0); add(SPH, X, 0, 1.55, .45, .3, .3, .3); add(BOX, D, .5, 1.6, .3, .12, .12, .9); }
      else { add(BOX, D, .55, .28, 0, .35, .55, 1.7); add(BOX, D, -.55, .28, 0, .35, .55, 1.7); add(BOX, B, 0, .6, 0, 1.0, .5, 1.5); add(CYL, B, 0, .98, -.1, .75, .3, .75); add(BOX, D, 0, 1.0, .8, .16, .16, 1.3); add(BOX, X, 0, .7, -.78, .6, .15, .1); }
      break;
    case 'air':
      if (sw) { add(OCT, B, 0, 0, 0, 1.4, .3, 1.1); add(CONE, X, .7, 0, 0, .2, .7, .2, 0, 0, -1.5); add(CONE, X, -.7, 0, 0, .2, .7, .2, 0, 0, 1.5); add(CONE, D, 0, 0, -.7, .15, .6, .15, -1.5); }
      else if (et) { add(OCT, B, 0, 0, 0, .7, 1.6, .7, 1.5); add(CYL, X, 0, 0, .1, 1.3, .05, 1.3, 1.5); add(OCT, X, 0, 0, .6, .2, .3, .2); }
      else { add(CONE, B, 0, 0, 0, .55, 1.8, .55, 1.5707); add(BOX, D, 0, 0, -.15, 1.9, .06, .6); add(BOX, X, 0, .2, -.7, .06, .5, .4); add(BOX, D, 0, 0, -.7, .9, .05, .3); }
      break;
  }
  if (!d.air) out.unshift(P(CYL, 0x000000, 0, .03, 0, r * 2.6, .02, r * 2.6));
  return out;
}
function bldParts(d) {
  if (d.shape && d.key !== d.role && d.role === 'hall') return shapeBld(d);
  if (d.shape && !['hall','supply','gas','barracks','factory','airport','lab','turret'].includes(d.role)) return shapeBld(d);
  if (d.shape === 'spire') return shapeBld(d);
  const f = d.faction, pal = PAL[f], B = pal.body, D = pal.dark, X = pal.acc, s = d.size * .92, role = d.role, out = [];
  const sw = f === 'swarm', et = f === 'ether';
  const add = (...a) => out.push(P(...a));
  const bulk = (c, w, h, y) => { y = y || 0; if (sw) add(SPH, c, 0, y + h / 2, 0, w * 1.08, h * 1.15, w * 1.08); else if (et) add(OCT, c, 0, y + h / 2, 0, w * .85, h * 1.3, w * .85); else add(BOX, c, 0, y + h / 2, 0, w, h, w); };
  if (role !== 'gas') add(BOX, D, 0, .12, 0, s * 1.05, .24, s * 1.05);
  switch (role) {
    case 'hall': bulk(B, s * .85, 2.8, .2); if (sw) { for (let i = 0; i < 5; i++) { const a = i * 1.26; add(CONE, X, Math.cos(a) * s * .3, 3.2, Math.sin(a) * s * .3, .3, 1.1, .3); } } else { add(CYL, X, 0, 3.6, 0, .25, 1.4, .25); add(BOX, X, s * .3, 1.2, s * .43, s * .25, 1.1, .08); } break;
    case 'supply': bulk(B, s * .7, 1.5, .2); add(OCT, X, 0, 2.1, 0, .4, .6, .4); break;
    case 'gas': add(CYL, D, 0, .35, 0, s * .8, .7, s * .8); add(CYL, B, 0, 1.0, 0, s * .45, 1.0, s * .45); add(SPH, X, 0, 1.7, 0, s * .35, s * .35, s * .35); break;
    case 'barracks': bulk(B, s * .82, 1.7, .2); add(BOX, X, 0, .7, s * .42, s * .3, .9, .1); add(CYL, D, s * .3, 2.3, -s * .2, .15, .9, .15); break;
    case 'factory': bulk(B, s * .85, 1.9, .2); add(CYL, D, s * .25, 2.7, -s * .2, .38, 1.2, .38); add(CYL, D, -s * .15, 2.5, -s * .25, .3, .8, .3); add(BOX, X, 0, .8, s * .43, s * .4, .9, .08); break;
    case 'airport': bulk(B, s * .8, 1.3, .2); add(CYL, X, 0, 1.55, 0, s * .62, .1, s * .62); add(CYL, D, s * .32, 2.3, s * .32, .22, 1.6, .22); break;
    case 'lab': bulk(B, s * .8, 1.5, .2); add(SPH, X, 0, 2.0, 0, s * .5, s * .5, s * .5); add(CYL, D, -s * .3, 2.2, s * .2, .12, 1.2, .12); break;
    case 'turret': add(CYL, D, 0, .5, 0, s * .6, 1.0, s * .6); add(SPH, B, 0, 1.2, 0, s * .45, s * .4, s * .45); add(BOX, X, 0, 1.25, s * .38, .16, .16, s * .5); add(BOX, B, .25, 1.35, .2, .12, .12, .5); break;
  }
  return out;
}
function modelFor(d) {
  if (R.models[d.id]) return R.models[d.id];
  const parts = d.kind === 'unit' ? unitParts(d) : bldParts(d);
  const body = mergeParts(parts);
  let team;
  if (d.kind === 'unit') team = d.air ? new THREE.SphereGeometry(.16, 6, 5) : new THREE.CylinderGeometry(d.r * 1.5, d.r * 1.5, .04, 14);
  else team = new THREE.BoxGeometry(d.size * .5, .12, d.size * 1.06);
  return R.models[d.id] = { body, team };
}
function resParts(e) {
  if (e.res === 'g') return mergeParts([P(CYL, 0x1b1230, 0, .2, 0, 2.6, .4, 2.6), P(CYL, 0x8a3df0, 0, .45, 0, 1.6, .2, 1.6), P(CONE, 0xc78bff, 0, .9, 0, .9, 1.2, .9)]);
  const c = [0x42e6ff, 0x1fb6e8, 0x8ff3ff];
  return mergeParts([P(OCT, c[0], 0, .6, 0, .7, 1.3, .7), P(OCT, c[1], .3, .35, .2, .5, .8, .5, .2, .5, .3), P(OCT, c[2], -.25, .3, -.1, .4, .6, .4, 0, .8, -.3)]);
}

/* ---------- terreno ---------- */
/* ruido suave que se repite sin costuras cada `cells` celdas (usa su propio generador: no toca G.rng) */
function tileNoise(seed, cells) {
  const rr = mulberry32(seed), v = Float32Array.from({ length: cells * cells }, () => rr());
  const at = (x, z) => v[(z % cells) * cells + (x % cells)], ease = t => t * t * (3 - 2 * t);
  return (x, z) => { const i = x | 0, j = z | 0, fx = ease(x - i), fz = ease(z - j), a = at(i, j) + (at(i + 1, j) - at(i, j)) * fx, b = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * fx; return a + (b - a) * fz; };
}
/* textura de tierra y hierba: manchas a varias escalas y grano fino, en gris claro (el color lo ponen los vértices) */
function groundTexture() {
  const S = 512, cv = document.createElement('canvas'); cv.width = cv.height = S; const cx = cv.getContext('2d'), im = cx.createImageData(S, S);
  const layers = [[8, .14], [24, .12], [64, .1], [160, .08]].map(([c, a], n) => ({ f: tileNoise(101 + n, c), k: c / S, a })), grain = mulberry32(77);
  for (let z = 0; z < S; z++) for (let x = 0; x < S; x++) {
    let l = .91; for (const q of layers) l += (q.f(x * q.k, z * q.k) - .5) * q.a * 2;
    const g = grain(); l += g > .985 ? .12 : g < .015 ? -.14 : (g - .5) * .06;
    const p = (z * S + x) * 4, c = clamp(l, 0, 1) * 255; im.data[p] = im.data[p + 1] = im.data[p + 2] = c; im.data[p + 3] = 255;
  }
  cx.putImageData(im, 0, 0);
  const tex = new THREE.CanvasTexture(cv); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.anisotropy = 4; return tex;
}
function buildTerrain() {
  if (R.terrain) { R.scene.remove(R.terrain); R.terrain.geometry.dispose(); }
  if (R.deco) { R.scene.remove(R.deco); R.deco.geometry.dispose(); }
  for (const v of R.vis.values()) R.scene.remove(v.g); R.vis.clear();
  const W = MAP + 1, geo = new THREE.PlaneGeometry(MAP, MAP, MAP, MAP); geo.rotateX(-Math.PI / 2); geo.translate(MAP / 2, 0, MAP / 2);
  const pos = geo.attributes.position, col = new Float32Array(pos.count * 3), uv = geo.attributes.uv;
  const cc = [[.05, .2, .1], [0, .24, .36], [.3, .2, .12], [.22, .24, .17]];
  const patch = tileNoise(G.o.seed + 31, 64), dry = tileNoise(G.o.seed + 57, 64); // manchas grandes de vegetación densa y seca
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
    const k = j * W + i, h = G.H[k]; pos.setY(k, h);
    let r = 0, g = 0, b = 0, n = 0;
    for (let dj = -1; dj <= 0; dj++) for (let di = -1; di <= 0; di++) { const x = i + di, z = j + dj; if (x < 0 || z < 0 || x >= MAP || z >= MAP) continue; const c = cc[G.terr[z * MAP + x]]; r += c[0]; g += c[1]; b += c[2]; n++; }
    const l = .75 + clamp((h + .7) / 5, 0, 1) * .55;
    const m = .82 + patch(i / 7, j / 7) * .36, d = Math.max(0, dry(i / 11, j / 11) - .5);
    col[k * 3] = r / n * l * m + d * .16; col[k * 3 + 1] = g / n * l * m + d * .05; col[k * 3 + 2] = b / n * l * m;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.computeVertexNormals();
  if (!R.groundTex) R.groundTex = groundTexture();
  R.groundTex.repeat.set(MAP / 16, MAP / 16);
  R.terrain = new THREE.Mesh(geo, fogPatch(new THREE.MeshPhongMaterial({ vertexColors: true, map: R.groundTex, flatShading: false, shininess: 4 })));
  R.scene.add(R.terrain);
  // decoración: pilares en riscos y matojos
  const parts = [], rr = mulberry32(G.o.seed + 9);
  for (let z = 2; z < MAP - 2; z++) for (let x = 2; x < MAP - 2; x++) {
    const t = G.terr[z * MAP + x], q = rr();
    if (t === 2 && q < .16) { const h = 1 + rr() * 2.8, px = x + .5, pz = z + .5; parts.push(P(CONE, rr() < .5 ? 0x7a4a2a : 0x5e3a22, px, G.CH[z * MAP + x] + h / 2 - .2, pz, .8 + rr() * .6, h, .8 + rr() * .6, 0, rr() * 3)); }
    else if (t === 0 && q < .02 && nearSiteDist(x, z) > 11) parts.push(P(OCT, 0x2c6b44, x + .5, G.CH[z * MAP + x] + .15, z + .5, .35, .45, .35, 0, rr() * 3));
    else if (t === 3 && q < .04) parts.push(P(BOX, 0x4a4c3c, x + .5, G.CH[z * MAP + x] + .1, z + .5, .4, .25, .4, 0, rr() * 3));
    else if (t === 1 && q < .01) parts.push(P(OCT, 0x4ad0ff, x + .5, G.CH[z * MAP + x] + .3, z + .5, .3, .6, .3));
  }
  R.deco = new THREE.Mesh(mergeParts(parts), R.matBody); R.scene.add(R.deco);
  // minimapa estático
  const mm = document.createElement('canvas'); mm.width = mm.height = MAP; const mx = mm.getContext('2d'), im = mx.createImageData(MAP, MAP);
  const mc = [[16, 56, 30], [8, 70, 96], [96, 62, 36], [58, 66, 46]];
  for (let i = 0; i < MAP * MAP; i++) { const c = mc[G.terr[i]]; const sh = 1 + (G.CH[i] - .5) * .1; im.data[i * 4] = c[0] * sh; im.data[i * 4 + 1] = c[1] * sh; im.data[i * 4 + 2] = c[2] * sh; im.data[i * 4 + 3] = 255; }
  mx.putImageData(im, 0, 0); R.miniTerrain = mm;
  R.miniFog = document.createElement('canvas'); R.miniFog.width = R.miniFog.height = MAP; R.miniFogImg = R.miniFog.getContext('2d').createImageData(MAP, MAP);
  R.fogCur.fill(0);
  FX.reset();
  R.projM.forEach(m => R.scene.remove(m)); R.projM = [];
  if (R.projS) { R.projS.forEach(m => m && R.scene.remove(m)); R.projS = []; }
}

/* ---------- entidades visibles ---------- */
function rebuildVis() { for (const v of R.vis.values()) R.scene.remove(v.g); R.vis.clear(); if (R.projS) R.projS.forEach(m => m && (m.visible = false)); }
function makeVis(e) {
  const g = new THREE.Group(); let body, team;
  const sp = SPR.on ? SPR.ent[e.def.id] : null; let sm = null;
  if (sp) {
    sm = SPR.mesh(sp); g.add(sm);
    if (e.kind === 'unit' || e.kind === 'bld') {
      const m = modelFor(e.def);
      team = new THREE.Mesh(m.team, e.kind === 'unit' && !e.def.air ? R.matTeam[e.team] : R.matTeamSolid[e.team]);
      if (e.kind === 'unit') team.position.y = e.def.air ? .0 : .06; else team.position.y = .25;
      g.add(team);
    }
  } else if (e.kind === 'unit' || e.kind === 'bld') {
    const m = modelFor(e.def);
    body = new THREE.Mesh(m.body, R.matBody); g.add(body);
    team = new THREE.Mesh(m.team, e.kind === 'unit' && !e.def.air ? R.matTeam[e.team] : R.matTeamSolid[e.team]);
    if (e.kind === 'unit') team.position.y = e.def.air ? .0 : .06; else { team.position.y = .25; team.position.z = 0; team.scale.set(1, 1, 1); }
    g.add(team);
  } else if (e.kind === 'res') {
    body = new THREE.Mesh(resParts(e), R.matBody); g.add(body);
    if (e.res === 'g') { const gl = new THREE.Mesh(new THREE.CylinderGeometry(.3, .6, 3, 8, 1, true), fogPatch(new THREE.MeshBasicMaterial({ color: 0xb36bff, transparent: true, opacity: .25, side: THREE.DoubleSide, depthWrite: false }))); gl.position.y = 1.8; g.add(gl); }
  } else {
    body = new THREE.Mesh(mergeParts([P(CYL, 0x3a4a4a, 0, 1.2, 0, .5, 2.4, .5), P(BOX, 0x24302f, 0, 2.5, 0, 1.2, .3, 1.2)]), R.matBody); g.add(body);
    team = new THREE.Mesh(new THREE.OctahedronGeometry(.45), new THREE.MeshBasicMaterial({ color: 0x777777 })); team.position.y = 3.2; g.add(team);
  }
  R.scene.add(g);
  const v = { g, body, team, e, sp, sm }; R.vis.set(e.id, v); return v;
}
function entShown(e) {
  if (e.inside) return false;
  const T0 = G.teams[0], c = ci(e.x, e.z);
  if (e.team === 0 || (G.o.spectate)) return true;
  if (e.kind === 'res' || e.kind === 'tower') return T0.vis[c] >= 1;
  if (e.hidden) return false;
  if (e.kind === 'bld') return T0.vis[c] === 2 || e.seen[0];
  return T0.vis[c] === 2;
}
function syncEntities(alpha, time) {
  for (const e of G.ents) {
    let v = R.vis.get(e.id);
    const show = !e.dead && entShown(e);
    if (!show) { if (v) v.g.visible = false; continue; }
    if (v && v.defId !== undefined && v.defId !== e.def.id) { R.scene.remove(v.g); R.vis.delete(e.id); v = null; }
    if (!v) { v = makeVis(e); v.defId = e.def.id; }
    const g = v.g; g.visible = true;
    if (v.body && e.kind !== 'res') { const cl = e.cloaked && e.team === 0; if (cl !== !!v.cl) { v.cl = cl; v.body.material = cl ? R.matCloak : R.matBody; } }
    if (e.kind === 'bld' && e.addon && !v.ad) { v.ad = new THREE.Mesh(new THREE.BoxGeometry(1, 1.2, 1), new THREE.MeshLambertMaterial({ color: e.addon === 'reactor' ? 0x5ce1ff : 0xffb000 })); v.ad.position.set(e.size / 2 + .7, .7, 0); g.add(v.ad); }
    const x = lerp(e.px, e.x, alpha), z = lerp(e.pz, e.z, alpha);
    let y = heightAt(x, z);
    g.position.set(x, y, z);
    if (e.kind === 'unit') {
      if (e.def.air) { g.position.y = y + 3 + Math.sin(time * 2 + e.id) * .15; }
      else if (e.mv >= G.tick - 1) g.position.y += Math.abs(Math.sin(time * 11 + e.id)) * .07;
      if (e.sieged && e.def.abil[0] === 'burrow') g.position.y -= .45;
      g.rotation.y = e.face; // modelos miran a +z
      const s = e.trans > 0 ? 1 + Math.sin(time * 20) * .03 : 1; g.scale.setScalar(s);
      if (e.buffs.stim && v.team) v.team.material = R.matTeamSolid[e.team]; else if (v.team && !e.def.air) v.team.material = R.matTeam[e.team];
    } else if (e.kind === 'bld') {
      const k = e.done ? 1 : .15 + .85 * e.progress; g.scale.set(1, k, 1);
      g.rotation.y = 0;
    } else if (e.kind === 'res') {
      const k = e.res === 'm' ? .45 + .55 * (e.amt / e.max) : 1; g.scale.set(1, k, 1);
      g.position.set(e.x, heightAt(e.x, e.z), e.z); g.rotation.y = e.id * 1.7;
    } else if (e.kind === 'tower') {
      if (v.team) v.team.material.color.setHex(e.owner < 0 ? 0x777777 : TEAMCOL[e.owner]);
      g.position.set(e.x, heightAt(e.x, e.z), e.z);
    }
    if (v.sm) SPR.place(v, e);
  }
  for (const [id, v] of R.vis) if (!G.byId.has(id)) { R.scene.remove(v.g); R.vis.delete(id); }
}

/* ---------- proyectiles y efectos ---------- */
function syncProjectiles(alpha, dt) {
  const list = G.proj; FX.shots.length = 0; // se rellena de nuevo con los disparos en vuelo
  for (let i = list.length; i < FX.beams.length; i++) if (FX.beams[i]) FX.beams[i].visible = false;
  while (R.projM.length < list.length) { const m = new THREE.Mesh(BOX, new THREE.MeshBasicMaterial({ color: 0xffffff })); R.scene.add(m); R.projM.push(m); }
  for (let i = 0; i < R.projM.length; i++) {
    const m = R.projM[i], p = list[i];
    if (!p) { m.visible = false; if (R.projS && R.projS[i]) R.projS[i].visible = false; continue; }
    const q = FX.path(p, alpha), shown = G.teams[0].vis[ci(p.x, p.z)] === 2 || p.own.team === 0 || !!G.o.spectate;
    if (shown) FX.trail(p, q, dt);
    FX.beam(i, p, q, shown && p.type === 'beam' && FX.on);
    const psp = SPR.on ? SPR.ent['proj_' + p.type] : null;
    if (psp) { m.visible = false; SPR.projPlace(i, p, q, psp); if (q.hidden && R.projS[i]) R.projS[i].visible = false; continue; }
    if (R.projS && R.projS[i]) R.projS[i].visible = false;
    m.visible = shown && !q.hidden;
    m.position.set(q.x, q.y, q.z); m.lookAt(q.x2, q.y2, q.z2);
    const T = p.type;
    if (T === 'shell') { m.scale.set(.35, .35, .35); m.material.color.setHex(0xffcc55); }
    else if (T === 'missile') { m.scale.set(.15, .15, .7); m.material.color.setHex(0xffffff); }
    else if (T === 'spine') { m.scale.set(.08, .08, .6); m.material.color.setHex(0xd9ff3d); }
    else if (T === 'flame') { m.scale.set(.25, .25, .5); m.material.color.setHex(0xff6a1a); }
    else if (T === 'beam') { m.scale.set(.1, .1, 1.1); m.material.color.setHex(0x5ce1ff); }
    else { m.scale.set(.07, .07, .5); m.material.color.setHex(0xfff3a0); }
  }
}
function addFx(n, x, z, s) {
  if (!R.ready) return;
  s = s || 1;
  if (G.teams[0].vis[ci(x, z)] !== 2 && !(G.o && G.o.spectate)) return;
  const hit = FX.impact(n, x, z), ex = hit ? hit.x : x, ez = hit ? hit.z : z, ey = hit ? hit.y : heightAt(x, z) + .8;
  if (n !== 'ring') FX.explode(n, ex, ey, ez, s);
  const fsp = SPR.on ? SPR.ent['fx_' + n] : null;
  if (fsp) { SPR.addFx(n, x, z, s, fsp); if (hit) R.fxLive[R.fxLive.length - 1].m.position.set(ex, ey, ez); return; }
  const kind = n === 'ring' ? 'ring' : 'blast';
  let f = (R.fxFree[kind] || []).pop();
  if (!f) {
    const geo = kind === 'ring' ? new THREE.RingGeometry(.85, 1, 28) : new THREE.SphereGeometry(1, 8, 6);
    if (kind === 'ring') geo.rotateX(-Math.PI / 2);
    f = { m: new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide })), kind }; R.scene.add(f.m);
  }
  f.t = 0; f.m.visible = true; f.s = s;
  f.dur = n === 'bigboom' ? .9 : n === 'boom' ? .5 : n === 'hit' ? .18 : .6;
  f.max = n === 'bigboom' ? s * 1.9 : n === 'boom' ? Math.max(.9, s * 1.1) : n === 'hit' ? .35 : s;
  f.m.material.color.setHex(n === 'ring' ? 0x6dffd0 : n === 'hit' ? 0xfff0a0 : 0xff9a2e);
  f.m.position.set(ex, n === 'ring' ? heightAt(x, z) + .15 : ey, ez);
  R.fxLive.push(f);
}
function updateFx(dt) {
  for (let i = R.fxLive.length - 1; i >= 0; i--) {
    const f = R.fxLive[i]; f.t += dt; const k = f.t / f.dur;
    if (k >= 1) { f.m.visible = false; (R.fxFree[f.kind] = R.fxFree[f.kind] || []).push(f); R.fxLive.splice(i, 1); continue; }
    if (f.sp) { SPR.updFx(f, k); continue; }
    f.m.scale.setScalar(f.max * (.2 + .8 * k)); f.m.material.opacity = (1 - k) * .85;
  }
}

/* ---------- niebla ---------- */
function updateFogTexture(force) {
  const v = G.teams[0].vis, cur = R.fogCur, d = R.fogData, spec = G.o.spectate;
  for (let i = 0; i < MAP * MAP; i++) {
    const t = spec ? 1 : v[i] === 2 ? 1 : v[i] === 1 ? .42 : 0;
    cur[i] += (t - cur[i]) * (force ? 1 : .25);
    const b = (cur[i] * 255) | 0; d[i * 4] = b; d[i * 4 + 1] = b; d[i * 4 + 2] = b; d[i * 4 + 3] = 255;
  }
  R.fogTex.needsUpdate = true;
}

/* ---------- cámara ---------- */
function updateCamera() {
  const c = R.cam; c.x = clamp(c.x, 2, MAP - 2); c.z = clamp(c.z, 2, MAP - 2); c.zoom = clamp(c.zoom, 14, 58 + (MAPK - 1) * 14);
  const p = 56 * Math.PI / 180, y = heightAt(c.x, c.z);
  R.camera.position.set(c.x, y + Math.sin(p) * c.zoom, c.z + Math.cos(p) * c.zoom);
  R.camera.lookAt(c.x, y, c.z); R.camera.updateMatrixWorld(true);
  const me = R.camera.matrixWorld.elements; R.cb = { rx: me[0], ry: me[1], rz: me[2], ux: me[4], uy: me[5], uz: me[6] };
}
function groundPoint(px, py) {
  const nx = px / R.w * 2 - 1, ny = -(py / R.h) * 2 + 1;
  R.ray.setFromCamera({ x: nx, y: ny }, R.camera);
  const o = R.ray.ray.origin, d = R.ray.ray.direction;
  let a = 0, b = 0, hit = false;
  for (let t = 0; t < 300; t += 1) { const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t; if (y <= heightAt(x, z)) { b = t; a = Math.max(0, t - 1); hit = true; break; } }
  if (!hit) { const t = -o.y / (d.y || -1e-6); return { x: clamp(o.x + d.x * t, 0, MAP), z: clamp(o.z + d.z * t, 0, MAP) }; }
  for (let i = 0; i < 8; i++) { const m = (a + b) / 2, x = o.x + d.x * m, y = o.y + d.y * m, z = o.z + d.z * m; if (y <= heightAt(x, z)) b = m; else a = m; }
  return { x: clamp(o.x + d.x * b, 0, MAP), z: clamp(o.z + d.z * b, 0, MAP) };
}
function project(x, y, z) {
  R.v3.set(x, y, z).project(R.camera);
  return { x: (R.v3.x * .5 + .5) * R.w, y: (-R.v3.y * .5 + .5) * R.h, z: R.v3.z };
}

/* ---------- fantasma de construcción ---------- */
function setGhost(d, x, z, ok) {
  if (!d) { if (R.ghost) R.ghost.visible = false; return; }
  if (!R.ghost) { R.ghost = new THREE.Mesh(BOX, new THREE.MeshBasicMaterial({ transparent: true, opacity: .45, depthWrite: false })); R.scene.add(R.ghost); R.ghostRing = new THREE.Mesh(new THREE.RingGeometry(.97, 1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff5a4a, transparent: true, opacity: .6 })); R.scene.add(R.ghostRing); }
  R.ghost.visible = true; R.ghost.material.color.setHex(ok ? 0x39ff88 : 0xff4a3a);
  const h = d.role === 'turret' ? 1.6 : 2; R.ghost.scale.set(d.size, h, d.size); R.ghost.position.set(x, heightAt(x, z) + h / 2, z);
  if (d.atk) { R.ghostRing.visible = true; R.ghostRing.scale.setScalar(d.atk.range); R.ghostRing.position.set(x, heightAt(x, z) + .2, z); } else R.ghostRing.visible = false;
}

/* ---------- bucle de dibujo ---------- */
function renderFrame(alpha, time, dt) {
  updateCamera(); syncEntities(alpha, time); syncProjectiles(alpha, dt); updateFx(dt); FX.update(dt);
  FX.alpha = alpha; FX.monitor(dt);
  R.renderer.render(R.scene, R.camera);
}
