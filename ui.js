'use strict';
/* ===== FÓSFORO: interfaz, entrada y bucle ===== */
const $ = id => document.getElementById(id);
const S = { running: false, paused: false, sel: [], sub: null, view: 'root', mode: null, bdef: null, abil: null, groups: {}, gtap: {}, pings: [], lastAlert: null, acc: 0, last: 0, time: 0,
  opts: { snd: true, vol: .6, music: true, scan: 20, edge: true, fx: true, cam: true, speed: 1, bars: 0, gfx: 'spr', filt: 1 }, setup: { f0: 'conclave', f1: 'random', c0: 'human', c1: 'cpu', d0: 1, d1: 1, seed: 1337, money: 400, wild: true, map: null }, lastOpts: null,
  mouse: { x: 0, y: 0, in: false }, drag: null, keys: {}, ptr: new Map(), boxMode: false, touch: false, cardList: [], cardSig: '', infoT: 0, miniT: 0, topT: 0, ret: 'menu', idleI: 0, surr: 0, dbl: { t: 0, id: -1 }, endShown: false, fogT: 0 };
try { const o = JSON.parse(localStorage.getItem('fosforo_opts_v1') || 'null'); if (o) Object.assign(S.opts, o); } catch (e) {}
function saveOpts() { try { localStorage.setItem('fosforo_opts_v1', JSON.stringify(S.opts)); } catch (e) {} }
const FNAME = id => id === 'wild' ? 'FAUNA' : FAC[id].name;

/* ---------- Audio ---------- */
const Snd = {
  ctx: null, master: null, last: {}, nb: null,
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    try {
      const C = window.AudioContext || window.webkitAudioContext; this.ctx = new C();
      this.master = this.ctx.createGain(); this.master.gain.value = S.opts.vol; this.master.connect(this.ctx.destination);
      const n = this.ctx.sampleRate * 1, b = this.ctx.createBuffer(1, n, this.ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; this.nb = b;
      this.startMusic();
    } catch (e) { this.ctx = null; }
  },
  vol() { if (this.master) this.master.gain.value = S.opts.snd ? S.opts.vol : 0; if (this.mg) this.mg.gain.value = S.opts.music ? .45 : 0; },
  tone(f, d, type, v, f2, t0, dest) {
    const c = this.ctx; if (!c || !S.opts.snd) return; const t = c.currentTime + (t0 || 0), o = c.createOscillator(), g = c.createGain();
    o.type = type || 'square'; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d);
    g.gain.setValueAtTime(v == null ? .15 : v, t); g.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(g); g.connect(dest || this.master); o.start(t); o.stop(t + d + .03);
  },
  noise(d, v, fc) {
    const c = this.ctx; if (!c || !S.opts.snd) return; const t = c.currentTime, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.nb; f.type = 'bandpass'; f.frequency.value = fc || 1500; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + d); s.connect(f); f.connect(g); g.connect(this.master); s.start(t, Math.random() * .5, d + .02);
  },
  play(n, g) {
    if (!this.ctx) return; g = g == null ? 1 : g; const now = performance.now(); if (this.last[n] && now - this.last[n] < 55) return; this.last[n] = now;
    switch (n) {
      case 'shot': this.noise(.06, .1 * g, 3000); this.tone(900, .05, 'square', .04 * g, 300); break;
      case 'cannon': this.noise(.22, .26 * g, 450); this.tone(120, .22, 'sawtooth', .16 * g, 40); break;
      case 'melee': this.noise(.05, .12 * g, 1200); break;
      case 'boom': this.noise(.35, .28 * g, 650); this.tone(90, .3, 'sawtooth', .16 * g, 30); break;
      case 'bigboom': this.noise(.8, .4 * g, 320); this.tone(60, .7, 'sawtooth', .26 * g, 25); break;
      case 'ready': this.tone(660, .08, 'square', .1); this.tone(880, .1, 'square', .1, null, .09); break;
      case 'built': this.tone(440, .1, 'square', .09); this.tone(554, .1, 'square', .09, null, .1); this.tone(659, .2, 'square', .09, null, .2); break;
      case 'place': this.tone(300, .1, 'square', .1, 520); break;
      case 'buff': this.tone(400, .25, 'sine', .14 * g, 1200); break;
      case 'ui': this.tone(1200, .03, 'square', .05); break;
      case 'err': this.tone(190, .14, 'square', .09, 120); break;
      case 'alert': this.tone(520, .12, 'sawtooth', .13); this.tone(520, .12, 'sawtooth', .13, null, .18); break;
      case 'win': [523, 659, 784, 1046].forEach((f, i) => this.tone(f, .25, 'square', .12, null, i * .14)); break;
      case 'lose': [440, 370, 311, 220].forEach((f, i) => this.tone(f, .35, 'sawtooth', .12, null, i * .2)); break;
    }
  },
  startMusic() {
    const c = this.ctx; this.mg = c.createGain(); this.mg.gain.value = S.opts.music ? .45 : 0; this.mg.connect(this.master);
    [55, 82.4, 110.4].forEach((f, i) => { const o = c.createOscillator(), g = c.createGain(); o.type = i ? 'sine' : 'triangle'; o.frequency.value = f; g.gain.value = .05; o.connect(g); g.connect(this.mg); o.start(); });
    const sc = [220, 261.6, 293.7, 349.2, 392, 440, 523.3];
    setInterval(() => { if (!S.opts.music || !S.opts.snd || !this.ctx) return; const f = sc[(Math.random() * sc.length) | 0] * (Math.random() < .3 ? .5 : 1); this.tone(f, 2.2, 'sine', .09, null, 0, this.mg); }, 2100);
  }
};
function sfx(n, x, z) {
  let g = 1;
  if (x != null && R.ready) { const d = Math.hypot(x - R.cam.x, z - R.cam.z); if (d > 46) return; g = clamp(1 - d / 46, .15, 1); }
  Snd.play(n, g);
}

