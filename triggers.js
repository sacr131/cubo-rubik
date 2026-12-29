'use strict';
/*
 * triggers.js — Disparadores reconocidos dentro de un algoritmo.
 *
 * Solo presentación: detecta patrones conocidos (sexy move,
 * sledgehammer, Sune...) y los agrupa entre paréntesis para que
 * el algoritmo se recuerde por bloques. La secuencia de
 * movimientos no cambia nunca: groupAlg devuelve el mismo
 * algoritmo con paréntesis alrededor de cada disparador.
 *
 * Funciona en navegador (window.CubeTriggers) y en Node
 * (module.exports), para poder verificarlo caso a caso.
 */
(function (global) {
  /* Patrones por cubo, de más largo a más corto: al escanear se
     prueba primero el patrón más largo que encaje. */
  var CUBE_PATTERNS = [
    ['Sune', "R U R' U R U2 R'"],
    ['Anti-Sune', "R U2 R' U' R U' R'"],
    ['Niklas', "R U' L' U R' U' L"],
    ['Sexy con F', "F R U R' U' F'"],
    ['Sexy con f', "f R U R' U' f'"],
    ['Sexy move', "R U R' U'"],
    ['Sexy inverso', "U R U' R'"],
    ['Sexy izquierdo', "L' U' L U"],
    ['Sexy izquierdo inverso', "U' L' U L"],
    ['Sexy ancho', "r U R' U'"],
    ['Sledgehammer', "R' F R F'"],
    ['Hedgeslammer', "F R' F' R"],
    ['Sledgehammer izquierdo', "L F' L' F"],
    ['Hedgeslammer izquierdo', "F' L F L'"],
    ['Insertar pareja', "R U R'"],
    ['Insertar pareja', "R U' R'"],
    ['Insertar pareja', "L' U' L"],
    ['Insertar pareja', "L' U L"],
    ['Insertar pareja', "F' U' F"],
    ['Insertar pareja', "F U F'"]
  ];
  var SKEWB_PATTERNS = [
    ['Sledgehammer', "R' B R B'"],
    ['Sledgehammer inverso', "B R' B' R"],
    ['Sledgehammer izquierdo', "L' U R U'"],
    ['Sledgehammer izquierdo inverso', "U R' U' L"]
  ];
  var SQ1_PATTERNS = [
    ['M2', '(1,0) / (-1,-1) / (0,1)']
  ];

  function patternsFor(puzzle) {
    var list = puzzle === 'skewb' ? SKEWB_PATTERNS
      : puzzle === 'sq1' ? SQ1_PATTERNS : CUBE_PATTERNS;
    return list.map(function (p) {
      return { name: p[0], tokens: tokenize(p[1], puzzle) };
    }).sort(function (a, b) { return b.tokens.length - a.tokens.length; });
  }

  /* Tokens de un algoritmo tal como se muestran. En 3x3/2x2 y
     Skewb se quitan los paréntesis que ya traiga (los de OLL con
     2 algoritmos) para reagrupar desde cero. En Square-1 los
     paréntesis son parte de la notación (a,b) y se conservan. */
  function tokenize(alg, puzzle) {
    if (!alg) return [];
    if (puzzle === 'sq1') {
      var out = [], re = /\((-?\d+)\s*,\s*(-?\d+)\)|\//g, m;
      while ((m = re.exec(alg))) out.push(m[0] === '/' ? '/' : '(' + m[1] + ',' + m[2] + ')');
      return out;
    }
    return String(alg).replace(/[()]/g, ' ').trim().split(/\s+/).filter(Boolean);
  }

  /*
   * groupTokens(tokens, puzzle) -> [{name, start, end}]
   * Grupos no solapados, escaneando de izquierda a derecha con
   * el patrón más largo que encaje en cada posición.
   */
  function groupTokens(tokens, puzzle) {
    var patterns = patternsFor(puzzle);
    var groups = [], i = 0;
    while (i < tokens.length) {
      var hit = null;
      for (var k = 0; k < patterns.length; k++) {
        var p = patterns[k];
        if (i + p.tokens.length > tokens.length) continue;
        var ok = true;
        for (var j = 0; j < p.tokens.length; j++) {
          if (tokens[i + j] !== p.tokens[j]) { ok = false; break; }
        }
        if (ok) { hit = p; break; }
      }
      if (hit) {
        groups.push({ name: hit.name, start: i, end: i + hit.tokens.length - 1 });
        i += hit.tokens.length;
      } else i++;
    }
    return groups;
  }

  /*
   * groupAlg(alg, puzzle) -> {tokens, groups, text, names}
   * text = el algoritmo con cada disparador entre paréntesis.
   * names = nombres de los disparadores en orden, sin repetir
   * seguidos (para la leyenda bajo el algoritmo).
   */
  function groupAlg(alg, puzzle) {
    var tokens = tokenize(alg, puzzle);
    var groups = groupTokens(tokens, puzzle);
    var open = {}, close = {};
    groups.forEach(function (g) { open[g.start] = g; close[g.end] = g; });
    /* En Square-1 la notación ya lleva paréntesis (a,b), así que
       el grupo se marca con corchetes para no confundir. */
    var ob = puzzle === 'sq1' ? '[' : '(', cb = puzzle === 'sq1' ? ']' : ')';
    var text = tokens.map(function (tok, i) {
      return (open[i] ? ob : '') + tok + (close[i] ? cb : '');
    }).join(' ');
    var names = [];
    groups.forEach(function (g) {
      if (names[names.length - 1] !== g.name) names.push(g.name);
    });
    return { tokens: tokens, groups: groups, text: text, names: names };
  }

  var CubeTriggers = {
    tokenize: tokenize,
    groupTokens: groupTokens,
    groupAlg: groupAlg,
    patternsFor: patternsFor
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = CubeTriggers;
  if (global) global.CubeTriggers = CubeTriggers;
})(typeof window !== 'undefined' ? window
  : typeof globalThis !== 'undefined' ? globalThis : this);
