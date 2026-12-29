/* ============================================================
   v18 · Solucionador automático
   Dos formas de meter tu cubo deshecho, el mismo solucionador:
   1) Cámara: enseñas cada cara y detecta los colores.
   2) A mano: pintas cada pegatina color a color.
   De ahí sale la solución óptima (2x2 y Skewb), casi óptima
   (3x3, Kociemba) o de pocos cortes (Square-1), animada en el 3D.
   Square-1 se mete a mano montando el cubo fantasma 3D capa a
   capa (abajo, centro, arriba) arrastrando piezas 3D de la
   bandeja. La cámara vale para 3x3, 2x2 y Skewb y captura sola:
   enseñas el cubo, cerca o lejos y donde sea en pantalla (la
   cara se localiza sola y se marca con un recuadro), lo vas
   girando y cada cara quieta y clara se guarda sin pulsar nada
   (botón manual de respaldo). La vista de cámara va en espejo
   (invertida horizontalmente) para mover el cubo de forma
   natural; al capturar se desinvierte el muestreo para que
   izquierda/derecha queden en su sitio.
   ============================================================ */
const SOLVER_FACES = ['U', 'R', 'F', 'D', 'L', 'B'];
const COLOR_NAMES = { U: 'Amarillo', D: 'Blanco', F: 'Verde', B: 'Azul', R: 'Naranja', L: 'Rojo' };
const FACE_NAMES = { U: 'arriba (amarillo)', D: 'abajo (blanco)', F: 'delante (verde)',
  B: 'detrás (azul)', R: 'derecha (naranja)', L: 'izquierda (rojo)' };

/* Iconos SVG del mismo estilo (trazo, currentColor), sin emojis. */
const SOLVER_ICONS = {
  camara: '<svg class="solver-way-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3l2-2.5h6L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.5" r="3.6"/></svg>',
  mano: '<svg class="solver-way-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4z"/></svg>'
};
const solverState = {
  cube: '3x3', mode: 'manual', paint: 'U',
  facelets: null,           /* {U:[...],...} 3x3 (9) o 2x2 (4) */
  sq1: { U: [], D: [], middleFlipped: false, middleChosen: false,
         step: 'D', selected: null, view: null },
  skewb: null,              /* plantilla Skewb {U:[centro,TL,TR,BR,BL],...} */
  cam: null,                /* {stream, step, samples:{}, centers:{}} */
  solution: null
};
function solverSolvedFacelets(cube) {
  const n = cube === '2x2' ? 4 : 9, out = {};
  SOLVER_FACES.forEach(f => { out[f] = Array(n).fill(f); });
  return out;
}
solverState.facelets = solverSolvedFacelets('3x3');
solverState.skewb = SkewbSolver.solvedFacelets();

function stopSolverCamera() {
  if (solverState.cam && solverState.cam.timer)
    clearInterval(solverState.cam.timer);
  if (solverState.cam && solverState.cam.stream)
    solverState.cam.stream.getTracks().forEach(t => t.stop());
  solverState.cam = null;
}

/* Desde la página de un cubo: abre el solucionador de ese cubo. */
function openSolverForCube(cube) {
  const st = solverState;
  stopSolverCamera();
  if ((cube === '3x3' || cube === '2x2') && st.cube !== cube)
    st.facelets = solverSolvedFacelets(cube);
  st.cube = cube;
  st.solution = null;
  if (cube === 'sq1') st.mode = 'manual';
}

function renderSolver(root) {
  /* Sin solución en pantalla no hay notación que leer:
     la leyenda fija vuelve al mostrarse la solución. */
  if (typeof setFixedLegend === 'function') setFixedLegend(null);
  stopSolverCamera();
  const st = solverState;
  /* La barra lateral sigue al cubo del solucionador. */
  if (typeof currentCube !== 'undefined' && currentCube !== st.cube) {
    currentCube = st.cube;
    if (typeof renderNav === 'function') renderNav();
  }
  root.innerHTML = `
    <div class="page-head"><h1>Solucionador</h1>
      <p>Mete tu cubo deshecho de una de las dos formas y te da la solución óptima animada.</p></div>
    <div class="seg solver-cubes" role="tablist" aria-label="Cubo">
      ${[['3x3', '3x3'], ['2x2', '2x2'], ['sq1', 'Square-1'], ['skewb', 'Skewb']].map(([id, label]) =>
        `<button data-solver-cube="${id}" class="${st.cube === id ? 'on' : ''}">${label}</button>`).join('')}
    </div>
    <div class="solver-ways">
      <button class="card solver-way ${st.mode === 'camara' ? 'on' : ''}" data-solver-mode="camara" ${st.cube === 'sq1' ? 'disabled' : ''}>
        <strong>${SOLVER_ICONS.camara}Con la cámara</strong>
        <span>${st.cube === 'sq1'
          ? 'En el Square-1 no se distingue bien la forma deformada: mételo a mano.'
          : 'Enseñas el cubo y lo vas girando: cada cara se guarda sola al quedarse quieta.'}</span>
      </button>
      <button class="card solver-way ${st.mode === 'manual' ? 'on' : ''}" data-solver-mode="manual">
        <strong>${SOLVER_ICONS.mano}A mano, color a color</strong>
        <span>${st.cube === 'sq1'
          ? 'Montas tu cubo capa a capa en el cubo fantasma 3D, arrastrando las piezas.'
          : st.cube === 'skewb'
          ? 'Pintas el rombo y los triángulos de cada cara en la plantilla.'
          : 'Pintas cada pegatina con su color en la plantilla.'}</span>
      </button>
    </div>
    <div id="solverBody"></div>
    <div id="solverResult"></div>`;
  $$('[data-solver-cube]', root).forEach(b => b.addEventListener('click', () => {
    stopSolverCamera();
    st.cube = b.dataset.solverCube;
    st.solution = null;
    if (st.cube === 'sq1') st.mode = 'manual';
    if (st.cube !== 'sq1' && st.cube !== 'skewb') st.facelets = solverSolvedFacelets(st.cube);
    renderSolver(root);
  }));
  $$('[data-solver-mode]', root).forEach(b => b.addEventListener('click', () => {
    if (b.disabled) return;
    stopSolverCamera();
    st.mode = b.dataset.solverMode;
    st.solution = null;
    renderSolver(root);
  }));
  const body = $('#solverBody', root);
  if (st.mode === 'camara' && st.cube !== 'sq1') renderSolverCamera(body);
  else if (st.cube === 'sq1') renderSolverSq1Manual(body);
  else if (st.cube === 'skewb') renderSolverSkewbManual(body);
  else renderSolverManual(body);
}