/* ---------- Pantallas ---------- */
const SCREENS = ['boot', 'menu', 'setup', 'ops', 'opts', 'help', 'pause', 'end'];
let curScreen = null;
function show(id) { SCREENS.forEach(s => $(s).classList.toggle('on', s === id)); curScreen = id; if (id) { const b = $(id).querySelector('button'); if (b && id !== 'boot') setTimeout(() => b.focus({ preventScroll: true }), 0); } }
function go(id) { if (id === 'opts' || id === 'help') S.ret = curScreen; sfx('ui'); if (id === 'opts') buildOpts(); if (id === 'ops') buildOps(); if (id === 'setup') buildSetup(); show(id); }
function bootSeq() {
  show('boot'); const lines = ['FÓSFORO OS v3.14 — TERMINAL TÁCTICA DE SECTOR', 'COMPROBANDO MEMORIA ................. 640K OK', 'CARGANDO MÓDULOS DE TERRENO ......... OK', 'INICIALIZANDO ENLACE DE SATÉLITE .... OK', 'CALIBRANDO FÓSFORO P1 (VERDE) ....... OK', 'SINCRONIZANDO FACCIONES: CÓNCLAVE · ENJAMBRE · ETERIOS', 'ENLACE ESTABLECIDO.'];
  const el = $('bootlog'); let i = 0, done = false; el.textContent = '';
  const iv = setInterval(() => { if (i >= lines.length) { clearInterval(iv); done = true; return; } el.textContent += lines[i++] + '\n'; }, 260);
  const skip = () => { clearInterval(iv); window.removeEventListener('keydown', skip); $('boot').removeEventListener('pointerdown', skip); Snd.init(); try { if (localStorage.getItem('fosforo_goto') === 'setup') { localStorage.removeItem('fosforo_goto'); go('setup'); return; } } catch (e) {} show('menu'); };
  window.addEventListener('keydown', skip, { once: true }); $('boot').addEventListener('pointerdown', skip, { once: true });
  setTimeout(() => { if (curScreen === 'boot' && done) skip(); }, 3200);
}
function buildSetup() {
  const fc = $('facCards'); fc.innerHTML = '';
  for (const id in FAC) {
    const F = FAC[id], d = document.createElement('div'); d.className = 'card' + ((S.setup.f0 === id || S.setup.f1 === id) ? ' on' : ''); d.tabIndex = 0;
    d.innerHTML = `<div class="nm glow" style="color:${F.col}">${F.name}</div><div class="tg">${F.sub}</div><div class="ds">${F.desc}</div><div class="us">${ROLES_U.map(r => DEFS[F.units[r]].name).join(' · ')}</div>`;
    d.onclick = () => { S.setup.f0 = id; Snd.init(); sfx('ui'); buildSetup(); }; d.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); d.onclick(); } };
    fc.appendChild(d);
  }
  const grp = (el, items, key, fmt) => { el.innerHTML = ''; items.forEach(v => { const b = document.createElement('button'); b.className = 'btn sm' + (S.setup[key] === v ? ' on' : ''); b.textContent = fmt(v); b.onclick = () => { S.setup[key] = v; sfx('ui'); buildSetup(); }; el.appendChild(b); }); };
  for (let i = 0; i < 2; i++) {
    const el = $('side' + i), cpu = S.setup['c' + i] === 'cpu';
    el.innerHTML = `<div class="lbl" style="color:${TEAMCSS[i]}">BANDO ${i + 1} · ${i ? 'ÁMBAR' : 'VERDE'}</div><div class="mono-s">CONTROL</div><div class="row" id="c${i}"></div><div class="mono-s">FACCIÓN</div><div class="row" id="f${i}"></div>${cpu ? `<div class="mono-s">DIFICULTAD IA</div><div class="row" id="d${i}"></div>` : ''}`;
    const g2 = (host, items, key, fmt, on) => { host.innerHTML = ''; items.forEach(v => { const b = document.createElement('button'); b.className = 'btn sm' + (S.setup[key] === v ? ' on' : ''); b.textContent = fmt(v); b.onclick = () => { S.setup[key] = v; if (on) on(v); sfx('ui'); buildSetup(); }; host.appendChild(b); }); };
    g2($('c' + i), ['human', 'cpu'], 'c' + i, v => v === 'human' ? 'HUMANO' : 'ORDENADOR', v => { if (v === 'human') S.setup['c' + (1 - i)] = 'cpu'; });
    g2($('f' + i), ['random', 'conclave', 'swarm', 'ether'], 'f' + i, v => v === 'random' ? 'ALEATORIA' : FNAME(v));
    if (cpu) g2($('d' + i), RL_NET ? [0, 1, 2, 3, 4] : [0, 1, 2, 3], 'd' + i, v => ['FÁCIL', 'NORMAL', 'DIFÍCIL', 'PESADILLA', 'NEURONAL'][v]);
  }
  const spec = S.setup.c0 === 'cpu' && S.setup.c1 === 'cpu';
  $('specNote').textContent = spec ? 'MODO ESPECTADOR: dos ordenadores combaten y tú observas con visión total del mapa. Usa la cámara libre y la velocidad (hasta 4×).' : S.setup.c1 === 'human' ? 'Controlas el BANDO 2; el BANDO 1 lo dirige el ordenador. Las bases aparecen en extremos opuestos y aleatorios del mapa.' : 'Controlas el BANDO 1; el BANDO 2 lo dirige el ordenador.';
  $('goStart').textContent = spec ? 'INICIAR OBSERVACIÓN' : 'INICIAR PARTIDA';
  grp($('moneyBtns'), [400, 800, 1500], 'money', v => v);
  grp($('wildBtns'), [true, false], 'wild', v => v ? 'SÍ' : 'NO');
  const ms = $('mapSel'); ms.innerHTML = '';
  { const mk = (txt, on, fn, title) => { const b = document.createElement('button'); b.className = 'btn sm' + (on ? ' on' : ''); b.textContent = txt; if (title) b.title = title; b.onclick = fn; ms.appendChild(b); };
    mk('GENERADO', !S.setup.map, () => customPick(null), 'Mapa procedural simétrico a partir de la semilla');
    for (const m of customList().slice(0, 12)) mk(m.name.toUpperCase() + ' · ' + m.size, S.setup.map === m.name, () => customPick(m.name), 'Mapa personalizado del editor');
    const imp = document.createElement('input'); imp.type = 'file'; imp.accept = '.json,application/json'; imp.style.display = 'none'; imp.onchange = () => { if (imp.files[0]) customImport(imp.files[0]); };
    ms.appendChild(imp); mk('IMPORTAR .JSON', false, () => imp.click()); }
  $('seed').disabled = !!S.setup.map; $('seedRnd').disabled = !!S.setup.map;
  const mb = $('mapBtns'); mb.innerHTML = '';
  [128, 256, 384, 512, 640].forEach(v => { const b = document.createElement('button'); b.className = 'btn sm' + (v === MAP && !S.setup.map ? ' on' : ''); b.textContent = v + ' ×' + (v / 128); b.title = v === 640 ? 'Máximo (×5 de lado, ×25 de superficie). Requiere un equipo potente.' : ''; b.onclick = () => { if (v === MAP && !S.setup.map) return; try { localStorage.setItem('fosforo_map', String(v)); localStorage.setItem('fosforo_goto', 'setup'); localStorage.removeItem('fosforo_custom_sel'); } catch (e) {} location.reload(); }; mb.appendChild(b); });
  $('seed').value = S.setup.seed;
}
const OPERATIONS = [
  { n: 'OP.01 CABEZA DE PUENTE', t: 'Establece tu base y destruye el puesto enemigo. Recursos extra y oposición básica.', pf: 'conclave', ef: 'swarm', diff: 0, money: 700, seed: 101 },
  { n: 'OP.02 TIERRA QUEMADA', t: 'El Enjambre contra los Eterios. El enemigo expande pronto: corta su economía.', pf: 'swarm', ef: 'ether', diff: 1, money: 400, seed: 202 },
  { n: 'OP.03 ASEDIO FINAL', t: 'Los Eterios se enfrentan a un Cónclave bien armado. Los tanques en modo asedio castigan.', pf: 'ether', ef: 'conclave', diff: 2, money: 400, seed: 303 },
  { n: 'OP.04 SINGULARIDAD', t: 'Dificultad máxima. La IA obtiene bonificación de recursos. Sin cuartel.', pf: 'conclave', ef: 'ether', diff: 3, money: 400, seed: 404 }
];
function buildOps() {
  const el = $('opList'); el.innerHTML = '';
  OPERATIONS.forEach(o => { const d = document.createElement('div'); d.className = 'op'; d.innerHTML = `<div><h3>${o.n}</h3></div><button class="btn sm">INICIAR</button><p class="mono-s">${o.t}<br>${FNAME(o.pf)} vs ${FNAME(o.ef)} · IA ${['FÁCIL', 'NORMAL', 'DIFÍCIL', 'PESADILLA'][o.diff]}</p>`; d.querySelector('button').onclick = () => { Snd.init(); startGame(o); }; el.appendChild(d); });
}
function buildOpts() {
  const el = $('optList'); el.innerHTML = '';
  const add = (lab, node) => { const d = document.createElement('div'); d.className = 'tog'; const l = document.createElement('span'); l.textContent = lab; d.appendChild(l); d.appendChild(node); el.appendChild(d); };
  const tg = (k, onch) => { const b = document.createElement('button'); b.className = 'btn sm'; const f = () => { b.textContent = S.opts[k] ? 'SÍ' : 'NO'; b.classList.toggle('on', !!S.opts[k]); }; f(); b.onclick = () => { S.opts[k] = !S.opts[k]; f(); saveOpts(); Snd.init(); Snd.vol(); onch && onch(); sfx('ui'); }; return b; };
  const rg = (k, min, max, step, onch) => { const i = document.createElement('input'); i.type = 'range'; i.min = min; i.max = max; i.step = step; i.value = S.opts[k]; i.oninput = () => { S.opts[k] = +i.value; saveOpts(); Snd.vol(); onch && onch(); }; return i; };
  add('SONIDO', tg('snd')); add('MÚSICA AMBIENTAL', tg('music')); add('VOLUMEN', rg('vol', 0, 1, .05));
  add('LÍNEAS DE BARRIDO CRT', rg('scan', 0, 100, 5, applyScan)); add('DESPLAZAMIENTO POR BORDE', tg('edge'));
  add('EFECTOS DE COMBATE', tg('fx', () => { FX.on = S.opts.fx; })); add('CÁMARA DE SELECCIÓN', tg('cam'));
  const sp = document.createElement('button'); sp.className = 'btn sm'; const fs = () => sp.textContent = S.opts.speed + '×'; fs(); sp.onclick = () => { cycleSpeed(); fs(); }; add('VELOCIDAD DE JUEGO', sp);
  const gx = document.createElement('button'), fl = document.createElement('button'), st = document.createElement('div'), ld = document.createElement('div');
  gx.className = fl.className = 'btn sm'; st.className = 'mono-s'; ld.className = 'row';
  const fg = () => { gx.textContent = SPR.on ? 'SPRITES (.sprdb)' : 'MODELOS 3D'; gx.classList.toggle('on', SPR.on); gx.style.opacity = SPR.ok ? 1 : .45; fl.textContent = S.opts.filt ? 'SUAVE' : 'PÍXEL'; st.textContent = sprStatus(); };
  gx.onclick = () => { if (!SPR.ok) return; S.opts.gfx = S.opts.gfx === 'spr' ? '3d' : 'spr'; saveOpts(); applyGfx(); fg(); sfx('ui'); };
  fl.onclick = () => { S.opts.filt = S.opts.filt ? 0 : 1; saveOpts(); applyGfx(); fg(); sfx('ui'); };
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.sprdb,.json,application/json'; inp.style.display = 'none';
  const lb = document.createElement('button'); lb.className = 'btn sm'; lb.textContent = 'CARGAR .sprdb…'; lb.onclick = () => inp.click();
  const rb = document.createElement('button'); rb.className = 'btn sm'; rb.textContent = 'RESTAURAR BASE'; rb.onclick = async () => { st.textContent = 'Cargando…'; await SPR.loadURL('sprites.sprdb'); S.opts.gfx = 'spr'; applyGfx(); fg(); };
  inp.onchange = async () => {
    const f = inp.files && inp.files[0]; if (!f) return; st.textContent = 'Leyendo ' + f.name + '…';
    try { if (f.size > 60e6) throw new Error('archivo demasiado grande'); const db = JSON.parse(await f.text()); await SPR.load(db, f.name); SPR.err = ''; S.opts.gfx = 'spr'; if (R.ready) rebuildVis(); applyGfx(); sfx('ready'); }
    catch (e) { st.textContent = 'No se pudo cargar: ' + (e.message || e); sfx('err'); return; }
    fg();
  };
  ld.append(lb, rb, inp); fg();
  add('GRÁFICOS DE UNIDADES Y EDIFICIOS', gx); add('FILTRO DE SPRITES', fl);
  const box = document.createElement('div'); box.style.cssText = 'display:flex;flex-direction:column;gap:6px;border-bottom:1px dashed var(--ph3);padding:6px 0 10px'; box.append(st, ld); el.appendChild(box);
  const bars = document.createElement('button'); bars.className = 'btn sm'; const fb = () => bars.textContent = S.opts.bars ? 'SIEMPRE' : 'DAÑADAS/SELECCIÓN'; fb(); bars.onclick = () => { S.opts.bars = S.opts.bars ? 0 : 1; saveOpts(); fb(); }; add('BARRAS DE VIDA', bars);
}
function applyGfx() {
  const want = S.opts.gfx === 'spr' && SPR.ok;
  if (SPR.on !== want) { SPR.on = want; if (R.ready) rebuildVis(); }
  SPR.setFilter(!!S.opts.filt);
}
function sprStatus() {
  if (!SPR.ok) return SPR.err ? 'Sin base de sprites: ' + SPR.err : 'Cargando base de sprites…';
  const i = SPR.info; return SPR.name + ' · ' + i.bound + ' elementos asignados · ' + i.frames + ' fotogramas' + (i.bad ? ' · ' + i.bad + ' ilegibles' : '') + (i.missing.length ? ' · ' + i.missing.length + ' sin sprite (usan modelo 3D)' : '');
}
function applyScan() { document.documentElement.style.setProperty('--scan', (S.opts.scan / 100).toFixed(2)); }
function cycleSpeed() { const a = [.75, 1, 1.5, 2, 3, 4], i = a.indexOf(S.opts.speed); S.opts.speed = a[(i + 1) % a.length]; saveOpts(); $('bSpeed').textContent = S.opts.speed + '×'; }
function buildHelp() {
  $('helpTxt').innerHTML = `
<h3>OBJETIVO</h3>Destruye todas las estructuras enemigas. Recolecta <b style="color:var(--cy)">cristales ◆</b> y <b style="color:var(--vi)">plasma ▲</b>, construye suministros ■ para ampliar tu límite de población, y levanta tu ejército.<br><br>
<h3>RATÓN</h3><span class="kbd">CLIC IZQ</span> seleccionar / arrastrar caja · <span class="kbd">DOBLE CLIC</span> misma unidad en pantalla · <span class="kbd">SHIFT</span> añadir / encolar · <span class="kbd">CLIC DER</span> mover, atacar, recolectar, reparar, punto de reunión · <span class="kbd">RUEDA</span> zoom · <span class="kbd">BOTÓN CENTRAL</span> arrastrar cámara · minimapa: clic izq cámara, clic der orden.<br><br>
<h3>TECLADO</h3><span class="kbd">FLECHAS</span> cámara · <span class="kbd">M</span> mover · <span class="kbd">A</span> atacar-mover · <span class="kbd">S</span> parar · <span class="kbd">H</span> mantener · <span class="kbd">P</span> patrulla · <span class="kbd">B</span> construir (obreros) · <span class="kbd">R</span> reparar · <span class="kbd">T</span>/<span class="kbd">E</span> habilidades · <span class="kbd">Y</span> punto de reunión · cuadrícula <span class="kbd">Q W E R / A S D F / Z X C V</span> para producir y construir · <span class="kbd">CTRL+1..9</span> grupo · <span class="kbd">1..9</span> recuperar (doble = centrar) · <span class="kbd">F1</span> obrero ocioso · <span class="kbd">F2</span> ejército · <span class="kbd">TAB</span> cambiar subgrupo · <span class="kbd">ESPACIO</span> última alerta · <span class="kbd">ESC</span> cancelar / pausa.<br><br>
<h3>TÁCTIL</h3>Un dedo arrastra la cámara · toca una unidad para seleccionarla · toca el terreno o enemigos para dar órdenes · dos dedos: zoom · <b>▣ CAJA</b> activa la selección por recuadro · <b>⌖ ATAQUE</b> activa atacar-mover.<br><br>
<h3>SPRITES</h3>El juego puede dibujar unidades, edificios, recursos, proyectiles y efectos con una base <b style="color:var(--amb)">.sprdb</b> (formato SPRDB_V1 de SpriteDB Studio). En OPCIONES alterna entre modelos 3D y sprites, o carga tu propio archivo. Cada tabla se asigna a un elemento por su <span class="kbd">notes.entity</span>, por el bloque <span class="kbd">bindings</span> o por tener como nombre el id del elemento.<br><br>\n<h3>MECÁNICAS</h3>• <b style="color:var(--amb)">Niebla de guerra</b>: solo ves lo que tus unidades alcanzan; las estructuras descubiertas quedan recordadas.<br>• <b style="color:var(--amb)">Torres de vigía</b> neutrales: mantén una unidad cerca para capturarlas y obtener visión.<br>• <b style="color:var(--amb)">Terreno</b>: lagos y riscos bloquean el paso; las dunas de ceniza reducen la velocidad; los voladores ignoran todo.<br>• <b style="color:var(--amb)">Daño</b>: bonificadores por etiqueta (blindado, ligero…), armadura, mejoras de armas y blindaje, daño en área, aire/tierra.<br>• <b style="color:var(--amb)">Facciones</b>: Cónclave construye in situ y repara; el Enjambre usa larvas y transforma obreros; los Eterios necesitan campos de Pilón y regeneran escudos.`;
}

