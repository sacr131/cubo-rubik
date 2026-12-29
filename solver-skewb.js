/* ============================================================
   Solucionador Skewb óptimo.
   El espacio de estados es de 3.149.280 posiciones y la solución
   más corta nunca pasa de 11 movimientos (R, L, U, B y sus
   inversos). Se precalcula una tabla BFS con todos los estados a
   6 movimientos o menos del resuelto (71.625 estados, perezosa:
   solo la primera vez que se resuelve) y se busca desde el estado
   metido hasta profundidad 5. El mejor encuentro de las dos
   búsquedas es la solución óptima: cualquier solución de longitud
   L tiene un estado a 5 movimientos del inicio y a L-5 <= 6 del
   resuelto, así que aparece en el encuentro.
   La entrada manual es una plantilla desplegada: cada cara con su
   centro (rombo) y sus 4 esquinas (triángulos) en orden
   [centro, arriba-izquierda, arriba-derecha, abajo-derecha,
   abajo-izquierda], con la misma orientación que la plantilla del
   3x3 (la cara de abajo con el borde delantero arriba).
   ============================================================ */
(function (global) {
  'use strict';
  var Skewb = global.SkewbEngine.Skewb;
  var DIR_OF_FACE = global.SkewbEngine.DIR_OF_FACE;
  var FACE_OF_DIR = global.SkewbEngine.FACE_OF_DIR;
  var FACES = ['U', 'R', 'F', 'D', 'L', 'B'];
  var OPPOSITE = { U: 'D', D: 'U', F: 'B', B: 'F', R: 'L', L: 'R' };
  var COLOR_NAMES = { U: 'amarillo', D: 'blanco', F: 'verde', B: 'azul', R: 'naranja', L: 'rojo' };

  /* Huecos de pegatina: 8 esquinas x 3 + 6 centros = 30. */
  var SLOTS = [];
  for (var x = -1; x <= 1; x += 2) for (var y = -1; y <= 1; y += 2) for (var z = -1; z <= 1; z += 2)
    [[x,0,0],[0,y,0],[0,0,z]].forEach(function (d) { SLOTS.push({ pos: [x,y,z], dir: d }); });
  FACES.forEach(function (f) { SLOTS.push({ pos: DIR_OF_FACE[f], dir: DIR_OF_FACE[f] }); });
  var SLOT_INDEX = {};
  SLOTS.forEach(function (s, i) { SLOT_INDEX[s.pos.join(',') + '|' + s.dir.join(',')] = i; });

  function rotVecInt(v, axis, deg) {
    var len = Math.hypot(axis[0], axis[1], axis[2]);
    var a = [axis[0] / len, axis[1] / len, axis[2] / len];
    var t = deg * Math.PI / 180, c = Math.cos(t), s = Math.sin(t);
    var cross = [a[1]*v[2] - a[2]*v[1], a[2]*v[0] - a[0]*v[2], a[0]*v[1] - a[1]*v[0]];
    var dot = a[0]*v[0] + a[1]*v[1] + a[2]*v[2];
    return v.map(function (xx, i) { return Math.round(xx * c + cross[i] * s + a[i] * dot * (1 - c)); });
  }

  /* Permutaciones de pegatinas de los 8 movimientos. */
  var MOVE_DEFS = [];
  ['R','L','U','B'].forEach(function (name) {
    var corner = global.SkewbEngine.MOVE_CORNERS[name];
    [1, -1].forEach(function (dir) {
      var perm = new Uint8Array(30);
      SLOTS.forEach(function (s, i) {
        var pos = s.pos, d = s.dir;
        if (pos[0]*corner[0] + pos[1]*corner[1] + pos[2]*corner[2] > 0) {
          pos = rotVecInt(pos, corner, -120 * dir);
          d = rotVecInt(d, corner, -120 * dir);
        }
        perm[SLOT_INDEX[pos.join(',') + '|' + d.join(',')]] = i;
      });
      MOVE_DEFS.push({
        name: name + (dir < 0 ? "'" : ''), axis: name, perm: perm,
        inv: name + (dir < 0 ? '' : "'")
      });
    });
  });
  var MOVE_BY_NAME = {};
  MOVE_DEFS.forEach(function (m) { MOVE_BY_NAME[m.name] = m; });

  function applyPerm(state, perm) {
    var out = new Array(30);
    for (var i = 0; i < 30; i++) out[i] = state[perm[i]];
    return out;
  }
  function stateKey(state) { return state.join(''); }
  function solvedStickers() {
    return SLOTS.map(function (s) { return FACE_OF_DIR[s.dir.join(',')]; });
  }
  function stickersFromState(state) {
    return SLOTS.map(function (s) { return state.sticker(s.pos, s.dir); });
  }

  var table = null;
  function buildTable() {
    if (table) return table;
    var solved = solvedStickers();
    table = new Map();
    table.set(stateKey(solved), { d: 0, move: null });
    var frontier = [{ s: solved, last: '' }];
    for (var depth = 1; depth <= 6; depth++) {
      var next = [];
      frontier.forEach(function (node) {
        MOVE_DEFS.forEach(function (m) {
          if (m.axis === node.last) return;
          var t = applyPerm(node.s, m.perm), k = stateKey(t);
          if (!table.has(k)) {
            table.set(k, { d: depth, move: m.inv });
            next.push({ s: t, last: m.axis });
          }
        });
      });
      frontier = next;
    }
    return table;
  }

  /* Solución óptima desde un Skewb ya normalizado (esquina
     amarillo-verde-naranja arriba-delante-derecha). Devuelve
     {moves, length} o null si el estado es imposible. */
  function solve(state) {
    buildTable();
    var start = stickersFromState(state);
    var best = null;
    var seen = new Map();
    seen.set(stateKey(start), 0);
    var frontier = [{ s: start, path: [], last: '' }];
    for (var depth = 0; depth <= 5; depth++) {
      var next = [];
      frontier.forEach(function (node) {
        var hit = table.get(stateKey(node.s));
        if (hit) {
          var total = depth + hit.d;
          if (!best || total < best.total)
            best = { total: total, path: node.path.slice(), mid: node.s };
        }
        if (depth === 5) return;
        MOVE_DEFS.forEach(function (m) {
          if (m.axis === node.last) return;
          var t = applyPerm(node.s, m.perm), k = stateKey(t);
          if (seen.has(k) && seen.get(k) <= depth + 1) return;
          seen.set(k, depth + 1);
          next.push({ s: t, path: node.path.concat(m.name), last: m.axis });
        });
      });
      frontier = next;
    }
    if (!best) return null;
    var moves = best.path.slice(), s = best.mid;
    for (;;) {
      var entry = table.get(stateKey(s));
      if (!entry || !entry.move) break;
      moves.push(entry.move);
      s = applyPerm(s, MOVE_BY_NAME[entry.move].perm);
    }
    return { moves: moves, length: moves.length };
  }

  /* ---- Plantilla manual: caras desplegadas ---- */
  /* Ejes locales de cada cara en la plantilla: derecha y arriba. */
  var FACE_AXES = {
    U: { right: [1,0,0], up: [0,0,-1] },
    D: { right: [1,0,0], up: [0,0,1] },
    F: { right: [1,0,0], up: [0,1,0] },
    B: { right: [-1,0,0], up: [0,1,0] },
    R: { right: [0,0,-1], up: [0,1,0] },
    L: { right: [0,0,1], up: [0,1,0] }
  };
  /* Posición de esquina de cada hueco [centro, TL, TR, BR, BL]. */
  function faceCornerPos(face, idx) {
    var axes = FACE_AXES[face], dir = DIR_OF_FACE[face];
    var signs = [[-1,1],[1,1],[1,-1],[-1,-1]][idx - 1];
    return [0,1,2].map(function (i) {
      return dir[i] + axes.right[i] * signs[0] + axes.up[i] * signs[1];
    });
  }
  function solvedFacelets() {
    var out = {};
    FACES.forEach(function (f) { out[f] = [f,f,f,f,f]; });
    return out;
  }
  function faceletsFromState(state) {
    var out = {};
    FACES.forEach(function (f) {
      out[f] = [state.sticker(DIR_OF_FACE[f], DIR_OF_FACE[f])];
      for (var i = 1; i <= 4; i++)
        out[f].push(state.sticker(faceCornerPos(f, i), DIR_OF_FACE[f]));
    });
    return out;
  }
  /* Mapa "pos|dir" -> letra desde la plantilla. */
  function stickerMap(facelets) {
    var at = {};
    FACES.forEach(function (f) {
      at[DIR_OF_FACE[f].join(',') + '|' + DIR_OF_FACE[f].join(',')] = facelets[f][0];
      for (var i = 1; i <= 4; i++)
        at[faceCornerPos(f, i).join(',') + '|' + DIR_OF_FACE[f].join(',')] = facelets[f][i];
    });
    return at;
  }
  function cornerPositions() {
    var out = [];
    for (var x = -1; x <= 1; x += 2) for (var y = -1; y <= 1; y += 2) for (var z = -1; z <= 1; z += 2)
      out.push([x,y,z]);
    return out;
  }
  function cornerColorsAt(at, pos) {
    return [[pos[0],0,0],[0,pos[1],0],[0,0,pos[2]]]
      .map(function (d) { return at[pos.join(',') + '|' + d.join(',')]; });
  }

  function validate(facelets) {
    var errors = [];
    var counts = {};
    FACES.forEach(function (f) {
      facelets[f].forEach(function (c) { counts[c] = (counts[c] || 0) + 1; });
    });
    FACES.forEach(function (f) {
      if (counts[f] !== 5)
        errors.push('El color ' + COLOR_NAMES[f] + ' aparece ' + (counts[f] || 0) +
          ' veces y tiene que aparecer 5 (1 centro + 4 esquinas).');
    });
    if (errors.length) return errors;
    var centers = FACES.map(function (f) { return facelets[f][0]; });
    if (new Set(centers).size !== 6)
      errors.push('Los 6 centros tienen que ser de colores distintos: hay un centro repetido.');
    var at = stickerMap(facelets);
    var seenPieces = {};
    cornerPositions().forEach(function (pos) {
      var colors = cornerColorsAt(at, pos);
      var set = colors.slice().sort().join('');
      if (new Set(colors).size !== 3) {
        errors.push('Hay una esquina con dos pegatinas del mismo color: revisa esa esquina.');
        return;
      }
      var hasOpposite = colors.some(function (c) { return colors.indexOf(OPPOSITE[c]) >= 0; });
      if (hasOpposite) {
        errors.push('Hay una esquina con colores opuestos (' +
          colors.map(function (c) { return COLOR_NAMES[c]; }).join(', ') +
          '): esa esquina no existe en un Skewb real.');
        return;
      }
      if (seenPieces[set])
        errors.push('La esquina ' + colors.map(function (c) { return COLOR_NAMES[c]; }).join('-') +
          ' está puesta dos veces.');
      seenPieces[set] = true;
      /* Quiralidad: el orden de los colores alrededor de la esquina
         tiene que ser el de la pieza real, no su espejo. */
      var dirs = [[pos[0],0,0],[0,pos[1],0],[0,0,pos[2]]];
      var byColor = {};
      colors.forEach(function (c, i) { byColor[c] = dirs[i]; });
      var homeDirs = colors.map(function (c) { return DIR_OF_FACE[c]; });
      var det = function (cols) {
        return cols[0][0] * (cols[1][1]*cols[2][2] - cols[1][2]*cols[2][1])
             - cols[1][0] * (cols[0][1]*cols[2][2] - cols[0][2]*cols[2][1])
             + cols[2][0] * (cols[0][1]*cols[1][2] - cols[0][2]*cols[1][1]);
      };
      var current = colors.map(function (c) { return byColor[c]; });
      if (det(current) !== det(homeDirs))
        errors.push('La esquina ' + colors.map(function (c) { return COLOR_NAMES[c]; }).join('-') +
          ' tiene los colores en orden espejo: alguna pegatina está pintada en la cara equivocada.');
    });
    return errors;
  }

  /* Reconstruye el Skewb desde la plantilla y lo normaliza: gira
     todo el cubo para que la esquina amarillo-verde-naranja quede
     arriba-delante-derecha (amarillo arriba, verde delante), que
     es la esquina fija de la notación. */
  function stateFromFacelets(facelets) {
    var at = stickerMap(facelets);
    /* Rotación que lleva las direcciones actuales de amarillo,
       verde y naranja de esa esquina a U, F y R. */
    var anchorPos = null, anchorDirs = null;
    cornerPositions().forEach(function (pos) {
      var colors = cornerColorsAt(at, pos);
      if (colors.slice().sort().join('') === 'FRU') {
        anchorPos = pos;
        anchorDirs = {};
        [[pos[0],0,0],[0,pos[1],0],[0,0,pos[2]]].forEach(function (d) {
          anchorDirs[at[pos.join(',') + '|' + d.join(',')]] = d;
        });
      }
    });
    if (!anchorPos) throw new Error('No se encuentra la esquina amarillo-verde-naranja: revisa los colores.');
    /* Matriz de rotación: filas = direcciones destino, construida
       con los ejes que corresponden a U, F, R en el estado metido. */
    var src = { U: anchorDirs.U, F: anchorDirs.F, R: anchorDirs.R };
    var rotate = function (v) {
      return [
        v[0]*src.R[0] + v[1]*src.R[1] + v[2]*src.R[2],
        v[0]*src.U[0] + v[1]*src.U[1] + v[2]*src.U[2],
        v[0]*src.F[0] + v[1]*src.F[1] + v[2]*src.F[2]
      ];
    };
    var state = new Skewb();
    /* Coloca cada pieza: busca la posición cuyas pegatinas son los
       colores de la pieza, ya normalizada. */
    var normAt = {};
    Object.keys(at).forEach(function (k) {
      var parts = k.split('|');
      var pos = rotate(parts[0].split(',').map(Number));
      var dir = rotate(parts[1].split(',').map(Number));
      normAt[pos.join(',') + '|' + dir.join(',')] = at[k];
    });
    state.pieces.forEach(function (piece) {
      if (piece.type === 'center') {
        var letter = piece.home.map(function (v, i) {
          if (!v) return null;
          var d = [0,0,0]; d[i] = v; return FACE_OF_DIR[d.join(',')];
        }).filter(Boolean)[0];
        FACES.forEach(function (f) {
          if (normAt[DIR_OF_FACE[f].join(',') + '|' + DIR_OF_FACE[f].join(',')] === letter) {
            piece.pos = DIR_OF_FACE[f].slice();
            piece.st = {};
            piece.st[DIR_OF_FACE[f].join(',')] = letter;
          }
        });
        return;
      }
      var homeColors = piece.home.map(function (v, i) {
        var d = [0,0,0]; d[i] = v; return FACE_OF_DIR[d.join(',')];
      }).sort().join('');
      cornerPositions().forEach(function (pos) {
        if (cornerColorsAt(normAt, pos).slice().sort().join('') !== homeColors) return;
        piece.pos = pos.slice();
        piece.st = {};
        [[pos[0],0,0],[0,pos[1],0],[0,0,pos[2]]].forEach(function (d) {
          piece.st[d.join(',')] = normAt[pos.join(',') + '|' + d.join(',')];
        });
      });
    });
    return state;
  }

  var SkewbSolver = {
    solve: solve,
    validate: validate,
    stateFromFacelets: stateFromFacelets,
    faceletsFromState: faceletsFromState,
    solvedFacelets: solvedFacelets,
    faceCornerPos: faceCornerPos,
    tableSize: function () { return buildTable().size; }
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = SkewbSolver;
  global.SkewbSolver = SkewbSolver;
})(typeof window !== 'undefined' ? window : globalThis);