/* ---------------- A mano: 3x3 y 2x2 ---------------- */
function solverCounts() {
  const counts = {};
  SOLVER_FACES.forEach(f => solverState.facelets[f].forEach(c => { counts[c] = (counts[c] || 0) + 1; }));
  return counts;
}
function renderSolverManual(root) {
  const st = solverState, n = st.cube === '2x2' ? 2 : 3;
  const counts = solverCounts(), target = n === 2 ? 4 : 9;
  const netPos = { U: 'u', L: 'l', F: 'f', R: 'r', B: 'b', D: 'd' };
  root.innerHTML = `
    <div class="card">
      <p class="solver-hint">Coge el cubo con el <strong>amarillo arriba</strong> y el <strong>verde delante</strong>.
      Elige un color y toca cada pegatina para pintarla tal como está en tu cubo.
      ${n === 3 ? 'Los centros ya están fijos.' : 'En el 2x2 no hay centros: la cara de arriba es la que tengas hacia arriba al empezar.'}</p>
      <div class="solver-palette">
        ${SOLVER_FACES.map(f => `
          <button class="solver-swatch ${st.paint === f ? 'on' : ''}" data-paint="${f}"
            style="background:${COLORS[f]}" title="${COLOR_NAMES[f]}" aria-label="Pintar de ${COLOR_NAMES[f]}">
            <span class="solver-count ${counts[f] === target ? 'ok' : ''}">${counts[f] || 0}/${target}</span>
          </button>`).join('')}
      </div>
      <div class="solver-net">
        ${SOLVER_FACES.map(f => `
          <div class="solver-face" style="grid-area:${netPos[f]}">
            <div class="solver-face-name">${FACE_NAMES[f]}</div>
            <div class="solver-grid" style="grid-template-columns:repeat(${n},1fr)">
              ${st.facelets[f].map((c, i) => {
                const center = n === 3 && i === 4;
                return `<button class="solver-sticker ${center ? 'center' : ''}" data-face="${f}" data-i="${i}"
                  style="background:${COLORS[c]}" ${center ? 'disabled title="Centro fijo"' : ''}
                  aria-label="${FACE_NAMES[f]}, pegatina ${i + 1}: ${COLOR_NAMES[c]}"></button>`;
              }).join('')}
            </div>
          </div>`).join('')}
      </div>
      <div class="row solver-actions">
        <button class="btn" id="solverSolve">Resolver</button>
        <button class="btn plain" id="solverRandom">Mezcla de ejemplo</button>
        <button class="btn plain" id="solverClear">Empezar de cero</button>
      </div>
      <div id="solverErrors"></div>
    </div>`;
  $$('[data-paint]', root).forEach(b => b.addEventListener('click', () => {
    st.paint = b.dataset.paint;
    $$('[data-paint]', root).forEach(x => x.classList.toggle('on', x === b));
  }));
  $$('.solver-sticker:not(.center)', root).forEach(b => b.addEventListener('click', () => {
    st.facelets[b.dataset.face][+b.dataset.i] = st.paint;
    b.style.background = COLORS[st.paint];
    const c = solverCounts();
    $$('[data-paint]', root).forEach(x => {
      const el = $('.solver-count', x);
      el.textContent = `${c[x.dataset.paint] || 0}/${target}`;
      el.classList.toggle('ok', c[x.dataset.paint] === target);
    });
  }));
  $('#solverClear', root).addEventListener('click', () => {
    st.facelets = solverSolvedFacelets(st.cube); st.solution = null;
    renderSolver($('#content'));
  });
  $('#solverRandom', root).addEventListener('click', () => {
    const cube = new Cube();
    const faces = st.cube === '2x2' ? ['R', 'U', 'F'] : ['U', 'D', 'F', 'B', 'R', 'L'];
    let last = '';
    for (let i = 0; i < 25; i++) {
      let f; do { f = faces[Math.floor(Math.random() * faces.length)]; } while (f === last);
      last = f;
      cube.applyAlg(f + ['', "'", '2'][Math.floor(Math.random() * 3)]);
    }
    st.facelets = extractFacelets(cube, st.cube);
    st.solution = null;
    renderSolver($('#content'));
  });
  $('#solverSolve', root).addEventListener('click', () => solveCurrent());
}
function extractFacelets(cube, puzzle) {
  const out = {};
  SOLVER_FACES.forEach(f => {
    const flat = cube.face(f).flat();
    out[f] = puzzle === '2x2' ? [flat[0], flat[2], flat[6], flat[8]] : flat;
  });
  return out;
}

/* Reconstruye una instancia Cube desde las pegatinas, para animar
   la solución desde el estado exacto que ha metido el usuario. */
function cubeFromFacelets(facelets, puzzle) {
  const n = puzzle === '2x2' ? 2 : 3;
  const at = {}; /* "x,y,z|dx,dy,dz" -> letra */
  const dirs = { U: [0,1,0], D: [0,-1,0], F: [0,0,1], B: [0,0,-1], R: [1,0,0], L: [-1,0,0] };
  SOLVER_FACES.forEach(f => {
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      const a = n === 2 ? (c ? 1 : -1) : c - 1, b = n === 2 ? (r ? -1 : 1) : 1 - r;
      let pos;
      if (f === 'U') pos = [a, 1, -b];
      else if (f === 'D') pos = [a, -1, b];
      else if (f === 'F') pos = [a, b, 1];
      else if (f === 'B') pos = [-a, b, -1];
      else if (f === 'R') pos = [1, b, -a];
      else pos = [-1, b, a];
      at[pos.join(',') + '|' + dirs[f].join(',')] = facelets[f][r * n + c];
    }
  });
  /* Las 24 rotaciones del cubo */
  const rotations = [];
  const perms = [[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]];
  perms.forEach(p => {
    const parity = (p[0] > p[1]) + (p[0] > p[2]) + (p[1] > p[2]);
    for (let mask = 0; mask < 8; mask++) {
      const signs = [mask & 1 ? -1 : 1, mask & 2 ? -1 : 1, mask & 4 ? -1 : 1];
      const det = signs[0] * signs[1] * signs[2] * (parity % 2 ? -1 : 1);
      if (det !== 1) continue;
      const m = [[0,0,0],[0,0,0],[0,0,0]];
      for (let row = 0; row < 3; row++) m[row][p[row]] = signs[row];
      rotations.push(m);
    }
  });
  const cube = new Cube();
  cube.cubies.forEach(cu => {
    const isCorner = cu.home.every(v => v !== 0);
    if (puzzle === '2x2' && !isCorner) return;
    /* Colores que se ven en la posición donde está esta pieza: se
       busca la posición cuyas pegatinas son los colores de la pieza. */
    const homeColors = cu.home.map((v, axis) => {
      if (!v) return null;
      const d = [0,0,0]; d[axis] = v;
      return FACE_LETTER[d.join(',')];
    }).filter(Boolean).sort().join('');
    for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) {
      const pos = [x, y, z];
      if (pos.filter(v => v !== 0).length !== cu.home.filter(v => v !== 0).length) continue;
      const seen = [];
      pos.forEach((v, axis) => {
        if (!v) return;
        const d = [0,0,0]; d[axis] = v;
        seen.push(at[pos.join(',') + '|' + d.join(',')]);
      });
      if (seen.slice().sort().join('') !== homeColors) continue;
      /* Orientación que pone cada color mirando a su sitio */
      for (const m of rotations) {
        cu.pos = pos.slice(); cu.ori = m;
        let ok = true;
        pos.forEach((v, axis) => {
          if (!v) return;
          const d = [0,0,0]; d[axis] = v;
          if (cube.sticker(pos, d) !== at[pos.join(',') + '|' + d.join(',')]) ok = false;
        });
        if (ok) return;
      }
    }
  });
  return cube;
}

/* ---------------- Cámara: 3x3, 2x2 y Skewb ----------------
   Captura automática: basta enseñar el cubo e ir girándolo. La
   cara se localiza sola en la imagen (CubeCamera.detectFace),
   aunque se enseñe de lejos, pequeña o descentrada: el cuadrado
   guía es solo una referencia y el recuadro de color marca el
   cubo detectado, con la lectura de colores dentro. Cuando la
   cara está quieta (también el recuadro: si se desplaza o se
   acerca/aleja no cuenta) y los colores se leen con seguridad
   durante unos instantes, se guarda sola (destello y pitido
   corto) y pasa a la siguiente cara. Si no se ve el cubo, la
   cara es la misma que la anterior o la lectura es dudosa, no
   captura y lo dice. El botón de capturar a mano queda como
   respaldo (si no se detecta nada, lee el cuadrado guía). */