/* ---------- Partida ---------- */
function resolveOpts(o) {
  const pool = ['conclave', 'swarm', 'ether'], pick = f => f === 'random' || !f ? pool[(Math.random() * 3) | 0] : f;
  const f0 = pick(o.f0 || o.pf), f1 = pick(o.f1 || o.ef), c0 = o.c0 || 'human', c1 = o.c1 || 'cpu', d0 = o.d0 != null ? o.d0 : (o.diff != null ? o.diff : 1), d1 = o.d1 != null ? o.d1 : (o.diff != null ? o.diff : 1);
  if (c0 === 'cpu' && c1 === 'cpu') return { spectate: true, pf: f0, ef: f1, diff0: d0, diff: d1 };
  if (c0 === 'human') return { pf: f0, ef: f1, diff: d1 };
  return { pf: f1, ef: f0, diff: d0 };
}
/* ---------- mapas personalizados (los crea editor.html y se guardan en localStorage: fosforo_maps_idx + fosforo_map:<nombre>) ---------- */
const customList = () => { try { return JSON.parse(localStorage.getItem('fosforo_maps_idx') || '[]').sort((a, b) => b.t - a.t); } catch (e) { return []; } };
const customGet = n => { try { return JSON.parse(localStorage.getItem('fosforo_map:' + n)); } catch (e) { return null; } };
function customPick(name) {
  if (!name) { S.setup.map = null; try { localStorage.removeItem('fosforo_custom_sel'); } catch (e) {} buildSetup(); return; }
  const cm = customGet(name), err = cm ? customCheck(cm) : 'No se encuentra el mapa';
  if (err) { S.setup.map = null; $('specNote').textContent = 'MAPA NO VÁLIDO: ' + err; return; }
  try { localStorage.setItem('fosforo_custom_sel', name); if (cm.size !== MAP) { localStorage.setItem('fosforo_map', String(cm.size)); localStorage.setItem('fosforo_goto', 'setup'); location.reload(); return; } } catch (e) {}
  S.setup.map = name; sfx('ui'); buildSetup();
}
function customImport(file) {
  const r = new FileReader(); r.onload = () => { try {
    const cm = JSON.parse(r.result), err = customCheck(cm); if (err) throw new Error(err);
    const name = String(cm.name || file.name.replace(/\.json$/i, '')).replace(/[^\p{L}\p{N} ._-]/gu, '').slice(0, 40) || 'Mapa importado'; cm.name = name;
    localStorage.setItem('fosforo_map:' + name, JSON.stringify(cm)); const idx = customList().filter(m => m.name !== name); idx.push({ name, size: cm.size, t: Date.now() }); localStorage.setItem('fosforo_maps_idx', JSON.stringify(idx)); customPick(name);
  } catch (e) { $('specNote').textContent = 'NO SE PUDO IMPORTAR: ' + e.message; } }; r.readAsText(file);
}
function startGame(o) {
  S.lastOpts = o; hideAllScreens(); $('loading').style.display = 'flex';
  setTimeout(async () => {
    try { await SPR.loading; } catch (e) {}
    applyGfx();
    const r = resolveOpts(o);
    let custom = null;
    if (o.map) { custom = customGet(o.map); const err = custom ? (customCheck(custom) || (custom.size !== MAP ? 'tamaño distinto al del juego' : null)) : 'mapa no encontrado'; if (err) { $('loading').style.display = 'none'; go('setup'); $('specNote').textContent = 'MAPA NO VÁLIDO: ' + err; S.setup.map = null; return; } }
    newGame({ seed: o.seed | 0, pf: r.pf, ef: r.ef, diff: r.diff, diff0: r.diff0, aiBoth: !!r.spectate, spectate: !!r.spectate, startM: o.money, wild: o.wild !== false, custom });
    buildTerrain(); updateFogTexture(true);
    const h = G.ents.find(e => e.team === 0 && e.kind === 'bld');
    const sp = !!G.o.spectate; R.cam.x = sp ? MAP / 2 : h.x; R.cam.z = sp ? MAP / 2 + 2 : h.z + 4; R.cam.zoom = sp ? 58 + (MAPK - 1) * 14 : 30;
    Object.assign(S, { sel: [], sub: null, view: 'root', mode: null, groups: {}, pings: [], lastAlert: null, acc: 0, paused: false, endShown: false, cardSig: '', surr: 0 });
    S.running = true; S.boxMode = false; $('hudwrap').classList.add('on'); $('loading').style.display = 'none'; resizeAll();
    $('bIdle').innerHTML = sp ? '⌂1 ⚔<b id="nIdle">0</b>' : '⚒ <b id="nIdle">0</b>'; $('bArmy').innerHTML = sp ? '⌂2 ⚔<b id="nArmy">0</b>' : '⚔ <b id="nArmy">0</b>';
    $('bIdle').title = sp ? 'Ir a la base del bando 1 (F1)' : 'Obrero ocioso (F1)'; $('bArmy').title = sp ? 'Ir a la base del bando 2 (F2)' : 'Todo el ejército (F2)';
    $('tBox').style.display = $('tAtk').style.display = sp ? 'none' : ''; $('pSurr').style.display = sp ? 'none' : '';
    if (sp) { setSel([]); addMsg('MODO ESPECTADOR · F1/F2 saltan a cada base · el botón de velocidad llega a 4×', 'ok'); } else { setSel([h]); addMsg('Enlace establecido. Recolecta cristales y expande tu base.', 'ok'); }
    $('bSpeed').textContent = S.opts.speed + '×'; sfx('ready');
  }, 40);
}
function hideAllScreens() { SCREENS.forEach(s => $(s).classList.remove('on')); curScreen = null; }
function quitToMenu() { S.running = false; $('hudwrap').classList.remove('on'); setGhost(null); show('menu'); }
function togglePause(on) {
  if (!S.running || (G && G.over)) return; S.paused = on == null ? !S.paused : on;
  if (S.paused) { S.surr = 0; $('pSurr').textContent = 'RENDIRSE'; show('pause'); } else hideAllScreens();
}
function endGame(w) {
  if (S.endShown) return; S.endShown = true; const win = w === 0;
  sfx(win || G.o.spectate ? 'win' : 'lose');
  setTimeout(() => {
    if (G.o.spectate) { $('endTitle').textContent = 'BANDO ' + (w + 1) + ' VENCE'; $('endTitle').style.color = TEAMCSS[w]; $('endSub').textContent = FNAME(G.teams[w].faction) + ' DESTRUYE A ' + FNAME(G.teams[1 - w].faction); }
    else { $('endTitle').textContent = win ? 'VICTORIA' : 'DERROTA'; $('endTitle').style.color = win ? 'var(--ph)' : 'var(--red)'; $('endSub').textContent = win ? 'ESTRUCTURAS ENEMIGAS NEUTRALIZADAS' : 'TU BASE HA CAÍDO'; }
    const a = G.teams[0].st, b = G.teams[1].st, m = Math.floor(G.t / 60), s = Math.floor(G.t % 60);
    $('endTable').innerHTML = `<tr><th>DURACIÓN ${m}:${String(s).padStart(2, '0')}</th><th>${FNAME(G.teams[0].faction)}</th><th>${FNAME(G.teams[1].faction)}</th></tr>` +
      [['Unidades producidas', 'made'], ['Unidades y estructuras perdidas', 'lost'], ['Enemigos destruidos', 'kills'], ['Estructuras construidas', 'built'], ['Recursos recolectados', 'gathered']].map(r => `<tr><td>${r[0]}</td><td>${Math.floor(a[r[1]])}</td><td>${Math.floor(b[r[1]])}</td></tr>`).join('');
    $('hudwrap').classList.remove('on'); show('end');
  }, 1600);
}

/* ---------- Mensajes ---------- */
function addMsg(t, kind) {
  const el = document.createElement('div'); el.className = 'msg ' + (kind || ''); el.textContent = t; const box = $('msgs'); box.appendChild(el);
  while (box.children.length > 5) box.removeChild(box.firstChild);
  setTimeout(() => el.remove(), 6500);
}
function say(t, kind) { addMsg(t, kind || 'warn'); if (kind !== 'ok') sfx('err'); }

/* ---------- Selección ---------- */
const prioRole = e => e.kind === 'bld' ? 20 : (e.def.worker ? 10 : ROLES_U.indexOf(e.def.role));
function setSel(list, keepView) {
  list = list.filter(e => e && !e.dead);
  if (list.some(e => e.team === 0 && e.kind === 'unit')) list = list.filter(e => e.team === 0 && e.kind === 'unit');
  S.sel = list.slice(0, 80); S.sub = null; if (!keepView) S.view = 'root'; S.mode = null; S.bdef = null; setGhost(null); pickSub(); S.cardSig = ''; S.infoT = 0;
}
function pickSub() {
  const own = S.sel.filter(e => e.team === 0); if (!own.length) { S.sub = S.sel.length ? S.sel[0].def.id : null; return; }
  if (S.sub && own.some(e => e.def.id === S.sub)) return;
  own.sort((a, b) => prioRole(a) - prioRole(b)); S.sub = own[0].def.id;
}
const selUnits = () => S.sel.filter(e => !e.dead && e.team === 0 && e.kind === 'unit');
const selBlds = () => S.sel.filter(e => !e.dead && e.team === 0 && e.kind === 'bld');
const isOwnSel = () => S.sel.length > 0 && S.sel.every(e => e.team === 0);
function cleanSel() { if (S.sel.some(e => e.dead)) { S.sel = S.sel.filter(e => !e.dead); pickSub(); S.cardSig = ''; } }

function pickAt(sx, sy) {
  let best = null, bs = 1e9; const cp = R.camera.position;
  for (const e of G.ents) {
    if (e.dead || e.hidden || !entShown(e)) continue; if (e.kind !== 'unit' && e.kind !== 'bld' && e.kind !== 'res' && e.kind !== 'tower') continue;
    const hy = (e.kind === 'bld' ? 1.2 : e.def.air ? 3 : .6) + (e.res ? .4 : 0) + (e.kind === 'tower' ? 1.4 : 0), gy = heightAt(e.x, e.z) + hy, p = project(e.x, gy, e.z);
    if (p.z > 1 || p.z < -1) continue;
    const dist = Math.hypot(cp.x - e.x, cp.y - gy, cp.z - e.z), ppw = (R.h / 2) / (Math.tan(20 * Math.PI / 180) * dist);
    let rad = e.kind === 'bld' ? e.size * .62 * ppw : e.kind === 'res' ? (e.size * .6 + .5) * ppw : e.kind === 'tower' ? 1.1 * ppw : Math.max(.7, (e.r || .4) * 1.7) * ppw; rad = Math.max(rad, S.touch ? 22 : 13);
    const d = Math.hypot(p.x - sx, p.y - sy); if (d > rad) continue;
    const sc = d / rad + (e.kind === 'unit' ? 0 : .3); if (sc < bs) { bs = sc; best = e; }
  }
  return best;
}
function boxSelect(x0, y0, x1, y1, add) { if (G.o.spectate) return;
  const xa = Math.min(x0, x1), xb = Math.max(x0, x1), ya = Math.min(y0, y1), yb = Math.max(y0, y1), us = [], bs = [];
  for (const e of G.ents) {
    if (e.dead || e.hidden || e.team !== 0 || (e.kind !== 'unit' && e.kind !== 'bld')) continue;
    const p = project(e.x, heightAt(e.x, e.z) + (e.def.air ? 3 : .6), e.z); if (p.z > 1) continue;
    if (p.x >= xa && p.x <= xb && p.y >= ya && p.y <= yb) (e.kind === 'unit' ? us : bs).push(e);
  }
  let list = us.length ? us : bs.slice(0, 1);
  if (add) list = S.sel.filter(e => e.team === 0 && e.kind === 'unit').concat(list.filter(e => !S.sel.includes(e)));
  if (list.length) setSel(list);
}
function selectSameType(e, all) {
  const list = G.ents.filter(u => !u.dead && !u.hidden && u.team === 0 && u.kind === e.kind && u.def.id === e.def.id && (all || onScreen(u)));
  setSel(list);
}
function onScreen(e) { const p = project(e.x, heightAt(e.x, e.z), e.z); return p.z < 1 && p.x >= 0 && p.x <= R.w && p.y >= 0 && p.y <= R.h; }

