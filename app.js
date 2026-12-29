'use strict';
/* Cubo de Rubik rápido — app local para PC. Sin dependencias.
   Progreso en localStorage de este navegador. */
const { Cube, COLORS, parseAlg, invertAlg, MOVES, matMul, rotMatAngle } = window.CubeEngine;
const D = window.CubeData;
const $ = (s, el) => (el || document).querySelector(s);
const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

/* Iconos SVG del mismo estilo (trazo o relleno currentColor),
   sin emojis en la interfaz. */
const svgIcon = (paths, filled) =>
  `<svg class="ui-icon" viewBox="0 0 24 24" ${filled ? 'fill="currentColor"' :
    'fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"'} aria-hidden="true">${paths}</svg>`;
const ICONS = {
  reset: svgIcon('<path d="M6 5v14"/><path d="M19 5v14l-9-7z" fill="currentColor" stroke="none"/>'),
  back: svgIcon('<path d="M17 5v14L8 12z" fill="currentColor" stroke="none"/>'),
  play: svgIcon('<path d="M8 5v14l11-7z" fill="currentColor" stroke="none"/>'),
  pause: svgIcon('<path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" fill="currentColor" stroke="none"/>'),
  step: svgIcon('<path d="M6 5v14l9-7z" fill="currentColor" stroke="none"/><path d="M18 5v14"/>'),
  star: svgIcon('<path d="M12 3.6l2.5 5.2 5.7.7-4.2 4 1.1 5.6-5.1-2.8-5.1 2.8L8 13.5 3.8 9.5l5.7-.7z"/>', true),
  close: svgIcon('<path d="M6 6l12 12M18 6L6 18"/>')
};

/* Algoritmo con los disparadores reconocidos marcados solo
   por color, sin el nombre dentro de la pastilla: se ve de un
   vistazo qué bloque es cada grupo y la secuencia se lee
   seguida y limpia. El nombre de cada color va aparte, en la
   leyenda (triggerLegendHTML / algTriggerNamesHTML y la
   sección Disparadores de Notación). Solo presentación: los
   movimientos son los mismos. El color es por familia y es el
   mismo en tarjetas, ficha, entrenador, reproductor y
   solucionador (todo pasa por algHTML / moveChipsHTML). */
function triggerFamily(name) {
  if (name.startsWith('Sexy')) return 'sexy';
  if (name.startsWith('Sledgehammer')) return 'sledge';
  if (name.startsWith('Hedgeslammer')) return 'hedge';
  if (name === 'Sune' || name === 'Anti-Sune') return 'sune';
  if (name === 'Insertar pareja') return 'insert';
  if (name === 'M2') return 'm2';
  return 'otro';
}
/* Leyenda de colores: familia -> nombre que se lee aparte.
   El orden es el de la leyenda completa de Notación. */
const TRIGGER_LEGEND = [
  ['sexy', 'Sexy move'],
  ['sledge', 'Sledgehammer'],
  ['hedge', 'Hedgeslammer'],
  ['sune', 'Sune / Anti-Sune'],
  ['insert', 'Insertar pareja'],
  ['otro', 'Niklas'],
  ['m2', 'M2 · Square-1']
];
function triggerLegendHTML(items) {
  if (!items.length) return '';
  return `<div class="trigger-legend" aria-label="Leyenda de colores de los disparadores">` +
    items.map(([fam, label]) =>
      `<span class="trigger-legend-item"><span class="trigger-swatch tg-${fam}" aria-hidden="true"></span>${esc(label)}</span>`
    ).join('') + `</div>`;
}
/* Leyenda fija abajo a la derecha (v22): no se va al hacer
   scroll y solo aparece donde hay algoritmos que leer
   (nivel, entrenador, ficha y solución del solucionador).
   En inicio, página de cubo, cronómetro, ajustes y Notación
   (que ya lleva la leyenda completa en su sección) no se
   muestra. Sustituye a las leyendas sueltas de antes. */
function legendForCube(cube) {
  return TRIGGER_LEGEND.filter(([fam]) =>
    cube === 'sq1' ? fam === 'm2'
    : cube === 'skewb' ? (fam === 'sledge' || fam === 'hedge')
    : fam !== 'm2');
}
function setFixedLegend(items) {
  const box = document.getElementById('triggerLegendFixed');
  if (!box) return;
  if (!items || !items.length) {
    box.classList.remove('show');
    box.setAttribute('aria-hidden', 'true');
    return;
  }
  box.innerHTML = `<div class="trigger-legend-fixed-title">Disparadores</div>` +
    items.map(([fam, label]) =>
      `<span class="trigger-legend-item"><span class="trigger-swatch tg-${fam}" aria-hidden="true"></span>${esc(label)}</span>`
    ).join('');
  box.classList.add('show');
  box.removeAttribute('aria-hidden');
}
function updateFixedLegendForPage() {
  const level = typeof levelById === 'function' ? levelById(currentPage) : null;
  if (level) setFixedLegend(legendForCube(level.cube));
  else if (currentPage === 'entrenador') setFixedLegend(legendForCube(trainer.cube));
  else setFixedLegend(null);
}
/* Al mostrar un algoritmo concreto (ficha, entrenador al
   puntuar, solución), la leyenda fija se queda solo con los
   colores que aparecen en él; si no hay ninguno, se oculta.
   Ya no se pinta ninguna leyenda suelta bajo el algoritmo. */
function algTriggerNamesHTML(alg, puzzle) {
  if (!alg) { setFixedLegend(null); return ''; }
  const seen = new Map();
  CubeTriggers.groupAlg(alg, puzzle).groups.forEach(gr => {
    const fam = triggerFamily(gr.name);
    if (!seen.has(fam)) seen.set(fam, gr.name);
  });
  setFixedLegend([...seen.entries()]);
  return '';
}
function algHTML(alg, puzzle) {
  const g = CubeTriggers.groupAlg(alg, puzzle);
  const byStart = {};
  g.groups.forEach(gr => { byStart[gr.start] = gr; });
  let out = '', i = 0;
  while (i < g.tokens.length) {
    const gr = byStart[i];
    if (gr) {
      const moves = g.tokens.slice(gr.start, gr.end + 1).join(' ');
      out += `<span class="trigger-group tg-${triggerFamily(gr.name)}" ` +
        `title="${esc(gr.name)}: ${esc(moves)}">` +
        `<span class="trigger-moves">${esc(moves)}</span></span> `;
      i = gr.end + 1;
    } else {
      out += esc(g.tokens[i]) + ' ';
      i++;
    }
  }
  return out.trim();
}
/* Chips de movimientos del reproductor: mismo sistema, los
   chips del disparador llevan solo su color, sin etiqueta con
   el nombre tras el grupo. */
function moveChipsHTML(moves, puzzle) {
  const groups = CubeTriggers.groupTokens(moves.map(m => m.name), puzzle);
  const info = {};
  groups.forEach(gr => {
    for (let i = gr.start; i <= gr.end; i++)
      info[i] = { name: gr.name, first: i === gr.start, last: i === gr.end };
  });
  return moves.map((m, i) => {
    const t = info[i];
    const cls = 'move-chip' + (t ? ' in-trigger tg-' + triggerFamily(t.name) : '') +
      (t && t.first ? ' trigger-first' : '') + (t && t.last ? ' trigger-last' : '');
    return `<span class="${cls}" data-i="${i}"${t ? ` title="${esc(t.name)}"` : ''}>${esc(m.name)}</span>`;
  }).join('');
}

/* ---------------- Estado guardado ---------------- */
const STORE_KEY = 'cubo-rubik-pc-v1';
let store = { cases: {}, solves: [], solves2: [], solvesSq1: [], solvesSkewb: [], theme: 'auto', habits: {}, inspection: true };
try { Object.assign(store, JSON.parse(localStorage.getItem(STORE_KEY) || '{}')); } catch (e) {}
function save() { try { localStorage.setItem(STORE_KEY, JSON.stringify(store)); } catch (e) {} }
function caseState(id) {
  if (!store.cases[id]) store.cases[id] = { status: 'sin-empezar', fav: false, note: '', due: null, reps: 0 };
  return store.cases[id];
}
function peekState(id) { return store.cases[id] || { status: 'sin-empezar', fav: false, note: '', due: null, reps: 0 }; }

/* ---------------- Catálogo de casos ---------------- */
const ollNote = g => (D.OLL_GROUPS.find(x => x[0] === g) || [])[1] || '';
const pllNote = g => (D.PLL_GROUPS.find(x => x[0] === g) || [])[1] || '';
const f2lNote = g => (D.F2L_GROUPS.find(x => x[0] === g) || [])[1] || '';

const CASES = [];
D.OLL.forEach(([n, g, alg, name]) => CASES.push({
  id: 'oll-' + n, kind: 'oll', level: 'oll', name: 'OLL ' + n + (name ? ' · ' + name : ''),
  short: 'OLL ' + n, group: g, alg, note: ollNote(g)
}));
D.PLL.forEach(([name, g, alg, note]) => CASES.push({
  id: 'pll-' + name, kind: 'pll', level: 'pll', name: name + ' perm', short: name,
  group: g, alg, note: note + ' ' + pllNote(g)
}));
D.F2L.forEach(([n, g, alg]) => CASES.push({
  id: 'f2l-' + n, kind: 'f2l', level: 'f2l', name: 'Caso F2L ' + n, short: 'F2L ' + n,
  group: g, alg, note: f2lNote(g)
}));
const byId = id => CASES.find(c => c.id === id);
const ollReducedCases = [
  ...D.OLL_REDUCED.map(c => ({ id: c.id, kind: 'oll', level: 'oll-reducido', name: c.name, short: c.name, group: c.group, alg: c.alg, note: c.note, edgeOnly: true })),
  ...[21,22,23,24,25,26,27].map(n => ({ ...byId('oll-' + n), level: 'oll-reducido', group: 'Esquinas (cruz hecha)' }))
];
/* OLL con 2 algoritmos: A = F R U R' U' F' para las aristas y
   Sune = R U R' U R U2 R' para las esquinas, repetidos con giros U.
   Verificado por simulación sobre los 57 patrones OLL: máximo 3 veces A
   y 3 Sunes, sin romper F2L (herramientas/verificar.js).
   Cada caso lleva su setup explícito (el patrón real) y como algoritmo
   la secuencia completa del procedimiento para ese patrón. */
const ALG_A = "(F R U R' U' F')";
const ALG_SUNE = "(R U R' U R U2 R')";
const ALG_ANTI = "(R U2 R' U' R U' R')";
const oll2Case = (id, name, group, ollN, alg, quick, note) => ({
  id, kind: 'oll', level: 'oll-2algoritmos', name, short: name, group, alg, quick, note,
  setup: invertAlg(byId('oll-' + ollN).alg)
});
const oll2Cases = [
  oll2Case('oll2-linea', 'Línea → cruz', 'Paso 1 · Aristas', 45, ALG_A, 'A',
    'Línea amarilla horizontal, de izquierda a derecha: un solo algoritmo A y sale la cruz.'),
  oll2Case('oll2-l', 'Forma L → cruz', 'Paso 1 · Aristas', 48, ALG_A + ' ' + ALG_A, 'A + A',
    'Aristas amarillas atrás y a la izquierda: A te deja la línea horizontal y otro A la cruz.'),
  oll2Case('oll2-punto', 'Punto → cruz', 'Paso 1 · Aristas', 1, ALG_A + ' U2 ' + ALG_A + ' ' + ALG_A, 'A · U2 · A · A',
    'Ninguna arista amarilla arriba: A, gira U2 para que la L quede atrás-izquierda, y A dos veces más.'),
  /* Los 7 casos con la cruz hecha (OLL 21-27), en la orientación del
     diagrama. Solución corta solo con Sune / Anti-Sune y giros U. */
  oll2Case('oll2-sune', 'Sune', 'Paso 2 · Esquinas · cruz hecha', 27, ALG_SUNE, 'Sune',
    'Una esquina amarilla arriba, delante a la izquierda: Sune y queda orientado.'),
  oll2Case('oll2-antisune', 'Anti-Sune', 'Paso 2 · Esquinas · cruz hecha', 26, ALG_ANTI, 'Anti-Sune',
    'Una esquina amarilla arriba, delante a la derecha: Anti-Sune y queda orientado.'),
  oll2Case('oll2-h', 'H · doble faro', 'Paso 2 · Esquinas · cruz hecha', 21, ALG_ANTI + ' ' + ALG_ANTI, 'Anti-Sune ×2',
    'Ninguna esquina amarilla arriba y faros delante y detrás: Anti-Sune dos veces, sin girar entre medias.'),
  oll2Case('oll2-pi', 'Pi', 'Paso 2 · Esquinas · cruz hecha', 22, ALG_SUNE + " U' " + ALG_SUNE, "Sune · U' · Sune",
    'Ninguna esquina amarilla arriba y faros solo a la izquierda: Sune, gira U\' y otro Sune.'),
  oll2Case('oll2-faros', 'Faros', 'Paso 2 · Esquinas · cruz hecha', 23, 'U ' + ALG_ANTI + " U' " + ALG_SUNE, "U · Anti-Sune · U' · Sune",
    'Dos esquinas amarillas arriba delante y faros detrás: gira U, Anti-Sune, U\' y Sune.'),
  oll2Case('oll2-camaleon', 'Camaleón', 'Paso 2 · Esquinas · cruz hecha', 24, ALG_SUNE + " U' " + ALG_ANTI, "Sune · U' · Anti-Sune",
    'Dos esquinas amarillas arriba a la derecha: Sune, gira U\' y Anti-Sune.'),
  oll2Case('oll2-pajarita', 'Pajarita', 'Paso 2 · Esquinas · cruz hecha', 25, "U' " + ALG_SUNE + ' U2 ' + ALG_ANTI, "U' · Sune · U2 · Anti-Sune",
    'Dos esquinas amarillas arriba en diagonal: gira U\', Sune, U2 y Anti-Sune.'),
  oll2Case('oll2-ejemplo-linea', 'Ejemplo completo · línea', 'Ejemplos completos', 52, 'U ' + ALG_A + ' U2 ' + ALG_SUNE, 'U · A · U2 · Sune',
    'Línea vertical: U para ponerla horizontal, A para la cruz, U2 para colocar la esquina orientada delante-izquierda y Sune.'),
  oll2Case('oll2-ejemplo-l', 'Ejemplo completo · L', 'Ejemplos completos', 43, "U' " + ALG_A + ' ' + ALG_A + ' U ' + ALG_SUNE, "U' · A · A · U · Sune",
    'L girada: U\' la deja atrás-izquierda, A dos veces para la cruz, U y Sune para las esquinas.'),
  oll2Case('oll2-ejemplo-punto', 'Ejemplo completo · punto', 'Ejemplos completos', 17, ALG_A + ' U2 ' + ALG_A + ' ' + ALG_A + ' ' + ALG_SUNE, 'A · U2 · A · A · Sune',
    'Punto: A, U2, A, A para la cruz y un Sune para las esquinas. Todo el OLL con solo 2 algoritmos.')
];
const pllReducedCases = ['T','Y','Ua','Ub','H','Z'].map(n => ({
  ...byId('pll-' + n), level: 'pll-reducido',
  group: (n === 'T' || n === 'Y') ? 'Paso 1 · Esquinas' : 'Paso 2 · Aristas',
  note: (n === 'T' ? 'Si un lateral tiene «faros» (dos esquinas iguales), ponlos a la izquierda y haz el T perm: las esquinas quedan bien. '
        : n === 'Y' ? 'Si ningún lateral tiene faros, las esquinas están en diagonal: haz el Y perm desde cualquier ángulo y quedan bien. '
        : 'Con las esquinas ya bien, solo quedan las aristas: reconoce cuál de los cuatro casos es. ') + byId('pll-' + n).note
}));

/* Ortega 2x2: OLL (7) + PBL (5). Mismo motor: solo esquinas. */
const ortegaOllCases = D.ORTEGA_OLL.map(c => ({
  id: c.id, kind: 'ortega-oll', puzzle: '2x2', level: 'ortega-oll',
  name: c.name, short: c.name, group: c.group, alg: c.alg, note: c.note
}));
const ortegaPblCases = D.ORTEGA_PBL.map(c => ({
  id: c.id, kind: 'ortega-pbl', puzzle: '2x2', level: 'ortega-pbl',
  name: c.name, short: c.name, group: c.group, alg: c.alg, note: c.note
}));
const ortegaCases = ortegaOllCases.concat(ortegaPblCases);

/* Square-1 principiante: 15 casos en 6 pasos. */
const sq1Cases = D.SQUARE1.map(c => ({
  id: c.id, kind: 'sq1', puzzle: 'sq1', level: c.level,
  name: c.name, short: c.name, group: c.group, alg: c.alg, quick: c.quick, note: c.note
}));

/* Skewb principiante: 13 casos en 3 pasos. */
const skewbCases = D.SKEWB.map(c => ({
  id: c.id, kind: 'skewb', puzzle: 'skewb', level: c.level,
  name: c.name, short: c.name, group: c.group, alg: c.alg, quick: c.quick, note: c.note
}));

const LEVELS = [
  { id: 'f2l-intuitivo', cube: '3x3', title: 'F2L intuitivo', color: '#0e9594',
    desc: 'Los 41 casos explicados por la idea que hay detrás, no para memorizar: formar la pareja e insertarla.',
    cases: () => CASES.filter(c => c.level === 'f2l') },
  { id: 'oll-2algoritmos', cube: '3x3', title: 'OLL con 2 algoritmos', color: '#faa307',
    desc: 'Aristas con A y esquinas con Sune/Anti-Sune: los 3 casos de cruz y los 7 de esquinas con la cruz hecha.',
    cases: () => oll2Cases },
  { id: 'ortega-oll', cube: '2x2', title: 'Ortega · OLL 2x2', color: '#0e9594',
    desc: 'Paso 2 de Ortega: los 7 casos para hacer la cara amarilla en un algoritmo, con la cara blanca ya hecha abajo.',
    cases: () => ortegaOllCases },
  { id: 'ortega-pbl', cube: '2x2', title: 'Ortega · PBL 2x2', color: '#e85d04',
    desc: 'Paso 3 de Ortega: los 5 casos para colocar las esquinas de las dos capas a la vez y terminar el 2x2.',
    cases: () => ortegaPblCases },
  { id: 'sq1-forma', cube: 'sq1', title: 'Square-1 · Forma cúbica', color: '#0e9594',
    desc: 'Paso 1: estrella de 6 esquinas abajo y uno de los 5 casos para volver a ser un cubo.',
    cases: () => sq1Cases.filter(c => c.level === 'sq1-forma') },
  { id: 'sq1-co', cube: 'sq1', title: 'Square-1 · Esquinas por color', color: '#faa307',
    desc: 'Paso 2: esquinas amarillas arriba y blancas abajo, con dos intercambios.',
    cases: () => sq1Cases.filter(c => c.level === 'sq1-co') },
  { id: 'sq1-eo', cube: 'sq1', title: 'Square-1 · Aristas por color', color: '#f48c06',
    desc: 'Paso 3: aristas amarillas arriba y blancas abajo, de una en una o con el M2.',
    cases: () => sq1Cases.filter(c => c.level === 'sq1-eo') },
  { id: 'sq1-cp', cube: 'sq1', title: 'Square-1 · Colocar esquinas', color: '#e85d04',
    desc: 'Paso 4: faros detrás y a intercambiar esquinas vecinas o en diagonal.',
    cases: () => sq1Cases.filter(c => c.level === 'sq1-cp') },
  { id: 'sq1-ep', cube: 'sq1', title: 'Square-1 · Colocar aristas', color: '#065a60',
    desc: 'Paso 5: intercambiar parejas de aristas vecinas u opuestas en las dos capas.',
    cases: () => sq1Cases.filter(c => c.level === 'sq1-ep') },
  { id: 'sq1-final', cube: 'sq1', title: 'Square-1 · Paridad y centro', color: '#48b8b8',
    desc: 'Paso 6: la paridad de dos aristas y el giro de la capa media.',
    cases: () => sq1Cases.filter(c => c.level === 'sq1-final') },
  { id: 'skewb-capa', cube: 'skewb', title: 'Skewb · Primera capa', color: '#0e9594',
    desc: 'Paso 1: capa amarilla arriba, centro y 4 esquinas, intuitivo alrededor de la esquina fija.',
    cases: () => skewbCases.filter(c => c.level === 'skewb-capa') },
  { id: 'skewb-esquinas', cube: 'skewb', title: 'Skewb · Esquinas de abajo', color: '#faa307',
    desc: 'Paso 2: las esquinas blancas abajo con el sledgehammer y su inverso.',
    cases: () => skewbCases.filter(c => c.level === 'skewb-esquinas') },
  { id: 'skewb-centros', cube: 'skewb', title: 'Skewb · Centros', color: '#e85d04',
    desc: 'Paso 3: bajar el centro blanco con un ciclo de 3 y terminar los laterales U/H.',
    cases: () => skewbCases.filter(c => c.level === 'skewb-centros') },
  { id: 'oll-reducido', cube: '3x3', title: 'OLL reducido', color: '#f48c06',
    desc: '10 algoritmos en dos pasos: primero la cruz amarilla y luego las esquinas. Tu siguiente paso.',
    cases: () => ollReducedCases },
  { id: 'pll-reducido', cube: '3x3', title: 'PLL reducido', color: '#e85d04',
    desc: '6 algoritmos en dos pasos: primero las esquinas y luego las aristas. Con esto ya terminas cualquier cubo.',
    cases: () => pllReducedCases },
  { id: 'pll-completo', cube: '3x3', title: 'PLL completo', color: '#065a60',
    desc: 'Los 21 casos en un solo algoritmo. Se aprende antes que el OLL completo: son menos y ahorran lo mismo.',
    cases: () => CASES.filter(c => c.level === 'pll') },
  { id: 'oll-completo', cube: '3x3', title: 'OLL completo', color: '#faa307',
    desc: 'Los 57 casos agrupados por la forma amarilla que se ve arriba. Grupo a grupo, sin prisa.',
    cases: () => CASES.filter(c => c.level === 'oll') },
  { id: 'f2l-avanzado', cube: '3x3', title: 'F2L avanzado', color: '#48b8b8',
    desc: 'Los mismos 41 casos como algoritmos cortos y cómodos, para cuando la intuición ya salga sola.',
    cases: () => CASES.filter(c => c.level === 'f2l') }
];
const levelById = id => LEVELS.find(l => l.id === id);
/* ---------------- Siguiente paso tras acabar un caso ----------------
   Al terminar un algoritmo, la página sugiere qué sigue en la
   ruta de ese cubo: el siguiente caso del nivel y el siguiente
   nivel/paso (p. ej. de un OLL de Ortega al PBL). */
const NEXT_LEVEL = {
  'f2l-intuitivo': 'oll-2algoritmos',
  'oll-2algoritmos': 'oll-reducido',
  'oll-reducido': 'pll-reducido',
  'pll-reducido': 'pll-completo',
  'pll-completo': 'oll-completo',
  'oll-completo': 'f2l-avanzado',
  'f2l-avanzado': null,
  'ortega-oll': 'ortega-pbl',
  'ortega-pbl': null,
  'sq1-forma': 'sq1-co', 'sq1-co': 'sq1-eo', 'sq1-eo': 'sq1-cp',
  'sq1-cp': 'sq1-ep', 'sq1-ep': 'sq1-final', 'sq1-final': null,
  'skewb-capa': 'skewb-esquinas', 'skewb-esquinas': 'skewb-centros',
  'skewb-centros': null
};
function caseLevel(c, hintLevelId) {
  const hint = hintLevelId && levelById(hintLevelId);
  if (hint && hint.cases().some(x => x.id === c.id)) return hint;
  const byField = { f2l: 'f2l-intuitivo', oll: 'oll-completo', pll: 'pll-completo' };
  if (c.level && levelById(c.level)) return levelById(c.level);
  if (c.level && byField[c.level]) return levelById(byField[c.level]);
  return LEVELS.find(l => l.cases().some(x => x.id === c.id)) || null;
}
function nextStepInfo(c, hintLevelId) {
  const level = caseLevel(c, hintLevelId);
  if (!level) return null;
  const cases = level.cases();
  const idx = cases.findIndex(x => x.id === c.id);
  const nextCase = idx >= 0 && idx + 1 < cases.length ? cases[idx + 1] : null;
  const nextLevel = NEXT_LEVEL[level.id] ? levelById(NEXT_LEVEL[level.id]) : null;
  return { level, nextCase, nextLevel,
           firstOfNext: nextLevel ? nextLevel.cases()[0] : null };
}
function nextStepHTML(c, hintLevelId) {
  const info = nextStepInfo(c, hintLevelId);
  if (!info || (!info.nextCase && !info.nextLevel)) return '';
  const buttons = [];
  if (info.nextCase)
    buttons.push(`<button class="btn teal small" data-next-case="${info.nextCase.id}">
      Siguiente caso: ${esc(info.nextCase.name)} →</button>`);
  if (info.nextLevel)
    buttons.push(`<button class="btn ${info.nextCase ? 'plain' : 'teal'} small" data-next-level="${info.nextLevel.id}">
      ${info.nextCase ? 'Ir al siguiente paso' : 'Siguiente paso'}: ${esc(info.nextLevel.title)} →</button>`);
  return `<div class="next-step" id="nextStep">
    <span class="next-step-label">¿Y ahora?</span>
    <span class="row" style="gap:8px;flex-wrap:wrap">${buttons.join('')}</span>
  </div>`;
}
function bindNextStep(root, c, hintLevelId, onNextCase, onNextLevel) {
  const info = nextStepInfo(c, hintLevelId);
  if (!info) return;
  const caseBtn = $('[data-next-case]', root);
  if (caseBtn) caseBtn.addEventListener('click', () => onNextCase(info.nextCase, info));
  const levelBtn = $('[data-next-level]', root);
  if (levelBtn) levelBtn.addEventListener('click', () => onNextLevel(info.nextLevel, info));
}