const CAM_STEPS = [
  { face: 'F', text: 'Cara delantera: amarillo arriba y verde mirando a la cámara.' },
  { face: 'R', text: 'Gira el cubo a la izquierda: ahora mira a la cámara la cara naranja, con el amarillo sigue arriba.' },
  { face: 'B', text: 'Sigue girando a la izquierda: cara azul a la cámara, amarillo arriba.' },
  { face: 'L', text: 'Sigue girando a la izquierda: cara roja a la cámara, amarillo arriba.' },
  { face: 'U', text: 'Vuelve a poner el verde delante y tumba el cubo hacia ti: cara amarilla a la cámara, con el verde abajo.' },
  { face: 'D', text: 'Por último, verde delante y tumba el cubo hacia atrás: cara blanca a la cámara, con el verde arriba.' }
];
const CAM_STEPS_SKEWB = [
  { face: 'F', label: 'Delante', text: 'Coge el Skewb como quieras, con una cara recta mirando a la cámara: esa será la de delante. Recuerda qué cara queda arriba y no la pierdas.' },
  { face: 'R', label: 'Derecha', text: 'Gira el cubo a la izquierda, sin tumbarlo: ahora mira a la cámara la cara que estaba a la derecha.' },
  { face: 'B', label: 'Detrás', text: 'Sigue girando a la izquierda: la cara de detrás, mirando a la cámara.' },
  { face: 'L', label: 'Izquierda', text: 'Sigue girando a la izquierda: la cara que estaba a la izquierda.' },
  { face: 'U', label: 'Arriba', text: 'Vuelve a la posición inicial y tumba el cubo hacia ti: la cara de arriba mirando a la cámara, con la de delante abajo en la imagen.' },
  { face: 'D', label: 'Abajo', text: 'Por último, posición inicial y tumba el cubo hacia atrás: la cara de abajo mirando a la cámara, con la de delante arriba en la imagen.' }
];
function camStepsFor(cube) { return cube === 'skewb' ? CAM_STEPS_SKEWB : CAM_STEPS; }
function renderSolverCamera(root) {
  const st = solverState;
  const isSkewb = st.cube === 'skewb';
  const n = st.cube === '2x2' ? 2 : 3;
  const steps = camStepsFor(st.cube);
  st.cam = { stream: null, step: 0, samples: {}, centers: {}, timer: null,
             auto: CubeCamera.createAutoCapture(), audio: null, busy: false,
             lastRect: null };
  const skewbPolys = (attr, style) => `
        <polygon ${attr}="0" ${style || ''} points="50,3 97,50 50,97 3,50"/>
        <polygon ${attr}="1" ${style || ''} points="3,3 50,3 3,50"/>
        <polygon ${attr}="2" ${style || ''} points="97,3 97,50 50,3"/>
        <polygon ${attr}="3" ${style || ''} points="97,97 50,97 97,50"/>
        <polygon ${attr}="4" ${style || ''} points="3,97 3,50 50,97"/>`;
  const overlay = isSkewb
    ? `<svg class="cam-skewb-grid" id="camGuide" viewBox="0 0 100 100" aria-hidden="true">${skewbPolys('data-cam-cell')}
      </svg>`
    : `<div class="cam-grid" id="camGuide" style="grid-template-columns:repeat(${n},1fr)">
        ${Array(n * n).fill(0).map((_, i) => `<span data-cam-cell="${i}"></span>`).join('')}
      </div>`;
  const detectPreview = isSkewb
    ? `<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"
         style="width:100%;height:100%;display:block">${skewbPolys('data-detect-cell',
           'style="fill:transparent;stroke:rgba(255,255,255,.35);stroke-width:1"')}
       </svg>`
    : `<div aria-hidden="true" style="width:100%;height:100%;display:grid;
         grid-template-columns:repeat(${n},1fr);grid-template-rows:repeat(${n},1fr)">
        ${Array(n * n).fill(0).map((_, i) =>
          `<span data-detect-cell="${i}" style="border:1px solid rgba(255,255,255,.35)"></span>`).join('')}
      </div>`;
  const detectBox = `<div id="camDetect" aria-hidden="true" style="position:absolute;
      display:none;z-index:2;pointer-events:none;border:3px solid var(--teal2,#14b8a6);
      border-radius:10px;box-shadow:0 0 0 1px rgba(0,0,0,.45),inset 0 0 0 1px rgba(0,0,0,.25);
      transition:left .13s linear,top .13s linear,width .13s linear,height .13s linear">
      ${detectPreview}</div>`;
  root.innerHTML = `
    <div class="card">
      <p class="solver-hint" id="camHint"></p>
      <div class="cam-wrap" id="camWrap">
        <video id="camVideo" playsinline muted></video>
        ${overlay}
        ${detectBox}
        <div class="cam-flash" id="camFlash" aria-hidden="true"></div>
      </div>
      <div class="cam-status" id="camStatus" role="status">
        Enciende la cámara, enseña el cubo y ve girándolo: cada cara se guarda sola al quedarse quieta.
      </div>
      <div class="cam-progress" aria-hidden="true"><div id="camProgressBar"></div></div>
      <div class="cam-steps">
        ${steps.map((s, i) => `<span class="cam-step" data-step="${i}">${s.label || COLOR_NAMES[s.face]}</span>`).join('')}
      </div>
      <div class="row solver-actions">
        <button class="btn" id="camStart">Encender cámara</button>
        <button class="btn plain" id="camShot" disabled>Capturar a mano</button>
        <button class="btn plain" id="camBack" disabled>Repetir anterior</button>
      </div>
      <div id="solverErrors"></div>
    </div>`;
  const video = $('#camVideo', root);
  const statusEl = $('#camStatus', root);
  const progressBar = $('#camProgressBar', root);
  const setStatus = (text, kind) => {
    statusEl.textContent = text;
    statusEl.dataset.kind = kind || '';
  };
  const rebuildAuto = needChange => {
    const captured = steps.slice(0, st.cam.step)
      .map(s => st.cam.keys && st.cam.keys[s.face]).filter(Boolean);
    st.cam.auto = CubeCamera.createAutoCapture({ captured, needChange: needChange || null });
  };
  st.cam.keys = {};
  const updateSteps = () => {
    $$('.cam-step', root).forEach((el, i) => {
      el.classList.toggle('done', i < st.cam.step);
      el.classList.toggle('now', i === st.cam.step);
    });
    const step = steps[st.cam.step];
    if (step) $('#camHint', root).innerHTML =
      `<strong>${st.cam.step + 1} de 6 · ${step.label || COLOR_NAMES[step.face]}.</strong> ${step.text}` +
      ` Enséñala frente a la cámara, cerca o lejos: la localizo sola y la marco con un recuadro. Buena luz y sin reflejos; la imagen va en espejo, como mirarte a ti mismo.`;
    $('#camBack', root).disabled = st.cam.step === 0;
    progressBar.style.width = '0%';
  };
  updateSteps();

  const beep = () => {
    try {
      st.cam.audio = st.cam.audio ||
        new (window.AudioContext || window.webkitAudioContext)();
      const ctx = st.cam.audio, osc = ctx.createOscillator(), gain = ctx.createGain();
      osc.frequency.value = 880; gain.gain.value = 0.08;
      osc.connect(gain); gain.connect(ctx.destination);
      osc.start(); gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.16);
      osc.stop(ctx.currentTime + 0.17);
    } catch (e) { /* sin sonido no pasa nada */ }
  };
  const flash = () => {
    const el = $('#camFlash', root);
    el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
  };

  /* Fotograma actual en espejo, como lo ve el usuario, y la
     región cuadrada central: es lo que se ve en pantalla (el
     vídeo va con object-fit:cover en un marco cuadrado), así
     que ahí se busca el cubo y sobre ella se dibuja el recuadro. */
  const grabFrame = () => {
    if (!video.videoWidth) return null;
    const scale = Math.min(1, 520 / Math.max(video.videoWidth, video.videoHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const side = Math.min(canvas.width, canvas.height);
    const region = { x: (canvas.width - side) / 2,
                     y: (canvas.height - side) / 2, size: side };
    return { img, region };
  };
  /* Muestras en orden de imagen (espejo) -> lectura completa:
     samples/letters ya desinvertidos al orden real de la cara y
     viewLetters en el orden que se ve, para pintar la vista
     previa sobre el recuadro tal como se ve el cubo. */
  const buildRead = (rawSamples, extra) => {
    const detailed = CubeCamera.classifyDetailed(rawSamples, calibration());
    const viewLetters = detailed.map(d => d.letter);
    const samples = isSkewb
      ? CubeCamera.unmirrorSkewbSamples(rawSamples)
      : CubeCamera.unmirrorSamples(rawSamples, n);
    if (n === 3) samples.center = rawSamples[4];
    const letters = isSkewb
      ? CubeCamera.unmirrorSkewbSamples(viewLetters)
      : CubeCamera.unmirrorSamples(viewLetters, n);
    return Object.assign({
      found: true, samples, letters, viewLetters,
      margin: Math.min(...detailed.map(d => d.margin)),
      maxDist: Math.max(...detailed.map(d => d.dist))
    }, extra || {});
  };
  /* Centros para calibrar: 3x3, el centro de cada cara; Skewb,
     los rombos ya capturados, asignados a su color. */
  const calibration = () => {
    if (st.cube === '3x3')
      return Object.keys(st.cam.centers).length ? st.cam.centers : null;
    if (isSkewb) {
      const centers = {};
      steps.slice(0, st.cam.step).forEach(s => {
        const sample = st.cam.samples[s.face] && st.cam.samples[s.face][0];
        if (!sample) return;
        const letter = CubeCamera.classify([sample], null)[0];
        if (!centers[letter]) centers[letter] = sample;
      });
      return Object.keys(centers).length >= 3 ? centers : null;
    }
    return null;
  };
  /* Lectura adaptativa: localiza la cara donde esté y del tamaño
     que sea. Sin detección devuelve {found:false}. */
  const readFace = () => {
    const frame = grabFrame();
    if (!frame) return null;
    const det = CubeCamera.detectFace(frame.img, isSkewb ? 'skewb' : n,
      calibration(), { region: frame.region, hint: st.cam.lastRect });
    if (!det || !det.rect) {
      st.cam.lastRect = null;
      return { found: false };
    }
    st.cam.lastRect = det.rect;
    return buildRead(det.samples, {
      rect: det.rect, region: frame.region, sizeRatio: det.sizeRatio
    });
  };
  /* Respaldo manual: si no se detecta el cubo, lee el cuadrado
     guía de siempre, para que el botón nunca se quede sin hacer
     nada si el usuario encuadra a la antigua. */
  const readFaceManual = () => {
    const read = readFace();
    if (!read || read.found) return read;
    const frame = grabFrame();
    if (!frame) return null;
    const side = frame.region.size * 0.82;
    const rect = { x: frame.region.x + (frame.region.size - side) / 2,
                   y: frame.region.y + (frame.region.size - side) / 2,
                   size: side };
    const raw = isSkewb ? CubeCamera.sampleSkewb(frame.img, rect)
                        : CubeCamera.sampleGrid(frame.img, rect, n);
    return buildRead(raw, { rect, region: frame.region, sizeRatio: 0.82 });
  };
  const paintPreview = viewLetters => {
    $$('[data-detect-cell]', root).forEach(el => {
      const letter = viewLetters[+el.dataset.detectCell];
      if (!letter) return;
      if (isSkewb) el.style.fill = COLORS[letter] + '30';
      else el.style.background = COLORS[letter] + '33';
    });
  };
  /* Recuadro sobre el cubo detectado, en % del marco cuadrado
     (la región buscada es justo lo que se ve). Al localizarlo la
     guía se atenúa: manda el recuadro. */
  const detectEl = $('#camDetect', root);
  const guideEl = $('#camGuide', root);
  if (guideEl) guideEl.style.transition = 'opacity .2s linear';
  const showDetectBox = read => {
    const pct = v => Math.max(-6, Math.min(106, v)) + '%';
    const wasHidden = detectEl.style.display === 'none' ||
                      !detectEl.style.display;
    if (wasHidden) detectEl.style.transition = 'none';
    detectEl.style.display = 'block';
    detectEl.style.left = pct((read.rect.x - read.region.x) / read.region.size * 100);
    detectEl.style.top = pct((read.rect.y - read.region.y) / read.region.size * 100);
    detectEl.style.width = pct(read.rect.size / read.region.size * 100);
    detectEl.style.height = pct(read.rect.size / read.region.size * 100);
    if (wasHidden) {
      void detectEl.offsetWidth;
      detectEl.style.transition =
        'left .13s linear,top .13s linear,width .13s linear,height .13s linear';
    }
    if (guideEl) guideEl.style.opacity = '.35';
  };
  const hideDetectBox = () => {
    detectEl.style.display = 'none';
    if (guideEl) guideEl.style.opacity = '1';
  };

  const finish = () => {
    if (isSkewb) {
      const centers = calibration();
      steps.forEach(s => {
        st.skewb[s.face] = CubeCamera.classify(st.cam.samples[s.face], centers);
      });
    } else {
      const centers = st.cube === '3x3' ? st.cam.centers : null;
      SOLVER_FACES.forEach(f => {
        st.facelets[f] = CubeCamera.classify(st.cam.samples[f], centers);
      });
    }
    stopSolverCamera();
    st.mode = 'manual';
    renderSolver($('#content'));
    toast('Caras capturadas: revisa los colores y pulsa Resolver');
  };
  const acceptFace = (read, automatic) => {
    const step = steps[st.cam.step];
    if (!step) return;
    st.cam.samples[step.face] = read.samples;
    st.cam.keys[step.face] = read.letters.join('');
    if (st.cube === '3x3' && read.samples.center)
      st.cam.centers[step.face] = read.samples.center;
    st.cam.step++;
    flash(); beep();
    if (st.cam.step >= steps.length) { finish(); return; }
    rebuildAuto({ key: read.letters.join(''), samples: read.samples });
    updateSteps();
    setStatus(`Cara guardada${automatic ? ' sola' : ''}. Gira el cubo a la siguiente y déjala quieta un instante.`, 'ok');
  };

  const analyse = () => {
    if (!st.cam || st.cam.busy || st.cam.step >= steps.length) return;
    st.cam.busy = true;
    try {
    const read = readFace();
    if (!read) return;
    if (!read.found) {
      st.cam.auto.reset();
      progressBar.style.width = '0%';
      hideDetectBox();
      setStatus('No veo el cubo entero: enséñalo frente a la cámara, aunque sea de lejos, con buena luz y la cara recta.', '');
      return;
    }
    showDetectBox(read);
    paintPreview(read.viewLetters);
    const step = steps[st.cam.step];
    /* En el 3x3 el centro dice qué cara es: si no es la que toca,
       no se guarda (es otra cara o la misma de antes). */
    if (st.cube === '3x3' && read.letters[4] !== step.face) {
      st.cam.auto.reset();
      progressBar.style.width = '0%';
      const done = steps.slice(0, st.cam.step).some(s => s.face === read.letters[4]);
      setStatus(done
        ? `Esa cara ya está guardada. Gira el cubo hasta la cara ${COLOR_NAMES[step.face].toLowerCase()}.`
        : `Esa es la cara ${COLOR_NAMES[read.letters[4]].toLowerCase()} y toca la ${COLOR_NAMES[step.face].toLowerCase()}.`, 'warn');
      return;
    }
    const res = st.cam.auto.push({
      letters: read.letters, samples: read.samples,
      margin: read.margin, maxDist: read.maxDist, now: performance.now(),
      rect: read.rect
    });
    progressBar.style.width = Math.round(res.progress * 100) + '%';
    if (res.status === 'capturada') acceptFace(read, true);
    else if (res.status === 'repetida')
      setStatus('Esa cara ya está guardada. Gira el cubo a la siguiente.', 'warn');
    else if (res.status === 'dudosa')
      setStatus(read.sizeRatio < 0.30
        ? 'Lo veo, pero muy lejos para leer los colores: acércalo un poco, con buena luz y sin reflejos.'
        : 'No leo bien los colores: más luz, sin reflejos y la cara recta frente a la cámara.', 'warn');
    else if (res.status === 'moviendo')
      setStatus('Gira el cubo y déjalo quieto un instante para guardar la cara.', '');
    else if (res.status === 'quieta')
      setStatus('Quieto ahí… guardando la cara.', 'ok');
    else
      setStatus('Cubo localizado: déjalo quieto un instante y se guarda solo.', '');
    } finally {
      if (st.cam) st.cam.busy = false;
    }
  };

  $('#camStart', root).addEventListener('click', async () => {
    const errBox = $('#solverErrors', root);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      errBox.innerHTML = `<div class="solver-error">Este navegador no deja usar la cámara desde un archivo local.
        Mete el cubo a mano, color a color: la solución sale igual de óptima.</div>`;
      return;
    }
    try {
      st.cam.stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 960 } }, audio: false
      });
    } catch (e) {
      try {
        st.cam.stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      } catch (e2) {
        errBox.innerHTML = `<div class="solver-error">No se pudo encender la cámara (${esc(e2.name || 'error')}).
          Revisa el permiso de cámara del navegador o mete el cubo a mano, color a color.</div>`;
        return;
      }
    }
    video.srcObject = st.cam.stream;
    /* No bloquear en play(): en algunos navegadores la promesa
       tarda o no resuelve; el análisis espera a que haya imagen. */
    video.play().catch(() => {});
    $('#camStart', root).disabled = true;
    $('#camShot', root).disabled = false;
    errBox.innerHTML = '';
    setStatus('Enseña la primera cara, cerca o lejos: la localizo y se guarda sola al quedarse quieta.', '');
    st.cam.timer = setInterval(analyse, 130);
  });
  $('#camBack', root).addEventListener('click', () => {
    if (st.cam.step > 0) {
      st.cam.step--;
      delete st.cam.samples[steps[st.cam.step].face];
      delete st.cam.keys[steps[st.cam.step].face];
      rebuildAuto(null);
      updateSteps();
      setStatus('Repite esa cara: déjala quieta un instante y se guarda sola.', '');
    }
  });
  $('#camShot', root).addEventListener('click', () => {
    const read = readFaceManual();
    if (read && read.found) {
      showDetectBox(read);
      paintPreview(read.viewLetters);
      acceptFace(read, false);
    }
  });
}