/* ---------- Órdenes de usuario ---------- */
function ping(x, z, col) { S.pings.push({ x, z, t: 0, col }); }
function cancelMode() { S.mode = null; S.bdef = null; S.abil = null; setGhost(null); S.cardSig = ''; }
function issueRight(sx, sy, shift) { if (G.o.spectate) return;
  if (S.mode) { cancelMode(); return; }
  const g = groundPoint(sx, sy), ent = pickAt(sx, sy), units = selUnits(), blds = selBlds();
  if (units.length) { cmdRight(units, g.x, g.z, ent, shift); const en = ent && ent.team >= 1; ping(ent ? ent.x : g.x, ent ? ent.z : g.z, en ? '#ff4d3d' : '#39ff88'); sfx('ui'); }
  else if (blds.length) { cmdRight(blds, g.x, g.z, ent, false); ping(ent ? ent.x : g.x, ent ? ent.z : g.z, '#ffb000'); sfx('ui'); }
}
function issueLeftMode(sx, sy, shift) {
  const g = groundPoint(sx, sy), ent = pickAt(sx, sy), m = S.mode;
  if (m === 'build') { placeBuild(g.x, g.z, shift); return; }
  const units = selUnits();
  if (m === 'attack') { const en = ent && ent.team >= 1 ? ent : null; if (en) cmdRight(units, en.x, en.z, en, shift); else cmdAttackMove(units, g.x, g.z, shift); ping(g.x, g.z, '#ff4d3d'); if (!shift) cancelMode(); }
  else if (m === 'patrol') { cmdPatrol(units, g.x, g.z); ping(g.x, g.z, '#39ff88'); cancelMode(); }
  else if (m === 'move') { cmdRight(units, g.x, g.z, null, shift); ping(g.x, g.z, '#39ff88'); if (!shift) cancelMode(); }
  else if (m === 'rally') { cmdRight(selBlds(), g.x, g.z, ent && ent.kind === 'res' ? ent : null, false); ping(g.x, g.z, '#ffb000'); cancelMode(); }
  else if (m === 'repair') { if (ent && ent.team === 0) cmdRight(units, ent.x, ent.z, ent, shift); else say('Selecciona un objetivo propio dañado'); if (!shift) cancelMode(); }
  else if (m === 'babil') { const A2 = ABIL[S.abil]; if (A2.kind === 'btarget' && !(ent && ent.team === 0 && ent.kind === 'bld')) { say('Elige un edificio propio'); return; } cmdBldAbility(selBlds(), S.abil, g, ent); cancelMode(); }
  else if (m === 'abil') {
    const ab = S.abil, us = units.filter(u => u.def.abil.includes(ab));
    if (ABIL[ab].kind === 'target') { const ok = ent && ent.kind !== 'res' && ent.kind !== 'tower' && (ABIL[ab].ally ? ent.team === 0 : true); if (ok) { cmdAbility(ABIL[ab].ally ? us.slice(0, 1) : us, ab, g, ent); cancelMode(); } else say(ABIL[ab].ally ? 'Elige un aliado' : 'Elige un objetivo'); }
    else { cmdAbility(us, ab, g, ent); cancelMode(); }
  }
}
function placeBuild(x, z, shift) {
  const d = DEFS[S.bdef], T = G.teams[0]; let px = x, pz = z;
  if (d.isGas) { const gy = geyserNear(x, z); if (gy) { px = gy.x; pz = gy.z; } } else [px, pz] = snapPos(d, x, z);
  const err = canPlace(T, d, px, pz); if (err) { say(err); return; }
  if (T.m < d.cost.m) { say('Cristales insuficientes'); return; } if (T.g < d.cost.g) { say('Plasma insuficiente'); return; }
  const ws = selUnits().filter(u => u.def.worker); if (!cmdBuild(ws, d.id, px, pz, shift)) { say('No hay obreros'); return; }
  sfx('place'); ping(px, pz, '#39ff88');
  if (!shift) { S.mode = null; S.bdef = null; setGhost(null); S.view = 'root'; S.cardSig = ''; }
}
function trainAt(id) {
  const bs = selBlds().filter(b => b.def.trains.includes(id) && b.done);
  if (!bs.length) return; bs.sort((a, b) => a.queue.length - b.queue.length);
  let err = null; for (const b of bs) { err = cmdTrain(b, id); if (!err) { sfx('ui'); return; } }
  say(err);
}
function researchAt(key) {
  const bs = selBlds().filter(b => b.def.techs && b.def.techs.includes(key) && b.done); let err = 'Sin laboratorio';
  for (const b of bs) { err = cmdResearch(b, key); if (!err) { sfx('ui'); return; } } say(err);
}
function abilityClick(ab) {
  const A2 = ABIL[ab], us = selUnits().filter(u => u.def.abil.includes(ab)); if (!us.length) return;
  if (A2.kind === 'self') { cmdAbility(us, ab); S.cardSig = ''; }
  else { S.mode = 'abil'; S.abil = ab; S.cardSig = ''; }
}
const tcost = c => (c.m ? '◆' + c.m : '') + (c.g ? ' ▲' + c.g : '');