function levelProgress(level) {
  const cases = level.cases();
  const learned = cases.filter(c => peekState(c.id).status === 'aprendido').length;
  const practicing = cases.filter(c => peekState(c.id).status === 'practicando').length;
  return { total: cases.length, learned, practicing, pct: cases.length ? Math.round(100 * learned / cases.length) : 0 };
}
function dueCases() {
  const now = Date.now(), seen = new Set(), out = [];
  CASES.concat(ollReducedCases, oll2Cases, ortegaCases, sq1Cases, skewbCases).forEach(c => {
    if (seen.has(c.id)) return; seen.add(c.id);
    const st = peekState(c.id);
    if (st.due && st.due <= now) out.push(c);
  });
  return out;
}

/* ---------------- Diagramas ---------------- */
const { Sq1, parseSq1Alg, invertSq1Alg } = window.Sq1Engine;
const { Skewb, parseSkewbAlg, invertSkewbAlg } = window.SkewbEngine;
function setupCube(c) {
  if (c.puzzle === 'sq1') return new Sq1().applyAlg(invertSq1Alg(c.alg));
  if (c.puzzle === 'skewb') return new Skewb().applyAlg(invertSkewbAlg(c.alg));
  return new Cube().applyAlg(c.setup || invertAlg(c.alg));
}
function solvedStateFor(c) {
  if (c.puzzle === 'sq1') return new Sq1();
  if (c.puzzle === 'skewb') return new Skewb();
  return new Cube();
}
function diagramSVG(c, size) {
  const cube = setupCube(c), s = size || 104;
  if (c.puzzle === 'sq1') return sq1DiagramSVG(cube, s);
  if (c.puzzle === 'skewb') return skewbDiagramSVG(cube, c, s);
  if (c.puzzle === '2x2') return diagram2x2(c, cube, s);
  if (c.kind === 'f2l') return f2lDiagram(cube, s);
  // Vista desde arriba con las pegatinas laterales desplegadas (rejilla 5x5)
  const cell = 20, bar = 9, W = bar * 2 + cell * 3 + 8, off = bar + 4;
  const top = cube.face('U');
  const side = { B: cube.face('B')[0], F: cube.face('F')[0], L: cube.face('L')[0], R: cube.face('R')[0] };
  const col = letter => c.kind === 'oll'
    ? (letter === 'U' ? COLORS.U : '#c9d2cd')
    : COLORS[letter];
  let r = '';
  const rect = (x, y, w, h, fill) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="${fill}" stroke="rgba(0,0,0,.28)" stroke-width="1"/>`;
  for (let i = 0; i < 3; i++) {
    r += rect(off + i * cell, 2, cell - 2, bar, col(side.B[2 - i]));
    r += rect(off + i * cell, off + cell * 3 + 2, cell - 2, bar, col(side.F[i]));
    r += rect(2, off + i * cell, bar, cell - 2, col(side.L[i]));
    r += rect(off + cell * 3 + 2, off + i * cell, bar, cell - 2, col(side.R[2 - i]));
    for (let j = 0; j < 3; j++)
      r += rect(off + j * cell, off + i * cell, cell - 2, cell - 2, col(top[i][j]));
  }
  return `<svg width="${s}" height="${s}" viewBox="0 0 ${W} ${W}" role="img" aria-label="Diagrama de ${esc(c.name)}">${r}</svg>`;
}
function diagram2x2(c, cube, s) {
  /* Vista esquemática desde arriba (izquierda→derecha = L→R,
     arriba→abajo = B→F) con las pegatinas laterales desplegadas.
     En PBL se dibujan las dos capas (U y D) para ver las barras. */
  const cell = 27, bar = 10, panel = bar * 2 + cell * 2 + 8, off = bar + 4;
  const rect = (x, y, w, h, fill) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="${fill}" stroke="rgba(0,0,0,.28)" stroke-width="1"/>`;
  const drawPanel = (ox, y, faceLetter, label) => {
    const col = letter => c.kind === 'ortega-oll'
      ? (letter === 'U' ? COLORS.U : '#c9d2cd')
      : COLORS[letter];
    let r = '';
    const xs = [-1, 1], zs = [-1, 1];
    xs.forEach((x, i) => {
      r += rect(ox + off + i * cell, 14, cell - 2, bar, col(cube.sticker([x, y, -1], [0, 0, -1])));
      r += rect(ox + off + i * cell, 14 + off + cell * 2 + 2, cell - 2, bar, col(cube.sticker([x, y, 1], [0, 0, 1])));
    });
    zs.forEach((z, i) => {
      r += rect(ox + 2, 14 + off + i * cell, bar, cell - 2, col(cube.sticker([-1, y, z], [-1, 0, 0])));
      r += rect(ox + off + cell * 2 + 2, 14 + off + i * cell, bar, cell - 2, col(cube.sticker([1, y, z], [1, 0, 0])));
    });
    zs.forEach((z, i) => xs.forEach((x, j) => {
      r += rect(ox + off + j * cell, 14 + off + i * cell, cell - 2, cell - 2,
        col(cube.sticker([x, y, z], [0, y, 0])));
    }));
    r += `<text x="${ox + panel / 2}" y="11" text-anchor="middle" font-size="11" font-weight="700" fill="currentColor" opacity=".55">${label}</text>`;
    return r;
  };
  const isPbl = c.kind === 'ortega-pbl';
  const W = isPbl ? panel * 2 + 10 : panel;
  const H = panel + 14;
  const svg = drawPanel(0, 1, 'U', 'ARRIBA') + (isPbl ? drawPanel(panel + 10, -1, 'D', 'ABAJO') : '');
  const w = isPbl ? Math.round(s * 1.55) : s;
  return `<svg width="${w}" height="${Math.round(w * H / W)}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Diagrama 2x2 de ${esc(c.name)}">${svg}</svg>`;
}
function f2lDiagram(cube, s) {
  // Red: cara U arriba, F debajo y R a la derecha de F. Solo la pareja y los centros en color.
  const pairHomes = ['1,-1,1', '1,0,1'];
  const cell = 17, gap = 5;
  const faceGrid = (face, ox, oy) => {
    const dirs = { U:[0,1,0], F:[0,0,1], R:[1,0,0] };
    let out = '';
    for (let rI = 0; rI < 3; rI++) for (let cI = 0; cI < 3; cI++) {
      const a = cI - 1, b = 1 - rI;
      const pos = face === 'U' ? [a,1,-b] : face === 'F' ? [a,b,1] : [1,b,-a];
      const cu = cube.cubieAt(pos);
      const isPair = pairHomes.includes(cu.home.join(','));
      const isCenter = rI === 1 && cI === 1;
      const letter = cube.sticker(pos, dirs[face]);
      const fill = (isPair || isCenter) && letter ? COLORS[letter] : '#c9d2cd';
      out += `<rect x="${ox + cI * cell}" y="${oy + rI * cell}" width="${cell - 2}" height="${cell - 2}" rx="3" fill="${fill}" stroke="${isPair ? '#e85d04' : 'rgba(0,0,0,.28)'}" stroke-width="${isPair ? 2 : 1}"/>`;
    }
    return out;
  };
  const W = cell * 3 * 2 + gap + 4, H = cell * 3 * 2 + gap + 4;
  const svg = faceGrid('U', 2, 2) + faceGrid('F', 2, cell * 3 + gap) + faceGrid('R', cell * 3 + gap + 2, cell * 3 + gap);
  return `<svg width="${s}" height="${Math.round(s * H / W)}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Diagrama F2L">${svg}</svg>`;
}

/* ---------------- Cubo 3D (CSS) ---------------- */
const FACE_TRANSFORMS = [
  { dir: [0,0,1],  css: 'rotateY(0deg)' },
  { dir: [0,0,-1], css: 'rotateY(180deg)' },
  { dir: [1,0,0],  css: 'rotateY(90deg)' },
  { dir: [-1,0,0], css: 'rotateY(-90deg)' },
  { dir: [0,1,0],  css: 'rotateX(90deg)' },
  { dir: [0,-1,0], css: 'rotateX(-90deg)' }
];
const FACE_LETTER = { '0,1,0':'U','0,-1,0':'D','0,0,1':'F','0,0,-1':'B','1,0,0':'R','-1,0,0':'L' };
function cssMatrix(m, tx, ty, tz) {
  // Convierte coordenadas del cubo (y arriba) a CSS (y abajo): S·M·S
  const S = [1,-1,1], a = [];
  for (let col = 0; col < 3; col++) for (let row = 0; row < 3; row++)
    a.push((S[row] * m[row][col] * S[col]).toFixed(4));
  return `matrix3d(${a[0]},${a[1]},${a[2]},0,${a[3]},${a[4]},${a[5]},0,${a[6]},${a[7]},${a[8]},0,${tx},${ty},${tz},1)`;
}
class Cube3D {
  constructor(stageEl, sizePx, puzzle) {
    this.puzzle = puzzle || '3x3';
    this.stage = stageEl;
    this.cs = sizePx || 56;
    stageEl.style.setProperty('--cs', this.cs + 'px');
    this.scene = document.createElement('div');
    this.scene.className = 'cube-scene';
    stageEl.appendChild(this.scene);
    this.rx = -24; this.ry = -34;
    this.cube = new Cube();
    this.els = new Map();
    for (const cu of this.cube.cubies) {
      if (this.puzzle === '2x2' && !(Math.abs(cu.home[0]) && Math.abs(cu.home[1]) && Math.abs(cu.home[2]))) continue;
      const el = document.createElement('div');
      el.className = 'cubie';
      for (const f of FACE_TRANSFORMS) {
        const face = document.createElement('div');
        face.className = 'face';
        face.style.transform = `${f.css} translateZ(${this.cs / 2}px)`;
        const axis = f.dir[0] !== 0 ? 0 : (f.dir[1] !== 0 ? 1 : 2);
        const sticker = document.createElement('i');
        if (cu.home[axis] === f.dir[axis]) sticker.style.background = COLORS[FACE_LETTER[f.dir.join(',')]];
        face.appendChild(sticker);
        el.appendChild(face);
      }
      this.scene.appendChild(el);
      this.els.set(cu.home.join(','), el);
    }
    this.render();
    this.bindDrag();
  }
  setCube(cube) { this.cube = cube.clone(); this.render(); }
  render(anim) {
    this.scene.style.transform = `rotateX(${this.rx}deg) rotateY(${this.ry}deg)`;
    for (const cu of this.cube.cubies) {
      const el = this.els.get(cu.home.join(','));
      if (!el) continue;
      let m = cu.ori, pos = cu.pos;
      if (anim && MOVES[anim.mv.base].layers.includes(cu.pos[MOVES[anim.mv.base].axis])) {
        const def = MOVES[anim.mv.base];
        const rot = rotMatAngle(def.axis, def.q * anim.mv.mult * (Math.PI / 2) * anim.t);
        m = matMul(rot, cu.ori);
        pos = [
          rot[0][0]*cu.pos[0] + rot[0][1]*cu.pos[1] + rot[0][2]*cu.pos[2],
          rot[1][0]*cu.pos[0] + rot[1][1]*cu.pos[1] + rot[1][2]*cu.pos[2],
          rot[2][0]*cu.pos[0] + rot[2][1]*cu.pos[1] + rot[2][2]*cu.pos[2]
        ];
      }
      const pf = this.puzzle === '2x2' ? 0.5 : 1;
      el.style.transform = cssMatrix(m, pos[0] * this.cs * pf, -pos[1] * this.cs * pf, pos[2] * this.cs * pf);
    }
  }
  animateMove(mv, duration) {
    return new Promise(resolve => {
      const t0 = performance.now();
      const frame = now => {
        const t = Math.min(1, (now - t0) / duration);
        const eased = t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
        this.render({ mv, t: eased });
        if (t < 1) requestAnimationFrame(frame);
        else { this.cube.applyMove(mv); this.render(); resolve(); }
      };
      requestAnimationFrame(frame);
    });
  }
  bindDrag() {
    let drag = null;
    this.stage.addEventListener('pointerdown', e => {
      drag = { x: e.clientX, y: e.clientY, rx: this.rx, ry: this.ry };
      this.stage.setPointerCapture(e.pointerId);
    });
    this.stage.addEventListener('pointermove', e => {
      if (!drag) return;
      this.ry = drag.ry + (e.clientX - drag.x) * 0.45;
      this.rx = Math.max(-85, Math.min(85, drag.rx - (e.clientY - drag.y) * 0.45));
      this.render();
    });
    ['pointerup','pointercancel'].forEach(ev => this.stage.addEventListener(ev, () => { drag = null; }));
  }
}

/* Reproductor: cubo 3D + controles + movimientos resaltados */
class Player {
  constructor(root, opts) {
    this.root = root;
    this.puzzle = opts.puzzle || '3x3';
    this.moves = parseAlg(opts.alg || '');
    this.initial = opts.initial || new Cube();
    this.index = 0;
    this.playing = false;
    this.speed = 1;
    this.onIndex = opts.onIndex || null;
    this.caption = opts.caption || '';
    root.innerHTML = `
      <div class="player">
        <div class="cube-stage"></div>
        <div class="player-controls">
          <button class="pbtn" data-act="reset" title="Volver al principio">${ICONS.reset}</button>
          <button class="pbtn" data-act="back" title="Movimiento anterior (←)">${ICONS.back}</button>
          <button class="pbtn primary" data-act="play" title="Reproducir / pausa (espacio)">${ICONS.play}</button>
          <button class="pbtn" data-act="step" title="Movimiento siguiente (→)">${ICONS.step}</button>
          <select data-act="speed" title="Velocidad">
            <option value="0.5">0,5×</option><option value="1" selected>1×</option>
            <option value="1.5">1,5×</option><option value="2">2×</option>
          </select>
          <span class="muted small" data-role="counter"></span>
        </div>
        <div class="move-chips">${moveChipsHTML(this.moves, this.puzzle)}</div>
        <div class="player-cap" ${this.caption ? "" : 'style="display:none"'}>${esc(this.caption)}</div>
      </div>`;
    this.view = new Cube3D($('.cube-stage', root), opts.size || (opts.puzzle === '2x2' ? 76 : 56), opts.puzzle);
    this.view.setCube(this.initial);
    this.updateUI();
    root.addEventListener('click', e => {
      const btn = e.target.closest('[data-act]');
      if (!btn) return;
      const act = btn.dataset.act;
      if (act === 'play') this.togglePlay();
      else if (act === 'step') { this.stop(); this.stepForward(); }
      else if (act === 'back') { this.stop(); this.stepBack(); }
      else if (act === 'reset') { this.stop(); this.reset(); }
    });
    $('[data-act="speed"]', root).addEventListener('change', e => { this.speed = parseFloat(e.target.value); });
  }
  load(alg, initial) {
    this.stop();
    this.moves = parseAlg(alg || '');
    this.initial = initial || new Cube();
    this.index = 0;
    $('.move-chips', this.root).innerHTML = moveChipsHTML(this.moves, this.puzzle);
    this.view.setCube(this.initial);
    this.updateUI();
  }
  reset() { this.index = 0; this.view.setCube(this.initial); this.updateUI(); }
  updateUI() {
    $$('.move-chip', this.root).forEach((chip, i) => {
      chip.classList.toggle('done', i < this.index);
      chip.classList.toggle('now', i === this.index);
    });
    $('[data-role="counter"]', this.root).textContent =
      this.moves.length ? `${this.index} / ${this.moves.length}` : '';
    $('[data-act="play"]', this.root).innerHTML = this.playing ? ICONS.pause : ICONS.play;
    if (this.onIndex) this.onIndex(this.index);
  }
  async stepForward() {
    if (this.index >= this.moves.length || this.animating) return false;
    this.animating = true;
    await this.view.animateMove(this.moves[this.index], 860 / this.speed);
    this.index++; this.animating = false; this.updateUI();
    return true;
  }
  async stepBack() {
    if (this.index <= 0 || this.animating) return false;
    const mv = this.moves[this.index - 1];
    const inv = { base: mv.base, mult: mv.mult === 2 ? 2 : -mv.mult, name: mv.name };
    this.animating = true;
    await this.view.animateMove(inv, 860 / this.speed);
    this.index--; this.animating = false; this.updateUI();
    return true;
  }
  async togglePlay() {
    if (this.playing) { this.stop(); return; }
    if (this.index >= this.moves.length) this.reset();
    this.playing = true; this.updateUI();
    while (this.playing && this.index < this.moves.length) {
      await this.stepForward();
      if (this.playing) await new Promise(r => setTimeout(r, 180 / this.speed));
    }
    this.playing = false; this.updateUI();
  }
  stop() { this.playing = false; this.updateUI(); }
}


/* ---------------- Square-1: diagrama y reproductor ----------------
   Dos paneles (arriba y abajo, ambos vistos desde arriba, delante
   abajo). Cada pieza es un sector: el centro va en el color de su
   cara (amarillo/blanco) y la franja exterior en el color lateral.
   La línea de puntos es el corte: la mitad derecha (unidades 0-5)
   es la que gira con /. */
function sq1Sector(cx, cy, r1, r2, startUnit, width) {
  const pt = (r, u) => {
    const t = (u - 0.5) * Math.PI / 6;
    return (cx + r * Math.sin(t)).toFixed(1) + ' ' + (cy + r * Math.cos(t)).toFixed(1);
  };
  const large = width * 30 > 180 ? 1 : 0;
  return `M ${pt(r2, startUnit)} A ${r2} ${r2} 0 ${large} 0 ${pt(r2, startUnit + width)} ` +
         `L ${pt(r1, startUnit + width)} A ${r1} ${r1} 0 ${large} 1 ${pt(r1, startUnit)} Z`;
}
function sq1Panel(state, layer, ox, label) {
  const cx = ox + 62, cy = 76;
  let pieces = '';
  state.layerPieces(layer).forEach(({ piece, start, width }) => {
    const units = [];
    for (let i = 0; i < width; i++) units.push((start + i) % 12);
    const half = units.every(u => u <= 5) ? 'right' : units.every(u => u >= 6) ? 'left' : 'straddle';
    let g = `<path d="${sq1Sector(cx, cy, 17, 42, start, width)}" fill="${COLORS[piece.face]}" stroke="rgba(0,0,0,.28)" stroke-width="1"/>`;
    units.forEach((u, i) => {
      g += `<path d="${sq1Sector(cx, cy, 42, 52, start + i, 1)}" fill="${COLORS[piece.sides[i]]}" stroke="rgba(0,0,0,.28)" stroke-width="1"/>`;
    });
    pieces += `<g class="sq1-piece" data-half="${half}">${g}</g>`;
  });
  const cut = a => {
    const t = a * Math.PI / 6;
    return [(cx + 56 * Math.sin(t)).toFixed(1), (cy + 56 * Math.cos(t)).toFixed(1)];
  };
  const [x1, y1] = cut(-0.5), [x2, y2] = cut(5.5);
  return `<text x="${cx}" y="14" text-anchor="middle" font-size="11" font-weight="700" fill="currentColor" opacity=".55">${label}</text>
    <g class="sq1-pieces" data-layer="${layer}">${pieces}</g>
    <line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="currentColor" stroke-width="1.4" stroke-dasharray="4 4" opacity=".45"/>
    <circle cx="${cx}" cy="${cy}" r="13" fill="var(--surface)" stroke="rgba(0,0,0,.25)"/>
    <text x="${cx}" y="${cy + 4}" text-anchor="middle" font-size="11" font-weight="700" fill="currentColor" opacity=".7">${layer}</text>
    <text x="${cx}" y="146" text-anchor="middle" font-size="10" font-weight="700" fill="currentColor" opacity=".45">F</text>`;
}
function sq1DiagramSVG(state, size) {
  const s = size || 104;
  const w = Math.round(s * 1.9), h = Math.round(w * 152 / 248);
  return `<svg class="sq1-diagram" width="${w}" height="${h}" viewBox="0 0 248 152" role="img" aria-label="Diagrama Square-1">
    ${sq1Panel(state, 'U', 0, 'ARRIBA')}${sq1Panel(state, 'D', 124, 'ABAJO')}
  </svg>`;
}

/* Square-1 en 3D, como un cubo normal que se deforma.
   Cada pieza es un prisma rígido con su forma real: la esquina es el
   sector de 60° y la arista el de 30°, recortados por el cuadrado de
   la cara; la capa media son dos mitades separadas por el plano de
   corte. En resuelto todo encaja en un cubo; al girar (a,b) las capas
   rotan sobre el eje vertical y al cortar (/) la mitad derecha gira
   180° sobre el eje horizontal del corte (a 75° del frente), así que
   la deformación es la de verdad, pieza a pieza. Coordenadas como en
   el motor: x derecha, y arriba, z frente; el ángulo de una unidad se
   mide desde el frente hacia la derecha. */
const SQ1_DEG = Math.PI / 180;
const SQ1_AXIS = [Math.sin(75 * SQ1_DEG), 0, Math.cos(75 * SQ1_DEG)];
function sq1Ident() { return [[1,0,0],[0,1,0],[0,0,1]]; }
function sq1MatMul(a, b) {
  const r = [[0,0,0],[0,0,0],[0,0,0]];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++)
    r[i][j] = a[i][0]*b[0][j] + a[i][1]*b[1][j] + a[i][2]*b[2][j];
  return r;
}
function sq1MatVec(m, v) {
  return [m[0][0]*v[0] + m[0][1]*v[1] + m[0][2]*v[2],
          m[1][0]*v[0] + m[1][1]*v[1] + m[1][2]*v[2],
          m[2][0]*v[0] + m[2][1]*v[1] + m[2][2]*v[2]];
}
/* Giro sobre el eje vertical: el ángulo (desde el frente hacia la
   derecha) crece con el giro. */
function sq1RotY(deg) {
  const c = Math.cos(deg * SQ1_DEG), s = Math.sin(deg * SQ1_DEG);
  return [[c,0,s],[0,1,0],[-s,0,c]];
}
function sq1RotAxis(axis, deg) {
  const [x, y, z] = axis, c = Math.cos(deg * SQ1_DEG), s = Math.sin(deg * SQ1_DEG), t = 1 - c;
  return [
    [t*x*x + c,     t*x*y - s*z,   t*x*z + s*y],
    [t*x*y + s*z,   t*y*y + c,     t*y*z - s*x],
    [t*x*z - s*y,   t*y*z + s*x,   t*z*z + c]
  ];
}
const SQ1_FLIP = sq1RotAxis(SQ1_AXIS, 180);
/* Huella de una pieza en planta: sector angular recortado por el
   cuadrado [-1,1]². Devuelve puntos [x,z] en orden. */
function sq1Footprint(startUnit, width) {
  const phi1 = (startUnit - 0.5) * 30, phi2 = (startUnit + width - 0.5) * 30;
  const ray = phi => {
    const dx = Math.sin(phi * SQ1_DEG), dz = Math.cos(phi * SQ1_DEG);
    const k = 1 / Math.max(Math.abs(dx), Math.abs(dz));
    return [dx * k, dz * k];
  };
  const pts = [[0, 0], ray(phi1)];
  [[1,1],[1,-1],[-1,-1],[-1,1]].forEach(([x, z]) => {
    let phi = Math.atan2(x, z) / SQ1_DEG; if (phi < 0) phi += 360;
    let d = (phi - phi1) % 360; if (d < 0) d += 360;
    if (d > 0.01 && d < width * 30 - 0.01) pts.push([x, z]);
  });
  pts.push(ray(phi2));
  return pts;
}
function sq1HalfFootprint(right) {
  /* Mitad del cuadrado a un lado del plano de corte. */
  const n = SQ1_AXIS;
  let poly = [[-1,-1],[1,-1],[1,1],[-1,1]];
  const inside = p => (right ? 1 : -1) * (n[0]*p[0] + n[2]*p[1]) >= -1e-9;
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    if (inside(a)) out.push(a);
    if (inside(a) !== inside(b)) {
      const da = n[0]*a[0] + n[2]*a[1], db = n[0]*b[0] + n[2]*b[1];
      const t = da / (da - db);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  return out;
}
/* Prisma a partir de su huella: caras con color de pegatina o plástico
   oscuro en las caras internas. */
function sq1Prism(foot, y0, y1, topColor, bottomColor) {
  const faces = [];
  const cx = foot.reduce((s, p) => s + p[0], 0) / foot.length;
  const cz = foot.reduce((s, p) => s + p[1], 0) / foot.length;
  const addFace = (pts, color, hint) => {
    /* Normal por Newell; se orienta hacia fuera. */
    let nx = 0, ny = 0, nz = 0;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      nx += (a[1] - b[1]) * (a[2] + b[2]);
      ny += (a[2] - b[2]) * (a[0] + b[0]);
      nz += (a[0] - b[0]) * (a[1] + b[1]);
    }
    if (nx*hint[0] + ny*hint[1] + nz*hint[2] < 0) pts = pts.slice().reverse();
    faces.push({ pts, color });
  };
  addFace(foot.map(([x, z]) => [x, y1, z]), topColor, [0, 1, 0]);
  addFace(foot.map(([x, z]) => [x, y0, z]), bottomColor, [0, -1, 0]);
  for (let i = 0; i < foot.length; i++) {
    const a = foot[i], b = foot[(i + 1) % foot.length];
    let color = null;
    if (Math.abs(a[1] - 1) < 1e-6 && Math.abs(b[1] - 1) < 1e-6) color = COLORS.F;
    else if (Math.abs(a[1] + 1) < 1e-6 && Math.abs(b[1] + 1) < 1e-6) color = COLORS.B;
    else if (Math.abs(a[0] - 1) < 1e-6 && Math.abs(b[0] - 1) < 1e-6) color = COLORS.R;
    else if (Math.abs(a[0] + 1) < 1e-6 && Math.abs(b[0] + 1) < 1e-6) color = COLORS.L;
    const mx = (a[0] + b[0]) / 2 - cx, mz = (a[1] + b[1]) / 2 - cz;
    addFace([[a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]]],
      color, [mx, 0, mz]);
  }
  return faces;
}
const SQ1_PIECES_3D = (() => {
  const solved = new Sq1(), pieces = [], home = {};
  ['U', 'D'].forEach(layer => {
    solved.layerPieces(layer).forEach(({ piece, start, width }) => {
      const y0 = layer === 'U' ? 0.16 : -1, y1 = layer === 'U' ? 1 : -0.16;
      const faces = sq1Prism(sq1Footprint(start, width), y0, y1,
        layer === 'U' ? COLORS[piece.face] : null,
        layer === 'D' ? COLORS[piece.face] : null);
      pieces.push({ id: piece.id, faces });
      home[piece.id] = (start + (width - 1) / 2) * 30;
    });
  });
  pieces.push({ id: 'MR', faces: sq1Prism(sq1HalfFootprint(true), -0.16, 0.16, null, null) });
  pieces.push({ id: 'ML', faces: sq1Prism(sq1HalfFootprint(false), -0.16, 0.16, null, null) });
  return { pieces, home };
})();
/* Huecos del cubo fantasma del solucionador: 12 cuñas de una unidad
   por capa que, juntas, forman el cuadrado vacío de la capa. */