/* ---------------- A mano: Square-1, cubo fantasma por capas ----------------
   Sustituye a la antigua lista de piezas: el fantasma 3D cubre lo
   mismo y se entiende mejor. Se monta capa a capa (1 abajo,
   2 centro, 3 arriba) arrastrando piezas de la bandeja al hueco
   siguiente, que va en orden desde el frente hacia la derecha.
   También vale tocar una pieza y luego tocar el fantasma. */
const SQ1_PIECE_DEFS = (() => {
  const solved = new Sq1(), defs = [];
  ['U', 'D'].forEach(layer => {
    solved.layerPieces(layer).forEach(({ piece }) => defs.push(piece));
  });
  return defs;
})();
function sq1PieceLabel(p) {
  return (p.type === 'c' ? 'Esquina ' : 'Arista ') +
    [p.face].concat(p.sides).map(c => COLOR_NAMES[c].toLowerCase()).join('-');
}
function sq1PieceDef(id) { return SQ1_PIECE_DEFS.find(p => p.id === id); }
function sq1StateFromBuilder() {
  const b = solverState.sq1;
  const state = new Sq1();
  state.middleFlipped = b.middleFlipped;
  ['U', 'D'].forEach(layer => {
    const slots = [];
    b[layer].forEach(id => {
      const p = state.pieces[id];
      /* Si la pieza está en la capa contraria a su color, va
         volteada: sus laterales se invierten, como al cortar. */
      if (p.face !== layer) p.sides = p.sides.slice().reverse();
      for (let i = 0; i < p.width; i++) slots.push({ id, seg: i });
    });
    state[layer] = slots;
  });
  return state;
}
/* Pieza Square-1 en 3D para la bandeja: prisma con su forma real
   (esquina de 60° o arista de 30°), pegatina plana al 86 % como
   el resto de cubos, sin sombra alrededor. Las amarillas se ven
   desde arriba y las blancas desde abajo, tal como van en el
   cubo, para que el orden de los laterales sea el de la pieza
   real y no su espejo. */