/* ---------- Tarjeta de comandos ---------- */
function unitStat(d, T) {
  const a = d.atk, up = T ? T.up : { wpn: 0, arm: 0 }, parts = ['Vida ' + d.hp + (d.sh ? '+' + d.sh : ''), 'Arm ' + (d.armor + up.arm)];
  if (a) { let s = 'Daño ' + (a.dmg * (1 + .1 * up.wpn)).toFixed(a.dmg % 1 ? 1 : 0); for (const k in a.bonus) s += ' (+' + a.bonus[k] + ' ' + k + ')'; parts.push(s, 'Alc ' + a.range, a.air && a.gnd ? 'Aire+Tierra' : a.air ? 'Aire' : 'Tierra'); if (a.splash) parts.push('Área ' + a.splash); }
  if (d.kind === 'unit') parts.push('Vel ' + d.speed);
  return parts.join(' · ');
}
function tipFor(d, extra) {
  const T = G.teams[0]; let h = `<b>${d.name}${extra && extra.hk ? ' [' + extra.hk.toUpperCase() + ']' : ''}</b>`;
  if (d.cost) h += `<div>${tcost(d.cost)}${d.supply && d.kind === 'unit' ? ' · ■' + d.supply : ''}${d.time ? ' · ' + d.time + 's' : ''}${d.kind === 'bld' && d.supply ? ' · +■' + d.supply : ''}</div>`;
  if (d.kind) h += `<div>${unitStat(d, T)}</div>`;
  if (d.note) h += `<div>${d.note}</div>`;
  if (d.req && d.req.length) h += `<div style="color:var(--amb)">Req: ${d.req.map(r => DEFS[FAC[d.faction].blds[r]].name).join(', ')}</div>`;
  if (extra && extra.err) h += `<div style="color:var(--red)">${extra.err}</div>`;
  return h;
}
function cardData() {
  const out = [], sub = S.sub ? DEFS[S.sub] : null;
  if (!sub || !isOwnSel() || G.over || G.o.spectate) return out;
  const T = G.teams[0], F = FAC[T.faction];
  const cmd = (slot, lab, key, tip, fn, act) => out.push({ slot, lab: lab.slice(0, 3).toUpperCase(), key, cmd: true, tip: `<b>${lab} [${key.toUpperCase()}]</b>${tip}`, fn, act });
  if (sub.kind === 'unit') {
    if (S.view === 'build') {
      const bpg = Math.ceil(F.buildList.length / 10), bp = (S.bpage || 0) % bpg;
      F.buildList.slice(bp * 10, bp * 10 + 10).forEach((id, i) => {
        const d = DEFS[id], err = !meetReq(T, d.req) ? 'Requiere: ' + reqName(T, d.req) : T.m < d.cost.m ? 'Cristales insuficientes' : T.g < d.cost.g ? 'Plasma insuficiente' : '';
        out.push({ slot: i, lab: d.name.slice(0, 2).toUpperCase(), key: HOT[i], cost: tcost(d.cost), off: !!err && !meetReq(T, d.req), warn: !!err, tip: tipFor(d, { hk: HOT[i], err }), act: S.mode === 'build' && S.bdef === id,
          fn: () => { if (!meetReq(T, d.req)) { say('Requiere: ' + reqName(T, d.req)); return; } if (T.m < d.cost.m || T.g < d.cost.g) { say(T.m < d.cost.m ? 'Cristales insuficientes' : 'Plasma insuficiente'); return; } S.mode = 'build'; S.bdef = id; S.cardSig = ''; } });
      });
      if (bpg > 1) cmd(10, 'Más ' + (bp + 1) + '/' + bpg, 'n', '<div>Siguiente página de estructuras.</div>', () => { S.bpage = (bp + 1) % bpg; S.cardSig = ''; });
      cmd(11, 'Atrás', 'escape', '<div>Volver al menú de comandos</div>', () => { S.view = 'root'; cancelMode(); });
      return out;
    }
    cmd(0, 'Mover', 'm', '<div>Mueve a un punto. Clic derecho también.</div>', () => { S.mode = 'move'; S.cardSig = ''; }, S.mode === 'move');
    cmd(1, 'Parar', 's', '<div>Detiene todas las órdenes.</div>', () => cmdStop(selUnits()));
    cmd(2, 'Mantener', 'h', '<div>Mantiene la posición y dispara a lo que entre en alcance.</div>', () => cmdHold(selUnits()));
    cmd(3, 'Atacar', 'a', '<div>Avanza atacando todo lo que encuentre.</div>', () => { S.mode = 'attack'; S.cardSig = ''; }, S.mode === 'attack');
    cmd(4, 'Patrulla', 'p', '<div>Patrulla entre tu posición y el punto elegido.</div>', () => { S.mode = 'patrol'; S.cardSig = ''; }, S.mode === 'patrol');
    let slot = 5;
    if (sub.worker) {
      cmd(slot++, 'Construir', 'b', '<div>Abre el menú de construcción.</div>', () => { S.view = 'build'; S.cardSig = ''; });
      if (F.build === 'bound') cmd(slot++, 'Reparar', 'r', '<div>Repara edificios y máquinas (cuesta 25% del coste).</div>', () => { S.mode = 'repair'; S.cardSig = ''; }, S.mode === 'repair');
    }
    for (const ab of sub.abil) {
      const A2 = ABIL[ab]; if (A2.passive || slot > 11) continue; const us = selUnits().filter(u => u.def.id === sub.id);
      let nm = A2.name, desc = A2.desc, lab = A2.name, bad = '';
      if (ab === 'morph' && sub.morph) { const m = sub.morph; lab = DEFS[m.to].name; nm = 'Mutar a ' + DEFS[m.to].name; desc = tcost(m.cost) + ' · ' + m.time + ' s' + (m.req.length ? ' · Req: ' + m.req.map(r => DEFS[F.blds[r]].name).join(', ') : ''); if (!meetReq(T, m.req)) bad = 'Requiere: ' + reqName(T, m.req); else if (T.m < m.cost.m || T.g < (m.cost.g || 0)) bad = 'Recursos insuficientes'; }
      if (ab === 'xform' && sub.xform) { lab = DEFS[sub.xform].name; nm = 'Transformar en ' + DEFS[sub.xform].name; if (sub.xformReq && !meetReq(T, sub.xformReq)) bad = 'Requiere: ' + reqName(T, sub.xformReq); }
      const need = A2.needs && !T.up[A2.needs], en = A2.energy && ab !== 'cloak' && !us.some(u => u.energy >= A2.energy);
      const cdr = ab === 'blink' ? us.every(u => u.bcd > G.t) : (A2.cd && us.every(u => u.acd && u.acd[ab] > G.t));
      out.push({ slot: slot++, lab: lab.slice(0, 2).toUpperCase(), key: A2.key, cmd: true, off: !!(need || en || cdr || bad), act: (S.mode === 'abil' && S.abil === ab) || (ab === 'cloak' && us.some(u => u.cloakOn)),
        tip: `<b>${nm} [${A2.key.toUpperCase()}]</b><div>${desc}</div>${A2.energy ? '<div>Energía: ' + A2.energy + '</div>' : ''}${need ? '<div style="color:var(--red)">Requiere investigación: ' + F.up[A2.needs] + '</div>' : ''}${bad ? '<div style="color:var(--red)">' + bad + '</div>' : ''}`,
        fn: () => { if (need) { say('Requiere investigación: ' + F.up[A2.needs]); return; } if (bad) { say(bad); return; } if (en) { say('Energía insuficiente'); return; } if (cdr) { say('En enfriamiento'); return; } abilityClick(ab); } });
    }
    return out;
  }
  // edificio propio
  const b0 = selBlds().filter(b => b.def.id === sub.id);
  if (!b0.length) return out;
  if (!b0[0].done) { cmd(11, 'Cancelar', 'x', '<div>Cancela la construcción (recupera 75%).</div>', () => { b0.filter(b => !b.done).forEach(cancelBuild); setSel([]); }); return out; }
  let i = 0;
  for (const id of sub.trains) {
    const d = DEFS[id], err = canQueue(b0[0], id) && b0.every(b => canQueue(b, id)) ? b0.map(b => canQueue(b, id))[0] : '';
    const hk = HOT[i++];
    out.push({ slot: i - 1, lab: d.name.slice(0, 2).toUpperCase(), key: hk, cost: tcost(d.cost), off: !!err && (/Requiere|Sin energía/.test(err)), warn: !!err, tip: tipFor(d, { hk, err }), fn: () => trainAt(id) });
  }
  for (const k of (sub.techs || [])) {
    const U = UPG[k], lv = T.up[k], err = canResearch(b0[0], k) || '', done = lv >= U.max;
    const nm = (k === 'abil' ? F.up.abil : (F.up[k] || F.advName[k])) + (U.max > 1 ? ' ' + Math.min(U.max, lv + 1) : ''), hk = HOT[i++], c = done ? null : U.cost[lv];
    let desc = U.desc; if (k === 'abil') desc = { conclave: 'Desbloquea Estimulante para los Fusileros.', swarm: '+30% de velocidad para el ejército terrestre.', ether: 'Desbloquea Parpadeo para los Acechadores.' }[T.faction];
    out.push({ slot: i - 1, lab: done ? '✔' : (k === 'wpn' ? 'AR' : k === 'arm' ? 'BL' : 'TE'), key: hk, cost: c ? '◆' + c[0] + ' ▲' + c[1] : '', off: done || /Requiere/.test(err), warn: !!err, act: !!T.researching[k],
      tip: `<b>${nm} [${hk.toUpperCase()}]</b><div>${c ? tcost({ m: c[0], g: c[1] }) + ' · ' + U.time[lv] + 's' : 'Completado'}</div><div>${desc}</div>${err && !done ? '<div style="color:var(--red)">' + err + '</div>' : ''}`, fn: () => researchAt(k) });
  }
  const bb = b0[0];
  if (bb.morph || bb.addonB) { const q = bb.morph || bb.addonB; out.push({ slot: i++, lab: '…', key: HOT[i - 1], cmd: true, off: true, tip: '<b>Mejora en curso</b><div>' + Math.floor(q.t / q.T * 100) + '%</div>', fn: () => {} }); }
  else {
    for (const d2 of morphOptions(bb).concat(addonOptions(bb))) { const err = canMorphBld(bb, d2) || '', hk = HOT[i++]; out.push({ slot: i - 1, lab: d2.name.slice(0, 2).toUpperCase(), key: hk, cost: tcost(d2.cost), off: /Requiere/.test(err), warn: !!err, tip: tipFor(d2, { hk, err }) + `<div>${d2.addon ? 'Anexo' : 'Mejora'} · ${d2.time}s</div>`, fn: () => { const e = cmdMorphBld(bb, d2); if (e) say(e); else sfx('ui'); } }); }
  }
  for (const ab of (sub.abil || [])) { const A2 = ABIL[ab]; if (!A2 || !A2.energy) continue; const hk = HOT[i++], en = !b0.some(b => (b.energy || 0) >= A2.energy); out.push({ slot: i - 1, lab: A2.name.slice(0, 2).toUpperCase(), key: hk, off: en, act: S.mode === 'babil' && S.abil === ab, tip: `<b>${A2.name} [${hk.toUpperCase()}]</b><div>${A2.desc}</div><div>Energía: ${A2.energy}</div>`, fn: () => { if (en) { say('Energía insuficiente'); return; } if (A2.kind === 'bself') { cmdBldAbility(b0, ab); } else { S.mode = 'babil'; S.abil = ab; S.cardSig = ''; } } }); }
  if (sub.cap) { const hk = HOT[i++]; out.push({ slot: i - 1, lab: 'DE', key: hk, tip: '<b>Descargar [' + hk.toUpperCase() + ']</b><div>Saca todas las unidades del búnker.</div>', fn: () => b0.forEach(unloadAll) }); }
  if (i > 10) { const pg = Math.ceil(i / 10), cp = (S.cpage || 0) % pg; for (let k = out.length - 1; k >= 0; k--) { const o = out[k]; if (o.cmd && o.slot === 11) continue; if (Math.floor(o.slot / 10) !== cp) out.splice(k, 1); else { o.slot %= 10; o.key = HOT[o.slot]; } } cmd(10, 'Más ' + (cp + 1) + '/' + pg, 'n', '<div>Siguiente página.</div>', () => { S.cpage = (cp + 1) % pg; S.cardSig = ''; }); }
  if (sub.trains.length) cmd(11, 'Reunión', 'y', '<div>Fija el punto de reunión (clic en terreno o cristales).</div>', () => { S.mode = 'rally'; S.cardSig = ''; }, S.mode === 'rally');
  return out;
}
function renderCard() {
  const list = cardData(), sig = list.map(b => b.slot + b.lab + (b.off ? 1 : 0) + (b.warn ? 1 : 0) + (b.act ? 1 : 0) + (b.cost || '')).join('|') + S.view + S.mode;
  S.cardList = list; if (sig === S.cardSig) return; S.cardSig = sig;
  const el = $('card'); el.innerHTML = '';
  const slots = new Array(12).fill(null); list.forEach(b => { if (b.slot < 12) slots[b.slot] = b; });
  slots.forEach(b => {
    const d = document.createElement('button'); d.className = 'cb';
    if (!b) { d.style.visibility = 'hidden'; el.appendChild(d); return; }
    d.className += (b.cmd ? ' cmd' : '') + (b.off ? ' off' : '') + (b.act ? ' act' : '') + (b.warn && !b.off ? ' warn' : '');
    d.innerHTML = `<span>${b.lab}</span>${b.cost ? `<span class="ct">${b.cost}</span>` : ''}<span class="hk">${b.key === 'escape' ? 'ESC' : b.key.toUpperCase()}</span>`;
    d.onclick = () => { Snd.init(); b.fn(); S.cardSig = ''; };
    d.onpointerenter = e => { if (e.pointerType === 'mouse') showTip(b.tip); }; d.onpointerleave = () => hideTip();
    el.appendChild(d);
  });
}
function showTip(h) { const t = $('tip'); t.innerHTML = h; t.style.display = 'block'; }
function hideTip() { $('tip').style.display = 'none'; }