const SQ1_GHOST_WEDGES = (() => {
  const out = {};
  ['U', 'D'].forEach(layer => {
    const y0 = layer === 'U' ? 0.16 : -1, y1 = layer === 'U' ? 1 : -0.16;
    out[layer] = Array.from({ length: 12 }, (_, u) => {
      const faces = sq1Prism(sq1Footprint(u, 1), y0, y1, null, null);
      /* Solo la cara exterior y los laterales del cuadrado (los que
         llevan color de pegatina en el prisma): los radiales
         llenaban el fantasma de líneas en estrella. */
      return faces.filter((f, i) => f.color || (layer === 'U' ? i === 0 : i === 1));
    });
  });
  return out;
})();
function sq1Shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.round((n >> 16) * f));
  const g = Math.min(255, Math.round(((n >> 8) & 255) * f));
  const b = Math.min(255, Math.round((n & 255) * f));
  return `rgb(${r},${g},${b})`;
}
class Sq1View {
  constructor(stageEl, opts) {
    opts = opts || {};
    this.w = opts.width || 340; this.h = opts.height || 300;
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'sq1-canvas';
    this.canvas.setAttribute('role', 'img');
    this.canvas.setAttribute('aria-label', 'Square-1 en 3D');
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = this.w * dpr; this.canvas.height = this.h * dpr;
    this.canvas.style.width = this.w + 'px'; this.canvas.style.height = this.h + 'px';
    this.dpr = dpr;
    stageEl.appendChild(this.canvas);
    this.gl = this.initGL();
    this.ctx = this.gl ? null : this.canvas.getContext('2d');
    this.az = 32; this.el = 26;
    this.state = new Sq1();
    this.ghost = null; /* solucionador: montaje por capas */
    this.onViewChange = null;
    this.transforms = {}; this.pieceLayer = {}; this.pieceUnits = {};
    this.setState(this.state);
    this.bindDrag();
  }
  setState(state) {
    this.ghost = null;
    this.state = state.clone();
    ['U', 'D'].forEach(layer => {
      this.state.layerPieces(layer).forEach(({ piece, start, width }) => {
        const phiCur = (start + (width - 1) / 2) * 30;
        const phiHome = SQ1_PIECES_3D.home[piece.id];
        this.transforms[piece.id] = piece.id[0] === layer
          ? sq1RotY(phiCur - phiHome)
          : sq1MatMul(sq1RotY(phiCur - (150 - phiHome)), SQ1_FLIP);
        this.pieceLayer[piece.id] = layer;
        this.pieceUnits[piece.id] = Array.from({ length: width }, (_, i) => (start + i) % 12);
      });
    });
    this.transforms.ML = sq1Ident();
    this.transforms.MR = this.state.middleFlipped ? SQ1_FLIP : sq1Ident();
    this.render();
  }
  /* Cubo fantasma del solucionador Square-1: silueta transparente
     que se monta por capas. placed = [{id, layer, start, width}]
     en orden desde el frente; middle = null (aún sin elegir) |
     'normal' | 'flipped'; current = capa en curso ('D'|'M'|'U');
     highlight = {layer, start, width} hueco siguiente resaltado. */
  setGhost(placed, middle, current, highlight) {
    this.ghost = { placed, middle, current, highlight };
    this.transforms = {};
    placed.forEach(({ id, layer, start, width }) => {
      const phiCur = (start + (width - 1) / 2) * 30;
      const phiHome = SQ1_PIECES_3D.home[id];
      this.transforms[id] = id[0] === layer
        ? sq1RotY(phiCur - phiHome)
        : sq1MatMul(sq1RotY(phiCur - (150 - phiHome)), SQ1_FLIP);
    });
    this.transforms.ML = sq1Ident();
    this.transforms.MR = middle === 'flipped' ? SQ1_FLIP : sq1Ident();
    this.render();
  }
  /* Giro de vista suave (420 ms) al cambiar de capa en el fantasma. */
  tweenView(az, el) {
    const az0 = this.az, el0 = this.el, t0 = performance.now();
    const token = (this.viewToken = (this.viewToken || 0) + 1);
    const frame = now => {
      if (token !== this.viewToken) return;
      const t = Math.min(1, (now - t0) / 420);
      const e = t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      this.az = az0 + (az - az0) * e;
      this.el = el0 + (el - el0) * e;
      this.render();
      if (t < 1) requestAnimationFrame(frame);
      else if (this.onViewChange) this.onViewChange(this.az, this.el);
    };
    requestAnimationFrame(frame);
  }
  renderItems(anim) {
    if (!this.ghost) {
      return SQ1_PIECES_3D.pieces.map(piece => ({
        faces: piece.faces, alpha: 1, ghost: false,
        m: sq1MatMul(this.animMatrix(piece.id, anim), this.transforms[piece.id])
      }));
    }
    const g = this.ghost, items = [], occupied = { U: new Set(), D: new Set() };
    g.placed.forEach(({ id, layer, start, width }) => {
      for (let i = 0; i < width; i++) occupied[layer].add((start + i) % 12);
      const piece = SQ1_PIECES_3D.pieces.find(p => p.id === id);
      items.push({ faces: piece.faces, alpha: 1, ghost: false, m: this.transforms[id] });
    });
    ['U', 'D'].forEach(layer => {
      const future = (g.current === 'D' && layer === 'U');
      for (let u = 0; u < 12; u++) {
        if (occupied[layer].has(u)) continue;
        const hot = g.highlight && g.highlight.layer === layer &&
          u >= g.highlight.start && u < g.highlight.start + g.highlight.width;
        items.push({ faces: SQ1_GHOST_WEDGES[layer][u], ghost: true,
          alpha: hot ? 0.38 : future ? 0.04 : 0.11, m: sq1Ident() });
      }
    });
    ['ML', 'MR'].forEach(id => {
      const piece = SQ1_PIECES_3D.pieces.find(p => p.id === id);
      if (g.middle) items.push({ faces: piece.faces, alpha: 1, ghost: false, m: this.transforms[id] });
      else items.push({ faces: piece.faces, alpha: g.current === 'M' ? 0.2 : 0.07,
        ghost: true, m: sq1Ident() });
    });
    return items;
  }
  animMatrix(id, anim) {
    if (!anim) return sq1Ident();
    const t = anim.token;
    if (t.slash) {
      const moves = id === 'MR' ||
        (this.pieceUnits[id] && this.pieceUnits[id].every(u => u <= 5));
      return moves ? sq1RotAxis(SQ1_AXIS, (anim.inverse ? -180 : 180) * anim.t) : sq1Ident();
    }
    const sign = anim.inverse ? -1 : 1;
    if (this.pieceLayer[id] === 'U') return sq1RotY(-t.a * sign * 30 * anim.t);
    if (this.pieceLayer[id] === 'D') return sq1RotY(t.b * sign * 30 * anim.t);
    return sq1Ident();
  }
  render(anim) {
    const az = this.az * SQ1_DEG, el = this.el * SQ1_DEG;
    const cam = [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)];
    let right = [cam[2], 0, -cam[0]];
    const rl = Math.hypot(right[0], right[2]) || 1;
    right = [right[0] / rl, 0, right[2] / rl];
    const up = [cam[1]*right[2] - cam[2]*right[1],
                cam[2]*right[0] - cam[0]*right[2],
                cam[0]*right[1] - cam[1]*right[0]];
    const scale = Math.min(this.w, this.h) * 0.32;
    /* WebGL con búfer de profundidad: el orden de pintor en 2D tapaba
       laterales con las caras horizontales internas de la capa media. */
    if (this.gl) { this.renderGL(anim, cam, right, up, scale); return; }
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.w, this.h);
    const cx = this.w / 2, cy = this.h / 2;
    const light = [-0.35, 0.85, 0.55];
    const ll = Math.hypot(light[0], light[1], light[2]);
    const faces = [];
    for (const item of this.renderItems(anim)) {
      const m = item.m;
      for (const face of item.faces) {
        const pts3 = face.pts.map(p => sq1MatVec(m, p));
        let nx = 0, ny = 0, nz = 0;
        for (let i = 0; i < pts3.length; i++) {
          const a = pts3[i], b = pts3[(i + 1) % pts3.length];
          nx += (a[1] - b[1]) * (a[2] + b[2]);
          ny += (a[2] - b[2]) * (a[0] + b[0]);
          nz += (a[0] - b[0]) * (a[1] + b[1]);
        }
        const nl = Math.hypot(nx, ny, nz) || 1;
        const normal = [nx / nl, ny / nl, nz / nl];
        if (normal[0]*cam[0] + normal[1]*cam[1] + normal[2]*cam[2] <= 0.002) continue;
        /* Orden de pintor por el vértice más lejano: con la media, las
           caras horizontales grandes de la capa media tapaban los
           laterales en forma cúbica. */
        const depths = pts3.map(p => p[0]*cam[0] + p[1]*cam[1] + p[2]*cam[2]);
        const depth = Math.min(...depths);
        const pts2 = pts3.map(p => [
          cx + (p[0]*right[0] + p[1]*right[1] + p[2]*right[2]) * scale,
          cy - (p[0]*up[0] + p[1]*up[1] + p[2]*up[2]) * scale
        ]);
        const shade = 0.74 + 0.34 * Math.max(0,
          (normal[0]*light[0] + normal[1]*light[1] + normal[2]*light[2]) / ll);
        faces.push({ pts2, color: item.ghost ? '#0e9594' : face.color,
          depth, shade, alpha: item.alpha, ghost: item.ghost });
      }
    }
    faces.sort((a, b) => (a.ghost - b.ghost) || (a.depth - b.depth));
    ctx.lineJoin = 'round';
    for (const f of faces) {
      ctx.globalAlpha = f.alpha;
      ctx.beginPath();
      f.pts2.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
      ctx.closePath();
      ctx.fillStyle = f.ghost ? f.color : '#20262a';
      ctx.fill();
      if (f.ghost) {
        ctx.globalAlpha = Math.min(1, f.alpha + 0.35);
        ctx.strokeStyle = '#0e9594'; ctx.lineWidth = 1; ctx.stroke();
      }
      ctx.globalAlpha = 1;
      if (f.color && !f.ghost) {
        /* Pegatina insetada, como en el cubo 3D. */
        const gx = f.pts2.reduce((s, p) => s + p[0], 0) / f.pts2.length;
        const gy = f.pts2.reduce((s, p) => s + p[1], 0) / f.pts2.length;
        ctx.beginPath();
        f.pts2.forEach(([x, y], i) => {
          const ix = gx + (x - gx) * 0.86, iy = gy + (y - gy) * 0.86;
          i ? ctx.lineTo(ix, iy) : ctx.moveTo(ix, iy);
        });
        ctx.closePath();
        ctx.fillStyle = f.color;
        ctx.fill();
      }
    }
  }
  initGL() {
    const gl = this.canvas.getContext('webgl', { antialias: true, alpha: true });
    if (!gl) return null;
    const vs = `attribute vec3 p; attribute vec4 c; varying vec4 v;
      void main(){ v = c; gl_Position = vec4(p, 1.0); }`;
    const fs = `precision mediump float; varying vec4 v;
      void main(){ gl_FragColor = v; }`;
    const compile = (type, src) => {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src); gl.compileShader(sh);
      return gl.getShaderParameter(sh, gl.COMPILE_STATUS) ? sh : null;
    };
    const prog = gl.createProgram();
    const vsh = compile(gl.VERTEX_SHADER, vs), fsh = compile(gl.FRAGMENT_SHADER, fs);
    if (!vsh || !fsh) return null;
    gl.attachShader(prog, vsh); gl.attachShader(prog, fsh);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    const locP = gl.getAttribLocation(prog, 'p');
    const locC = gl.getAttribLocation(prog, 'c');
    gl.enableVertexAttribArray(locP); gl.enableVertexAttribArray(locC);
    gl.vertexAttribPointer(locP, 3, gl.FLOAT, false, 28, 0);
    gl.vertexAttribPointer(locC, 4, gl.FLOAT, false, 28, 12);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthFunc(gl.LEQUAL);
    gl.clearColor(0, 0, 0, 0);
    return gl;
  }
  renderGL(anim, cam, right, up, scale) {
    const gl = this.gl;
    const light = [-0.35, 0.85, 0.55];
    const ll = Math.hypot(light[0], light[1], light[2]);
    const tris = [], ghostTris = [];
    const rgb = (hex, f) => {
      const n = parseInt(hex.slice(1), 16);
      return [Math.min(1, (n >> 16) / 255 * f),
              Math.min(1, ((n >> 8) & 255) / 255 * f),
              Math.min(1, (n & 255) / 255 * f)];
    };
    const proj = p => [
      (p[0]*right[0] + p[1]*right[1] + p[2]*right[2]) * scale / (this.w / 2),
      (p[0]*up[0] + p[1]*up[1] + p[2]*up[2]) * scale / (this.h / 2),
      -(p[0]*cam[0] + p[1]*cam[1] + p[2]*cam[2]) * 0.45
    ];
    for (const item of this.renderItems(anim)) {
      const m = item.m;
      for (const face of item.faces) {
        const pts3 = face.pts.map(p => sq1MatVec(m, p));
        let nx = 0, ny = 0, nz = 0;
        for (let i = 0; i < pts3.length; i++) {
          const a = pts3[i], b = pts3[(i + 1) % pts3.length];
          nx += (a[1] - b[1]) * (a[2] + b[2]);
          ny += (a[2] - b[2]) * (a[0] + b[0]);
          nz += (a[0] - b[0]) * (a[1] + b[1]);
        }
        const nl = Math.hypot(nx, ny, nz) || 1;
        const normal = [nx / nl, ny / nl, nz / nl];
        if (normal[0]*cam[0] + normal[1]*cam[1] + normal[2]*cam[2] <= 0.002) continue;
        const shade = 0.74 + 0.34 * Math.max(0,
          (normal[0]*light[0] + normal[1]*light[1] + normal[2]*light[2]) / ll);
        const base = rgb(item.ghost ? '#0e9594' : '#20262a', 1);
        const out = item.ghost ? ghostTris : tris;
        const off = d => pts3.map(p => proj([p[0] + normal[0]*d, p[1] + normal[1]*d, p[2] + normal[2]*d]));
        const pts = off(0);
        for (let i = 1; i + 1 < pts.length; i++)
          [pts[0], pts[i], pts[i + 1]].forEach(p => out.push(p[0], p[1], p[2], base[0], base[1], base[2], item.alpha));
        if (face.color && !item.ghost) {
          const g = [0, 1, 2].map(k => pts3.reduce((s, p) => s + p[k], 0) / pts3.length);
          const inset = pts3.map(p => proj([
            g[0] + (p[0] - g[0]) * 0.86 + normal[0] * 0.006,
            g[1] + (p[1] - g[1]) * 0.86 + normal[1] * 0.006,
            g[2] + (p[2] - g[2]) * 0.86 + normal[2] * 0.006
          ]));
          const col = rgb(face.color, 1);
          for (let i = 1; i + 1 < inset.length; i++)
            [inset[0], inset[i], inset[i + 1]].forEach(p => out.push(p[0], p[1], p[2], col[0], col[1], col[2], 1));
        }
      }
    }
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.depthMask(true);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(tris), gl.DYNAMIC_DRAW);
    gl.drawArrays(gl.TRIANGLES, 0, tris.length / 7);
    if (ghostTris.length) {
      gl.depthMask(false);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(ghostTris), gl.DYNAMIC_DRAW);
      gl.drawArrays(gl.TRIANGLES, 0, ghostTris.length / 7);
      gl.depthMask(true);
    }
  }
  animateToken(token, duration, inverse) {
    return new Promise(resolve => {
      const t0 = performance.now();
      const frame = now => {
        const t = Math.min(1, (now - t0) / duration);
        const eased = t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
        this.render({ token, t: eased, inverse });
        if (t < 1) requestAnimationFrame(frame);
        else resolve();
      };
      requestAnimationFrame(frame);
    });
  }
  bindDrag() {
    let drag = null;
    this.canvas.addEventListener('pointerdown', e => {
      drag = { x: e.clientX, y: e.clientY, az: this.az, el: this.el };
      this.canvas.setPointerCapture(e.pointerId);
    });
    this.canvas.addEventListener('pointermove', e => {
      if (!drag) return;
      this.az = drag.az - (e.clientX - drag.x) * 0.45;
      this.el = Math.max(-80, Math.min(80, drag.el + (e.clientY - drag.y) * 0.45));
      this.render();
    });
    ['pointerup', 'pointercancel'].forEach(ev =>
      this.canvas.addEventListener(ev, () => {
        if (drag && this.onViewChange) this.onViewChange(this.az, this.el);
        drag = null;
      }));
  }
}

/* Reproductor Square-1: misma interfaz que Player. El cubo 3D es lo
   principal y se deforma de verdad; el diagrama de dos paneles queda
   debajo como apoyo para reconocer el caso. Todo progresivo
   (860 ms a 1×, como el cubo 3D). */
class Sq1Player {
  constructor(root, opts) {
    this.root = root;
    this.puzzle = 'sq1';
    this.moves = parseSq1Alg(opts.alg || '');
    this.initial = opts.initial || new Sq1();
    this.state = this.initial.clone();
    this.index = 0;
    this.playing = false;
    this.speed = 1;
    this.onIndex = opts.onIndex || null;
    root.innerHTML = `
      <div class="player">
        <div class="sq1-stage">
          <div class="sq1-3d"></div>
          <div class="sq1-diagram-wrap"></div>
        </div>
        <div class="player-controls">
          <button class="pbtn" data-act="reset" title="Volver al principio">${ICONS.reset}</button>
          <button class="pbtn" data-act="back" title="Movimiento anterior (←)">${ICONS.back}</button>
          <button class="pbtn primary" data-act="play" title="Reproducir / pausa (espacio)">${ICONS.play}</button>
          <button class="pbtn" data-act="step" title="Movimiento siguiente (→)">${ICONS.step}</button>
          <select data-act="speed" title="Velocidad">
            <option value="0.5">0,5×</option><option value="1" selected>1×</option>
            <option value="1.5">1,5×</option><option value="2">2×</option>
          </select>
          <span class="muted small" data-role="counter"></span>
        </div>
        <div class="move-chips">${moveChipsHTML(this.moves, this.puzzle)}</div>
        <div class="player-cap" style="display:none"></div>
      </div>`;
    this.view = new Sq1View($('.sq1-3d', root), { width: 340, height: 300 });
    this.render();
    this.updateUI();
    root.addEventListener('click', e => {
      const btn = e.target.closest('[data-act]');
      if (!btn) return;
      const act = btn.dataset.act;
      if (act === 'play') this.togglePlay();
      else if (act === 'step') { this.stop(); this.stepForward(); }
      else if (act === 'back') { this.stop(); this.stepBack(); }
      else if (act === 'reset') { this.stop(); this.reset(); }
    });
    $('[data-act="speed"]', root).addEventListener('change', e => { this.speed = parseFloat(e.target.value); });
  }
  render() {
    this.view.setState(this.state);
    $('.sq1-diagram-wrap', this.root).innerHTML = sq1DiagramSVG(this.state, 112);
  }
  load(alg, initial) {
    this.stop();
    this.moves = parseSq1Alg(alg || '');
    this.initial = initial || new Sq1();
    this.state = this.initial.clone();
    this.index = 0;
    $('.move-chips', this.root).innerHTML = moveChipsHTML(this.moves, this.puzzle);
    this.render(); this.updateUI();
  }
  reset() { this.index = 0; this.state = this.initial.clone(); this.render(); this.updateUI(); }
  updateUI() {
    $$('.move-chip', this.root).forEach((chip, i) => {
      chip.classList.toggle('done', i < this.index);
      chip.classList.toggle('now', i === this.index);
    });
    $('[data-role="counter"]', this.root).textContent =
      this.moves.length ? `${this.index} / ${this.moves.length}` : '';
    $('[data-act="play"]', this.root).innerHTML = this.playing ? ICONS.pause : ICONS.play;
    if (this.onIndex) this.onIndex(this.index);
  }
  async animateToken(t, inverse) {
    const dur = 860 / this.speed;
    const ease = 'cubic-bezier(.4,.05,.25,1)';
    const anims = [this.view.animateToken(t, dur, inverse)];
    if (t.slash) {
      $$('.sq1-piece[data-half="right"]', this.root).forEach(g => {
        g.style.transformBox = 'view-box';
        const cx = g.closest('.sq1-pieces').dataset.layer === 'U' ? 62 : 186;
        g.style.transformOrigin = cx + 'px 76px';
        anims.push(g.animate(
          [{ transform: 'scaleY(1)', opacity: 1 }, { transform: 'scaleY(0)', opacity: .55 },
           { transform: 'scaleY(-1)', opacity: 1 }],
          { duration: dur, easing: ease }).finished.catch(() => {}));
      });
    } else {
      const sign = inverse ? -1 : 1;
      [['U', t.a * sign], ['D', -t.b * sign]].forEach(([layer, deg]) => {
        if (!deg) return;
        const g = $(`.sq1-pieces[data-layer="${layer}"]`, this.root);
        if (!g) return;
        g.style.transformBox = 'view-box';
        g.style.transformOrigin = (layer === 'U' ? 62 : 186) + 'px 76px';
        anims.push(g.animate(
          [{ transform: 'rotate(0deg)' }, { transform: `rotate(${deg * 30}deg)` }],
          { duration: dur, easing: ease }).finished.catch(() => {}));
      });
    }
    await Promise.all(anims);
  }
  async stepForward() {
    if (this.index >= this.moves.length || this.animating) return false;
    this.animating = true;
    const t = this.moves[this.index];
    await this.animateToken(t, false);
    this.state.applyToken(t);
    this.index++; this.animating = false;
    this.render(); this.updateUI();
    return true;
  }
  async stepBack() {
    if (this.index <= 0 || this.animating) return false;
    this.animating = true;
    const t = this.moves[this.index - 1];
    const inv = t.slash ? t : { a: -t.a, b: -t.b, name: t.name };
    await this.animateToken(t, true);
    this.state.applyToken(inv);
    this.index--; this.animating = false;
    this.render(); this.updateUI();
    return true;
  }
  async togglePlay() {
    if (this.playing) { this.stop(); return; }
    if (this.index >= this.moves.length) this.reset();
    this.playing = true; this.updateUI();
    while (this.playing && this.index < this.moves.length) {
      await this.stepForward();
      if (this.playing) await new Promise(r => setTimeout(r, 180 / this.speed));
    }
    this.playing = false; this.updateUI();
  }
  stop() { this.playing = false; this.updateUI(); }
}

/* ---------------- Skewb: diagrama y reproductor ----------------
   Diagrama de una cara: rombo central y 4 triángulos de esquina,
   con los triángulos laterales desplegados fuera de cada borde.
   En la cara de abajo se dibuja como vista desde arriba a través
   del cubo (delante abajo, derecha a la derecha), para que los
   faros blancos se vean en el lado que les toca. En el paso de
   centros se dibuja la plantilla de las 6 caras. */