function sq1Piece3D(p) {
  /* Huella como en el cubo resuelto: la esquina ocupa de una
     cara a la siguiente (dos laterales) y la arista, el centro
     de una cara (un lateral). */
  const foot0 = sq1Footprint(p.type === 'c' ? 1 : 0, p.width);
  const centerPhi = (p.type === 'c' ? 45 : 0) * SQ1_DEG;
  const foot = foot0.map(([x, z]) => {
    const r = Math.hypot(x, z) * 0.92;
    const phi = Math.atan2(x, z) - centerPhi;
    return [r * Math.sin(phi), r * Math.cos(phi)];
  });
  const yT = 0.38, yB = -0.38;
  const faces = [];
  faces.push({ pts: foot.map(([x, z]) => [x, yT, z]), hint: [0, 1, 0],
    color: p.face === 'U' ? COLORS[p.face] : null });
  faces.push({ pts: foot.map(([x, z]) => [x, yB, z]), hint: [0, -1, 0],
    color: p.face === 'D' ? COLORS[p.face] : null });
  let sideIdx = 0;
  for (let i = 0; i < foot.length; i++) {
    const a = foot[i], b = foot[(i + 1) % foot.length];
    const isSquareEdge = Math.hypot(a[0], a[1]) > 0.1 && Math.hypot(b[0], b[1]) > 0.1;
    const cx = foot.reduce((sum, pt) => sum + pt[0], 0) / foot.length;
    const cz = foot.reduce((sum, pt) => sum + pt[1], 0) / foot.length;
    faces.push({
      pts: [[a[0], yB, a[1]], [b[0], yB, b[1]], [b[0], yT, b[1]], [a[0], yT, a[1]]],
      hint: [(a[0] + b[0]) / 2 - cx, 0, (a[1] + b[1]) / 2 - cz],
      color: isSquareEdge ? COLORS[p.sides[sideIdx++]] : null
    });
  }
  const az = 0, el = (p.face === 'U' ? 36 : -36) * SQ1_DEG;
  const cam = [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)];
  let right = [cam[2], 0, -cam[0]];
  const rl = Math.hypot(right[0], right[2]) || 1;
  right = [right[0] / rl, 0, right[2] / rl];
  const up = [cam[1]*right[2] - cam[2]*right[1],
              cam[2]*right[0] - cam[0]*right[2],
              cam[0]*right[1] - cam[1]*right[0]];
  const scale = 46;
  const drawn = [];
  faces.forEach(face => {
    let nx = 0, ny = 0, nz = 0;
    for (let i = 0; i < face.pts.length; i++) {
      const a = face.pts[i], b = face.pts[(i + 1) % face.pts.length];
      nx += (a[1] - b[1]) * (a[2] + b[2]);
      ny += (a[2] - b[2]) * (a[0] + b[0]);
      nz += (a[0] - b[0]) * (a[1] + b[1]);
    }
    const nl = Math.hypot(nx, ny, nz) || 1;
    let normal = [nx / nl, ny / nl, nz / nl];
    /* Normal hacia fuera según la pista; si mira lejos de la
       cámara, la cara está detrás y no se dibuja. */
    if (normal[0]*face.hint[0] + normal[1]*face.hint[1] +
        normal[2]*face.hint[2] < 0) normal = normal.map(v => -v);
    if (normal[0]*cam[0] + normal[1]*cam[1] + normal[2]*cam[2] <= 0.002) return;
    const depth = Math.min(...face.pts.map(pt =>
      pt[0]*cam[0] + pt[1]*cam[1] + pt[2]*cam[2]));
    const pts2 = face.pts.map(pt => [
      (pt[0]*right[0] + pt[1]*right[1] + pt[2]*right[2]) * scale,
      -(pt[0]*up[0] + pt[1]*up[1] + pt[2]*up[2]) * scale
    ]);
    drawn.push({ pts2, color: face.color, depth });
  });
  drawn.sort((a, b) => a.depth - b.depth);
  const poly = pts => pts.map(pt => pt.map(v => v.toFixed(1)).join(',')).join(' ');
  let g = '';
  drawn.forEach(f => {
    g += `<polygon points="${poly(f.pts2)}" fill="#20262a" stroke="#20262a" stroke-linejoin="round"/>`;
    if (f.color) {
      const gx = f.pts2.reduce((sum, pt) => sum + pt[0], 0) / f.pts2.length;
      const gy = f.pts2.reduce((sum, pt) => sum + pt[1], 0) / f.pts2.length;
      const inset = f.pts2.map(([x, y]) => [gx + (x - gx) * 0.86, gy + (y - gy) * 0.86]);
      g += `<polygon points="${poly(inset)}" fill="${f.color}" stroke="none" stroke-linejoin="round"/>`;
    }
  });
  return `<svg class="ghost-piece-3d" viewBox="-56 -56 112 112" aria-hidden="true">${g}</svg>`;
}
const SQ1_GHOST_STEPS = [
  { id: 'D', label: '1 · Abajo', view: [32, -34],
    hint: 'Capa de abajo: gira esa capa hasta que ninguna esquina cruce el frente. Arrastra las piezas al fantasma en orden, empezando por la del frente y siguiendo hacia la derecha, tal como están en tu cubo.' },
  { id: 'M', label: '2 · Centro', view: [32, 6],
    hint: 'Capa del centro: ¿sobresale por un lado, como una «barriga», o está normal?' },
  { id: 'U', label: '3 · Arriba', view: [32, 30],
    hint: 'Capa de arriba: gira esa capa hasta que ninguna esquina cruce el frente. Arrastra las piezas que quedan en orden, desde el frente hacia la derecha.' }
];
function renderSolverSq1Manual(root) {
  const st = solverState, b = st.sq1;
  if (!b.step) b.step = 'D';
  const widthOf = layer => b[layer].reduce((sum, id) => sum + sq1PieceDef(id).width, 0);
  const usedSet = () => new Set(b.U.concat(b.D));
  const isComplete = () => widthOf('U') === 12 && widthOf('D') === 12 &&
    usedSet().size === 16 && b.middleChosen;
  const stepDone = id => id === 'M' ? b.middleChosen : widthOf(id) === 12;

  root.innerHTML = `
    <div class="card">
      <p class="solver-hint" id="ghostHint"></p>
      <div class="seg ghost-steps" role="tablist" aria-label="Capa">
        ${SQ1_GHOST_STEPS.map(s => `<button data-ghost-step="${s.id}"></button>`).join('')}
      </div>
      <div class="ghost-layout">
        <div class="ghost-stage" id="ghostStage">
          <div class="ghost-3d" id="ghost3d"></div>
          <div class="ghost-front">▼ frente</div>
          <div class="ghost-placed" id="ghostPlaced"></div>
        </div>
        <div class="ghost-side">
          <div id="ghostTrayWrap">
            <div class="ghost-tray-head">Piezas que quedan <span class="muted small">arrastra una al cubo, o tócala y luego toca el cubo</span></div>
            <div class="ghost-tray" id="ghostTray"></div>
          </div>
          <div id="ghostMiddleWrap" hidden>
            <div class="ghost-tray-head">Capa del centro</div>
            <div class="ghost-middle-opts">
              <button class="card ghost-middle-opt" data-middle="normal">
                <strong>Normal</strong><span>La capa del centro encaja con el resto, sin sobresalir.</span>
              </button>
              <button class="card ghost-middle-opt" data-middle="flipped">
                <strong>Girada · barriga</strong><span>La capa del centro sobresale por un lado.</span>
              </button>
            </div>
          </div>
        </div>
      </div>
      <div id="ghostPreview"></div>
      <div class="row solver-actions">
        <button class="btn plain" id="ghostBack">← Capa anterior</button>
        <button class="btn plain" id="ghostNext">Capa siguiente →</button>
        <button class="btn" id="solverSolve">Resolver</button>
        <button class="btn plain" id="solverRandom">Mezcla de ejemplo</button>
        <button class="btn plain" id="solverClear">Empezar de cero</button>
      </div>
      <div id="solverErrors"></div>
    </div>`;

  const view = new Sq1View($('#ghost3d', root), { width: 360, height: 320 });
  if (b.view) { view.az = b.view[0]; view.el = b.view[1]; }
  view.onViewChange = (az, el) => { b.view = [az, el]; };
  const stage = $('#ghostStage', root);

  function placedList() {
    const out = [];
    ['D', 'U'].forEach(layer => {
      let start = 0;
      b[layer].forEach(id => {
        const w = sq1PieceDef(id).width;
        out.push({ id, layer, start, width: w });
        start += w;
      });
    });
    return out;
  }
  function update(tween) {
    const step = SQ1_GHOST_STEPS.find(s => s.id === b.step);
    $('#ghostHint', root).textContent = step.hint;
    $$('[data-ghost-step]', root).forEach(btn => {
      const s = SQ1_GHOST_STEPS.find(x => x.id === btn.dataset.ghostStep);
      const done = stepDone(s.id);
      btn.className = b.step === s.id ? 'on' : '';
      btn.textContent = s.label + (done ? ' · hecha' : s.id === 'M' ? '' : ` · ${widthOf(s.id)}/12`);
    });
    /* Fantasma 3D */
    const cur = b.step === 'M' ? null : b.step;
    const sel = b.selected ? sq1PieceDef(b.selected) : null;
    const highlight = cur && widthOf(cur) < 12
      ? { layer: cur, start: widthOf(cur), width: sel ? sel.width : 1 } : null;
    view.setGhost(placedList(),
      b.middleChosen ? (b.middleFlipped ? 'flipped' : 'normal') : null,
      b.step, highlight);
    if (tween) view.tweenView(step.view[0], step.view[1]);
    else view.render();
    /* Bandeja / centro */
    $('#ghostTrayWrap', root).hidden = b.step === 'M';
    $('#ghostMiddleWrap', root).hidden = b.step !== 'M';
    if (b.step === 'M') {
      $$('[data-middle]', root).forEach(btn => {
        btn.classList.toggle('on', b.middleChosen &&
          (btn.dataset.middle === 'flipped') === b.middleFlipped);
      });
    } else {
      const used = usedSet(), room = 12 - widthOf(b.step);
      /* Bandeja ordenada: primero las piezas de la capa en curso,
         esquinas juntas y aristas juntas, y dentro por el orden
         de colores alrededor del cubo. Sin recuadro ni nombres:
         cada pieza se reconoce por su forma 3D y sus colores. */
      const ring = { F: 0, R: 1, B: 2, L: 3 };
      const trayGroups = [];
      [b.step, b.step === 'D' ? 'U' : 'D'].forEach(face => {
        [['c', 'Esquinas'], ['e', 'Aristas']].forEach(([type, label]) => {
          const pieces = SQ1_PIECE_DEFS
            .filter(p => !used.has(p.id) && p.face === face && p.type === type)
            .sort((x, y) => ring[x.sides[0]] - ring[y.sides[0]]);
          if (pieces.length)
            trayGroups.push({ label: `${label} · ${COLOR_NAMES[face].toLowerCase()}`, pieces });
        });
      });
      $('#ghostTray', root).innerHTML = trayGroups.map(group => `
        <div class="ghost-tray-group">${group.label}</div>
        ${group.pieces.map(p => `
          <button class="ghost-piece ${b.selected === p.id ? 'selected' : ''}"
            data-piece="${p.id}" ${p.width > room ? 'disabled title="Ya no cabe en esta capa"' : ''}
            aria-label="${sq1PieceLabel(p)}" title="${sq1PieceLabel(p)}">
            ${sq1Piece3D(p)}
          </button>`).join('')}`).join('') ||
        '<span class="muted small">No quedan piezas.</span>';
      bindTray();
    }
    /* Piezas colocadas en la capa en curso, para quitarlas */
    const placedBox = $('#ghostPlaced', root);
    if (cur && b[cur].length) {
      placedBox.innerHTML = b[cur].map((id, i) => {
        const p = sq1PieceDef(id);
        return `<button class="ghost-placed-chip" data-remove="${i}"
          title="Quitar ${sq1PieceLabel(p)}" aria-label="Quitar ${sq1PieceLabel(p)}">
          ${sq1Piece3D(p)}<span aria-hidden="true">×</span></button>`;
      }).join('');
      $$('[data-remove]', placedBox).forEach(btn =>
        btn.addEventListener('click', () => {
          b[cur].splice(+btn.dataset.remove, 1);
          b.selected = null; update(false);
        }));
    } else {
      placedBox.innerHTML = cur
        ? '<span class="muted small">El hueco resaltado es el siguiente, desde el frente.</span>' : '';
    }
    /* Vista previa y botones */
    $('#ghostPreview', root).innerHTML = isComplete()
      ? `<div class="sq1-preview">${sq1DiagramSVG(sq1StateFromBuilder(), 150)}</div>` : '';
    const idx = SQ1_GHOST_STEPS.findIndex(s => s.id === b.step);
    $('#ghostBack', root).disabled = idx === 0;
    $('#ghostNext', root).disabled = idx === 2 || !stepDone(b.step);
    const solveBtn = $('#solverSolve', root);
    solveBtn.disabled = !isComplete();
    solveBtn.textContent = isComplete() ? 'Resolver'
      : `Resolver · faltan ${16 - usedSet().size} piezas${b.middleChosen ? '' : ' y el centro'}`;
  }

  function place(id) {
    if (b.step === 'M') return;
    const p = sq1PieceDef(id);
    if (usedSet().has(id)) return;
    if (widthOf(b.step) + p.width > 12) { toast('Esa pieza ya no cabe en esta capa'); return; }
    b[b.step].push(id);
    b.selected = null;
    let tween = false;
    if (widthOf(b.step) === 12 && b.step === 'D') { b.step = 'M'; tween = true; }
    else if (widthOf(b.step) === 12 && b.step === 'U' && !b.middleChosen) {
      b.step = 'M'; tween = true;
    }
    update(tween);
    if (isComplete()) toast('Cubo montado: pulsa Resolver');
  }

  function bindTray() {
    $$('[data-piece]', root).forEach(btn => {
      btn.addEventListener('pointerdown', e => {
        if (btn.disabled) return;
        /* Con el dedo: que arrastrar la pieza no mueva la página
           (touch-action:none en CSS) ni seleccione texto. */
        e.preventDefault();
        const id = btn.dataset.piece;
        const x0 = e.clientX, y0 = e.clientY;
        let clone = null, moved = false;
        const move = ev => {
          if (!moved && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 7) return;
          if (!clone) {
            moved = true;
            clone = btn.cloneNode(true);
            clone.className = 'ghost-piece drag-clone';
            clone.style.width = btn.offsetWidth + 'px';
            document.body.appendChild(clone);
            btn.classList.add('dragging');
          }
          clone.style.left = (ev.clientX - clone.offsetWidth / 2) + 'px';
          clone.style.top = (ev.clientY - clone.offsetHeight / 2) + 'px';
          const r = stage.getBoundingClientRect();
          stage.classList.toggle('drop-hot',
            ev.clientX >= r.left && ev.clientX <= r.right &&
            ev.clientY >= r.top && ev.clientY <= r.bottom);
        };
        const up = ev => {
          document.removeEventListener('pointermove', move);
          document.removeEventListener('pointerup', up);
          document.removeEventListener('pointercancel', cancel);
          stage.classList.remove('drop-hot');
          if (clone) {
            const r = stage.getBoundingClientRect();
            const over = ev.clientX >= r.left && ev.clientX <= r.right &&
              ev.clientY >= r.top && ev.clientY <= r.bottom;
            clone.remove();
            btn.classList.remove('dragging');
            if (over) place(id);
          } else {
            /* Toque sin arrastrar: seleccionar / deseleccionar */
            b.selected = b.selected === id ? null : id;
            update(false);
          }
        };
        /* Si el navegador cancela el gesto (p. ej. llamada o
           gesto del sistema), se limpia el clon sin colocar. */
        const cancel = () => {
          document.removeEventListener('pointermove', move);
          document.removeEventListener('pointerup', up);
          document.removeEventListener('pointercancel', cancel);
          stage.classList.remove('drop-hot');
          if (clone) clone.remove();
          btn.classList.remove('dragging');
        };
        document.addEventListener('pointermove', move);
        document.addEventListener('pointerup', up);
        document.addEventListener('pointercancel', cancel);
      });
    });
  }

  /* Tocar el fantasma coloca la pieza seleccionada (si no se ha
     arrastrado la vista para girarla). */
  let downAt = null;
  stage.addEventListener('pointerdown', e => { downAt = [e.clientX, e.clientY]; });
  stage.addEventListener('pointerup', e => {
    if (!downAt || !b.selected) return;
    const dist = Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]);
    downAt = null;
    if (dist < 6 && !e.target.closest('[data-remove]')) place(b.selected);
  });

  $$('[data-ghost-step]', root).forEach(btn =>
    btn.addEventListener('click', () => {
      b.step = btn.dataset.ghostStep; b.selected = null; update(true);
    }));
  $$('[data-middle]', root).forEach(btn =>
    btn.addEventListener('click', () => {
      b.middleFlipped = btn.dataset.middle === 'flipped';
      b.middleChosen = true;
      update(false);
    }));
  $('#ghostBack', root).addEventListener('click', () => {
    const idx = SQ1_GHOST_STEPS.findIndex(s => s.id === b.step);
    if (idx > 0) { b.step = SQ1_GHOST_STEPS[idx - 1].id; b.selected = null; update(true); }
  });
  $('#ghostNext', root).addEventListener('click', () => {
    const idx = SQ1_GHOST_STEPS.findIndex(s => s.id === b.step);
    if (idx < 2) { b.step = SQ1_GHOST_STEPS[idx + 1].id; b.selected = null; update(true); }
  });
  $('#solverClear', root).addEventListener('click', () => {
    st.sq1 = { U: [], D: [], middleFlipped: false, middleChosen: false,
               step: 'D', selected: null, view: null };
    st.solution = null; renderSolver($('#content'));
  });
  $('#solverRandom', root).addEventListener('click', () => {
    const state = new Sq1();
    for (let i = 0; i < 12; i++) {
      let guard = 0;
      while (guard++ < 200) {
        const a = Math.floor(Math.random() * 12) - 5;
        const bb = Math.floor(Math.random() * 12) - 5;
        const t = state.clone().rotate(a, bb);
        if (t.canSlice()) { state.rotate(a, bb); break; }
      }
      if (state.canSlice()) state.slice();
    }
    ['U', 'D'].forEach(layer => {
      let guard = 0;
      while (guard++ < 12) {
        const sl = state[layer];
        if (sl[11].id !== sl[0].id) break;
        if (layer === 'U') state.rotate(1, 0); else state.rotate(0, -1);
      }
    });
    st.sq1 = {
      U: state.layerPieces('U').sort((x, y) => x.start - y.start).map(x => x.piece.id),
      D: state.layerPieces('D').sort((x, y) => x.start - y.start).map(x => x.piece.id),
      middleFlipped: state.middleFlipped, middleChosen: true,
      step: 'U', selected: null, view: null
    };
    st.solution = null;
    renderSolver($('#content'));
  });
  $('#solverSolve', root).addEventListener('click', () => solveCurrent());
  update(true);
}