/* ---------- Panel de información ---------- */
function bar(cls, v, m) { return `<div class="bar ${cls}"><i style="width:${clamp(v / m, 0, 1) * 100}%"></i></div>`; }
function renderInfo() {
  const el = $('info'), sel = S.sel.filter(e => !e.dead);
  if (!sel.length) { el.innerHTML = `<div class="stat">SIN SELECCIÓN</div><div class="stat">${G.o.spectate ? 'Modo espectador: clic en una unidad o edificio para inspeccionarlo · F1/F2 saltan a cada base · flechas y rueda para la cámara' : S.touch ? 'Toca una unidad o edificio. Arrastra para mover la cámara.' : 'Clic o arrastra para seleccionar · Clic derecho para ordenar · Flechas: cámara · F1: obrero ocioso'}</div>`; return; }
  if (sel.length === 1) {
    const e = sel[0], d = e.def; let h = `<div class="nm1 glow">${d.name}<small>${e.kind === 'res' || e.kind === 'tower' ? '' : FNAME(d.faction) + (e.team === 2 ? ' · SALVAJE' : e.team === 1 ? (G.o.spectate ? ' · BANDO 2' : ' · ENEMIGO') : (G.o.spectate ? ' · BANDO 1' : ''))}</small></div>`;
    if (e.kind === 'res') h += `<div class="stat"><span>${e.res === 'm' ? 'Cristales' : 'Plasma'} restante: ${Math.ceil(e.amt)}</span><span>${e.ref ? 'Extractor activo' : e.res === 'g' ? 'Construye un extractor encima' : ''}</span></div>`;
    else if (e.kind === 'tower') h += `<div class="stat"><span>${e.owner === 0 ? 'Capturada por ti: visión extendida' : e.owner === 1 ? 'Controlada por el enemigo' : 'Neutral: acerca una unidad para capturarla'}</span></div>`;
    else {
      h += `<div class="stat"><span>Vida ${Math.ceil(e.hp)}/${e.maxhp}</span>${e.maxsh ? `<span style="color:var(--cy)">Escudo ${Math.ceil(e.sh)}/${e.maxsh}</span>` : ''}${d.energy || (e.kind === 'bld' && e.energy != null) ? `<span style="color:var(--vi)">Energía ${Math.floor(e.energy || 0)}</span>` : ''}</div>`;
      h += bar('hpb', e.hp, e.maxhp) + (e.maxsh ? bar('shb', e.sh, e.maxsh) : '') + (d.energy ? bar('enb', e.energy, 200) : '');
      h += `<div class="stat">${unitStat(d, G.teams[e.team])}</div>`;
      h += `<div class="stat"><span>Acción: ${actionOf(e)}</span>${d.atk ? `<span>Daño/s ${(d.atk.dmg / d.atk.cd).toFixed(1)}</span>` : ''}${e.kind === 'unit' && d.speed ? `<span>Velocidad ${d.speed}</span>` : ''}${d.supply ? `<span>Suministro ${d.supply}</span>` : ''}</div>`;
      if (e.kind === 'unit') { const st = []; if (e.buffs.stim) st.push('Estimulado'); if (e.sieged) st.push(d.abil[0] === 'burrow' ? 'Enterrado' : 'Desplegado'); if (e.buffs.guard) st.push('Escudo guardián'); if (e.cloaked) st.push('Camuflado'); if (e.xf) st.push('Transformando'); if (e.mph) st.push('Mutando ' + Math.ceil(e.mph.t) + 's'); if (e.pax && e.pax.length) st.push('Carga ' + e.pax.length); if (e.buffs.stun) st.push('Inutilizado'); if (e.buffs.root) st.push('Inmovilizado'); if (e.buffs.blind) st.push('Cegado'); if (e.mindUntil) st.push('Controlado'); if (e.cargo) st.push('Carga: ' + e.cargo + (e.cargoType === 'g' ? ' plasma' : ' cristales')); if (st.length) h += `<div class="stat"><span>${st.join(' · ')}</span></div>`; }
      if (e.kind === 'bld') {
        if (!e.done) h += `<div class="stat"><span>Construcción ${Math.floor(e.progress * 100)}%</span></div>${bar('prb', e.progress, 1)}`;
        else if (e.team === 0) {
          if (!e.powered) h += `<div class="stat" style="color:var(--red)"><span>SIN ENERGÍA: necesita un Pilón cerca</span></div>`;
          if (FAC[d.faction].larva && d.role === 'hall') h += `<div class="stat"><span style="color:var(--vi)">Larvas ${e.larva}${e.injectAt ? ' · inyección ' + Math.ceil(e.injectAt - G.t) + 's' : ''}</span></div>`; if (e.pax && e.pax.length) h += `<div class="stat"><span>Guarnición ${e.pax.length}/${d.cap}</span></div>`; if (e.morph || e.addonB) { const q = e.morph || e.addonB; h += `<div class="stat"><span>Mejorando ${Math.floor(q.t / q.T * 100)}%</span></div>`; }
          if (e.queue.length) h += `<div class="q">${e.queue.map((q, i) => { const nm = q.k === 'u' ? DEFS[q.id].name : (q.id === 'abil' ? FAC[d.faction].up.abil : (FAC[d.faction].up[q.id] || FAC[d.faction].advName[q.id])); return `<div class="qi" data-q="${i}" title="${nm}">${nm.slice(0, 2).toUpperCase()}<div class="b"><i style="width:${q.t / q.T * 100}%"></i></div></div>`; }).join('')}</div>`;
        }
      }
    }
    el.innerHTML = h; return;
  }
  const own = sel.filter(e => e.team === 0);
  const cnt = {}; sel.forEach(e => cnt[e.def.name] = (cnt[e.def.name] || 0) + 1);
  const hp = sel.reduce((q, e) => q + e.hp, 0), max = sel.reduce((q, e) => q + e.maxhp, 0);
  el.innerHTML = `<div class="stat"><span>Vida del grupo ${Math.ceil(hp)}/${Math.ceil(max)}</span></div>${bar('hpb', hp, max)}<div class="stat"><span>${sel.length} seleccionadas · ${Object.entries(cnt).map(([k, v]) => v + '× ' + k).join(', ')}</span></div><div class="tiles">${sel.map(e => `<div class="tile${e.def.id === S.sub ? ' sub' : ''}" data-id="${e.id}" title="${e.def.name}">${e.def.name.slice(0, 2).toUpperCase()}<div class="b"><i style="width:${e.hp / e.maxhp * 100}%"></i></div></div>`).join('')}</div>`;
}
$('info').addEventListener('pointerdown', ev => {
  const q = ev.target.closest('[data-q]'), t = ev.target.closest('[data-id]');
  if (q && !G.o.spectate) { const b = selBlds()[0]; if (b) { cmdCancelQueue(b, +q.dataset.q); sfx('ui'); } }
  else if (t && G) {
    const e = G.byId.get(+t.dataset.id); if (!e) return;
    if (ev.shiftKey) setSel(S.sel.filter(x => x !== e)); else if (ev.ctrlKey) setSel(S.sel.filter(x => x.def.id === e.def.id)); else setSel([e]);
  }
});

/* ---------- Monitor de la selección ---------- */
const ORDERS = { move: 'En marcha', amove: 'Atacar-mover', attack: 'Atacando', gather: 'Recolectando', build: 'Construyendo', repair: 'Reparando', patrol: 'Patrullando', board: 'Embarcando' };
function camTarget() {
  const sel = S.sel.filter(e => !e.dead); if (!sel.length) return null;
  return sel.find(e => e.id === S.hoverId) || sel.find(e => e.def.id === S.sub) || sel[0];
}
function actionOf(e) {
  if (e.kind === 'bld') return !e.done ? 'En obra ' + Math.floor(e.progress * 100) + '%' : e.queue.length ? 'Produciendo' : e.def.atk && e.auto ? 'Disparando' : 'En espera';
  if (e.kind !== 'unit') return '';
  const own = e.team === 0 || G.o.spectate; if (!own) return 'Contacto visual'; // no se revelan las órdenes del enemigo
  const o = e.orders[0], t = G.byId.get(o && o.t === 'attack' ? o.tgt : e.auto);
  if (t && !t.dead && entShown(t)) return 'Combate: ' + t.def.name;
  return o ? ORDERS[o.t] || 'Cumpliendo orden' : e.hold ? 'Manteniendo posición' : 'En espera';
}
function updateMonitor() {
  const e = camTarget(); FX.target = e;
  $('camw').classList.toggle('off', !S.opts.cam || !e);
  if (!e) return;
  const t = $('camtxt'), seen = entShown(e), live = seen && (e.kind === 'unit' || e.kind === 'bld');
  t.innerHTML = !seen ? 'SEÑAL PERDIDA' : `<div>${e.def.name}</div>` + (live ? `<div>${actionOf(e)}</div>` + bar('hpb', e.hp, e.maxhp) + (e.maxsh ? bar('shb', e.sh, e.maxsh) : '') : '');
}
$('camw').addEventListener('pointerdown', () => { const e = camTarget(); if (e && entShown(e)) jumpTo(e.x, e.z); });
$('info').addEventListener('pointerover', ev => { const t = ev.target.closest('[data-id]'); S.hoverId = t ? +t.dataset.id : 0; });
$('info').addEventListener('pointerleave', () => { S.hoverId = 0; });
/* marca de selección: disco, anillo con borde oscuro y flecha sobre la unidad que muestra el monitor */
function drawSelMark(c, g, rad, col) {
  c.fillStyle = col; c.globalAlpha = .18; c.beginPath(); c.ellipse(g.x, g.y, rad + 2, (rad + 2) * .55, 0, 0, 7); c.fill(); c.globalAlpha = 1;
  c.strokeStyle = '#000'; c.lineWidth = 4.5; c.beginPath(); c.ellipse(g.x, g.y, rad + 2, (rad + 2) * .55, 0, 0, 7); c.stroke();
  c.strokeStyle = col; c.lineWidth = 2; c.stroke(); c.lineWidth = 1.5;
}
function drawFocus(c) {
  const e = S.sel.length > 1 ? camTarget() : null; if (!e || !entShown(e)) return;
  const h = e.kind === 'bld' ? e.size + 1.4 : e.def.air ? 4.6 : 2.3, p = project(e.x, heightAt(e.x, e.z) + h, e.z), y = p.y - 8 + Math.sin(S.time * 5) * 3;
  c.beginPath(); c.moveTo(p.x - 9, y - 12); c.lineTo(p.x + 9, y - 12); c.lineTo(p.x, y); c.closePath();
  c.fillStyle = '#fff'; c.strokeStyle = '#000'; c.lineWidth = 3; c.stroke(); c.fill(); c.lineWidth = 1.5;
}