function skewbPoly(pts, fill) {
  const gx = pts.reduce((a, p) => a + p[0], 0) / pts.length;
  const gy = pts.reduce((a, p) => a + p[1], 0) / pts.length;
  const inset = pts.map(([x, y]) => [gx + (x - gx) * 0.88, gy + (y - gy) * 0.88]);
  return `<polygon points="${inset.map(p => p.map(v => v.toFixed(1)).join(',')).join(' ')}"
    fill="${fill}" stroke="rgba(0,0,0,.28)" stroke-width="1" stroke-linejoin="round"/>`;
}
function skewbFacePolys(state, face, ox, oy, size) {
  /* Cara en la plantilla: ejes locales derecha/arriba como en el
     solucionador. Devuelve el fondo de plástico y las pegatinas. */
  const axes = {
    U: { right: [1,0,0], up: [0,0,-1] }, D: { right: [1,0,0], up: [0,0,1] },
    F: { right: [1,0,0], up: [0,1,0] }, B: { right: [-1,0,0], up: [0,1,0] },
    R: { right: [0,0,-1], up: [0,1,0] }, L: { right: [0,0,1], up: [0,1,0] }
  }[face];
  const dir = window.SkewbEngine.DIR_OF_FACE[face];
  const cornerPos = (sr, su) => [0,1,2].map(i => dir[i] + axes.right[i] * sr + axes.up[i] * su);
  const x0 = ox, y0 = oy, x1 = ox + size, y1 = oy + size, mx = ox + size / 2, my = oy + size / 2;
  const corners = [
    { pos: cornerPos(-1, 1), pts: [[x0,y0],[mx,y0],[x0,my]] },
    { pos: cornerPos(1, 1), pts: [[x1,y0],[x1,my],[mx,y0]] },
    { pos: cornerPos(1, -1), pts: [[x1,y1],[mx,y1],[x1,my]] },
    { pos: cornerPos(-1, -1), pts: [[x0,y1],[x0,my],[mx,y1]] }
  ];
  let out = `<rect x="${x0}" y="${y0}" width="${size}" height="${size}" rx="${size * 0.09}" fill="#20262a"/>`;
  out += skewbPoly([[mx,y0],[x1,my],[mx,y1],[x0,my]],
    COLORS[state.sticker(dir, dir)]);
  corners.forEach(c => { out += skewbPoly(c.pts, COLORS[state.sticker(c.pos, dir)]); });
  return out;
}
function skewbMainDiagram(state, face, s) {
  /* Cara principal con laterales desplegados. face: 'U' o 'D'. */
  const isU = face === 'U';
  const dir = isU ? [0,1,0] : [0,-1,0];
  const x0 = 34, y0 = 34, size = 92, x1 = x0 + size, y1 = y0 + size, mx = x0 + size / 2, my = y0 + size / 2;
  /* Esquinas de la cara en el dibujo: TL, TR, BR, BL. */
  const cornerAt = isU
    ? { TL: [-1,1,-1], TR: [1,1,-1], BR: [1,1,1], BL: [-1,1,1] }
    : { TL: [-1,-1,-1], TR: [1,-1,-1], BR: [1,-1,1], BL: [-1,-1,1] };
  const sideDir = { top: [0,0,-1], bottom: [0,0,1], left: [-1,0,0], right: [1,0,0] };
  const tri = (a, b, apex) => [a, b, apex];
  const sides = [
    { pos: cornerAt.TL, dir: sideDir.top, pts: tri([x0,y0],[mx,y0],[(x0+mx)/2,y0-25]) },
    { pos: cornerAt.TR, dir: sideDir.top, pts: tri([mx,y0],[x1,y0],[(mx+x1)/2,y0-25]) },
    { pos: cornerAt.BL, dir: sideDir.bottom, pts: tri([x0,y1],[mx,y1],[(x0+mx)/2,y1+25]) },
    { pos: cornerAt.BR, dir: sideDir.bottom, pts: tri([mx,y1],[x1,y1],[(mx+x1)/2,y1+25]) },
    { pos: cornerAt.TL, dir: sideDir.left, pts: tri([x0,y0],[x0,my],[x0-25,(y0+my)/2]) },
    { pos: cornerAt.BL, dir: sideDir.left, pts: tri([x0,my],[x0,y1],[x0-25,(my+y1)/2]) },
    { pos: cornerAt.TR, dir: sideDir.right, pts: tri([x1,y0],[x1,my],[x1+25,(y0+my)/2]) },
    { pos: cornerAt.BR, dir: sideDir.right, pts: tri([x1,my],[x1,y1],[x1+25,(my+y1)/2]) }
  ];
  let out = `<rect x="${x0}" y="${y0}" width="${size}" height="${size}" rx="9" fill="#20262a"/>`;
  out += skewbPoly([[mx,y0],[x1,my],[mx,y1],[x0,my]], COLORS[state.sticker(dir, dir)]);
  [['TL', [[x0,y0],[mx,y0],[x0,my]]], ['TR', [[x1,y0],[x1,my],[mx,y0]]],
   ['BR', [[x1,y1],[mx,y1],[x1,my]]], ['BL', [[x0,y1],[x0,my],[mx,y1]]]
  ].forEach(([k, pts]) => { out += skewbPoly(pts, COLORS[state.sticker(cornerAt[k], dir)]); });
  sides.forEach(sd => { out += skewbPoly(sd.pts, COLORS[state.sticker(sd.pos, sd.dir)]); });
  const label = isU ? 'ARRIBA' : 'ABAJO';
  return `<svg class="skewb-diagram" width="${s}" height="${s}" viewBox="0 0 160 160" role="img" aria-label="Diagrama Skewb, cara de ${label.toLowerCase()}">
    ${out}
    <text x="80" y="158" text-anchor="middle" font-size="10" font-weight="700" fill="currentColor" opacity=".45">F</text>
  </svg>`;
}
function skewbNetDiagram(state, s) {
  const cell = 52, gap = 6;
  const pos = { U: [1,0], L: [0,1], F: [1,1], R: [2,1], B: [3,1], D: [1,2] };
  let out = '';
  Object.keys(pos).forEach(f => {
    out += skewbFacePolys(state, f, pos[f][0] * (cell + gap) + 2, pos[f][1] * (cell + gap) + 2, cell);
  });
  const W = 4 * (cell + gap) + 2, H = 3 * (cell + gap) + 2;
  const w = Math.round(s * 1.9);
  return `<svg class="skewb-diagram" width="${w}" height="${Math.round(w * H / W)}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Diagrama Skewb, las 6 caras">${out}</svg>`;
}
function skewbDiagramSVG(state, c, s) {
  if (c && c.level === 'skewb-centros') return skewbNetDiagram(state, s);
  if (c && c.level === 'skewb-esquinas') return skewbMainDiagram(state, 'D', s);
  return skewbMainDiagram(state, 'U', s);
}
/* Notación visual: cubo isométrico resuelto con la esquina que
   gira cada letra y la esquina fija marcada. */
function skewbNotationSVG() {
  const state = new Skewb();
  const face = (pts, letter) => {
    /* pts: 4 esquinas de la cara en orden; rombo central y triángulos */
    const mid = i => [(pts[i][0] + pts[(i + 1) % 4][0]) / 2, (pts[i][1] + pts[(i + 1) % 4][1]) / 2];
    const mids = [0,1,2,3].map(mid);
    let out = `<polygon points="${pts.map(p => p.join(',')).join(' ')}" fill="#20262a" stroke="rgba(0,0,0,.28)" stroke-linejoin="round"/>`;
    out += skewbPoly(mids, COLORS[letter]);
    pts.forEach((p, i) => {
      out += skewbPoly([p, mids[i], mids[(i + 3) % 4]], COLORS[letter]);
    });
    return out;
  };
  const UBL = [110,12], UBR = [184,50], UFR = [110,88], UFL = [36,50];
  const DFL = [36,124], DFR = [110,162], DBR = [184,124];
  const label = (x, y, text, anchor) =>
    `<circle cx="${x}" cy="${y}" r="11" fill="var(--surface)" stroke="var(--orange)" stroke-width="2"/>
     <text x="${x}" y="${y + 4}" text-anchor="middle" font-size="12" font-weight="800" fill="var(--orange)">${text}</text>`;
  return `<svg class="skewb-notation" width="300" height="196" viewBox="0 0 220 196" role="img" aria-label="Notación Skewb: qué esquina gira cada letra">
    ${face([UBL,UBR,UFR,UFL], 'U')}
    ${face([UFL,UFR,DFR,DFL], 'F')}
    ${face([UFR,UBR,DBR,DFR], 'R')}
    ${label(UBL[0], UBL[1], 'U')}
    ${label(DFL[0], DFL[1], 'L')}
    ${label(DBR[0], DBR[1], 'R')}
    <circle cx="${UFR[0]}" cy="${UFR[1]}" r="11" fill="var(--surface)" stroke="var(--teal)" stroke-width="2"/>
    <polygon points="0,-6 1.8,-2.4 5.7,-1.9 2.9,0.8 3.6,4.7 0,2.8 -3.6,4.7 -2.9,0.8 -5.7,-1.9 -1.8,-2.4" transform="translate(${UFR[0]},${UFR[1]})" fill="var(--teal)"/>
    <text x="110" y="190" text-anchor="middle" font-size="10.5" font-weight="700" fill="currentColor" opacity=".55">B = oculta abajo-izquierda-detrás · estrella = esquina fija</text>
  </svg>`;
}

/* Skewb en 3D: cada pieza es un poliedro rígido (esquina: tetraedro
   con ápice en el centro del cubo; centro: pirámide de base el
   rombo). Mismo estilo plano que el Square-1: plástico #20262a y
   pegatina plana insetada, sin sombra oscura alrededor. */
const SKEWB_PIECES_3D = (() => {
  const solved = new Skewb(), pieces = [];
  /* Orienta el orden de vértices para que la normal mire fuera
     de la pieza (si no, el descarte de caras traseras se come
     pegatinas y se ve el plástico interior). */
  const orient = (pts, interior) => {
    let nx = 0, ny = 0, nz = 0;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      nx += (a[1] - b[1]) * (a[2] + b[2]);
      ny += (a[2] - b[2]) * (a[0] + b[0]);
      nz += (a[0] - b[0]) * (a[1] + b[1]);
    }
    const c = [0,1,2].map(k => pts.reduce((sum, p) => sum + p[k], 0) / pts.length);
    const dot = nx * (c[0] - interior[0]) + ny * (c[1] - interior[1]) + nz * (c[2] - interior[2]);
    return dot < 0 ? pts.slice().reverse() : pts;
  };
  solved.pieces.forEach(piece => {
    const faces = [];
    const pushFace = (pts, color, interior) => faces.push({ pts: orient(pts, interior), color });
    if (piece.type === 'corner') {
      const [sx, sy, sz] = piece.home;
      const C = piece.home, Mx = [0,sy,sz], My = [sx,0,sz], Mz = [sx,sy,0], O = [0,0,0];
      const interior = [sx * 0.45, sy * 0.45, sz * 0.45];
      pushFace([C,Mx,Mz], COLORS[window.SkewbEngine.FACE_OF_DIR[[0,sy,0].join(',')]], interior);
      pushFace([C,My,Mx], COLORS[window.SkewbEngine.FACE_OF_DIR[[0,0,sz].join(',')]], interior);
      pushFace([C,Mz,My], COLORS[window.SkewbEngine.FACE_OF_DIR[[sx,0,0].join(',')]], interior);
      pushFace([Mx,My,O], null, interior);
      pushFace([My,Mz,O], null, interior);
      pushFace([Mz,Mx,O], null, interior);
    } else {
      const d = piece.home;
      const perp = [0,1,2].filter(i => d[i] === 0);
      const a = [0,0,0], b = [0,0,0];
      a[perp[0]] = 1; b[perp[1]] = 1;
      const add = (u, v, k) => u.map((x, i) => x + k * v[i]);
      const diamond = [add(d,a,1), add(d,b,1), add(d,a,-1), add(d,b,-1)];
      const interior = d.map(v => v * 0.45);
      pushFace(diamond, COLORS[window.SkewbEngine.FACE_OF_DIR[d.join(',')]], interior);
      for (let i = 0; i < 4; i++)
        pushFace([diamond[i], diamond[(i + 1) % 4], [0,0,0]], null, interior);
    }
    pieces.push({ home: piece.home, type: piece.type, faces });
  });
  return pieces;
})();
function skewbPieceMatrix(state, piece3d) {
  /* Rotación que lleva la pieza de su sitio a su posición actual. */
  const piece = state.pieces.find(p => p.type === piece3d.type &&
    p.home.join(',') === piece3d.home.join(','));
  const cols = [[0,0,0],[0,0,0],[0,0,0]];
  if (piece.type === 'corner') {
    for (let axis = 0; axis < 3; axis++) {
      const homeDir = [0,0,0]; homeDir[axis] = piece.home[axis];
      const letter = window.SkewbEngine.FACE_OF_DIR[homeDir.join(',')];
      const curDir = Object.keys(piece.st).find(d => piece.st[d] === letter)
        .split(',').map(Number);
      for (let row = 0; row < 3; row++) cols[row][axis] = curDir[row] * piece.home[axis];
    }
    return cols;
  }
  const homeDir = piece.home;
  const curDir = Object.keys(piece.st)[0].split(',').map(Number);
  /* Una rotación cualquiera que lleve homeDir a curDir (el rombo
     es simétrico a cuartos de vuelta). */
  const perms = [[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]];
  for (const p of perms) {
    const parity = (p[0] > p[1]) + (p[0] > p[2]) + (p[1] > p[2]);
    for (let mask = 0; mask < 8; mask++) {
      const signs = [mask & 1 ? -1 : 1, mask & 2 ? -1 : 1, mask & 4 ? -1 : 1];
      if (signs[0] * signs[1] * signs[2] * (parity % 2 ? -1 : 1) !== 1) continue;
      const m = [[0,0,0],[0,0,0],[0,0,0]];
      for (let row = 0; row < 3; row++) m[row][p[row]] = signs[row];
      const mapped = [0,1,2].map(row =>
        m[row][0]*homeDir[0] + m[row][1]*homeDir[1] + m[row][2]*homeDir[2]);
      if (mapped.join(',') === curDir.join(',')) return m;
    }
  }
  return [[1,0,0],[0,1,0],[0,0,1]];
}
class SkewbView {
  constructor(stageEl, opts) {
    opts = opts || {};
    this.w = opts.width || 340; this.h = opts.height || 300;
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'sq1-canvas';
    this.canvas.setAttribute('role', 'img');
    this.canvas.setAttribute('aria-label', 'Skewb en 3D');
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = this.w * dpr; this.canvas.height = this.h * dpr;
    this.canvas.style.width = this.w + 'px'; this.canvas.style.height = this.h + 'px';
    this.dpr = dpr;
    stageEl.appendChild(this.canvas);
    this.gl = this.initGL();
    this.ctx = this.gl ? null : this.canvas.getContext('2d');
    this.az = 32; this.el = 26;
    this.state = new Skewb();
    this.matrices = {};
    this.setState(this.state);
    this.bindDrag();
  }
  setState(state) {
    this.state = state.clone();
    SKEWB_PIECES_3D.forEach(p => {
      this.matrices[p.type + p.home.join(',')] = skewbPieceMatrix(this.state, p);
    });
    this.render();
  }
  animTransform(piece3d, anim) {
    /* Rotación de la animación para esta pieza, o identidad. */
    if (!anim) return null;
    const piece = this.state.pieces.find(p => p.type === piece3d.type &&
      p.home.join(',') === piece3d.home.join(','));
    const tok = anim.token;
    if (window.SkewbEngine.MOVE_CORNERS[tok.base]) {
      const corner = window.SkewbEngine.MOVE_CORNERS[tok.base];
      const moves = piece.pos[0]*corner[0] + piece.pos[1]*corner[1] + piece.pos[2]*corner[2] > 0;
      if (!moves) return null;
      return { axis: corner, deg: -120 * tok.dir * (anim.inverse ? -1 : 1) * anim.t };
    }
    const axes = { x: [1,0,0], y: [0,1,0], z: [0,0,1] };
    return { axis: axes[tok.base], deg: -90 * tok.dir * (anim.inverse ? -1 : 1) * anim.t };
  }
  piecePoints(piece3d, anim) {
    const m = this.matrices[piece3d.type + piece3d.home.join(',')];
    const rot = this.animTransform(piece3d, anim);
    return piece3d.faces.map(face => ({
      color: face.color,
      pts: face.pts.map(p => {
        let q = [0,1,2].map(row => m[row][0]*p[0] + m[row][1]*p[1] + m[row][2]*p[2]);
        if (rot) q = window.SkewbEngine.rotVecFloat(q, rot.axis, rot.deg);
        return q;
      })
    }));
  }
  render(anim) {
    const az = this.az * SQ1_DEG, el = this.el * SQ1_DEG;
    const cam = [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)];
    let right = [cam[2], 0, -cam[0]];
    const rl = Math.hypot(right[0], right[2]) || 1;
    right = [right[0] / rl, 0, right[2] / rl];
    const up = [cam[1]*right[2] - cam[2]*right[1],
                cam[2]*right[0] - cam[0]*right[2],
                cam[0]*right[1] - cam[1]*right[0]];
    const scale = Math.min(this.w, this.h) * 0.32;
    if (this.gl) { this.renderGL(anim, cam, right, up, scale); return; }
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.w, this.h);
    const cx = this.w / 2, cy = this.h / 2;
    const faces = [];
    for (const piece of SKEWB_PIECES_3D) {
      for (const face of this.piecePoints(piece, anim)) {
        const pts3 = face.pts;
        let nx = 0, ny = 0, nz = 0;
        for (let i = 0; i < pts3.length; i++) {
          const a = pts3[i], b = pts3[(i + 1) % pts3.length];
          nx += (a[1] - b[1]) * (a[2] + b[2]);
          ny += (a[2] - b[2]) * (a[0] + b[0]);
          nz += (a[0] - b[0]) * (a[1] + b[1]);
        }
        const nl = Math.hypot(nx, ny, nz) || 1;
        const normal = [nx / nl, ny / nl, nz / nl];
        if (normal[0]*cam[0] + normal[1]*cam[1] + normal[2]*cam[2] <= 0.002) continue;
        const depths = pts3.map(p => p[0]*cam[0] + p[1]*cam[1] + p[2]*cam[2]);
        faces.push({
          color: face.color, depth: Math.min(...depths),
          pts2: pts3.map(p => [
            cx + (p[0]*right[0] + p[1]*right[1] + p[2]*right[2]) * scale,
            cy - (p[0]*up[0] + p[1]*up[1] + p[2]*up[2]) * scale
          ])
        });
      }
    }
    faces.sort((a, b) => a.depth - b.depth);
    ctx.lineJoin = 'round';
    for (const f of faces) {
      ctx.beginPath();
      f.pts2.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
      ctx.closePath();
      ctx.fillStyle = '#20262a';
      ctx.fill();
      if (f.color) {
        const gx = f.pts2.reduce((s, p) => s + p[0], 0) / f.pts2.length;
        const gy = f.pts2.reduce((s, p) => s + p[1], 0) / f.pts2.length;
        ctx.beginPath();
        f.pts2.forEach(([x, y], i) => {
          const ix = gx + (x - gx) * 0.86, iy = gy + (y - gy) * 0.86;
          i ? ctx.lineTo(ix, iy) : ctx.moveTo(ix, iy);
        });
        ctx.closePath();
        ctx.fillStyle = f.color;
        ctx.fill();
      }
    }
  }
  initGL() {
    const gl = this.canvas.getContext('webgl', { antialias: true, alpha: true });
    if (!gl) return null;
    const vs = `attribute vec3 p; attribute vec3 c; varying vec3 v;
      void main(){ v = c; gl_Position = vec4(p, 1.0); }`;
    const fs = `precision mediump float; varying vec3 v;
      void main(){ gl_FragColor = vec4(v, 1.0); }`;
    const compile = (type, src) => {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src); gl.compileShader(sh);
      return gl.getShaderParameter(sh, gl.COMPILE_STATUS) ? sh : null;
    };
    const prog = gl.createProgram();
    const vsh = compile(gl.VERTEX_SHADER, vs), fsh = compile(gl.FRAGMENT_SHADER, fs);
    if (!vsh || !fsh) return null;
    gl.attachShader(prog, vsh); gl.attachShader(prog, fsh);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    const locP = gl.getAttribLocation(prog, 'p');
    const locC = gl.getAttribLocation(prog, 'c');
    gl.enableVertexAttribArray(locP); gl.enableVertexAttribArray(locC);
    gl.vertexAttribPointer(locP, 3, gl.FLOAT, false, 24, 0);
    gl.vertexAttribPointer(locC, 3, gl.FLOAT, false, 24, 12);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.clearColor(0, 0, 0, 0);
    return gl;
  }
  renderGL(anim, cam, right, up, scale) {
    const gl = this.gl;
    const tris = [];
    const rgb = hex => {
      const n = parseInt(hex.slice(1), 16);
      return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
    };
    const proj = p => [
      (p[0]*right[0] + p[1]*right[1] + p[2]*right[2]) * scale / (this.w / 2),
      (p[0]*up[0] + p[1]*up[1] + p[2]*up[2]) * scale / (this.h / 2),
      -(p[0]*cam[0] + p[1]*cam[1] + p[2]*cam[2]) * 0.45
    ];
    for (const piece of SKEWB_PIECES_3D) {
      for (const face of this.piecePoints(piece, anim)) {
        const pts3 = face.pts;
        let nx = 0, ny = 0, nz = 0;
        for (let i = 0; i < pts3.length; i++) {
          const a = pts3[i], b = pts3[(i + 1) % pts3.length];
          nx += (a[1] - b[1]) * (a[2] + b[2]);
          ny += (a[2] - b[2]) * (a[0] + b[0]);
          nz += (a[0] - b[0]) * (a[1] + b[1]);
        }
        const nl = Math.hypot(nx, ny, nz) || 1;
        const normal = [nx / nl, ny / nl, nz / nl];
        if (normal[0]*cam[0] + normal[1]*cam[1] + normal[2]*cam[2] <= 0.002) continue;
        const base = rgb('#20262a');
        const pts = pts3.map(proj);
        for (let i = 1; i + 1 < pts.length; i++)
          [pts[0], pts[i], pts[i + 1]].forEach(p => tris.push(p[0], p[1], p[2], base[0], base[1], base[2]));
        if (face.color) {
          const g = [0,1,2].map(k => pts3.reduce((s, p) => s + p[k], 0) / pts3.length);
          const inset = pts3.map(p => proj([
            g[0] + (p[0] - g[0]) * 0.86 + normal[0] * 0.006,
            g[1] + (p[1] - g[1]) * 0.86 + normal[1] * 0.006,
            g[2] + (p[2] - g[2]) * 0.86 + normal[2] * 0.006
          ]));
          const col = rgb(face.color);
          for (let i = 1; i + 1 < inset.length; i++)
            [inset[0], inset[i], inset[i + 1]].forEach(p => tris.push(p[0], p[1], p[2], col[0], col[1], col[2]));
        }
      }
    }
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(tris), gl.DYNAMIC_DRAW);
    gl.drawArrays(gl.TRIANGLES, 0, tris.length / 6);
  }
  animateToken(token, duration, inverse) {
    return new Promise(resolve => {
      const t0 = performance.now();
      const frame = now => {
        const t = Math.min(1, (now - t0) / duration);
        const eased = t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
        this.render({ token, t: eased, inverse });
        if (t < 1) requestAnimationFrame(frame);
        else resolve();
      };
      requestAnimationFrame(frame);
    });
  }
  bindDrag() {
    let drag = null;
    this.canvas.addEventListener('pointerdown', e => {
      drag = { x: e.clientX, y: e.clientY, az: this.az, el: this.el };
      this.canvas.setPointerCapture(e.pointerId);
    });
    this.canvas.addEventListener('pointermove', e => {
      if (!drag) return;
      this.az = drag.az - (e.clientX - drag.x) * 0.45;
      this.el = Math.max(-80, Math.min(80, drag.el + (e.clientY - drag.y) * 0.45));
      this.render();
    });
    ['pointerup', 'pointercancel'].forEach(ev =>
      this.canvas.addEventListener(ev, () => { drag = null; }));
  }
}

/* Reproductor Skewb: misma interfaz que Player y Sq1Player. */
class SkewbPlayer {
  constructor(root, opts) {
    this.root = root;
    this.puzzle = 'skewb';
    this.moves = parseSkewbAlg(opts.alg || '');
    this.initial = opts.initial || new Skewb();
    this.state = this.initial.clone();
    this.index = 0;
    this.playing = false;
    this.speed = 1;
    this.caseRef = opts.caseRef || null;
    this.onIndex = opts.onIndex || null;
    root.innerHTML = `
      <div class="player">
        <div class="sq1-stage">
          <div class="sq1-3d"></div>
          <div class="sq1-diagram-wrap"></div>
        </div>
        <div class="player-controls">
          <button class="pbtn" data-act="reset" title="Volver al principio">${ICONS.reset}</button>
          <button class="pbtn" data-act="back" title="Movimiento anterior (←)">${ICONS.back}</button>
          <button class="pbtn primary" data-act="play" title="Reproducir / pausa (espacio)">${ICONS.play}</button>
          <button class="pbtn" data-act="step" title="Movimiento siguiente (→)">${ICONS.step}</button>
          <select data-act="speed" title="Velocidad">
            <option value="0.5">0,5×</option><option value="1" selected>1×</option>
            <option value="1.5">1,5×</option><option value="2">2×</option>
          </select>
          <span class="muted small" data-role="counter"></span>
        </div>
        <div class="move-chips">${moveChipsHTML(this.moves, this.puzzle)}</div>
        <div class="player-cap" style="display:none"></div>
      </div>`;
    this.view = new SkewbView($('.sq1-3d', root), { width: 340, height: 300 });
    this.render();
    this.updateUI();
    root.addEventListener('click', e => {
      const btn = e.target.closest('[data-act]');
      if (!btn) return;
      const act = btn.dataset.act;
      if (act === 'play') this.togglePlay();
      else if (act === 'step') { this.stop(); this.stepForward(); }
      else if (act === 'back') { this.stop(); this.stepBack(); }
      else if (act === 'reset') { this.stop(); this.reset(); }
    });
    $('[data-act="speed"]', root).addEventListener('change', e => { this.speed = parseFloat(e.target.value); });
  }
  render() {
    this.view.setState(this.state);
    const wrap = $('.sq1-diagram-wrap', this.root);
    wrap.innerHTML = this.caseRef ? skewbDiagramSVG(this.state, this.caseRef, 112) : '';
  }
  load(alg, initial) {
    this.stop();
    this.moves = parseSkewbAlg(alg || '');
    this.initial = initial || new Skewb();
    this.state = this.initial.clone();
    this.index = 0;
    $('.move-chips', this.root).innerHTML = moveChipsHTML(this.moves, this.puzzle);
    this.render(); this.updateUI();
  }
  reset() { this.index = 0; this.state = this.initial.clone(); this.render(); this.updateUI(); }
  updateUI() {
    $$('.move-chip', this.root).forEach((chip, i) => {
      chip.classList.toggle('done', i < this.index);
      chip.classList.toggle('now', i === this.index);
    });
    $('[data-role="counter"]', this.root).textContent =
      this.moves.length ? `${this.index} / ${this.moves.length}` : '';
    $('[data-act="play"]', this.root).innerHTML = this.playing ? ICONS.pause : ICONS.play;
    if (this.onIndex) this.onIndex(this.index);
  }
  async stepForward() {
    if (this.index >= this.moves.length || this.animating) return false;
    this.animating = true;
    const t = this.moves[this.index];
    await this.view.animateToken(t, 860 / this.speed, false);
    this.state.applyToken(t);
    this.index++; this.animating = false;
    this.render(); this.updateUI();
    return true;
  }
  async stepBack() {
    if (this.index <= 0 || this.animating) return false;
    this.animating = true;
    const t = this.moves[this.index - 1];
    await this.view.animateToken(t, 860 / this.speed, true);
    this.state.applyToken({ base: t.base, dir: t.dir === 2 ? 2 : -t.dir, name: t.name });
    this.index--; this.animating = false;
    this.render(); this.updateUI();
    return true;
  }
  async togglePlay() {
    if (this.playing) { this.stop(); return; }
    if (this.index >= this.moves.length) this.reset();
    this.playing = true; this.updateUI();
    while (this.playing && this.index < this.moves.length) {
      await this.stepForward();
      if (this.playing) await new Promise(r => setTimeout(r, 180 / this.speed));
    }
    this.playing = false; this.updateUI();
  }
  stop() { this.playing = false; this.updateUI(); }
}