/* ---------------- A mano: Skewb en plantilla ---------------- */
function skewbSolverCounts() {
  const counts = {};
  SOLVER_FACES.forEach(f => solverState.skewb[f].forEach(c => { counts[c] = (counts[c] || 0) + 1; }));
  return counts;
}
function skewbSolverPoly(pts, fill, face, i) {
  const gx = pts.reduce((a, p) => a + p[0], 0) / pts.length;
  const gy = pts.reduce((a, p) => a + p[1], 0) / pts.length;
  const inset = pts.map(([x, y]) => [gx + (x - gx) * 0.88, gy + (y - gy) * 0.88]);
  return `<polygon class="skewb-solver-sticker" data-skewb-face="${face}" data-i="${i}"
    points="${inset.map(p => p.map(v => v.toFixed(1)).join(',')).join(' ')}"
    fill="${fill}" stroke="rgba(0,0,0,.28)" stroke-width="1" stroke-linejoin="round"
    role="button" tabindex="0" aria-label="${FACE_NAMES[face]}, pegatina ${i + 1}"/>`;
}
function skewbSolverFace(face) {
  const fl = solverState.skewb[face];
  const corners = [
    [[4,4],[50,4],[4,50]], [[96,4],[96,50],[50,4]],
    [[96,96],[50,96],[96,50]], [[4,96],[4,50],[50,96]]
  ];
  return `<svg viewBox="0 0 100 100" class="skewb-solver-face" role="group" aria-label="Cara ${FACE_NAMES[face]}">
    <rect x="2" y="2" width="96" height="96" rx="9" fill="#20262a"/>
    ${skewbSolverPoly([[50,4],[96,50],[50,96],[4,50]], COLORS[fl[0]], face, 0)}
    ${corners.map((pts, i) => skewbSolverPoly(pts, COLORS[fl[i + 1]], face, i + 1)).join('')}
  </svg>`;
}
function renderSolverSkewbManual(root) {
  const st = solverState;
  const counts = skewbSolverCounts(), target = 5;
  const netPos = { U: 'u', L: 'l', F: 'f', R: 'r', B: 'b', D: 'd' };
  root.innerHTML = `
    <div class="card">
      <p class="solver-hint">Coge el Skewb como quieras y <strong>no lo gires</strong> mientras lo metes:
      pinta el rombo y los 4 triángulos de cada cara tal como están, siguiendo la plantilla
      (arriba, delante, derecha, detrás, izquierda y abajo; la de abajo va dibujada con el borde delantero arriba).
      Cada color tiene que salir 5 veces.</p>
      <div class="solver-palette">
        ${SOLVER_FACES.map(f => `
          <button class="solver-swatch ${st.paint === f ? 'on' : ''}" data-paint="${f}"
            style="background:${COLORS[f]}" title="${COLOR_NAMES[f]}" aria-label="Pintar de ${COLOR_NAMES[f]}">
            <span class="solver-count ${counts[f] === target ? 'ok' : ''}">${counts[f] || 0}/${target}</span>
          </button>`).join('')}
      </div>
      <div class="solver-net">
        ${SOLVER_FACES.map(f => `
          <div class="solver-face" style="grid-area:${netPos[f]}">
            <div class="solver-face-name">${FACE_NAMES[f]}</div>
            ${skewbSolverFace(f)}
          </div>`).join('')}
      </div>
      <div class="row solver-actions">
        <button class="btn" id="solverSolve">Resolver</button>
        <button class="btn plain" id="solverRandom">Mezcla de ejemplo</button>
        <button class="btn plain" id="solverClear">Empezar de cero</button>
      </div>
      <div id="solverErrors"></div>
    </div>`;
  $$('[data-paint]', root).forEach(b => b.addEventListener('click', () => {
    st.paint = b.dataset.paint;
    $$('[data-paint]', root).forEach(x => x.classList.toggle('on', x === b));
  }));
  const paintSticker = el => {
    st.skewb[el.dataset.skewbFace][+el.dataset.i] = st.paint;
    el.setAttribute('fill', COLORS[st.paint]);
    const c = skewbSolverCounts();
    $$('[data-paint]', root).forEach(x => {
      const badge = $('.solver-count', x);
      badge.textContent = `${c[x.dataset.paint] || 0}/${target}`;
      badge.classList.toggle('ok', c[x.dataset.paint] === target);
    });
  };
  $$('.skewb-solver-sticker', root).forEach(el => {
    el.addEventListener('click', () => paintSticker(el));
    el.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); paintSticker(el); }
    });
  });
  $('#solverClear', root).addEventListener('click', () => {
    st.skewb = SkewbSolver.solvedFacelets(); st.solution = null;
    renderSolver($('#content'));
  });
  $('#solverRandom', root).addEventListener('click', () => {
    const state = new Skewb();
    let last = '';
    for (let i = 0; i < 25; i++) {
      let f; do { f = 'RLUB'[Math.floor(Math.random() * 4)]; } while (f === last);
      last = f;
      state.applyAlg(f + (Math.random() < 0.5 ? "'" : ''));
    }
    st.skewb = SkewbSolver.faceletsFromState(state);
    st.solution = null;
    renderSolver($('#content'));
  });
  $('#solverSolve', root).addEventListener('click', () => solveCurrent());
}