/* ---------- Dibujo del HUD (barras, anillos) ---------- */
let hctx = null, hdpr = 1;
function resizeAll() {
  const w = $('app').clientWidth, h = $('app').clientHeight; hdpr = Math.min(window.devicePixelRatio || 1, 2);
  const hud = $('hud'); hud.width = w * hdpr; hud.height = h * hdpr; hctx = hud.getContext('2d'); resizeRender(w, h);
  const m = $('mini'), s = $('mmw').clientWidth - 8; m.width = Math.max(64, s * hdpr); m.height = m.width;
}
function ppwAt(x, y, z) { const cp = R.camera.position, dist = Math.hypot(cp.x - x, cp.y - y, cp.z - z); return (R.h / 2) / (Math.tan(20 * Math.PI / 180) * dist); }
function drawHud() {
  const c = hctx; if (!c) return; c.setTransform(hdpr, 0, 0, hdpr, 0, 0); c.clearRect(0, 0, R.w, R.h);
  if (!S.running || !G) return;
  c.lineWidth = 1.5; const selSet = new Set(S.sel);
  for (const e of G.ents) {
    if (e.dead || e.hidden || (e.kind !== 'unit' && e.kind !== 'bld')) continue;
    const isSel = selSet.has(e), dmg = e.hp < e.maxhp || (e.maxsh && e.sh < e.maxsh) || (e.kind === 'bld' && !e.done);
    if (!isSel && !dmg && !S.opts.bars) continue;
    if (!entShown(e)) continue;
    const gy = heightAt(e.x, e.z), air = e.def.air, p = project(e.x, gy + (air ? 3 : 0), e.z); if (p.z > 1 || p.x < -60 || p.x > R.w + 60 || p.y < -60 || p.y > R.h + 60) continue;
    const ppw = ppwAt(e.x, gy, e.z), rad = e.kind === 'bld' ? e.size * .62 * ppw : Math.max(.5, e.r * 1.35) * ppw, col = e.team === 0 ? '#39ff88' : e.team === 1 ? '#ff4d3d' : '#ffb000';
    if (isSel) drawSelMark(c, project(e.x, gy + (air ? 3 : 0), e.z), rad, col);
    if (isSel || dmg || S.opts.bars) {
      const w = Math.max(22, e.kind === 'bld' ? e.size * .9 * ppw : rad * 2), hy = p.y - (e.kind === 'bld' ? (e.size * .55 + 1.1) * ppw * .6 : (air ? .7 : 1.15 + (e.r > .5 ? .6 : 0)) * ppw) - 4, x0 = p.x - w / 2;
      c.fillStyle = 'rgba(0,10,4,.85)'; c.fillRect(x0 - 1, hy - 1, w + 2, e.maxsh ? 8 : 5);
      const f = e.hp / e.maxhp; c.fillStyle = e.team === 0 ? (f > .5 ? '#39ff88' : f > .25 ? '#ffb000' : '#ff4d3d') : '#ff4d3d'; c.fillRect(x0, hy, w * f, 3);
      if (e.maxsh) { c.fillStyle = '#3de6ff'; c.fillRect(x0, hy + 4, w * clamp(e.sh / e.maxsh, 0, 1), 2); }
      if (e.kind === 'bld' && !e.done) { c.fillStyle = '#ffb000'; c.fillRect(x0, hy - 4, w * e.progress, 2); }
    }
  }
  for (const e of S.sel) if (!e.dead && e.kind === 'unit' && e.team === 0 && e.cargo) { const p = project(e.x, heightAt(e.x, e.z) + 1.4, e.z); c.fillStyle = e.cargoType === 'g' ? '#c78bff' : '#3de6ff'; c.fillRect(p.x - 3, p.y - 3, 6, 6); }
  drawFocus(c);
  // rally
  for (const b of selBlds()) if (b.rally) { const a = project(b.x, heightAt(b.x, b.z) + 1, b.z), r = project(b.rally.x, heightAt(b.rally.x, b.rally.z), b.rally.z); c.strokeStyle = '#ffb000'; c.setLineDash([5, 4]); c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(r.x, r.y); c.stroke(); c.setLineDash([]); c.fillStyle = '#ffb000'; c.fillRect(r.x - 3, r.y - 8, 2, 10); c.fillRect(r.x - 1, r.y - 8, 8, 4); }
  // órdenes en curso de la selección (líneas)
  c.strokeStyle = 'rgba(57,255,136,.45)'; c.lineWidth = 1;
  for (const u of selUnits()) { const o = u.orders[0]; if (!o || (o.t !== 'move' && o.t !== 'amove')) continue; const a = project(u.x, heightAt(u.x, u.z) + .5, u.z), b = project(o.x, heightAt(o.x, o.z), o.z); c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke(); }
  // pings
  for (let i = S.pings.length - 1; i >= 0; i--) { const p = S.pings[i]; p.t += .016; if (p.t > .7) { S.pings.splice(i, 1); continue; } const s = project(p.x, heightAt(p.x, p.z), p.z), r = (.4 + p.t * 1.4) * ppwAt(p.x, 0, p.z); c.globalAlpha = 1 - p.t / .7; c.strokeStyle = p.col; c.lineWidth = 2; c.beginPath(); c.ellipse(s.x, s.y, r, r * .55, 0, 0, 7); c.stroke(); c.globalAlpha = 1; }
  // caja
  if (S.drag && S.drag.box) { const d = S.drag, x = Math.min(d.x0, d.x1), y = Math.min(d.y0, d.y1); c.strokeStyle = '#39ff88'; c.lineWidth = 1; c.setLineDash([4, 3]); c.strokeRect(x, y, Math.abs(d.x1 - d.x0), Math.abs(d.y1 - d.y0)); c.setLineDash([]); c.fillStyle = 'rgba(57,255,136,.07)'; c.fillRect(x, y, Math.abs(d.x1 - d.x0), Math.abs(d.y1 - d.y0)); }
  // texto de modo
  if (S.mode) { c.font = '22px VT323, monospace'; c.fillStyle = '#ffb000'; c.textAlign = 'center'; const t = { build: 'COLOCAR ESTRUCTURA · CLIC IZQ CONFIRMA · DER CANCELA', attack: 'ATACAR-MOVER · ELIGE DESTINO', move: 'MOVER · ELIGE DESTINO', patrol: 'PATRULLA · ELIGE PUNTO', rally: 'PUNTO DE REUNIÓN', repair: 'REPARAR · ELIGE OBJETIVO', abil: 'HABILIDAD · ELIGE OBJETIVO' }[S.mode]; c.fillText(t, R.w / 2, 70); c.textAlign = 'left'; }
}
function drawMini() {
  const cv = $('mini'), c = cv.getContext('2d'), s = cv.width, k = s / MAP; c.imageSmoothingEnabled = false;
  c.drawImage(R.miniTerrain, 0, 0, s, s);
  const T0 = G.teams[0], v = T0.vis, img = R.miniFogImg, d = img.data;
  for (let i = 0; i < MAP * MAP; i++) { const a = G.o.spectate ? 0 : v[i] === 2 ? 0 : v[i] === 1 ? 120 : 238; d[i * 4] = 0; d[i * 4 + 1] = 6; d[i * 4 + 2] = 2; d[i * 4 + 3] = a; }
  for (const r of G.res) if (v[ci(r.x, r.z)] >= 1) { c.fillStyle = r.res === 'm' ? '#3de6ff' : '#c78bff'; c.fillRect(r.x * k - 1, r.z * k - 1, 2.5, 2.5); }
  for (const t of G.towers) if (v[ci(t.x, t.z)] >= 1) { c.fillStyle = t.owner < 0 ? '#aaa' : TEAMCSS[t.owner]; c.fillRect(t.x * k - 2, t.z * k - 2, 4, 4); }
  for (const e of G.ents) { if (e.dead || (e.kind !== 'unit' && e.kind !== 'bld') || !entShown(e)) continue; c.fillStyle = TEAMCSS[e.team]; const sz = e.kind === 'bld' ? Math.max(3, e.size * k * .9) : 2; c.fillRect(e.x * k - sz / 2, e.z * k - sz / 2, sz, sz); }
  R.miniFog.getContext('2d').putImageData(img, 0, 0); c.drawImage(R.miniFog, 0, 0, s, s);
  const a = S.pings; c.lineWidth = 1.5;
  if (S.lastAlert && G.t - (S.alertAt || 0) < 6) { c.strokeStyle = '#ff4d3d'; const r = (G.t * 14) % 12 + 3; c.beginPath(); c.arc(S.lastAlert.x * k, S.lastAlert.z * k, r, 0, 7); c.stroke(); }
  const pts = [[0, 0], [R.w, 0], [R.w, R.h], [0, R.h]].map(p => groundPoint(p[0], p[1]));
  c.strokeStyle = '#fff'; c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p.x * k, p.z * k) : c.moveTo(p.x * k, p.z * k)); c.closePath(); c.stroke();
  c.strokeStyle = '#1f9a55'; c.strokeRect(.5, .5, s - 1, s - 1);
}
function updateTop() {
  const T = G.teams[0], T1 = G.teams[1], sp = G.o.spectate;
  const sup = t => Math.ceil(t.sup * 2) / 2 + '/' + t.cap;
  $('vm').textContent = sp ? Math.floor(T.m) + ' | ' + Math.floor(T1.m) : Math.floor(T.m); $('vg').textContent = sp ? Math.floor(T.g) + ' | ' + Math.floor(T1.g) : Math.floor(T.g);
  $('vs').textContent = sp ? sup(T) + ' | ' + sup(T1) : sup(T); $('rs').classList.toggle('cap', !sp && T.sup >= T.cap && T.cap > 0);
  const m = Math.floor(G.t / 60), s = Math.floor(G.t % 60); $('clock').textContent = String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  const army = t => G.ents.filter(e => !e.dead && e.team === t && e.kind === 'unit' && !e.def.worker).length;
  if (sp) { $('nIdle').textContent = army(0); $('nArmy').textContent = army(1); return; }
  $('nIdle').textContent = G.ents.filter(e => !e.dead && e.team === 0 && e.kind === 'unit' && e.def.worker && !e.orders.length && !e.hidden).length;
  $('nArmy').textContent = army(0);
}

/* ---------- Eventos de simulación ---------- */
function processEvents() {
  const L = G.ev; G.ev = [];
  for (const e of L) {
    if (e.t === 'snd') { if (e.n === 'ready' || e.n === 'built' || e.n === 'place') sfx(e.n); else sfx(e.n, e.x, e.z); }
    else if (e.t === 'fx') addFx(e.n, e.x, e.z, e.s);
    else if (e.t === 'msg') { if (e.team === 0) addMsg(e.text, e.kind); }
    else if (e.t === 'alert') { S.lastAlert = { x: e.x, z: e.z }; S.alertAt = G.t; sfx('alert'); }
    else if (e.t === 'over') endGame(e.winner);
  }
}

/* ---------- Entrada ---------- */
function canvasPos(e) { const r = $('hud').getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
function panCam(dx, dy) { const k = .73 * R.cam.zoom / R.h; R.cam.x -= dx * k; R.cam.z -= dy * k * 1.2; }
function jumpTo(x, z) { R.cam.x = x; R.cam.z = z + 3; }
function ghostUpdate(sx, sy) {
  if (S.mode !== 'build') return; const d = DEFS[S.bdef], g = groundPoint(sx, sy); let px = g.x, pz = g.z;
  if (d.isGas) { const gy = geyserNear(g.x, g.z); if (gy) { px = gy.x; pz = gy.z; } } else [px, pz] = snapPos(d, g.x, g.z);
  setGhost(d, px, pz, !canPlace(G.teams[0], d, px, pz));
}
const hudEl = $('hud');
hudEl.addEventListener('contextmenu', e => e.preventDefault());
hudEl.addEventListener('pointerdown', e => {
  Snd.init(); if (!S.running || S.paused || !G) return;
  if (e.pointerType === 'touch') { S.touch = true; $('app').classList.add('touch'); }
  hudEl.setPointerCapture && hudEl.setPointerCapture(e.pointerId);
  const p = canvasPos(e); S.ptr.set(e.pointerId, { x: p.x, y: p.y, x0: p.x, y0: p.y, t: performance.now(), moved: false, btn: e.button, type: e.pointerType });
  if (e.pointerType === 'mouse') {
    if (e.button === 2) { issueRight(p.x, p.y, e.shiftKey); }
    else if (e.button === 1) { S.drag = { pan: true, x1: p.x, y1: p.y }; e.preventDefault(); }
    else if (e.button === 0) { S.drag = { box: false, x0: p.x, y0: p.y, x1: p.x, y1: p.y, shift: e.shiftKey, mode: S.mode }; }
  } else {
    if (S.ptr.size === 1) S.drag = { touch: true, box: S.boxMode && !S.mode, x0: p.x, y0: p.y, x1: p.x, y1: p.y, shift: false, pan: false };
    else { S.drag = { pinch: true, d0: pinchDist(), z0: R.cam.zoom }; }
  }
});
function pinchDist() { const a = [...S.ptr.values()]; if (a.length < 2) return 1; return Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) || 1; }
hudEl.addEventListener('pointermove', e => {
  const p = canvasPos(e); S.mouse.x = p.x; S.mouse.y = p.y; S.mouse.in = true;
  if (!S.running || !G) return;
  const pt = S.ptr.get(e.pointerId);
  if (S.mode === 'build' && e.pointerType === 'mouse') ghostUpdate(p.x, p.y);
  if (!pt) return;
  const dx = p.x - pt.x, dy = p.y - pt.y; pt.x = p.x; pt.y = p.y; if (Math.hypot(p.x - pt.x0, p.y - pt.y0) > 7) pt.moved = true;
  const d = S.drag; if (!d) return;
  if (d.pan) { panCam(dx, dy); return; }
  if (d.pinch && S.ptr.size >= 2) { R.cam.zoom = d.z0 * d.d0 / pinchDist(); const a = [...S.ptr.values()]; panCam(dx / 2, dy / 2); return; }
  if (d.touch && !d.box) { if (pt.moved) { d.pan = true; } if (pt.moved) panCam(dx, dy); if (S.mode === 'build') ghostUpdateT(p); return; }
  d.x1 = p.x; d.y1 = p.y; if (Math.hypot(d.x1 - d.x0, d.y1 - d.y0) > 7 && !S.mode) d.box = true;
});
function ghostUpdateT(p) { ghostUpdate(p.x, p.y); }
function endPointer(e, cancel) {
  const pt = S.ptr.get(e.pointerId); S.ptr.delete(e.pointerId); if (!pt || !S.running || !G) return;
  const d = S.drag; if (S.ptr.size > 0) return; S.drag = null; if (cancel) return;
  const p = canvasPos(e), shift = e.shiftKey;
  if (e.pointerType === 'mouse') {
    if (e.button === 1 || !d || d.pan) return; if (e.button !== 0) return;
    if (d.box && !d.mode) { boxSelect(d.x0, d.y0, d.x1, d.y1, d.shift); return; }
    leftClick(p.x, p.y, shift, e.ctrlKey || e.metaKey);
  } else {
    if (!d || d.pinch) return;
    if (d.box) { boxSelect(d.x0, d.y0, d.x1, d.y1, false); return; }
    if (!pt.moved && performance.now() - pt.t < 600) tapAction(p.x, p.y);
  }
}
hudEl.addEventListener('pointerup', e => endPointer(e, false));
hudEl.addEventListener('pointercancel', e => endPointer(e, true));
hudEl.addEventListener('pointerleave', () => { S.mouse.in = false; });
hudEl.addEventListener('wheel', e => { e.preventDefault(); if (!S.running) return; R.cam.zoom *= e.deltaY > 0 ? 1.1 : .9; }, { passive: false });
function leftClick(x, y, shift, ctrl) {
  if (S.mode) { issueLeftMode(x, y, shift); return; }
  const ent = pickAt(x, y), now = performance.now();
  if (!ent) { if (!shift) setSel([]); return; }
  if (ent.team === 0 && ent.kind === 'unit' && S.dbl.id === ent.id && now - S.dbl.t < 350) { selectSameType(ent, ctrl); S.dbl.id = -1; return; }
  if (ent.kind === 'unit' && ent.team === 0 && ctrl) { selectSameType(ent, false); return; }
  S.dbl = { t: now, id: ent.id };
  if (shift && ent.team === 0 && ent.kind === 'unit') { if (S.sel.includes(ent)) setSel(S.sel.filter(s => s !== ent)); else setSel(S.sel.concat(ent)); }
  else setSel([ent]);
}
function tapAction(x, y) {
  if (S.mode) { if (S.mode === 'build') { ghostUpdate(x, y); placeBuild(...(() => { const g = groundPoint(x, y); return [g.x, g.z]; })(), false); } else issueLeftMode(x, y, false); return; }
  const ent = pickAt(x, y), now = performance.now();
  if (ent && ent.team === 0) { if (ent.kind === 'unit' && S.dbl.id === ent.id && now - S.dbl.t < 400) { selectSameType(ent, false); S.dbl.id = -1; return; } S.dbl = { t: now, id: ent.id }; setSel([ent]); return; }
  if (selUnits().length || selBlds().length) { issueRight(x, y, false); return; }
  if (ent) setSel([ent]); else setSel([]);
}
$('mini').addEventListener('contextmenu', e => e.preventDefault());
function miniPos(e) { const r = $('mini').getBoundingClientRect(); return { x: clamp((e.clientX - r.left) / r.width, 0, 1) * MAP, z: clamp((e.clientY - r.top) / r.height, 0, 1) * MAP }; }
let miniDown = false;
$('mini').addEventListener('pointerdown', e => {
  Snd.init(); if (!S.running) return; const p = miniPos(e); $('mini').setPointerCapture(e.pointerId);
  if (G.o.spectate && e.button === 2) return;
  if (e.button === 2 || (S.mode === 'attack')) {
    const us = selUnits(); if (S.mode === 'attack' && us.length) { cmdAttackMove(us, p.x, p.z, e.shiftKey); cancelMode(); }
    else if (us.length) cmdRight(us, p.x, p.z, null, e.shiftKey); else if (selBlds().length) cmdRight(selBlds(), p.x, p.z, null, false);
    ping(p.x, p.z, '#39ff88'); return;
  }
  miniDown = true; jumpTo(p.x, p.z);
});
$('mini').addEventListener('pointermove', e => { if (miniDown) { const p = miniPos(e); jumpTo(p.x, p.z); } });
$('mini').addEventListener('pointerup', () => { miniDown = false; });