function makePlayer(root, opts) {
  return opts.puzzle === 'sq1' ? new Sq1Player(root, opts)
    : opts.puzzle === 'skewb' ? new SkewbPlayer(root, opts) : new Player(root, opts);
}

/* ---------------- Utilidades UI ---------------- */
let toastTimer = null;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
}
function copyText(text, msg) {
  const done = () => toast(msg || 'Copiado');
  if (navigator.clipboard && navigator.clipboard.writeText)
    navigator.clipboard.writeText(text).then(done).catch(() => fallbackCopy(text, done));
  else fallbackCopy(text, done);
}
function fallbackCopy(text, done) {
  const ta = document.createElement('textarea');
  ta.value = text; document.body.appendChild(ta); ta.select();
  try { document.execCommand('copy'); done(); } catch (e) { toast('No se pudo copiar'); }
  ta.remove();
}
const STATUS_LABEL = { 'sin-empezar': 'Sin empezar', 'practicando': 'Practicando', 'aprendido': 'Aprendido' };
function moveDescription(mv) {
  const names = {
    R: 'la cara derecha', L: 'la cara izquierda', U: 'la cara de arriba', D: 'la cara de abajo',
    F: 'la cara delantera', B: 'la cara trasera', M: 'la capa central vertical (como L)',
    E: 'la capa central horizontal (como D)', S: 'la capa central delantera (como F)',
    r: 'la derecha con su capa central (r)', l: 'la izquierda con su capa central (l)',
    u: 'la de arriba con su capa central (u)', d: 'la de abajo con su capa central (d)',
    f: 'la delantera con su capa central (f)', b: 'la trasera con su capa central (b)',
    x: 'todo el cubo como si fuera R', y: 'todo el cubo como si fuera U', z: 'todo el cubo como si fuera F'
  };
  const dir = mv.mult === 2 ? 'media vuelta (180°)'
    : mv.mult === 1 ? 'en sentido horario, mirando esa cara de frente'
    : 'en sentido antihorario, mirando esa cara de frente';
  return `Gira ${names[mv.base]} ${dir}.`;
}
function skewbMoveDescription(t) {
  const corners = {
    R: 'la esquina de abajo-derecha-detrás', L: 'la esquina de abajo-izquierda-delante',
    U: 'la esquina de arriba-izquierda-detrás', B: 'la esquina oculta de abajo-izquierda-detrás'
  };
  if (corners[t.base])
    return 'Gira la mitad del cubo alrededor de ' + corners[t.base] + ' (' + t.base + ') ' +
      (t.dir === 1 ? 'en sentido horario mirando esa esquina de frente.'
                   : 'en sentido antihorario mirando esa esquina de frente.');
  const whole = { x: 'tumbarlo hacia ti', y: 'girarlo como un y del 3x3 (la cara derecha pasa a delante)',
    z: 'tumbarlo a la derecha, como un volante' };
  return 'Gira todo el cubo entero (' + t.name + '): ' + whole[t.base] +
    (t.dir === 2 ? ', media vuelta.' : t.dir === -1 ? ', al revés.' : '.');
}
function sq1MoveDescription(t) {
  if (t.slash) return 'Corte: gira la mitad derecha 180°, sin soltar la mitad izquierda.';
  const part = (n, capa) => n === 0 ? '' :
    capa + ' ' + Math.abs(n) + (Math.abs(n) === 1 ? ' unidad' : ' unidades') +
    (n > 0 ? ' en sentido horario' : ' en sentido antihorario');
  const parts = [part(t.a, 'Arriba'), part(t.b, 'abajo')].filter(Boolean);
  return 'Gira ' + parts.join(' y ') + ' (horario mirando cada capa de frente).';
}
function fmtTime(ms) {
  if (ms == null) return '—';
  const s = ms / 1000;
  if (s < 60) return s.toFixed(2);
  const m = Math.floor(s / 60);
  return m + ':' + (s - m * 60).toFixed(2).padStart(5, '0');
}

/* ---------------- Navegación ----------------
   Primera pantalla: dos cubos (3x3 y 2x2). Cada cubo lleva a su
   página con sus niveles. Entrenador, cronómetro, notación y
   ajustes son globales y viven en la barra lateral. */
let currentPage = 'inicio';
let currentCube = null; /* '3x3' | '2x2' | 'sq1' | 'skewb' | null en inicio */
let activePlayer = null;

function navItems() {
  const items = [{ id: 'inicio', label: 'Inicio' }];
  if (currentCube) {
    items.push({ group: cubeTitle(currentCube) });
    items.push({ id: 'cubo-' + currentCube, label: 'Ruta ' + (currentCube === 'sq1' ? 'Square-1' : currentCube === 'skewb' ? 'Skewb' : currentCube) });
    LEVELS.filter(l => l.cube === currentCube)
      .forEach(l => items.push({ id: l.id, label: l.title.replace('Square-1 · ', '').replace('Skewb · ', ''), color: l.color, level: l }));
  } else {
    items.push({ group: 'Cubos' });
    items.push({ id: 'cubo-3x3', label: '3x3 · CFOP' });
    items.push({ id: 'cubo-2x2', label: '2x2 · Ortega' });
    items.push({ id: 'cubo-sq1', label: 'Square-1 · Principiante' });
    items.push({ id: 'cubo-skewb', label: 'Skewb · Principiante' });
  }
  items.push({ group: 'Practicar' });
  items.push({ id: 'entrenador', label: 'Entrenador' });
  items.push({ id: 'cronometro', label: 'Cronómetro' });
  items.push({ id: 'solucionador', label: 'Solucionador' });
  items.push({ group: 'Referencia' });
  items.push({ id: 'notacion', label: 'Notación' });
  items.push({ id: 'ajustes', label: 'Ajustes' });
  return items;
}

/* Selector superior de cubos: siempre visible, en todas las
   pantallas (inicio incluido, sin ninguno marcado). Miniatura
   con el mismo render 3D del inicio, en pequeño. Se construye
   una sola vez; renderNav solo actualiza cuál está marcado,
   así el solucionador (que llama a renderNav al cambiar de
   cubo) lo mantiene al día sin tocar solver-ui.js.
   Clic: lleva a la página de ese cubo. */