/* ---------------- Resolver y mostrar la solución ---------------- */
function solverShowErrors(errors) {
  const box = $('#solverErrors');
  if (box) box.innerHTML = errors.map(e => `<div class="solver-error">${esc(e)}</div>`).join('');
}
function solveCurrent() {
  const st = solverState;
  const result = $('#solverResult');
  solverShowErrors([]);
  result.innerHTML = `<div class="card mt"><strong>Resolviendo…</strong>
    <span class="muted">Buscando la solución más corta.</span></div>`;
  setTimeout(() => {
    try {
      if (st.cube === 'skewb') {
        const errors = SkewbSolver.validate(st.skewb);
        if (errors.length) { result.innerHTML = ''; solverShowErrors(errors); return; }
        const state = SkewbSolver.stateFromFacelets(st.skewb);
        const sol = SkewbSolver.solve(state);
        if (!sol) {
          result.innerHTML = '';
          solverShowErrors(['Ese estado es imposible en un Skewb real: alguna esquina está girada en su sitio o dos piezas están intercambiadas. Revisa los colores de la plantilla.']);
          return;
        }
        showSolution({
          notation: sol.moves.join(' '),
          meta: sol.moves.length === 0 ? 'Ya está resuelto'
            : `${sol.moves.length} movimientos · solución óptima`,
          grip: 'Pon la esquina amarillo-verde-naranja arriba-delante-derecha (amarillo arriba, verde delante) y sigue la animación paso a paso.',
          playerOpts: { puzzle: 'skewb', alg: sol.moves.join(' '), initial: state }
        });
      } else if (st.cube === 'sq1') {
        const state = sq1StateFromBuilder();
        const errors = Sq1Solver.validate(state);
        if (errors.length) { result.innerHTML = ''; solverShowErrors(errors); return; }
        const sol = Sq1Solver.solve(state);
        showSolution({
          notation: sol.notation,
          meta: `${sol.slices} cortes · solución de pocos cortes, casi óptima`,
          playerOpts: { puzzle: 'sq1', alg: sol.notation, initial: state }
        });
      } else {
        const validate = st.cube === '2x2' ? CubeSolver.validate2 : CubeSolver.validate3;
        const errors = validate(st.facelets);
        if (errors.length) { result.innerHTML = ''; solverShowErrors(errors); return; }
        const sol = st.cube === '2x2' ? CubeSolver.solve2(st.facelets) : CubeSolver.solve3(st.facelets);
        const initial = cubeFromFacelets(st.facelets, st.cube);
        showSolution({
          notation: sol.moves.join(' '),
          meta: sol.moves.length === 0 ? 'Ya está resuelto'
            : `${sol.moves.length} movimientos · ${st.cube === '2x2' ? 'solución óptima' : 'solución casi óptima (Kociemba)'}`,
          playerOpts: { puzzle: st.cube, alg: sol.moves.join(' '), initial }
        });
      }
    } catch (e) {
      result.innerHTML = '';
      solverShowErrors([e.message || 'Ese estado no se puede resolver: revisa los colores.']);
    }
  }, 60);
}
function showSolution({ notation, meta, playerOpts, grip }) {
  const result = $('#solverResult');
  /* Disparadores con el mismo marcado que tarjetas, ficha y
     entrenador: algHTML (app.js) marca cada grupo solo con su
     color (.trigger-group.tg-<familia>), sin el nombre dentro;
     el nombre de cada color va aparte en la leyenda fija
     abajo a la derecha. Los chips del reproductor llevan solo el
     color. La secuencia no cambia: copiar y animar usan la
     notación plana. */
  result.innerHTML = `
    <div class="card mt solver-solution">
      <div class="eyebrow">Solución</div>
      <div class="alg-big solver-alg" aria-label="Solución: ${esc(notation || 'ya está resuelto')}">${notation ? algHTML(notation, playerOpts.puzzle) : '—'}</div>
      ${notation ? algTriggerNamesHTML(notation, playerOpts.puzzle) : ''}
      <p class="muted small">${esc(meta)}. ${grip ? esc(grip)
        : 'Coge tu cubo como lo has metido ' +
          (playerOpts.puzzle === 'sq1' ? '' : '(amarillo arriba, verde delante)') +
          ' y sigue la animación paso a paso.'}</p>
      <div id="solverPlayer"></div>
      <div class="row solver-actions">
        <button class="btn plain" id="solverCopy">Copiar solución</button>
      </div>
    </div>`;
  if (activePlayer) activePlayer.stop();
  activePlayer = makePlayer($('#solverPlayer', result), playerOpts);
  $('#solverCopy', result).addEventListener('click', () => copyText(notation, 'Solución copiada'));
  result.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