function gotoGroup(n) {
  const g = (S.groups[n] || []).filter(e => !e.dead); S.groups[n] = g; if (!g.length) return;
  const now = performance.now(); setSel(g.slice());
  if (S.gtap[n] && now - S.gtap[n] < 400) { const cx = g.reduce((s, e) => s + e.x, 0) / g.length, cz = g.reduce((s, e) => s + e.z, 0) / g.length; jumpTo(cx, cz); }
  S.gtap[n] = now;
}
window.addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if (e.target && (e.target.tagName === 'INPUT') && curScreen) return;
  if (curScreen && curScreen !== 'boot') {
    if (k === 'arrowdown' || k === 'arrowup') { const bs = [...$(curScreen).querySelectorAll('button,.card,input')]; if (!bs.length) return; let i = bs.indexOf(document.activeElement); i = (i + (k === 'arrowdown' ? 1 : -1) + bs.length) % bs.length; bs[i].focus(); e.preventDefault(); }
    if (k === 'escape') { if (curScreen === 'pause') togglePause(false); else if (curScreen === 'opts') $('optBack').click(); else if (curScreen === 'help') $('helpBack').click(); else if (curScreen === 'setup' || curScreen === 'ops') go('menu'); }
    return;
  }
  if (!S.running || !G || G.over) return;
  S.keys[k] = true;
  if (k === 'escape') { if (S.mode) cancelMode(); else if (S.view !== 'root') { S.view = 'root'; S.cardSig = ''; } else togglePause(true); e.preventDefault(); return; }
  if (/^[0-9]$/.test(k)) { if (e.ctrlKey || e.metaKey) { S.groups[k] = S.sel.filter(s => s.team === 0); addMsg('Grupo ' + k + ' asignado (' + S.groups[k].length + ')', 'ok'); } else if (e.shiftKey) { const g = (S.groups[k] || []).filter(x => !x.dead); setSel(S.sel.concat(g.filter(x => !S.sel.includes(x)))); } else gotoGroup(k); e.preventDefault(); return; }
  if (k === 'f1') { e.preventDefault(); selectIdle(); return; }
  if (k === 'f2') { e.preventDefault(); selectArmy(); return; }
  if (k === ' ') { e.preventDefault(); if (S.lastAlert) jumpTo(S.lastAlert.x, S.lastAlert.z); return; }
  if (k === 'tab') { e.preventDefault(); cycleSub(); return; }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const b = S.cardList.find(b => b.key === k);
  if (b) { e.preventDefault(); if (!b.off || true) { b.fn(); S.cardSig = ''; } }
});
window.addEventListener('keyup', e => { S.keys[e.key.toLowerCase()] = false; });
window.addEventListener('blur', () => { S.keys = {}; });
function cycleSub() { const own = S.sel.filter(e => e.team === 0); if (!own.length) return; const ids = [...new Set(own.map(e => e.def.id))].sort((a, b) => prioRole(own.find(e => e.def.id === a)) - prioRole(own.find(e => e.def.id === b))); S.sub = ids[(ids.indexOf(S.sub) + 1) % ids.length]; S.view = 'root'; S.cardSig = ''; }
function selectIdle() { if (G.o.spectate) { const h = G.ents.find(e => !e.dead && e.team === 0 && e.kind === 'bld'); if (h) jumpTo(h.x, h.z); return; } const l = G.ents.filter(e => !e.dead && e.team === 0 && e.kind === 'unit' && e.def.worker && !e.orders.length && !e.hidden); if (!l.length) { addMsg('No hay obreros ociosos', 'warn'); return; } const u = l[S.idleI++ % l.length]; setSel([u]); jumpTo(u.x, u.z); }
function selectArmy() { if (G.o.spectate) { const h = G.ents.find(e => !e.dead && e.team === 1 && e.kind === 'bld'); if (h) jumpTo(h.x, h.z); return; } const l = G.ents.filter(e => !e.dead && e.team === 0 && e.kind === 'unit' && !e.def.worker); if (!l.length) return; setSel(l); }

/* ---------- Botones de HUD ---------- */
document.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => go(b.dataset.go)));

try { const n = localStorage.getItem('fosforo_custom_sel'), cm = n && customGet(n); if (cm && !customCheck(cm) && cm.size === MAP) S.setup.map = n; } catch (e) {}
$('goStart').onclick = () => { Snd.init(); S.setup.seed = +$('seed').value || 1; startGame(Object.assign({}, S.setup)); };
$('seedRnd').onclick = () => { S.setup.seed = (Math.random() * 99999) | 0; $('seed').value = S.setup.seed; sfx('ui'); };
$('seed').oninput = () => { S.setup.seed = +$('seed').value || 1; };
$('optBack').onclick = () => { sfx('ui'); show(S.ret || 'menu'); };
$('helpBack').onclick = () => { sfx('ui'); show(S.ret || 'menu'); };
$('pResume').onclick = () => togglePause(false);
$('pSurr').onclick = () => { if (!S.surr) { S.surr = 1; $('pSurr').textContent = '¿SEGURO? PULSA DE NUEVO'; return; } S.paused = false; hideAllScreens(); for (const e of G.ents) if (e.team === 0 && e.kind === 'bld') die(e, null); };
$('pQuit').onclick = () => quitToMenu();
$('eAgain').onclick = () => { const o = Object.assign({}, S.lastOpts, { seed: (Math.random() * 99999) | 0 }); if (S.lastOpts && OPERATIONS.some(x => x.n && x.seed === S.lastOpts.seed)) o.seed = S.lastOpts.seed; startGame(o); };
$('eMenu').onclick = () => quitToMenu();
$('bIdle').onclick = () => selectIdle(); $('bArmy').onclick = () => selectArmy();
$('bSpeed').onclick = () => cycleSpeed(); $('bPause').onclick = () => togglePause(true);
$('tBox').onclick = () => { S.boxMode = !S.boxMode; $('tBox').classList.toggle('on', S.boxMode); };
$('tAtk').onclick = () => { if (!selUnits().length) return; S.mode = S.mode === 'attack' ? null : 'attack'; $('tAtk').classList.toggle('on', S.mode === 'attack'); S.cardSig = ''; };
$('tAlert').onclick = () => { if (S.lastAlert) jumpTo(S.lastAlert.x, S.lastAlert.z); };

/* ---------- Bucle principal ---------- */
function frame(ts) {
  requestAnimationFrame(frame);
  const dt = Math.min(.1, (ts - S.last) / 1000 || 0); S.last = ts;
  if (!R.ready) return;
  if (!S.running || !G) { return; }
  S.time += dt;
  // cámara
  const sp = (R.cam.zoom * .9 + 6) * dt, k = S.keys;
  if (!curScreen) {
    if (k.arrowleft) R.cam.x -= sp; if (k.arrowright) R.cam.x += sp; if (k.arrowup) R.cam.z -= sp; if (k.arrowdown) R.cam.z += sp;
    if (S.opts.edge && S.mouse.in && !S.drag && S.ptr.size === 0 && !S.touch) { const m = S.mouse, E = 6; if (m.x < E) R.cam.x -= sp; if (m.x > R.w - E) R.cam.x += sp; if (m.y < E) R.cam.z -= sp; if (m.y > R.h - E) R.cam.z += sp; }
  }
  if (!S.paused && !G.over) { S.acc += dt * S.opts.speed; let n = 0; while (S.acc >= STEP && n < 6) { step(STEP); S.acc -= STEP; n++; } if (n === 6) S.acc = 0; }
  processEvents();
  if (G.over && !S.endShown) endGame(G.winner); // respaldo: ev() descarta eventos con el búfer lleno
  cleanSel();
  const alpha = S.paused || G.over ? 1 : clamp(S.acc / STEP, 0, 1);
  if ((S.fogT++ % 3) === 0) updateFogTexture(false);
  renderFrame(alpha, S.time, dt);
  FX.on = S.opts.fx; updateMonitor();
  drawHud();
  S.topT += dt; if (S.topT > .12) { S.topT = 0; updateTop(); renderCard(); renderInfoMaybe(); }
  S.miniT += dt; if (S.miniT > .1) { S.miniT = 0; drawMini(); }
}
let infoSig = '';
function renderInfoMaybe() {
  S.infoT -= .12; if (S.infoT > 0) return; S.infoT = .24;
  const act = document.activeElement; renderInfo();
}

/* ---------- Arranque ---------- */
function boot() {
  applyScan(); buildHelp();
  try { if (window.matchMedia && matchMedia('(pointer:coarse)').matches) { S.touch = true; $('app').classList.add('touch'); } } catch (e) {}
  initRender($('gl'));
  fetch('policy.json').then(r => r.ok ? r.json() : null).then(j => { if (j && j.layers) { RL_NET = { net: { layers: j.layers, sample: !!j.sample, nobs: j.nobs }, allow: j.allow, horizon: j.horizon, atkMin: j.atkMin }; if (S.screen === 'setup') buildSetup(); } }).catch(() => {});
  SPR.loadURL('sprites.sprdb').then(() => applyGfx());
  resizeAll(); window.addEventListener('resize', resizeAll); if (window.visualViewport) window.visualViewport.addEventListener('resize', resizeAll);
  $('loading').style.display = 'none';
  requestAnimationFrame(frame);
  bootSeq();
}
if (typeof THREE === 'undefined') { $('loading').textContent = 'ERROR: no se pudo cargar three.js'; }
else boot();