const CUBE_BAR = [['3x3', 'CFOP'], ['2x2', 'Ortega'], ['sq1', 'Principiante'], ['skewb', 'Principiante']];
function activeCube() {
  if (currentPage === 'inicio') return null;
  if (currentPage === 'entrenador') return trainer.cube;
  if (currentPage === 'cronometro') return timer.puzzle;
  if (currentPage === 'solucionador' && typeof solverState !== 'undefined') return solverState.cube;
  return currentCube;
}
function renderCubeBar() {
  const bar = $('#cubeBar');
  if (!bar) return;
  if (!bar.children.length) {
    bar.innerHTML = `<div class="cube-bar-inner">${CUBE_BAR.map(([cube, method]) => `
      <button class="cube-bar-btn" data-cube-bar="${cube}" aria-label="Ir a ${cubeName(cube)}">
        <span class="cube-bar-mini">${cube === 'sq1'
          ? '<span data-bar-sq1></span>'
          : cube === 'skewb'
          ? '<span data-bar-skewb></span>'
          : `<span class="cube-stage cube-bar-stage" data-bar-cube="${cube}"></span>`}</span>
        <span class="cube-bar-text"><strong>${cubeName(cube)}</strong><small>${method}</small></span>
      </button>`).join('')}</div>`;
    $$('[data-bar-cube]', bar).forEach(stage =>
      new Cube3D(stage, stage.dataset.barCube === '2x2' ? 15 : 10, stage.dataset.barCube));
    const barSq1 = $('[data-bar-sq1]', bar);
    if (barSq1) new Sq1View(barSq1, { width: 54, height: 46 });
    const barSkewb = $('[data-bar-skewb]', bar);
    if (barSkewb) new SkewbView(barSkewb, { width: 54, height: 46 });
    $$('[data-cube-bar]', bar).forEach(b => b.addEventListener('click', () => {
      closeModal();
      go('cubo-' + b.dataset.cubeBar);
    }));
  }
  const active = activeCube();
  $$('[data-cube-bar]', bar).forEach(b => {
    const on = b.dataset.cubeBar === active;
    b.classList.toggle('on', on);
    if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
}

/* Navegación móvil (v21): la barra lateral se convierte en
   cajón y la barra inferior marca la sección principal.
   En PC estos elementos no se ven y no hacen nada. */
function setMobileNav(open) {
  document.body.classList.toggle('nav-open', open);
  ['menuBtn', 'mobileMenuBtn'].forEach(id => {
    const b = document.getElementById(id);
    if (b) {
      b.setAttribute('aria-expanded', open ? 'true' : 'false');
      b.setAttribute('aria-label', open ? 'Cerrar menú de secciones' : 'Abrir menú de secciones');
    }
  });
}
function closeMobileNav() { setMobileNav(false); }

function renderNav() {
  renderCubeBar();
  $$('#mobileNav [data-mobile-page]').forEach(b => {
    const on = b.dataset.mobilePage === currentPage;
    b.classList.toggle('on', on);
    if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
  $('#nav').innerHTML = navItems().map(item => {
    if (item.group) return `<div class="nav-group">${esc(item.group)}</div>`;
    const count = item.level ? `${levelProgress(item.level).learned}/${levelProgress(item.level).total}` : '';
    const due = item.id === 'entrenador' && dueCases().length
      ? `<span class="nav-count" style="color:var(--orange);font-weight:700">${dueCases().length} repasos</span>` : '';
    return `<button class="nav-item ${currentPage === item.id ? 'active' : ''}" data-page="${item.id}">
      ${item.color ? `<span class="dot" style="background:${item.color}"></span>` : '<span class="dot" style="background:var(--line)"></span>'}
      <span>${esc(item.label)}</span>${due || (count ? `<span class="nav-count">${count}</span>` : '')}
    </button>`;
  }).join('');
  const all = CASES.concat(ollReducedCases.filter(c => c.edgeOnly), ortegaCases, sq1Cases, skewbCases);
  const learned = all.filter(c => peekState(c.id).status === 'aprendido').length;
  const pct = Math.round(100 * learned / all.length);
  $('#sideProgressText').textContent = pct + '%';
  $('#sideProgressBar').style.width = pct + '%';
  $('#sideProgressCap').textContent = `${learned} de ${all.length} casos aprendidos`;
}
let goToken = 0;
function go(page, instant) {
  const token = ++goToken;
  const content = $('#content');
  if (!instant && content.children.length && page !== currentPage) {
    content.classList.remove('page-enter');
    content.classList.add('page-leave');
    setTimeout(() => { if (token === goToken) go(page, true); }, 270);
    return;
  }
  currentPage = page;
  closeMobileNav();
  if (page === 'inicio') currentCube = null;
  else if (page === 'cubo-3x3') currentCube = '3x3';
  else if (page === 'cubo-2x2') currentCube = '2x2';
  else if (page === 'cubo-sq1') currentCube = 'sq1';
  else if (page === 'cubo-skewb') currentCube = 'skewb';
  else if (levelById(page)) currentCube = levelById(page).cube;
  /* Entrenador y cronómetro siguen al cubo actual (página o
     selector superior); si se entra desde inicio, el cubo que
     tuvieran pasa a ser el actual para barra lateral y superior. */
  if (page === 'entrenador') {
    if (currentCube && !(trainerPreset && trainerPreset.caseId)) trainer.cube = currentCube;
    else if (!currentCube) currentCube = trainer.cube;
  }
  if (page === 'cronometro') {
    if (currentCube) timer.puzzle = currentCube;
    else currentCube = timer.puzzle;
  }
  if (page === 'solucionador' && currentCube &&
      typeof openSolverForCube === 'function') openSolverForCube(currentCube);
  if (activePlayer) { activePlayer.stop(); activePlayer = null; }
  if (typeof stopSolverCamera === 'function') stopSolverCamera();
  stopTimerLoop();
  stopTrainerLoop();
  renderNav();
  content.classList.remove('page-leave');
  content.innerHTML = '';
  content.classList.remove('page-enter');
  void content.offsetWidth; /* reinicia la animación de entrada */
  content.classList.add('page-enter');
  window.scrollTo(0, 0);
  if (page === 'inicio') renderHome(content);
  else if (page === 'cubo-3x3') renderCubePage(content, '3x3');
  else if (page === 'cubo-2x2') renderCubePage(content, '2x2');
  else if (page === 'cubo-sq1') renderCubePage(content, 'sq1');
  else if (page === 'cubo-skewb') renderCubePage(content, 'skewb');
  else if (page === 'entrenador') renderTrainer(content);
  else if (page === 'cronometro') renderTimer(content);
  else if (page === 'solucionador') renderSolver(content);
  else if (page === 'notacion') renderNotation(content);
  else if (page === 'ajustes') renderSettings(content);
  else renderLibrary(content, levelById(page));
  updateFixedLegendForPage();
}
$('.brand').addEventListener('click', () => go('inicio'));
$('#nav').addEventListener('click', e => {
  const btn = e.target.closest('[data-page]');
  if (btn) go(btn.dataset.page);
});
/* Móvil: menú hamburguesa, velo, marca y barra inferior */
['menuBtn', 'mobileMenuBtn'].forEach(id => {
  const b = document.getElementById(id);
  if (b) b.addEventListener('click', () =>
    setMobileNav(!document.body.classList.contains('nav-open')));
});
const navScrim = document.getElementById('navScrim');
if (navScrim) navScrim.addEventListener('click', closeMobileNav);
const mobileBrand = document.getElementById('mobileBrand');
if (mobileBrand) mobileBrand.addEventListener('click', () => go('inicio'));
$$('#mobileNav [data-mobile-page]').forEach(b =>
  b.addEventListener('click', () => go(b.dataset.mobilePage)));

/* ---------------- Tema ---------------- */
function applyTheme() {
  const dark = store.theme === 'oscuro' ||
    (store.theme === 'auto' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  $('#themeBtn').textContent = 'Tema: ' + store.theme;
}
$('#themeBtn').addEventListener('click', () => {
  store.theme = store.theme === 'auto' ? 'claro' : store.theme === 'claro' ? 'oscuro' : 'auto';
  save(); applyTheme();
});
window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);

/* ---------------- Inicio y página de cada cubo ---------------- */
const HABITS = [
  ['f2l-lento', 'F2L lento sin parar', 'Resuelve despacio buscando la siguiente pareja mientras insertas la actual (lookahead).'],
  ['cruz-plan', 'Planificar la cruz en la inspección', 'Antes de empezar, mira dónde va cada arista de la cruz blanca.'],
  ['dedos', 'Finger tricks', 'Giros U con el índice y R con la muñeca, sin regripar el cubo.'],
  ['repaso', 'Repasar los casos que tocan hoy', 'El entrenador te los pone primero si eliges «Repaso pendiente».']
];
function cubeTitle(cube) {
  return cube === '3x3' ? '3x3 · CFOP' : cube === '2x2' ? '2x2 · Ortega'
    : cube === 'skewb' ? 'Skewb · Principiante' : 'Square-1 · Principiante';
}
function cubeName(cube) {
  return cube === 'sq1' ? 'Square-1' : cube === 'skewb' ? 'Skewb' : cube;
}
function nextSuggested(cube) {
  const order = ['oll-2algoritmos','ortega-oll','ortega-pbl','sq1-forma','sq1-co','sq1-eo','sq1-cp','sq1-ep','sq1-final','skewb-capa','skewb-esquinas','skewb-centros','oll-reducido','pll-reducido','pll-completo','oll-completo','f2l-avanzado'];
  for (const id of order) {
    if (cube && levelById(id).cube !== cube) continue;
    const level = levelById(id);
    const c = level.cases().find(x => peekState(x.id).status !== 'aprendido');
    if (c) return { level, c };
  }
  return null;
}
function cubeProgress(cube) {
  const seen = new Set(), cases = [];
  LEVELS.filter(l => l.cube === cube).forEach(l => l.cases().forEach(c => {
    if (!seen.has(c.id)) { seen.add(c.id); cases.push(c); }
  }));
  const learned = cases.filter(c => peekState(c.id).status === 'aprendido').length;
  return { total: cases.length, learned, pct: cases.length ? Math.round(100 * learned / cases.length) : 0 };
}

function renderHome(root) {
  const due = dueCases();
  root.innerHTML = `
    <div class="page-head home-head"><h1>Elige tu cubo</h1></div>
    <div class="home-cubes">
      ${[['3x3', 'CFOP'], ['2x2', 'Ortega'], ['sq1', 'Principiante'], ['skewb', 'Principiante']].map(([cube, method]) => { const pr = cubeProgress(cube); return `
      <button class="card cube-choice" data-cube="${cube}" aria-label="Abrir ${cubeName(cube)} ${method}">
        <span class="home-cube-wrap">${cube === 'sq1'
          ? `<span class="home-sq1" data-home-sq1></span>`
          : cube === 'skewb'
          ? `<span class="home-sq1" data-home-skewb></span>`
          : `<span class="cube-stage home-cube-stage" data-home-cube="${cube}"></span>`}</span>
        <span class="cube-choice-name">${cubeName(cube)}</span>
        <span class="cube-choice-method">${method}</span>
        <span class="bar ${cube !== '3x3' ? 'orange' : ''} cube-choice-bar"><span style="width:${pr.pct}%"></span></span>
        <span class="muted small">${pr.learned}/${pr.total} casos · ${pr.pct}%</span>
      </button>`; }).join('')}
    </div>
    ${due.length ? `<div class="card mt" style="border-color:var(--orange)">
      <strong>Tienes ${due.length} repaso${due.length > 1 ? 's' : ''} pendiente${due.length > 1 ? 's' : ''}.</strong>
      <div class="row mt"><button class="btn small" id="goReview">Repasar ahora</button></div>
    </div>` : ''}`;
  $$('[data-home-cube]', root).forEach(stage => {
    const cube = stage.dataset.homeCube;
    new Cube3D(stage, cube === '2x2' ? 80 : 54, cube);
  });
  const homeSq1 = $('[data-home-sq1]', root);
  if (homeSq1) new Sq1View(homeSq1, { width: 250, height: 224 });
  const homeSkewb = $('[data-home-skewb]', root);
  if (homeSkewb) new SkewbView(homeSkewb, { width: 250, height: 224 });
  $$('[data-cube]', root).forEach(b => b.addEventListener('click', () => go('cubo-' + b.dataset.cube)));
  const gr = $('#goReview', root);
  if (gr) gr.addEventListener('click', () => {
    trainerPreset = { pool: 'repaso', cube: caseCube(due[0]) };
    go('entrenador');
  });
}

function renderCubePage(root, cube) {
  const next = nextSuggested(cube);
  const title = cubeTitle(cube);
  root.innerHTML = `
    <button class="back-link" id="backHome">← Inicio</button>
    <div class="page-head"><h1>${title}</h1>
    </div>
    ${next ? `<div class="card mb">
      <div class="eyebrow">Siguiente</div>
      <div class="row" style="justify-content:space-between">
        <div><strong style="font-size:18px">${esc(next.c.name)}</strong>
        <div class="muted small">${esc(next.level.title)} · ${esc(next.c.group)}</div></div>
        <div class="row">
          <button class="btn plain" id="nextOpen">Ver</button>
          <button class="btn" id="nextTrain">Entrenar</button>
        </div>
      </div>
    </div>` : `<div class="card mb"><strong>¡Todo aprendido en el ${cubeName(cube)}!</strong> <span class="muted">A por los tiempos en el cronómetro.</span></div>`}
    <div class="card mb cube-solver-card">
      <div>
        <div class="eyebrow">Solucionador</div>
        <strong style="font-size:18px">Resolver mi ${cubeName(cube)} deshecho</strong>
        <div class="muted small">${cube === 'sq1'
          ? 'Monta tu cubo capa a capa en el cubo fantasma 3D y te da la solución animada.'
          : cube === 'skewb'
          ? 'Pinta los colores en la plantilla y te da la solución óptima animada.'
          : 'Enséñalo a la cámara o pinta los colores a mano y te da la solución animada.'}</div>
      </div>
      <button class="btn" id="cubeSolver">Abrir solucionador ${cubeName(cube)} →</button>
    </div>
    <div class="grid cols-3">
      ${LEVELS.filter(l => l.cube === cube).map((l, i) => { const pr = levelProgress(l); return `
        <button class="card level-card" data-level="${l.id}">
          <div class="row" style="justify-content:space-between">
            <span class="badge ${i % 2 ? 'orange' : ''}">${cube === '2x2' ? 'Ortega · paso ' + (i + 2) : (cube === 'sq1' || cube === 'skewb') ? 'Paso ' + (i + 1) : 'Nivel ' + (i + 1)}</span>
            <span class="muted small">${pr.learned}/${pr.total}</span>
          </div>
          <h3>${esc(l.title)}</h3>
          <div class="bar ${i % 2 ? 'orange' : ''}"><div style="width:${pr.pct}%"></div></div>
          <div class="level-meta"><span>${pr.pct}%</span></div>
        </button>`; }).join('')}
    </div>
    ${cube === '3x3' ? `<details class="more card mt"><summary>Hábitos</summary><div>
      ${HABITS.map(([id, t, desc]) => `
        <label class="habit"><input type="checkbox" data-habit="${id}" ${store.habits[id] ? 'checked' : ''}>
        <span><strong>${esc(t)}</strong><small>${esc(desc)}</small></span></label>`).join('')}
    </div></details>` : ''}
    <details class="more card mt"><summary>Vídeos y referencias</summary><ul class="tight">
      ${cube === '3x3' ? `
      <li><a href="https://www.youtube.com/watch?v=979lycubm9E" target="_blank" rel="noopener">Tu vídeo de F2L intuitivo</a></li>
      <li><a href="https://www.youtube.com/watch?v=X1zgEjLJ_i0" target="_blank" rel="noopener">Tu vídeo: OLL con 2 algoritmos</a></li>
      <li><a href="https://www.youtube.com/watch?v=GhmYBgLoQQg" target="_blank" rel="noopener">J Perm — OLL reducido (2-look)</a></li>
      <li><a href="https://www.youtube.com/watch?v=f_Yor-ydZjs" target="_blank" rel="noopener">J Perm — PLL reducido (2-look)</a></li>
      <li><a href="https://jperm.net/3x3/cfop" target="_blank" rel="noopener">J Perm — guía CFOP</a> ·
          <a href="https://jperm.net/algs/oll" target="_blank" rel="noopener">OLL completo</a> ·
          <a href="https://jperm.net/algs/pll" target="_blank" rel="noopener">PLL completo</a></li>`
      : cube === '2x2' ? `<li><a href="https://jperm.net/algs/2x2" target="_blank" rel="noopener">J Perm — Ortega 2x2 (OLL + PBL)</a></li>`
      : cube === 'skewb' ? `<li><a href="https://cubingpro.com/skewb/sarah_beginner.html" target="_blank" rel="noopener">Método principiante de Sarah</a> (usa otra notación: aquí se usa la oficial WCA de esquina fija)</li>`
      : `<li><a href="https://www.lyt0112.com/blog/sq1-en" target="_blank" rel="noopener">Método principiante Square-1 (estrella de 6 esquinas)</a></li>`}
    </ul></details>`;
  $('#backHome', root).addEventListener('click', () => go('inicio'));
  $('#cubeSolver', root).addEventListener('click', () => {
    if (typeof openSolverForCube === 'function') openSolverForCube(cube);
    go('solucionador');
  });
  $$('[data-level]', root).forEach(b => b.addEventListener('click', () => go(b.dataset.level)));
  $$('[data-habit]', root).forEach(cb => cb.addEventListener('change', () => {
    store.habits[cb.dataset.habit] = cb.checked; save();
  }));
  if (next) {
    $('#nextOpen', root).addEventListener('click', () => openCase(next.c));
    $('#nextTrain', root).addEventListener('click', () => {
      trainerPreset = { caseId: next.c.id }; go('entrenador');
    });
  }
}

/* ---------------- Biblioteca de un nivel ---------------- */
const libraryFilter = { q: '', status: 'todos', fav: false };
function renderLibrary(root, level) {
  const isF2LIntuitive = level.id === 'f2l-intuitivo';
  root.innerHTML = `
    <button class="back-link" id="backCube">← ${cubeTitle(level.cube)}</button>
    <div class="page-head"><h1>${esc(level.title)}</h1>
    </div>
    ${isF2LIntuitive ? f2lLessonHTML() : ''}
    ${level.id === 'oll-2algoritmos' ? oll2LessonHTML() : ''}
    ${level.id === 'ortega-oll' ? ortegaLessonHTML('oll') : ''}
    ${level.id === 'ortega-pbl' ? ortegaLessonHTML('pbl') : ''}
    ${level.cube === 'sq1' ? sq1LessonHTML(level.id) : ''}
    ${level.cube === 'skewb' ? skewbLessonHTML(level.id) : ''}
    ${level.id === 'oll-reducido' ? `<details class="more card mb"><summary>Cómo funciona</summary><p> primero orientas las <strong>aristas</strong> para formar la cruz amarilla
      (punto, L o línea) y después orientas las <strong>esquinas</strong> con uno de los 7 casos de cruz.
      Esos 7 son casos del OLL completo, así que nada de lo aprendido se pierde.</p></details>` : ''}
    ${level.id === 'pll-reducido' ? `<details class="more card mb"><summary>Cómo funciona</summary><p> primero colocas las <strong>esquinas</strong>
      (T perm si hay faros, Y perm si están en diagonal; gira la capa de arriba hasta que las esquinas coincidan con sus centros)
      y después las <strong>aristas</strong> con Ua, Ub, H o Z. Los 6 son casos del PLL completo.</p></details>` : ''}
    <div class="toolbar">
      <div class="search"><input type="search" id="libSearch" placeholder="Buscar…  ( / )" value="${esc(libraryFilter.q)}"></div>
      <select id="libStatus">
        <option value="todos">Todos</option>
        <option value="sin-empezar">Sin empezar</option>
        <option value="practicando">Practicando</option>
        <option value="aprendido">Aprendidos</option>
        <option value="repaso">Repaso</option>
      </select>
      <button class="chip ${libraryFilter.fav ? 'on' : ''}" id="libFav">${ICONS.star} Favoritos</button>
      <span class="muted small" id="libCount"></span>
    </div>
    <div id="libGroups"></div>`;
  $('#backCube', root).addEventListener('click', () => go('cubo-' + level.cube));
  $('#libStatus', root).value = libraryFilter.status;
  const redraw = () => drawLibraryGroups(level);
  $('#libSearch', root).addEventListener('input', e => { libraryFilter.q = e.target.value; redraw(); });
  $('#libStatus', root).addEventListener('change', e => { libraryFilter.status = e.target.value; redraw(); });
  $('#libFav', root).addEventListener('click', e => {
    libraryFilter.fav = !libraryFilter.fav;
    e.currentTarget.classList.toggle('on', libraryFilter.fav); redraw();
  });
  redraw();
}
function drawLibraryGroups(level) {
  const wrap = $('#libGroups');
  if (!wrap) return;
  const q = libraryFilter.q.trim().toLowerCase();
  const now = Date.now();
  const cases = level.cases().filter(c => {
    const st = peekState(c.id);
    if (libraryFilter.fav && !st.fav) return false;
    if (libraryFilter.status === 'repaso') { if (!(st.due && st.due <= now)) return false; }
    else if (libraryFilter.status !== 'todos' && st.status !== libraryFilter.status) return false;
    if (q && !(c.name + ' ' + c.group + ' ' + c.alg).toLowerCase().includes(q)) return false;
    return true;
  });
  const count = $('#libCount');
  if (count) count.textContent = cases.length;
  if (!cases.length) { wrap.innerHTML = '<div class="card empty">Sin resultados</div>'; return; }
  const groups = [];
  cases.forEach(c => {
    let g = groups.find(x => x.name === c.group);
    if (!g) { g = { name: c.group, cases: [] }; groups.push(g); }
    g.cases.push(c);
  });
  const groupNote = name => {
    const all = [...D.OLL_GROUPS, ...D.PLL_GROUPS, ...D.F2L_GROUPS];
    const found = all.find(x => x[0] === name);
    return found ? found[1] : '';
  };
  wrap.innerHTML = groups.map(g => `
    <h2 class="section">${esc(g.name)} <span class="muted small">(${g.cases.length})</span></h2>
    <div class="case-grid">${g.cases.map(caseCardHTML).join('')}</div>`).join('');
  $$('.case-card', wrap).forEach(card => {
    card.addEventListener('click', e => {
      const c = findCaseAnywhere(card.dataset.id);
      if (e.target.closest('.star')) {
        const st = caseState(c.id); st.fav = !st.fav; save();
        e.target.closest('.star').classList.toggle('on', st.fav);
        renderNav(); return;
      }
      openCase(c);
    });
  });
}
function findCaseAnywhere(id) {
  return skewbCases.find(c => c.id === id) || sq1Cases.find(c => c.id === id) || ortegaCases.find(c => c.id === id) || oll2Cases.find(c => c.id === id) || ollReducedCases.find(c => c.id === id) || pllReducedCases.find(c => c.id === id) || byId(id);
}
function skewbLessonHTML(levelId) {
  const notation = `<details class="more mt"><summary>Notación: qué esquina gira cada letra</summary>
    <div class="skewb-notation-wrap">${skewbNotationSVG()}</div>
    <p style="margin-top:0">Cógelo con el <strong>amarillo arriba</strong> y el <strong>verde delante</strong>:
    la esquina <strong>amarillo-verde-naranja</strong> de arriba-delante-derecha (la de la estrella) no se mueve con ningún giro.
    Cada letra gira la mitad del cubo alrededor de su esquina, un tercio de vuelta en sentido horario
    mirando esa esquina de frente; con apóstrofo (R') gira al revés. No hay medias vueltas.</p>
    <ul class="tight">
      <li><span class="setup-text">R</span> esquina de abajo-derecha-detrás</li>
      <li><span class="setup-text">L</span> esquina de abajo-izquierda-delante</li>
      <li><span class="setup-text">U</span> esquina de arriba-izquierda-detrás</li>
      <li><span class="setup-text">B</span> esquina oculta de abajo-izquierda-detrás</li>
      <li><span class="setup-text">x y z</span> girar todo el cubo entero, como en el 3x3</li>
    </ul></details>`;
  const bodies = {
    'skewb-capa': `<div class="eyebrow">Paso 1 · Primera capa</div>
      <p style="margin:0">Meta: <strong>capa amarilla arriba</strong>, centro y 4 esquinas, con los colores
      laterales en su sitio (verde delante, naranja a la derecha…). La esquina de la estrella ya está puesta:
      construye alrededor de ella. Primero sube el centro amarillo y luego mete las esquinas amarillas
      una a una; los ejemplos de abajo son inserciones típicas de la última esquina.</p>`,
    'skewb-esquinas': `<div class="eyebrow">Paso 2 · Esquinas de abajo</div>
      <p style="margin:0">Con la capa amarilla arriba, mira las pegatinas blancas de abajo:
      o <strong>ninguna</strong> mira hacia abajo (faros blancos a un lado) o miran <strong>dos en diagonal</strong>.
      Se resuelve con el <span class="setup-text">sledgehammer R' B R B'</span> y su inverso, sin tocar la capa amarilla.</p>`,
    'skewb-centros': `<div class="eyebrow">Paso 3 · Centros</div>
      <p style="margin:0">Esquinas resueltas: solo quedan centros. Primero <strong>baja el centro blanco</strong>
      con el ciclo de 3 centros (gira el cubo, y, hasta que el blanco quede delante o detrás) y luego
      termina los laterales: <strong>U</strong> si quedan 3 mal, <strong>H</strong> si quedan 4.</p>`
  };
  return `<div class="card mb">${bodies[levelId] || ''}${notation}</div>`;
}
function sq1LessonHTML(levelId) {
  const grip = `<details class="more mt"><summary>Cómo cogerlo y leer la notación</summary>
    <p style="margin-top:0">Cógelo con el rectángulo pequeño de la capa media a la <strong>izquierda</strong>
    y no sueltes esa mitad. <span class="setup-text">(a,b)</span> gira la capa de arriba <strong>a</strong> unidades
    de 30° y la de abajo <strong>b</strong> unidades (una esquina mide 2 unidades y una arista 1);
    positivo es horario mirando esa capa de frente. <span class="setup-text">/</span> es el corte:
    la mitad derecha gira 180°. En los diagramas se ven las dos capas desde arriba, delante abajo,
    y la línea de puntos es el corte.</p></details>`;
  const bodies = {
    'sq1-forma': `<div class="eyebrow">Paso 1 · Forma cúbica</div>
      <p style="margin:0">Junta <strong>6 esquinas seguidas abajo</strong>, sin aristas entre ellas: forman una estrella.
      Arriba quedan las otras 2 esquinas y las 8 aristas. Cuenta las aristas de cada hueco entre esas
      2 esquinas (0+8, 4+4, 2+6, 3+5 o 1+7), gira las capas hasta que se vea como el dibujo y haz su algoritmo.</p>`,
    'sq1-co': `<div class="eyebrow">Paso 2 · Esquinas por color</div>
      <p style="margin:0">Meta: <strong>esquinas amarillas arriba y blancas abajo</strong>, sin importar dónde caiga cada una.
      Con una de cada color en la capa contraria usa el intercambio de 1 esquina; si son dos y dos en la
      mitad derecha, el de mitades. Repite mirando de nuevo cada vez.</p>`,
    'sq1-eo': `<div class="eyebrow">Paso 3 · Aristas por color</div>
      <p style="margin:0">Meta: <strong>aristas amarillas arriba y blancas abajo</strong>. Intercambia de una en una,
      o dos a la vez con el <strong>M2</strong> cuando estén enfrentadas. Las esquinas no salen de su capa.</p>`,
    'sq1-cp': `<div class="eyebrow">Paso 4 · Colocar esquinas</div>
      <p style="margin:0">Busca los <strong>faros</strong>: un lateral con las dos pegatinas iguales. Con faros detrás
      en las dos capas, el algoritmo de vecinas intercambia las esquinas delanteras. Sin faros, el diagonal.
      Si solo una capa tiene faros, haz el de vecinas una vez y vuelve a mirar.</p>`,
    'sq1-ep': `<div class="eyebrow">Paso 5 · Colocar aristas</div>
      <p style="margin:0">Con las esquinas bien, cada arista va entre las dos esquinas de sus colores.
      Intercambia parejas vecinas u opuestas girando cada capa para poner la pareja como en el dibujo,
      y repite hasta que cada lateral sea de un solo color.</p>`,
    'sq1-final': `<div class="eyebrow">Paso 6 · Paridad y centro</div>
      <p style="margin:0">Si al final solo quedan <strong>dos aristas vecinas intercambiadas</strong>, es paridad:
      no sale con el paso 5, hace falta su algoritmo. Y si todo está bien pero la capa media está girada,
      el segundo algoritmo la gira sin mover piezas.</p>`
  };
  return `<div class="card mb">${bodies[levelId] || ''}${grip}</div>`;
}
function caseCardHTML(c) {
  const st = peekState(c.id);
  const due = st.due && st.due <= Date.now();
  return `<button class="case-card" data-id="${c.id}">
    <span class="case-top"><span>
      <span class="case-name">${esc(c.name)}</span>
    </span><span class="star ${st.fav ? 'on' : ''}" title="Favorito">${ICONS.star}</span></span>
    <span class="case-diagram">${diagramSVG(c, c.kind === 'f2l' ? 118 : 104)}</span>
    <span class="case-alg ${c.quick ? 'quick' : ''}" ${c.quick ? `title="${esc(c.alg)}"` : ''}>${c.quick ? esc(c.quick) : algHTML(c.alg, c.puzzle)}</span>
    <span class="case-foot">
      <span class="status-pill ${st.status}">${STATUS_LABEL[st.status]}</span>
      ${due ? '<span class="due-tag">Repaso</span>' : ''}
    </span>
  </button>`;
}
function oll2LessonHTML() {
  const mini = id => { const c = oll2Cases.find(x => x.id === id);
    return `<span style="display:inline-block;text-align:center;margin-right:14px;vertical-align:top">
      ${diagramSVG(c, 84)}<br><span class="muted small">${esc(c.name)}</span></span>`; };
  return `<div class="card mb">
    <div class="row" style="gap:28px;flex-wrap:wrap">
      <div><div class="eyebrow">Algoritmo A · aristas</div>
        <div class="alg-big">${algHTML("F R U R' U' F'", '3x3')}</div></div>
      <div><div class="eyebrow">Sune · esquinas</div>
        <div class="alg-big">${algHTML("R U R' U R U2 R'", '3x3')}</div></div>
      <div><div class="eyebrow">Anti-Sune · esquinas</div>
        <div class="alg-big">${algHTML("R U2 R' U' R U' R'", '3x3')}</div></div>
    </div>
    <details class="more mt"><summary>Cómo funciona, paso a paso</summary>
      <p style="margin-top:0"><strong>Paso 1 · Cruz amarilla con el algoritmo A.</strong>
      Mira solo las aristas de arriba y repite hasta tener la cruz (máximo 3 veces):</p>
      <p>${mini('oll2-linea')}${mini('oll2-l')}${mini('oll2-punto')}</p>
      <ul class="tight">
        <li><strong>Línea</strong> horizontal (izquierda-derecha): A una vez y sale la cruz.</li>
        <li><strong>Forma L</strong> con las amarillas atrás y a la izquierda: A te deja la línea horizontal, y otro A la cruz.</li>
        <li><strong>Punto</strong> (ninguna arista amarilla): A, gira <span class="setup-text">U2</span> para que la L quede atrás-izquierda, y A dos veces más.</li>
      </ul>
      <p><strong>Paso 2 · Esquinas con Sune / Anti-Sune.</strong> Con la cruz hecha solo hay 7 casos.
      Pon el cubo como en el dibujo y sigue la receta corta de cada tarjeta:</p>
      <p>${['oll2-sune','oll2-antisune','oll2-h','oll2-pi','oll2-faros','oll2-camaleon','oll2-pajarita'].map(mini).join('')}</p>
      <p style="margin-bottom:0">Abajo: 3 casos de cruz, los 7 de esquinas y tres ejemplos completos.
      Tu vídeo: <a href="https://www.youtube.com/watch?v=X1zgEjLJ_i0" target="_blank" rel="noopener">OLL con 2 algoritmos</a>.</p>
    </details>
  </div>`;
}
function ortegaLessonHTML(step) {
  if (step === 'oll') return `<div class="card mb">
    <div class="row" style="gap:28px;flex-wrap:wrap">
      <div><div class="eyebrow">Paso 1 · Cara</div><div class="alg-big">Intuitivo</div></div>
      <div><div class="eyebrow">Paso 2 · OLL</div><div class="alg-big">7 casos</div></div>
      <div><div class="eyebrow">Paso 3 · PBL</div><div class="alg-big">5 casos</div></div>
    </div>
    <details class="more mt"><summary>Cómo funciona Ortega</summary>
      <p style="margin-top:0"><strong>Paso 1:</strong> haz una cara completa de un color (por ejemplo la blanca),
      sin preocuparte de que los laterales coincidan: no es una capa, solo la cara. Ponla abajo.</p>
      <p><strong>Paso 2 (esta página):</strong> orienta la cara de arriba con uno de los 7 casos OLL,
      según cuántas esquinas amarillas miren hacia arriba y dónde estén los faros.</p>
      <p style="margin-bottom:0"><strong>Paso 3:</strong> PBL coloca las esquinas de las dos capas a la vez.
      Varios algoritmos ya los conoces del 3x3: Sune, Anti-Sune y el A.</p>
    </details>
  </div>`;
  return `<details class="more card mb"><summary>Cómo reconocer el PBL</summary>
    <p style="margin-top:0">Mira las <strong>barras</strong>: un lateral donde las dos pegatinas de una capa son iguales.
    En cada tarjeta se ven las dos capas, arriba y abajo.</p>
    <ul class="tight">
      <li><strong>Capa resuelta:</strong> barra en los 4 laterales.</li>
      <li><strong>Adyacente:</strong> barra en 1 solo lateral; dos esquinas vecinas están intercambiadas.</li>
      <li><strong>Diagonal:</strong> sin barras; dos esquinas en diagonal están intercambiadas.</li>
    </ul>
    <p style="margin-bottom:0">Solo hay 5 casos: si solo falla la capa de abajo, o arriba es diagonal y abajo adyacente,
    gira el cubo entero (<span class="setup-text">x2</span>) y usa el caso equivalente. Al final puede quedar girar
    la capa de arriba o la de abajo para alinear.</p>
  </details>`;
}
function f2lLessonHTML() {
  return `<details class="more card mb"><summary>La idea del F2L intuitivo</summary>
    <p style="margin-top:0"><strong>La idea completa, sin memorizar:</strong> cada hueco se resuelve uniendo la esquina blanca
    con su arista formando una <strong>pareja</strong> en la capa de arriba, y luego insertándola. Todos los casos son variaciones de tres situaciones:</p>
    <ul class="tight">
      <li><strong>La pareja ya está hecha</strong> arriba: se inserta con <span class="setup-text">R U R'</span> o su espejo <span class="setup-text">F' U' F</span>, según hacia dónde mire el blanco.</li>
      <li><strong>Están separados</strong> arriba: esconde la esquina con un giro (R o F'), mueve la arista con U hasta juntarla y deshaz el giro: la pareja queda hecha.</li>
      <li><strong>El blanco mira hacia arriba:</strong> primero gira la esquina para que el blanco mire de lado (por ejemplo <span class="setup-text">R U R'</span> o <span class="setup-text">R U' R'</span>) y luego forma la pareja.</li>
    </ul>
    <p>Si una pieza ya está en el hueco pero mal, sácala uniéndola con su pareja en el mismo gesto.
    Abajo están <strong>los 41 casos completos</strong> agrupados por situación, cada uno con su animación 3D y el tutorial
    para ponerlo en tu cubo. No hay que memorizarlos: míralos como ejemplos de las tres ideas. Tu vídeo:
    <a href="https://www.youtube.com/watch?v=979lycubm9E" target="_blank" rel="noopener">F2L intuitivo</a>.</p>
    <p style="margin-bottom:0" class="muted small">En los diagramas F2L se ve la cara de arriba, la delantera y la derecha;
    solo la pareja (borde naranja) y los centros van en color. El hueco de trabajo es el delantero-derecho.</p>
  </details>`;
}

/* ---------------- Ficha de un caso ---------------- */
let modalPlayer = null;
function closeModal() {
  updateFixedLegendForPage();
  const back = $('#modalBack');
  if (modalPlayer) { modalPlayer.stop(); modalPlayer = null; }
  if (!back) { $('#modalRoot').innerHTML = ''; return; }
  back.classList.add('closing');
  setTimeout(() => { if (back.isConnected) $('#modalRoot').innerHTML = ''; }, 310);
}
function openCase(c) {
  const st = caseState(c.id);
  const setup = c.puzzle === 'sq1' ? invertSq1Alg(c.alg) : c.puzzle === 'skewb' ? invertSkewbAlg(c.alg) : (c.setup || invertAlg(c.alg));
  $('#modalRoot').innerHTML = `
  <div class="modal-back" id="modalBack">
    <div class="modal" role="dialog" aria-modal="true" aria-label="${esc(c.name)}">
      <div class="modal-head">
        <div>
          <div class="eyebrow">${esc(c.group)}</div>
          <h2>${esc(c.name)}</h2>
        </div>
        <div class="row">
          <button class="pbtn" id="modalFav" title="Favorito" style="color:${st.fav ? 'var(--amber)' : 'var(--muted)'}">${ICONS.star}</button>
          <button class="modal-close" id="modalClose" aria-label="Cerrar">${ICONS.close}</button>
        </div>
      </div>
      <div class="case-layout">
        <div>
          <details class="more mb"><summary>Reconocerlo</summary><p>${esc(c.note)}</p></details>
          ${c.quick ? `<div class="quick-sol">${esc(c.quick)}</div>` : ''}
          <dl class="kv"><dt></dt><dd><div class="alg-big">${algHTML(c.alg, c.puzzle)}</div>
          ${algTriggerNamesHTML(c.alg, c.puzzle)}</dd></dl>
          <div class="row mb">
            <button class="btn plain small" id="copyAlg">Copiar</button>
            <button class="btn teal small" id="trainCase">Entrenar</button>
          </div>
          <dl class="kv"><dt>Montaje</dt>
            <dd class="setup-text">${algHTML(setup, c.puzzle)}</dd>
</dl>
          <dl class="kv"><dt>Progreso</dt><dd>
            <span class="seg" id="statusSeg">
              ${Object.keys(STATUS_LABEL).map(s =>
                `<button data-status="${s}" class="${st.status === s ? 'on' : ''}">${STATUS_LABEL[s]}</button>`).join('')}
            </span>
            <span class="muted small" id="reviewInfo">${st.due ? 'Repaso: ' + new Date(st.due).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : ''}</span>
          </dd></dl>
          <details class="more"><summary>Notas</summary>
            <textarea class="note" id="caseNote" placeholder="Trucos de dedos, con qué caso lo confundes…">${esc(st.note || '')}</textarea>
          </details>
        </div>
        <div>
          <div class="row mb" style="justify-content:center">
            <span class="seg" id="playerMode">
              <button data-mode="alg" class="on">Algoritmo</button>
              <button data-mode="setup">Montaje</button>
            </span>
          </div>
          <div id="modalPlayer"></div>
        </div>
      </div>
      ${nextStepHTML(c, levelById(currentPage) ? currentPage
        : currentPage === 'entrenador' ? trainer.levelId : null)}
    </div>
  </div>`;
  let modalMode = 'alg';
  modalPlayer = makePlayer($('#modalPlayer'), {
    alg: c.alg, initial: setupCube(c), puzzle: c.puzzle, caseRef: c,
    caption: '',
    onIndex: idx => {
      const box = $('#nextStep');
      if (box) box.classList.toggle('ready',
        modalMode === 'alg' && modalPlayer && idx >= modalPlayer.moves.length &&
        modalPlayer.moves.length > 0);
    }
  });
  bindNextStep($('#modalRoot'), c,
    levelById(currentPage) ? currentPage
      : currentPage === 'entrenador' ? trainer.levelId : null,
    next => openCase(next),
    level => { closeModal(); go(level.id); });
  activePlayer = modalPlayer;
  $('#modalClose').addEventListener('click', closeModal);
  $('#modalBack').addEventListener('click', e => { if (e.target.id === 'modalBack') closeModal(); });
  $('#modalFav').addEventListener('click', e => {
    st.fav = !st.fav; save();
    e.currentTarget.style.color = st.fav ? 'var(--amber)' : 'var(--muted)';
    renderNav();
  });
  $('#copyAlg').addEventListener('click', () => copyText(c.alg, 'Algoritmo copiado'));
  $('#trainCase').addEventListener('click', () => {
    closeModal(); trainerPreset = { caseId: c.id }; go('entrenador');
  });
  $$('#statusSeg button').forEach(b => b.addEventListener('click', () => {
    st.status = b.dataset.status; save();
    $$('#statusSeg button').forEach(x => x.classList.toggle('on', x === b));
    renderNav();
    const lvl = levelById(currentPage);
    if (lvl) drawLibraryGroups(lvl);
  }));
  $('#caseNote').addEventListener('input', e => { st.note = e.target.value; save(); });
  $$('#playerMode button').forEach(b => b.addEventListener('click', () => {
    modalMode = b.dataset.mode;
    $$('#playerMode button').forEach(x => x.classList.toggle('on', x === b));
    if (b.dataset.mode === 'alg') {
      modalPlayer.load(c.alg, setupCube(c));
      $('.player-cap', modalPlayer.root).style.display='none';
    } else {
      modalPlayer.load(setup, solvedStateFor(c));
      $('.player-cap', modalPlayer.root).style.display='none';
    }
  }));
}

/* ---------------- Entrenador con tutorial de setup ----------------
   - Filtrado por cubo: solo niveles y casos del cubo actual
     (el de la página / selector superior).
   - «Otra vez» repite el mismo caso con otra orientación
     (AUF en 3x3/2x2, giro de capas en Square-1, y en Skewb).
   - Selección de casos/niveles a practicar, guardada en una
     clave propia de localStorage (la de progreso no se toca),
     junto con aciertos/fallos por caso.
   - Modo reconocimiento (elegir qué caso es, contra el reloj)
     y racha/precisión de la sesión. */
let trainerPreset = null;
const TRAINER_KEY = 'cubo-rubik-pc-entrenador-v1';
let trainerStore = { selected: {}, stats: {}, mode: 'montar' };
try { Object.assign(trainerStore, JSON.parse(localStorage.getItem(TRAINER_KEY) || '{}')); } catch (e) {}
if (!trainerStore.selected || typeof trainerStore.selected !== 'object') trainerStore.selected = {};
if (!trainerStore.stats || typeof trainerStore.stats !== 'object') trainerStore.stats = {};
function saveTrainer() { try { localStorage.setItem(TRAINER_KEY, JSON.stringify(trainerStore)); } catch (e) {} }

const trainer = {
  cube: '3x3', levelId: 'oll-reducido',
  levelByCube: { '3x3': 'oll-reducido', '2x2': 'ortega-oll', sq1: 'sq1-forma', skewb: 'skewb-capa' },
  pool: 'pendientes',
  mode: trainerStore.mode === 'reconocer' ? 'reconocer' : 'montar',
  current: null, phase: 'setup', auf: 0,
  attemptStart: null, attemptMs: null, raf: null,
  showSelection: false, recog: null,
  session: { ok: 0, fail: 0, streak: 0, best: 0 }
};
function stopTrainerLoop() {
  if (trainer.raf) cancelAnimationFrame(trainer.raf);
  trainer.raf = null;
}
function caseCube(c) { return c.puzzle === '2x2' ? '2x2' : c.puzzle ? c.puzzle : '3x3'; }
function cubeCases(cube) {
  const seen = new Set(), out = [];
  LEVELS.filter(l => l.cube === cube).forEach(l => l.cases().forEach(c => {
    if (!seen.has(c.id)) { seen.add(c.id); out.push(c); }
  }));
  return out;
}
function trainerLevels() { return LEVELS.filter(l => l.cube === trainer.cube); }

/* Selección: sin entrada para el cubo = todos marcados. */
function selectedIds() {
  const s = trainerStore.selected[trainer.cube];
  return Array.isArray(s) ? new Set(s) : null;
}
function isSelected(id) { const s = selectedIds(); return !s || s.has(id); }
function selectedCount() {
  const s = selectedIds();
  return s ? cubeCases(trainer.cube).filter(c => s.has(c.id)).length
           : cubeCases(trainer.cube).length;
}
function selectionSet() {
  return selectedIds() || new Set(cubeCases(trainer.cube).map(c => c.id));
}
function saveSelection(set) {
  trainerStore.selected[trainer.cube] = [...set];
  saveTrainer();
}
function setCaseSelected(id, on) {
  const s = selectionSet();
  if (on) s.add(id); else s.delete(id);
  saveSelection(s);
}
function setLevelSelected(level, on) {
  const s = selectionSet();
  level.cases().forEach(c => { if (on) s.add(c.id); else s.delete(c.id); });
  saveSelection(s);
}

/* Estadísticas por caso y de la sesión. En montar, «Bien» y
   «Fácil» cuentan como acierto; «Otra vez» y «Difícil», como
   fallo (y el caso entra en el grupo «Fallados»). */
function caseStats(id) {
  return trainerStore.stats[id] ||
    { ok: 0, fail: 0, last: null, bestMs: null, recogOk: 0, recogFail: 0, recogBestMs: null };
}
function recordResult(c, ok, ms, recog) {
  const st = caseStats(c.id);
  if (recog) {
    if (ok) st.recogOk++; else st.recogFail++;
    if (ok && ms != null)
      st.recogBestMs = st.recogBestMs == null ? ms : Math.min(st.recogBestMs, ms);
  } else {
    if (ok) st.ok++; else st.fail++;
    st.last = ok ? 'bien' : 'mal';
    if (ms != null) st.bestMs = st.bestMs == null ? ms : Math.min(st.bestMs, ms);
  }
  trainerStore.stats[c.id] = st;
  saveTrainer();
  const s = trainer.session;
  if (ok) { s.ok++; s.streak++; s.best = Math.max(s.best, s.streak); }
  else { s.fail++; s.streak = 0; }
  updateTrainerMeta();
}
function caseStatsText(c) {
  const st = caseStats(c.id), parts = [];
  if (st.ok || st.fail) parts.push(`${st.ok} bien · ${st.fail} mal`);
  if (st.bestMs != null) parts.push(`mejor ${fmtTime(st.bestMs)} s`);
  if (st.recogOk || st.recogFail) parts.push(`reconocido ${st.recogOk}/${st.recogOk + st.recogFail}`);
  if (st.recogBestMs != null) parts.push(`reconocimiento ${fmtTime(st.recogBestMs)} s`);
  return parts.length ? 'Este caso: ' + parts.join(' · ') : '';
}

/* Orientación del caso: el montaje termina con un giro y la
   solución empieza deshaciéndolo, así el mismo caso se
   reconoce desde otro ángulo. */
function orientTokens(c, k) {
  if (!k) return { setup: '', solve: '' };
  if (c.puzzle === 'sq1') {
    const a = [0, 3, 6, -3][k];
    return { setup: `(${a},${-a})`, solve: `(${-a},${a})` };
  }
  if (c.puzzle === 'skewb')
    return { setup: ['', 'y', 'y2', "y'"][k], solve: ['', "y'", 'y2', 'y'][k] };
  return { setup: ['', 'U', 'U2', "U'"][k], solve: ['', "U'", 'U2', 'U'][k] };
}
function caseSetup(c) {
  return c.puzzle === 'sq1' ? invertSq1Alg(c.alg)
    : c.puzzle === 'skewb' ? invertSkewbAlg(c.alg)
    : (c.setup || invertAlg(c.alg));
}
function orientedSetup(c) {
  const t = orientTokens(c, trainer.auf);
  return caseSetup(c) + (t.setup ? ' ' + t.setup : '');
}
function orientedAlg(c) {
  const t = orientTokens(c, trainer.auf);
  return (t.solve ? t.solve + ' ' : '') + c.alg;
}
function orientedState(c) {
  const st = setupCube(c), t = orientTokens(c, trainer.auf);
  if (t.setup) st.applyAlg(t.setup);
  return st;
}
function rollAuf() {
  let k;
  do { k = Math.floor(Math.random() * 4); } while (k === trainer.auf);
  trainer.auf = k;
}

function trainerBaseCases() {
  if (trainer.levelId === 'todos-niveles') return cubeCases(trainer.cube);
  const level = levelById(trainer.levelId);
  return level && level.cube === trainer.cube ? level.cases() : cubeCases(trainer.cube);
}
function trainerPool() {
  const now = Date.now();
  return trainerBaseCases().filter(c => {
    if (!isSelected(c.id)) return false;
    const st = peekState(c.id);
    if (trainer.pool === 'pendientes') return st.status !== 'aprendido';
    if (trainer.pool === 'favoritos') return st.fav;
    if (trainer.pool === 'repaso') return st.due && st.due <= now;
    if (trainer.pool === 'aprendidos') return st.status === 'aprendido';
    if (trainer.pool === 'fallados') return caseStats(c.id).last === 'mal';
    return true;
  });
}
function pickTrainerCase() {
  const pool = trainerPool();
  if (!pool.length) { trainer.current = null; return; }
  let c;
  do { c = pool[Math.floor(Math.random() * pool.length)]; }
  while (pool.length > 1 && trainer.current && c.id === trainer.current.id);
  trainer.current = c;
  rollAuf();
  trainer.phase = 'setup';
  trainer.attemptMs = null;
  trainer.recog = null;
}
/* «Otra vez»: mismo caso, nueva orientación. */
function repeatTrainerCase() {
  if (!trainer.current) { pickTrainerCase(); drawTrainer(); return; }
  rollAuf();
  trainer.phase = 'setup';
  trainer.attemptMs = null;
  trainer.recog = null;
  drawTrainer();
}

function updateTrainerMeta() {
  const count = $('#trCount');
  if (count) count.textContent = trainerPool().length + ' casos';
  const sel = $('#trSelect');
  if (sel) {
    sel.textContent = `Elegir casos · ${selectedCount()}/${cubeCases(trainer.cube).length}`;
    sel.classList.toggle('on', trainer.showSelection);
  }
  const ses = $('#trSession');
  if (ses) {
    const s = trainer.session, total = s.ok + s.fail;
    ses.textContent = total
      ? `Sesión: racha ${s.streak} · ${s.ok}/${total} · ${Math.round(100 * s.ok / total)}%`
      : 'Sesión: sin intentos';
  }
  const again = $('#trAgain');
  if (again) again.disabled = !trainer.current;
}

function renderTrainer(root) {
  if (trainerPreset) {
    if (trainerPreset.pool) trainer.pool = trainerPreset.pool;
    if (trainerPreset.cube) trainer.cube = trainerPreset.cube;
    if (trainerPreset.caseId) {
      const c = findCaseAnywhere(trainerPreset.caseId);
      if (c) {
        trainer.current = c;
        trainer.cube = caseCube(c);
        const lvl = LEVELS.find(l => l.cube === trainer.cube && l.cases().some(x => x.id === c.id));
        trainer.levelId = lvl ? lvl.id : 'todos-niveles';
        trainer.levelByCube[trainer.cube] = trainer.levelId;
        rollAuf();
        trainer.recog = null;
      }
    }
    trainerPreset = null;
  }
  if (trainer.levelId !== 'todos-niveles') {
    const level = levelById(trainer.levelId);
    if (!level || level.cube !== trainer.cube)
      trainer.levelId = trainer.levelByCube[trainer.cube] || trainerLevels()[0].id;
  }
  trainer.levelByCube[trainer.cube] = trainer.levelId;
  currentCube = trainer.cube;
  if (trainer.current && caseCube(trainer.current) !== trainer.cube) {
    trainer.current = null;
    trainer.recog = null;
  }
  root.innerHTML = `
    <div class="page-head"><h1>Entrenador</h1>
      <p class="trainer-intro">Solo casos del <strong>${cubeName(trainer.cube)}</strong>.
      Monta el caso en tu cubo, resuélvelo y puntúa; o reconócelo contra el reloj.
      «Otra vez» repite el mismo caso girado.</p>
    </div>
    <div class="toolbar trainer-toolbar">
      <div class="row trainer-row">
        <span class="seg" id="trCube" role="tablist" aria-label="Cubo">
          ${CUBE_BAR.map(([cube]) => `<button data-tr-cube="${cube}"
            class="${trainer.cube === cube ? 'on' : ''}">${cubeName(cube)}</button>`).join('')}
        </span>
        <select id="trLevel" aria-label="Nivel">
          ${trainerLevels().map(l => `<option value="${l.id}">${esc(l.title)}</option>`).join('')}
          <option value="todos-niveles">Todos los niveles del ${cubeName(trainer.cube)}</option>
        </select>
        <select id="trPool" aria-label="Grupo">
          <option value="pendientes">Pendientes</option>
          <option value="repaso">Repaso</option>
          <option value="fallados">Fallados</option>
          <option value="favoritos">Favoritos</option>
          <option value="aprendidos">Aprendidos</option>
          <option value="todos">Todos</option>
        </select>
        <span class="muted small" id="trCount"></span>
      </div>
      <div class="row trainer-row">
        <span class="seg" id="trMode" aria-label="Modo">
          <button data-tr-mode="montar" class="${trainer.mode === 'montar' ? 'on' : ''}">Montar y resolver</button>
          <button data-tr-mode="reconocer" class="${trainer.mode === 'reconocer' ? 'on' : ''}">Reconocer</button>
        </span>
        <button class="btn small" id="trNew">Nuevo caso</button>
        <button class="btn plain small" id="trAgain">Otra vez</button>
        <button class="chip" id="trSelect">Elegir casos</button>
        <span class="muted small trainer-session" id="trSession"></span>
        <button class="btn plain small" id="trSessionReset" title="Reiniciar racha y precisión de la sesión">Reiniciar sesión</button>
      </div>
    </div>
    <div id="trainerSelection"></div>
    <div id="trainerBody"></div>`;
  $('#trLevel').value = trainer.levelId;
  $('#trPool').value = trainer.pool;
  $$('#trCube button', root).forEach(b => b.addEventListener('click', () => {
    if (trainer.cube === b.dataset.trCube) return;
    trainer.cube = b.dataset.trCube;
    trainer.levelId = trainer.levelByCube[trainer.cube] || trainerLevels()[0].id;
    trainer.current = null;
    trainer.recog = null;
    renderTrainer(root);
  }));
  $('#trLevel').addEventListener('change', e => {
    trainer.levelId = e.target.value;
    trainer.levelByCube[trainer.cube] = trainer.levelId;
    trainer.current = null;
    trainer.recog = null;
    if (trainer.showSelection) drawSelection();
    drawTrainer();
  });
  $('#trPool').addEventListener('change', e => {
    trainer.pool = e.target.value;
    trainer.current = null;
    trainer.recog = null;
    drawTrainer();
  });
  $$('#trMode button', root).forEach(b => b.addEventListener('click', () => {
    if (trainer.mode === b.dataset.trMode) return;
    trainer.mode = b.dataset.trMode;
    trainerStore.mode = trainer.mode;
    saveTrainer();
    trainer.recog = null;
    $$('#trMode button', root).forEach(x => x.classList.toggle('on', x === b));
    drawTrainer();
  }));
  $('#trNew').addEventListener('click', () => { pickTrainerCase(); drawTrainer(); });
  $('#trAgain').addEventListener('click', repeatTrainerCase);
  $('#trSelect').addEventListener('click', () => {
    trainer.showSelection = !trainer.showSelection;
    drawSelection();
    updateTrainerMeta();
  });
  $('#trSessionReset').addEventListener('click', () => {
    trainer.session = { ok: 0, fail: 0, streak: 0, best: 0 };
    updateTrainerMeta();
  });
  if (!trainer.current) pickTrainerCase();
  drawSelection();
  drawTrainer();
  renderNav();
}

/* Panel de selección: niveles del cubo con sus casos para
   marcar/desmarcar. Solo salen los marcados. */
function drawSelection() {
  const box = $('#trainerSelection');
  if (!box) return;
  if (!trainer.showSelection) { box.innerHTML = ''; return; }
  const total = cubeCases(trainer.cube).length;
  box.innerHTML = `
  <div class="card mb trainer-selection">
    <div class="row" style="justify-content:space-between">
      <strong>Casos del ${cubeName(trainer.cube)} a practicar · ${selectedCount()}/${total}</strong>
      <span class="row">
        <button class="btn plain small" data-sel-all="1">Todos</button>
        <button class="btn plain small" data-sel-all="0">Ninguno</button>
      </span>
    </div>
    <p class="muted small trainer-sel-note">Solo salen los marcados, en cualquier grupo.
    La selección se guarda en este navegador, por cubo.</p>
    ${trainerLevels().map(level => {
      const cases = level.cases();
      const marked = cases.filter(c => isSelected(c.id)).length;
      return `
      <details class="more sel-level" ${level.id === trainer.levelId ? 'open' : ''}>
        <summary>
          <input type="checkbox" data-sel-level="${level.id}" aria-label="Marcar todo ${esc(level.title)}">
          <span>${esc(level.title)}</span>
          <span class="muted small">${marked}/${cases.length}</span>
        </summary>
        <div class="sel-cases">
          ${cases.map(c => {
            const st = caseStats(c.id);
            const stat = (st.ok || st.fail) ? `<small>${st.ok} bien · ${st.fail} mal</small>` : '';
            const size = c.kind === 'ortega-pbl' ? 74 : c.puzzle === 'sq1' ? 96 : 86;
            return `<label class="sel-case" title="${esc(c.name)}">
              <input type="checkbox" data-sel-case="${c.id}" ${isSelected(c.id) ? 'checked' : ''}
                aria-label="Practicar ${esc(c.name)}">
              <span class="sel-case-diagram">${diagramSVG(c, size)}</span>
              <span class="sel-case-name">${esc(c.short || c.name)}${stat}</span>
            </label>`;
          }).join('')}
        </div>
      </details>`;
    }).join('')}
  </div>`;
  $$('[data-sel-level]', box).forEach(cb => {
    const level = levelById(cb.dataset.selLevel);
    const marked = level.cases().filter(c => isSelected(c.id)).length;
    cb.checked = marked === level.cases().length;
    cb.indeterminate = marked > 0 && marked < level.cases().length;
    cb.addEventListener('click', e => e.stopPropagation());
  });
  const afterChange = () => {
    drawSelection();
    if (trainer.current && !trainerPool().some(c => c.id === trainer.current.id)) {
      trainer.current = null;
      trainer.recog = null;
    }
    drawTrainer();
  };
  box.onchange = e => {
    const caseCb = e.target.closest('[data-sel-case]');
    const levelCb = e.target.closest('[data-sel-level]');
    if (caseCb) { setCaseSelected(caseCb.dataset.selCase, caseCb.checked); afterChange(); }
    else if (levelCb) { setLevelSelected(levelById(levelCb.dataset.selLevel), levelCb.checked); afterChange(); }
  };
  $$('[data-sel-all]', box).forEach(b => b.addEventListener('click', () => {
    saveSelection(b.dataset.selAll === '1'
      ? new Set(cubeCases(trainer.cube).map(c => c.id)) : new Set());
    afterChange();
  }));
}

function drawTrainer() {
  const body = $('#trainerBody');
  if (!body) return;
  setFixedLegend(legendForCube(trainer.cube));
  stopTrainerLoop();
  const pool = trainerPool();
  if (!trainer.current && pool.length) pickTrainerCase();
  const c = trainer.current;
  updateTrainerMeta();
  if (!c) {
    const noneSelected = selectedCount() === 0;
    body.innerHTML = `<div class="card empty">
      <p><strong>No hay casos en este grupo.</strong></p>
      <p>${noneSelected ? 'No tienes ningún caso marcado en «Elegir casos».'
        : trainer.pool === 'repaso' ? 'No tienes repasos pendientes del ' + cubeName(trainer.cube) + ' ahora mismo. Buen trabajo.'
        : trainer.pool === 'fallados' ? 'Sin fallos pendientes en el ' + cubeName(trainer.cube) + ': lo último que puntuaste salió bien.'
        : trainer.pool === 'favoritos' ? 'Marca casos con la estrella en la biblioteca para entrenarlos aquí.'
        : 'Prueba con otro nivel, otro grupo o marca más casos en «Elegir casos».'}</p>
      ${noneSelected ? '<div class="row mt" style="justify-content:center"><button class="btn small" id="emptySelectAll">Marcar todos</button></div>' : ''}
    </div>`;
    const all = $('#emptySelectAll', body);
    if (all) all.addEventListener('click', () => {
      saveSelection(new Set(cubeCases(trainer.cube).map(x => x.id)));
      drawSelection();
      drawTrainer();
    });
    return;
  }
  trainer.phase = 'setup';
  trainer.attemptMs = null;
  const setup = orientedSetup(c);
  const setupMoves = c.puzzle === 'sq1' ? parseSq1Alg(setup)
    : c.puzzle === 'skewb' ? parseSkewbAlg(setup) : parseAlg(setup);
  const orient = orientTokens(c, trainer.auf);
  const recogMode = trainer.mode === 'reconocer';
  body.innerHTML = `
    <div class="steps">
      ${recogMode
        ? '<span class="step-pill on" data-step="recog">1 · Reconoce</span><span class="step-pill" data-step="answer">2 · Respuesta</span>'
        : '<span class="step-pill on" data-step="setup">1 · Monta</span><span class="step-pill" data-step="practice">2 · Resuelve</span><span class="step-pill" data-step="rate">3 · Puntúa</span>'}
    </div>
    <div class="trainer-layout">
      <div id="trainerPlayer"></div>
      <div class="card" id="trainerPanel"></div>
    </div>`;
  const player = makePlayer($('#trainerPlayer'), recogMode
    ? { alg: '', initial: orientedState(c), puzzle: c.puzzle, caseRef: c, caption: '' }
    : { alg: setup, initial: solvedStateFor(c), puzzle: c.puzzle, caseRef: c, caption: '' });
  activePlayer = player;
  const panel = $('#trainerPanel');
  const setStep = name => $$('.step-pill', body).forEach(p => {
    p.classList.toggle('on', p.dataset.step === name);
    p.classList.toggle('done',
      (name === 'practice' && p.dataset.step === 'setup') ||
      (name === 'rate' && p.dataset.step !== 'rate') ||
      (name === 'answer' && p.dataset.step === 'recog'));
  });
  const orientNote = orient.setup
    ? `<p class="muted small">Orientación girada: el montaje termina con
       <span class="setup-text">${esc(orient.setup)}</span> y la solución empieza
       deshaciéndolo con <span class="setup-text">${esc(orient.solve)}</span>.</p>`
    : '';

  function drawSetup() {
    setStep('setup');
    const i = player.index;
    panel.innerHTML = `
      <p class="big-instruction">${i >= setupMoves.length
        ? '¡Listo!'
        : 'Movimiento ' + (i + 1) + ' de ' + setupMoves.length + ': <span style="font-family:Consolas,monospace;color:var(--orange)">' + esc(setupMoves[i].name) + '</span>'}</p>
      <p class="muted">${i >= setupMoves.length
        ? ''
        : esc(c.puzzle === 'sq1' ? sq1MoveDescription(setupMoves[i]) : c.puzzle === 'skewb' ? skewbMoveDescription(setupMoves[i]) : moveDescription(setupMoves[i]))}</p>
      ${orientNote}
      <div class="row mt">
        <button class="btn plain" id="setupBack" ${i === 0 ? 'disabled' : ''}>← Anterior</button>
        ${i < setupMoves.length
          ? '<button class="btn" id="setupNext">Hecho →</button>'
          : '<button class="btn teal" id="toPractice">Resolver →</button>'}
        <button class="btn plain" id="setupAll">${ICONS.play} Todo</button>
        <button class="btn plain" id="setupSkip">Saltar</button>
        <button class="btn plain" id="setupAgain">Otra vez</button>
      </div>
      <details class="more mt"><summary>Secuencia completa</summary>
      <p><span class="setup-text">${algHTML(setup, c.puzzle)}</span>
      <button class="btn plain small" id="copySetup">Copiar</button></p></details>`;
    const next = $('#setupNext', panel);
    if (next) next.addEventListener('click', async () => { await player.stepForward(); drawSetup(); });
    $('#setupBack', panel).addEventListener('click', async () => { await player.stepBack(); drawSetup(); });
    $('#setupAll', panel).addEventListener('click', async () => {
      player.reset();
      await player.togglePlay();
      drawSetup();
    });
    $('#copySetup', panel).addEventListener('click', () => copyText(setup, 'Secuencia de montaje copiada'));
    $('#setupAgain', panel).addEventListener('click', repeatTrainerCase);
    const skip = $('#setupSkip', panel);
    if (skip) skip.addEventListener('click', () => {
      player.load(orientedAlg(c), orientedState(c));
      drawPractice();
    });
    const goP = $('#toPractice', panel);
    if (goP) goP.addEventListener('click', () => {
      player.load(orientedAlg(c), orientedState(c));
      $('.player-cap', player.root).style.display = 'none';
      drawPractice();
    });
  }
  function drawPractice() {
    setStep('practice');
    panel.innerHTML = `
      <p class="big-instruction">Resuélvelo.</p>
      ${orientNote}
      <details class="more"><summary>Pista</summary><p>${esc(c.note)}</p></details>
      <div class="attempt-time" id="attemptTime">0.00</div>
      <div class="row mt">
        <button class="btn" id="attemptBtn">Cronometrar</button>
        <button class="btn plain" id="revealBtn">Revelar</button>
        <button class="btn plain" id="practiceAgain">Otra vez</button>
      </div>`;
    let running = false;
    $('#attemptBtn', panel).addEventListener('click', e => {
      if (!running) {
        running = true;
        trainer.attemptStart = performance.now();
        e.target.textContent = 'Parar';
        const tick = () => {
          if (!running) return;
          const el = $('#attemptTime', panel);
          if (!el) return;
          el.textContent = fmtTime(performance.now() - trainer.attemptStart);
          trainer.raf = requestAnimationFrame(tick);
        };
        tick();
      } else {
        running = false;
        stopTrainerLoop();
        trainer.attemptMs = performance.now() - trainer.attemptStart;
        $('#attemptTime', panel).textContent = fmtTime(trainer.attemptMs);
        e.target.textContent = 'Cronometrar otra vez';
      }
    });
    $('#revealBtn', panel).addEventListener('click', () => {
      running = false; stopTrainerLoop();
      drawRate();
    });
    $('#practiceAgain', panel).addEventListener('click', repeatTrainerCase);
  }
  function drawRate() {
    setStep('rate');
    const st = caseState(c.id);
    const stats = caseStatsText(c);
    panel.innerHTML = `
      <div class="eyebrow">${esc(c.group)}</div>
      <p class="big-instruction">${esc(c.name)}</p>
      <div class="alg-big">${algHTML(orientedAlg(c), c.puzzle)}</div>
      ${algTriggerNamesHTML(c.alg, c.puzzle)}
      ${orientNote}
      ${trainer.attemptMs ? `<p class="muted">Tu intento: <strong>${fmtTime(trainer.attemptMs)} s</strong></p>` : ''}
      ${stats ? `<p class="muted small">${esc(stats)}</p>` : ''}
      <div class="row mt">
        <button class="btn plain small" id="watchAlg">Ver</button>
        <button class="btn plain small" id="openFull">Ficha</button>
        <button class="btn plain small" id="rateAgain">Otra vez</button>
      </div>
      <div class="rate-grid">
        <button class="rate-btn" data-rate="otra">Otra vez<small>10 min</small></button>
        <button class="rate-btn" data-rate="dificil">Difícil<small>1 día</small></button>
        <button class="rate-btn" data-rate="bien">Bien<small>3 días</small></button>
        <button class="rate-btn" data-rate="facil">Fácil<small>7 días</small></button>
      </div>
      <p class="muted small">«Bien» y «Fácil» cuentan como acierto; «Otra vez» y «Difícil»,
      como fallo para el grupo «Fallados».</p>
      ${nextStepHTML(c, trainer.levelId)}`;
    bindNextStep(panel, c, trainer.levelId,
      next => { trainer.current = next; rollAuf(); trainer.recog = null; drawTrainer(); },
      level => go(level.id));
    $('#watchAlg', panel).addEventListener('click', () => { player.reset(); player.togglePlay(); });
    $('#openFull', panel).addEventListener('click', () => openCase(c));
    $('#rateAgain', panel).addEventListener('click', repeatTrainerCase);
    $$('.rate-btn', panel).forEach(b => b.addEventListener('click', () => {
      const delays = { otra: 10 * 60e3, dificil: 86400e3, bien: 3 * 86400e3, facil: 7 * 86400e3 };
      st.due = Date.now() + delays[b.dataset.rate];
      st.reps = (st.reps || 0) + 1;
      if (b.dataset.rate === 'facil' && st.status !== 'aprendido') st.status = 'aprendido';
      else if (st.status === 'sin-empezar') st.status = 'practicando';
      save(); renderNav();
      recordResult(c, b.dataset.rate === 'bien' || b.dataset.rate === 'facil',
        trainer.attemptMs, false);
      toast('Repaso programado: ' + new Date(st.due).toLocaleString('es-ES',
        { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }));
      pickTrainerCase();
      drawTrainer();
    }));
  }

  /* Modo reconocimiento: ver el caso y elegir cuál es. */
  function drawRecog() {
    setStep('recog');
    if (!trainer.recog || trainer.recog.caseId !== c.id) {
      const seen = new Set([c.id]);
      const shuffle = arr => {
        for (let i = arr.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [arr[i], arr[j]] = [arr[j], arr[i]];
        }
        return arr;
      };
      const fromLevel = shuffle(trainerBaseCases().filter(x => !seen.has(x.id)));
      fromLevel.forEach(x => seen.add(x.id));
      const fromCube = shuffle(cubeCases(trainer.cube).filter(x => !seen.has(x.id)));
      const distractors = fromLevel.concat(fromCube);
      const options = [c].concat(distractors.slice(0, 3));
      for (let i = options.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [options[i], options[j]] = [options[j], options[i]];
      }
      trainer.recog = { caseId: c.id, options, answered: null, picked: null,
                        startedAt: performance.now(), ms: null };
    }
    const r = trainer.recog;
    if (r.answered) { drawRecogAnswer(); return; }
    panel.innerHTML = `
      <p class="big-instruction">¿Qué caso es?</p>
      <p class="muted small">Elige el nombre. El tiempo cuenta desde que aparece el caso;
      puedes girar la vista arrastrando el cubo.</p>
      <div class="attempt-time recog-time" id="recogTime">0.00</div>
      <div class="recog-options">
        ${r.options.map(o => `<button class="recog-option" data-recog="${o.id}">
          <strong>${esc(o.name)}</strong><small>${esc(o.group)}</small></button>`).join('')}
      </div>
      <div class="row mt">
        <button class="btn plain small" id="recogAgain">Otra vez</button>
      </div>`;
    const tick = () => {
      const el = $('#recogTime', panel);
      if (!el || trainer.recog !== r || r.answered) return;
      el.textContent = fmtTime(performance.now() - r.startedAt);
      trainer.raf = requestAnimationFrame(tick);
    };
    tick();
    $$('[data-recog]', panel).forEach(b => b.addEventListener('click', () => {
      if (r.answered) return;
      r.ms = performance.now() - r.startedAt;
      r.picked = b.dataset.recog;
      r.answered = r.picked === c.id ? 'bien' : 'mal';
      stopTrainerLoop();
      recordResult(c, r.answered === 'bien', r.ms, true);
      drawRecogAnswer();
    }));
    $('#recogAgain', panel).addEventListener('click', repeatTrainerCase);
  }
  function drawRecogAnswer() {
    setStep('answer');
    const r = trainer.recog, ok = r.answered === 'bien';
    const stats = caseStatsText(c);
    player.load(orientedAlg(c), orientedState(c));
    panel.innerHTML = `
      <p class="big-instruction ${ok ? 'recog-ok' : 'recog-mal'}">${ok ? 'Bien' : 'No: era ' + esc(c.name)}</p>
      <p class="muted">Tiempo: <strong>${fmtTime(r.ms)} s</strong>${stats ? ' · ' + esc(stats) : ''}</p>
      <div class="recog-options">
        ${r.options.map(o => `<button class="recog-option ${o.id === c.id ? 'correct' : o.id === r.picked ? 'wrong' : ''}" disabled>
          <strong>${esc(o.name)}</strong><small>${esc(o.group)}</small></button>`).join('')}
      </div>
      <div class="alg-big mt">${algHTML(orientedAlg(c), c.puzzle)}</div>
      ${algTriggerNamesHTML(c.alg, c.puzzle)}
      ${orientNote}
      <div class="row mt">
        <button class="btn teal small" id="recogNext">Siguiente caso</button>
        <button class="btn plain small" id="recogAgain2">Otra vez</button>
        <button class="btn plain small" id="recogWatch">Ver</button>
        <button class="btn plain small" id="recogFull">Ficha</button>
      </div>`;
    $('#recogNext', panel).addEventListener('click', () => { pickTrainerCase(); drawTrainer(); });
    $('#recogAgain2', panel).addEventListener('click', repeatTrainerCase);
    $('#recogWatch', panel).addEventListener('click', () => { player.reset(); player.togglePlay(); });
    $('#recogFull', panel).addEventListener('click', () => openCase(c));
  }

  if (recogMode) drawRecog(); else drawSetup();
}

/* ---------------- Cronómetro ---------------- */
const timer = { state: 'idle', scramble: '', startAt: 0, raf: null, holdAt: 0, inspectionEnd: 0, puzzle: '3x3' };
function timerSolves() { return timer.puzzle === '2x2' ? (store.solves2 = store.solves2 || []) : timer.puzzle === 'sq1' ? (store.solvesSq1 = store.solvesSq1 || []) : timer.puzzle === 'skewb' ? (store.solvesSkewb = store.solvesSkewb || []) : store.solves; }
function genScramble() {
  if (timer.puzzle === 'sq1') {
    /* Mezcla Square-1: giros (a,b) y cortes, siempre legales */
    const st = new Sq1(), out = [];
    while (out.length < 24) {
      let a = 0, b = 0, tries = 0;
      do {
        a = Math.floor(Math.random() * 12) - 5;
        b = Math.floor(Math.random() * 12) - 5;
        tries++;
      } while ((a === 0 && b === 0 || !st.clone().rotate(a, b).canSlice()) && tries < 60);
      if (tries >= 60) break;
      st.rotate(a, b);
      out.push(`(${a},${b})`);
      st.slice();
      out.push('/');
    }
    return out.join(' ');
  }
  if (timer.puzzle === 'skewb') {
    /* Mezcla Skewb tipo WCA: 9 giros de esquina, sin repetir eje */
    const faces = ['R', 'L', 'U', 'B'], out = [];
    let last = '';
    while (out.length < 9) {
      const f = faces[Math.floor(Math.random() * 4)];
      if (f === last) continue;
      out.push(f + (Math.random() < 0.5 ? "'" : ''));
      last = f;
    }
    return out.join(' ');
  }
  if (timer.puzzle === '2x2') {
    /* Mezcla 2x2 tipo WCA: solo R, U y F, 11 movimientos */
    const faces = ['R', 'U', 'F'], mods = ['', "'", '2'], out = [];
    let last = '';
    while (out.length < 11) {
      const f = faces[Math.floor(Math.random() * 3)];
      if (f === last) continue;
      out.push(f + mods[Math.floor(Math.random() * 3)]);
      last = f;
    }
    return out.join(' ');
  }
  const faces = ['R','L','U','D','F','B'], mods = ['', "'", '2'];
  const out = []; let last = '', lastAxis = -1;
  const axisOf = f => 'RL'.includes(f) ? 0 : 'UD'.includes(f) ? 1 : 2;
  while (out.length < 20) {
    const f = faces[Math.floor(Math.random() * 6)];
    if (f === last) continue;
    if (axisOf(f) === lastAxis && out.length && axisOf(out[out.length - 1][0]) === lastAxis && out.length > 1 && axisOf(out[out.length - 2][0]) === lastAxis) continue;
    out.push(f + mods[Math.floor(Math.random() * 3)]);
    last = f; lastAxis = axisOf(f);
  }
  return out.join(' ');
}
function stopTimerLoop() {
  if (timer.raf) cancelAnimationFrame(timer.raf);
  timer.raf = null; timer.state = 'idle';
}
function solveStats() {
  const vals = timerSolves().map(s => s.penalty === 'dnf' ? Infinity : s.ms + (s.penalty === '+2' ? 2000 : 0));
  const avg = n => {
    if (vals.length < n) return null;
    const last = vals.slice(-n).slice().sort((a, b) => a - b);
    const middle = last.slice(1, -1);
    if (middle.includes(Infinity)) return Infinity;
    return middle.reduce((a, b) => a + b, 0) / middle.length;
  };
  const finite = vals.filter(v => v !== Infinity);
  return {
    best: finite.length ? Math.min(...finite) : null,
    ao5: avg(5), ao12: avg(12),
    mean: finite.length ? finite.reduce((a, b) => a + b, 0) / finite.length : null
  };
}
function renderTimer(root) {
  timer.scramble = genScramble();
  timer.state = 'idle';
  root.innerHTML = `
    <div class="page-head"><h1>Cronómetro</h1>
    </div>
    <div class="card timer-wrap">
      <div class="row mb" style="justify-content:center">
        <span class="seg" id="timerPuzzle">
          <button data-puzzle="3x3" class="${timer.puzzle === '3x3' ? 'on' : ''}">3x3</button>
          <button data-puzzle="2x2" class="${timer.puzzle === '2x2' ? 'on' : ''}">2x2</button>
          <button data-puzzle="sq1" class="${timer.puzzle === 'sq1' ? 'on' : ''}">Square-1</button>
          <button data-puzzle="skewb" class="${timer.puzzle === 'skewb' ? 'on' : ''}">Skewb</button>
        </span>
      </div>
      <div class="scramble" id="scrambleText">${esc(timer.scramble)}</div>
      <div class="row" style="justify-content:center">
        <button class="btn plain small" id="newScramble">Nueva</button>
        <button class="btn plain small" id="copyScramble">Copiar</button>
        <button class="btn plain small" id="showScramble">3D</button>
        <label class="switch"><input type="checkbox" id="inspectionToggle" ${store.inspection ? 'checked' : ''}> Inspección 15 s</label>
      </div>
      <div id="scramble3d" style="display:none;max-width:430px;margin:16px auto 0"></div>
      <div class="timer-display" id="timerDisplay">0.00</div>
      <div class="timer-hint" id="timerHint"></div>
      <div class="row mt" style="justify-content:center">
        <button class="btn teal" id="timerBtn" style="min-width:220px;padding:14px">Mantén pulsado</button>
      </div>
      <div class="stats" id="timerStats"></div>
      <div class="row mt" style="justify-content:space-between">
        <strong>Tiempos ${cubeName(timer.puzzle)} (${timerSolves().length})</strong>
        ${timerSolves().length ? '<button class="btn plain small" id="clearSolves">Borrar todos</button>' : ''}
      </div>
      <div class="solve-list" id="solveList"></div>
    </div>`;
  const display = $('#timerDisplay'), hint = $('#timerHint'), btn = $('#timerBtn');
  let scramblePlayer = null;
  function drawStats() {
    const s = solveStats();
    const f = v => v === Infinity ? 'DNF' : fmtTime(v);
    $('#timerStats').innerHTML = `
      <div class="stat"><b>${f(s.best)}</b><span>Mejor</span></div>
      <div class="stat"><b>${f(s.ao5)}</b><span>ao5</span></div>
      <div class="stat"><b>${f(s.ao12)}</b><span>ao12</span></div>
      <div class="stat"><b>${f(s.mean)}</b><span>Media</span></div>`;
    $('#solveList').innerHTML = timerSolves().slice().reverse().map((sv, ri) => {
      const i = timerSolves().length - 1 - ri;
      const label = sv.penalty === 'dnf' ? 'DNF' : fmtTime(sv.ms + (sv.penalty === '+2' ? 2000 : 0)) + (sv.penalty === '+2' ? '+' : '');
      return `<span class="solve-chip">${label}
        <button data-pen="+2" data-i="${i}" title="+2 segundos">+2</button>
        <button data-pen="dnf" data-i="${i}" title="No terminado">DNF</button>
        <button data-del="${i}" title="Borrar">${ICONS.close}</button></span>`;
    }).join('') || '<span class="muted">Sin tiempos todavía</span>';
    $$('#solveList [data-pen]').forEach(b => b.addEventListener('click', () => {
      const sv = timerSolves()[+b.dataset.i];
      sv.penalty = sv.penalty === b.dataset.pen ? null : b.dataset.pen;
      save(); drawStats();
    }));
    $$('#solveList [data-del]').forEach(b => b.addEventListener('click', () => {
      timerSolves().splice(+b.dataset.del, 1); save(); drawStats();
    }));
  }
  drawStats();
  $('#newScramble').addEventListener('click', () => {
    timer.scramble = genScramble();
    $('#scrambleText').textContent = timer.scramble;
    refreshScramble3D();
  });
  $('#copyScramble').addEventListener('click', () => copyText(timer.scramble, 'Mezcla copiada'));
  function drawSq1Scramble() {
    if (timer.puzzle !== 'sq1' && timer.puzzle !== 'skewb') return;
    const box = $('#scramble3d');
    if (box.style.display === 'none') return;
    if (timer.puzzle === 'skewb') {
      const st = new Skewb().applyAlg(timer.scramble);
      box.innerHTML = `<div class="sq1-scramble"><div class="sq1-3d"></div>
        <div class="sq1-diagram-wrap">${skewbNetDiagram(st, 112)}</div></div>`;
      new SkewbView($('.sq1-3d', box), { width: 300, height: 264 }).setState(st);
      return;
    }
    const st = new Sq1().applyAlg(timer.scramble);
    box.innerHTML = `<div class="sq1-scramble"><div class="sq1-3d"></div>
      <div class="sq1-diagram-wrap">${sq1DiagramSVG(st, 112)}</div></div>`;
    new Sq1View($('.sq1-3d', box), { width: 300, height: 264 }).setState(st);
  }
  function refreshScramble3D() {
    if (timer.puzzle === 'sq1' || timer.puzzle === 'skewb') { drawSq1Scramble(); return; }
    if (scramblePlayer) scramblePlayer.load('', new Cube().applyAlg(timer.scramble));
  }
  $('#showScramble').addEventListener('click', e => {
    const box = $('#scramble3d');
    const show = box.style.display === 'none';
    box.style.display = show ? 'block' : 'none';
    e.target.textContent = show ? 'Ocultar' : '3D';
    if (show && (timer.puzzle === 'sq1' || timer.puzzle === 'skewb')) { drawSq1Scramble(); return; }
    if (show && !scramblePlayer)
      scramblePlayer = new Player(box, { alg: '', initial: new Cube().applyAlg(timer.scramble),
        size: timer.puzzle === '2x2' ? 64 : 46, puzzle: timer.puzzle,
        caption: '' });
    if (show && scramblePlayer) scramblePlayer.load('', new Cube().applyAlg(timer.scramble));
  });
  $('#inspectionToggle').addEventListener('change', e => { store.inspection = e.target.checked; save(); });
  $$('#timerPuzzle button').forEach(b => b.addEventListener('click', () => {
    if (timer.puzzle === b.dataset.puzzle) return;
    timer.puzzle = b.dataset.puzzle;
    currentCube = timer.puzzle;
    go('cronometro', true);
  }));
  const clear = $('#clearSolves');
  if (clear) clear.addEventListener('click', () => {
    if (confirm('¿Borrar todos los tiempos guardados del ' + cubeName(timer.puzzle) + '?')) {
      if (timer.puzzle === '2x2') store.solves2 = []; else if (timer.puzzle === 'sq1') store.solvesSq1 = []; else if (timer.puzzle === 'skewb') store.solvesSkewb = []; else store.solves = [];
      save(); go('cronometro', true);
    }
  });

  function setDisplay(text, cls) { display.textContent = text; display.className = 'timer-display ' + (cls || ''); }
  function startInspection() {
    timer.state = 'inspection';
    timer.inspectionEnd = performance.now() + 15000;
    hint.textContent = 'Inspección';
    const tick = () => {
      if (timer.state !== 'inspection') return;
      const left = Math.ceil((timer.inspectionEnd - performance.now()) / 1000);
      setDisplay(String(Math.max(0, left)), '');
      if (left <= 0) { startRun(2000); return; }
      timer.raf = requestAnimationFrame(tick);
    };
    tick();
  }
  function startRun(penaltyMs) {
    timer.state = 'running';
    timer.startAt = performance.now() - (penaltyMs || 0);
    hint.textContent = '';
    const tick = () => {
      if (timer.state !== 'running') return;
      setDisplay(fmtTime(performance.now() - timer.startAt), 'running');
      timer.raf = requestAnimationFrame(tick);
    };
    tick();
  }
  function stopRun() {
    const ms = Math.round(performance.now() - timer.startAt);
    timer.state = 'idle';
    cancelAnimationFrame(timer.raf);
    setDisplay(fmtTime(ms), '');
    hint.textContent = 'Guardado';
    timerSolves().push({ ms, penalty: null, scramble: timer.scramble, at: Date.now() });
    save(); drawStats();
    timer.scramble = genScramble();
    $('#scrambleText').textContent = timer.scramble;
    refreshScramble3D();
  }
  function pressDown() {
    if (timer.state === 'running') { stopRun(); return; }
    if (timer.state === 'idle') {
      if (store.inspection) startInspection();
      timer.state = timer.state === 'inspection' ? 'inspection-hold' : 'holding';
      timer.holdAt = performance.now();
      btn.textContent = 'Suelta para empezar';
      const check = () => {
        if (timer.state !== 'holding' && timer.state !== 'inspection-hold') return;
        if (performance.now() - timer.holdAt > 300) setDisplay('0.00', 'armed');
        requestAnimationFrame(check);
      };
      check();
    } else if (timer.state === 'inspection') {
      timer.state = 'inspection-hold';
      timer.holdAt = performance.now();
      btn.textContent = 'Suelta para empezar';
    }
  }
  function pressUp() {
    if (timer.state === 'holding' || timer.state === 'inspection-hold') {
      btn.textContent = 'Mantén pulsado';
      if (performance.now() - timer.holdAt > 300) startRun(0);
      else { timer.state = 'idle'; setDisplay('0.00', ''); hint.textContent = 'Mantén hasta que se ponga verde'; }
    }
  }
  btn.addEventListener('pointerdown', e => { e.preventDefault(); pressDown(); });
  btn.addEventListener('pointerup', pressUp);
  timer.pressDown = pressDown; timer.pressUp = pressUp;
}

/* ---------------- Notación y disparadores ---------------- */
function renderNotation(root) {
  const moves = [
    ['R','Cara derecha, horario'],['R\'','Cara derecha, antihorario'],['R2','Cara derecha, media vuelta'],
    ['L','Cara izquierda, horario'],['U','Cara de arriba, horario'],['D','Cara de abajo, horario'],
    ['F','Cara delantera, horario'],['B','Cara trasera, horario'],
    ['r','Derecha ancha (con la capa central)'],['f','Delantera ancha'],['u','Arriba ancha'],['d','Abajo ancha'],
    ['M','Capa central vertical, como L'],['E','Capa central horizontal, como D'],['S','Capa central, como F'],
    ['x','Todo el cubo, como R'],['y','Todo el cubo, como U'],['z','Todo el cubo, como F']
  ];
  root.innerHTML = `
    <div class="page-head"><h1>Notación</h1>
    </div>
    <details class="more card mb"><summary>En el Square-1</summary>
      <p style="margin:0">Notación propia: <span class="setup-text">(a,b) /</span>. <strong>a</strong> y <strong>b</strong>
      son unidades de 30° de la capa de arriba y la de abajo (esquina = 2, arista = 1), positivo en sentido
      horario mirando cada capa de frente, y <span class="setup-text">/</span> es el corte de la mitad derecha.
      El <span class="setup-text">M2</span> es <span class="setup-text">(1,0) / (-1,-1) / (0,1)</span>.
      Cógelo siempre con el rectángulo pequeño de la capa media a la izquierda.</p>
    </details>
    <details class="more card mb"><summary>En el Skewb</summary>
      <div class="skewb-notation-wrap">${skewbNotationSVG()}</div>
      <p style="margin:0">Notación oficial de esquina fija: amarillo arriba y verde delante, la esquina
      amarillo-verde-naranja (la de la estrella) no se mueve nunca. Cada letra gira la mitad del cubo alrededor de su
      esquina un tercio de vuelta, horario mirando esa esquina de frente; con apóstrofo, al revés.
      <span class="setup-text">R</span> abajo-derecha-detrás, <span class="setup-text">L</span> abajo-izquierda-delante,
      <span class="setup-text">U</span> arriba-izquierda-detrás y <span class="setup-text">B</span> la oculta de
      abajo-izquierda-detrás. El sledgehammer es <span class="setup-text">R' B R B'</span>.</p>
    </details>
    <details class="more card mb"><summary>En el 2x2</summary>
      <p style="margin:0">La misma notación: solo se usan <span class="setup-text">R L U D F B</span>.
      No hay centros ni aristas, así que los giros anchos (<span class="setup-text">r f u…</span>) y las capas
      centrales (<span class="setup-text">M E S</span>) no se usan en Ortega.</p>
    </details>
    <div class="trainer-layout">
      <div id="notationPlayer"></div>
      <div>
        <div class="move-grid">
          ${moves.map(([m, desc]) => `<button class="move-card" data-move="${esc(m)}" title="${esc(desc)}"><b>${esc(m)}</b></button>`).join('')}
        </div>
<h2 class="section">Disparadores</h2>
        <p class="muted small" style="margin-top:0">En los algoritmos de toda la web, cada disparador
        reconocido va marcado <strong>solo con su color</strong>, sin texto dentro, para leer el
        algoritmo por bloques. Cada familia tiene siempre el mismo color; esta es la leyenda:</p>
        ${triggerLegendHTML(TRIGGER_LEGEND)}
        <div class="grid" style="gap:10px">
          ${D.TRIGGERS.map(([name, alg, desc]) => `
            <button class="card" style="text-align:left" data-trigger="${esc(alg)}">
              <strong>${esc(name)}</strong> <span class="setup-text" style="margin-left:8px">${algHTML(alg, '3x3')}</span>
              
            </button>`).join('')}
        </div>
      </div>
    </div>`;
  const player = new Player($('#notationPlayer'), { alg: "R U R' U'", initial: new Cube(),
    caption: '' });
  activePlayer = player;
  $$('[data-move]', root).forEach(b => b.addEventListener('click', () => {
    player.load(b.dataset.move, new Cube());
    player.togglePlay();
  }));
  $$('[data-trigger]', root).forEach(b => b.addEventListener('click', () => {
    player.load(b.dataset.trigger, new Cube());
    player.togglePlay();
  }));
}

/* ---------------- Ajustes ---------------- */
function renderSettings(root) {
  root.innerHTML = `
    <div class="page-head"><h1>Ajustes</h1>
    </div>
    <div class="grid cols-2">
      <div class="card">
        <h3 style="margin-top:0">Progreso</h3>
        
        <div class="row">
          <button class="btn" id="exportBtn">Exportar</button>
          <button class="btn plain" id="importBtn">Importar</button>
          <input type="file" id="importFile" accept=".json,application/json" style="display:none">
        </div>
      </div>
      <div class="card">
        <h3 style="margin-top:0">Tema</h3>
        
        <span class="seg" id="themeSeg">
          ${['auto','claro','oscuro'].map(t => `<button data-theme="${t}" class="${store.theme === t ? 'on' : ''}">${t[0].toUpperCase() + t.slice(1)}</button>`).join('')}
        </span>
      </div>
      <div class="card">
        <h3 style="margin-top:0">Atajos</h3>
        <ul class="tight">
          <li><kbd>1</kbd>–<kbd>9</kbd> cambiar de sección</li>
          <li><kbd>/</kbd> buscar en la biblioteca</li>
          <li><kbd>←</kbd> <kbd>→</kbd> y <kbd>Espacio</kbd> controlar la animación 3D</li>
          <li><kbd>Espacio</kbd> mantener/soltar en el cronómetro</li>
          <li><kbd>Esc</kbd> cerrar la ficha de un caso</li>
        </ul>
      </div>
      <div class="card">
        <h3 style="margin-top:0">Reiniciar</h3>
        
        <button class="btn plain" id="resetBtn" style="color:var(--orange);border-color:var(--orange)">Borrar progreso</button>
      </div>
    </div>
<details class="more card mt"><summary>Sobre esta web</summary>
      <p>Funciona sin conexión: solo necesitas internet para los enlaces a vídeos. Los algoritmos son los estándar
      (numeración habitual de OLL/F2L y nombres de PLL) y están verificados con un modelo de cubo:
      cada uno resuelve su paso desde su caso y los 57 OLL, 21 PLL y 41 F2L dan patrones todos distintos.
      El 2x2 sigue el método Ortega: cara intuitiva, 7 casos OLL y 5 casos PBL, también verificados.
      El Square-1 sigue el método principiante por pasos: forma cúbica con la estrella de 6 esquinas,
      separar colores de esquinas y aristas, permutar esquinas y aristas, paridad y capa media;
      sus 15 algoritmos están verificados con un modelo Square-1 propio.
      El Skewb sigue el método principiante en 3 pasos con la notación oficial de esquina fija:
      primera capa amarilla, esquinas blancas con el sledgehammer y centros con ciclos de 3;
      sus 13 algoritmos están verificados con un modelo Skewb propio y el procedimiento completo
      resuelve los 540 estados posibles tras la primera capa.
      Referencias: <a href="https://jperm.net/3x3/cfop" target="_blank" rel="noopener">J Perm CFOP</a> ·
      <a href="https://jperm.net/algs/2x2" target="_blank" rel="noopener">J Perm Ortega</a>.</p>
    </details>`;
  $('#exportBtn').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(store, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'cubo-rubik-progreso.json';
    a.click();
    URL.revokeObjectURL(a.href);
    toast('Progreso exportado');
  });
  $('#importBtn').addEventListener('click', () => $('#importFile').click());
  $('#importFile').addEventListener('change', e => {
    const file = e.target.files[0];
    if (!file) return;
    file.text().then(text => {
      try {
        const data = JSON.parse(text);
        if (!data || typeof data !== 'object' || !data.cases) throw new Error('formato');
        store = Object.assign({ cases: {}, solves: [], solves2: [], solvesSq1: [], solvesSkewb: [], theme: 'auto', habits: {}, inspection: true }, data);
        save(); applyTheme(); renderNav(); go('ajustes');
        toast('Respaldo importado');
      } catch (err) { toast('Ese archivo no parece un respaldo válido'); }
    });
  });
  $$('#themeSeg button').forEach(b => b.addEventListener('click', () => {
    store.theme = b.dataset.theme; save(); applyTheme(); go('ajustes');
  }));
  $('#resetBtn').addEventListener('click', () => {
    if (confirm('¿Seguro que quieres borrar todo tu progreso, notas y tiempos?')) {
      store = { cases: {}, solves: [], solves2: [], solvesSq1: [], solvesSkewb: [], theme: store.theme, habits: {}, inspection: true };
      save(); renderNav(); go('inicio');
      toast('Progreso borrado');
    }
  });
}

/* ---------------- Teclado ---------------- */
document.addEventListener('keydown', e => {
  const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
  if (e.key === 'Escape') { closeModal(); closeMobileNav(); return; }
  if (typing) return;
  if (currentPage === 'cronometro' && e.code === 'Space') {
    e.preventDefault();
    if (!e.repeat && timer.pressDown) timer.pressDown();
    return;
  }
  if (currentPage === 'cronometro' && timer.state === 'running') { timer.pressDown(); return; }
  if (e.key === '/') {
    const s = $('#libSearch');
    if (s) { e.preventDefault(); s.focus(); }
    return;
  }
  if (/^[1-9]$/.test(e.key)) {
    const pages = navItems().filter(n => n.id);
    const target = pages[+e.key - 1];
    if (target) go(target.id);
    return;
  }
  if (activePlayer) {
    if (e.key === 'ArrowRight') { e.preventDefault(); activePlayer.stop(); activePlayer.stepForward(); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); activePlayer.stop(); activePlayer.stepBack(); }
    else if (e.code === 'Space') { e.preventDefault(); activePlayer.togglePlay(); }
  }
});
document.addEventListener('keyup', e => {
  if (currentPage === 'cronometro' && e.code === 'Space' && timer.pressUp) {
    e.preventDefault(); timer.pressUp();
  }
});

/* ---------------- Arranque ---------------- */
applyTheme();
go('inicio');
