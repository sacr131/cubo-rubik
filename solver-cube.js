/* Solucionador de cubo 3x3 (Kociemba, dos fases) y 2x2 (óptimo).
   Sin dependencias, offline. Funciona en navegador (window.CubeSolver)
   y en Node (module.exports).

   Esquema de la app (centros fijos): U amarillo, D blanco, F verde,
   B azul, R naranja, L rojo.
   facelets 3x3: {U:[9],R:[9],F:[9],D:[9],L:[9],B:[9]}, cada cara en el
   orden fila a fila de Cube.face(cara) aplanado.
   facelets 2x2: {U:[4],R:[4],F:[4],D:[4],L:[4],B:[4]}, esquinas en las
   posiciones [0,2,6,8] de la matriz 3x3 de cada cara.

   Las tablas (movimientos y poda de Kociemba; BFS del 2x2) se generan de
   forma perezosa en la primera llamada a solve3 / solve2 respectivamente
   y se reutilizan después. validate3/validate2 no generan tablas. */
(function (global) {
  'use strict';

  var FACES = ['U', 'R', 'F', 'D', 'L', 'B'];
  var COLOR_NAME = {
    U: 'amarillo', D: 'blanco', F: 'verde',
    B: 'azul', R: 'naranja', L: 'rojo'
  };
  var FACE_INDEX = { U: 0, R: 1, F: 2, D: 3, L: 4, B: 5 };

  /* ---------- Geometría de pegatinas (misma convención que cube.js) ----------
     Ejes: x = derecha (R), y = arriba (U), z = frente (F).
     Orden global de pegatinas 3x3: U0..8, R9..17, F18..26, D27..35,
     L36..44, B45..53, cada cara fila a fila vista de frente. */
  function stickerPosNormal(face, r, c) {
    var a = c - 1, b = 1 - r;
    switch (face) {
      case 'U': return { pos: [a, 1, -b], n: [0, 1, 0] };
      case 'D': return { pos: [a, -1, b], n: [0, -1, 0] };
      case 'F': return { pos: [a, b, 1], n: [0, 0, 1] };
      case 'B': return { pos: [-a, b, -1], n: [0, 0, -1] };
      case 'R': return { pos: [1, b, -a], n: [1, 0, 0] };
      default:  return { pos: [-1, b, a], n: [-1, 0, 0] }; /* L */
    }
  }
  var STICKERS = [];           /* {pos, n} por índice global 0..53 */
  var STICKER_AT = {};         /* "x,y,z|nx,ny,nz" -> índice */
  FACES.forEach(function (face, fi) {
    for (var r = 0; r < 3; r++) for (var c = 0; c < 3; c++) {
      var sn = stickerPosNormal(face, r, c);
      var idx = fi * 9 + r * 3 + c;
      STICKERS[idx] = sn;
      STICKER_AT[sn.pos.join(',') + '|' + sn.n.join(',')] = idx;
    }
  });

  /* Rotación de 90º * q (q = +1 regla de la mano derecha) alrededor de un eje */
  function rotVec(v, axis, q) {
    var x = v[0], y = v[1], z = v[2];
    if (axis === 0) return q > 0 ? [x, -z, y] : [x, z, -y];
    if (axis === 1) return q > 0 ? [z, y, -x] : [-z, y, x];
    return q > 0 ? [-y, x, z] : [y, -x, z];
  }

  /* Permutación de pegatinas de un giro: dest[src] = destino.
     layer = null => gira todo el cubo (rotación completa). */
  function rotationPerm(axis, q, layer) {
    var dest = new Array(54);
    for (var i = 0; i < 54; i++) {
      var s = STICKERS[i];
      if (layer !== null && s.pos[axis] !== layer) { dest[i] = i; continue; }
      var p = rotVec(s.pos, axis, q), n = rotVec(s.n, axis, q);
      dest[i] = STICKER_AT[p.join(',') + '|' + n.join(',')];
    }
    return dest;
  }
  /* Giro horario de cada cara (visto de frente a esa cara) */
  var FACE_TURN = {
    U: { axis: 1, q: -1, layer: 1 },  D: { axis: 1, q: 1, layer: -1 },
    R: { axis: 0, q: -1, layer: 1 },  L: { axis: 0, q: 1, layer: -1 },
    F: { axis: 2, q: -1, layer: 1 },  B: { axis: 2, q: 1, layer: -1 }
  };

  /* ---------- Piezas ----------
     Esquinas: URF UFL ULB UBR DFR DLF DBL DRB.
     Aristas:  UR UF UL UB DR DF DL DB FR FL BL BR.
     En cada pieza el primer color es el "primario" (U/D en esquinas y
     aristas UD; F/B en aristas de la capa media). */
  var CORNER_FACELETS = [
    [8, 9, 20], [6, 18, 38], [0, 36, 47], [2, 45, 11],
    [29, 26, 15], [27, 44, 24], [33, 53, 42], [35, 17, 51]
  ];
  var CORNER_COLORS = [
    ['U', 'R', 'F'], ['U', 'F', 'L'], ['U', 'L', 'B'], ['U', 'B', 'R'],
    ['D', 'F', 'R'], ['D', 'L', 'F'], ['D', 'B', 'L'], ['D', 'R', 'B']
  ];
  var CORNER_NAMES = ['URF', 'UFL', 'ULB', 'UBR', 'DFR', 'DLF', 'DBL', 'DRB'];
  var EDGE_FACELETS = [
    [5, 10], [7, 19], [3, 37], [1, 46],
    [32, 16], [28, 25], [30, 43], [34, 52],
    [23, 12], [21, 41], [50, 39], [48, 14]
  ];
  var EDGE_COLORS = [
    ['U', 'R'], ['U', 'F'], ['U', 'L'], ['U', 'B'],
    ['D', 'R'], ['D', 'F'], ['D', 'L'], ['D', 'B'],
    ['F', 'R'], ['F', 'L'], ['B', 'L'], ['B', 'R']
  ];
  var EDGE_NAMES = ['UR', 'UF', 'UL', 'UB', 'DR', 'DF', 'DL', 'DB', 'FR', 'FL', 'BL', 'BR'];

  /* Pegatinas de esquina en el formato 2x2 (4 por cara, orden [0,2,6,8]) */
  var CORNER_SLOTS_2 = [0, 2, 6, 8];
  var CORNER_FACELETS_2 = CORNER_FACELETS.map(function (triple) {
    return triple.map(function (idx) {
      var fi = Math.floor(idx / 9), within = idx % 9;
      return fi * 4 + CORNER_SLOTS_2.indexOf(within);
    });
  });

  function pieceKey(colors) { return colors.slice().sort().join(''); }
  var CORNER_BY_KEY = {}, EDGE_BY_KEY = {};
  CORNER_COLORS.forEach(function (c, i) { CORNER_BY_KEY[pieceKey(c)] = i; });
  EDGE_COLORS.forEach(function (c, i) { EDGE_BY_KEY[pieceKey(c)] = i; });

  /* ---------- Entrada / validación ---------- */
  function normalizeInput(facelets, size) {
    var errors = [], faces = {};
    if (!facelets || typeof facelets !== 'object') {
      return { faces: null, errors: ['Faltan las caras del cubo (se esperaba un objeto con U, R, F, D, L y B).'] };
    }
    FACES.forEach(function (face) {
      var raw = facelets[face];
      var arr = null;
      if (typeof raw === 'string') arr = raw.split('');
      else if (Array.isArray(raw)) arr = raw.slice();
      if (!arr || arr.length !== size) {
        errors.push('La cara ' + face + ' debe tener ' + size + ' pegatinas y tiene ' +
          (arr ? arr.length : 0) + '.');
        faces[face] = arr || [];
        return;
      }
      arr = arr.map(function (ch) {
        return typeof ch === 'string' ? ch.toUpperCase() : ch;
      });
      for (var i = 0; i < arr.length; i++) {
        if (FACES.indexOf(arr[i]) < 0) {
          errors.push('La pegatina ' + (i + 1) + ' de la cara ' + face +
            ' no es un color válido («' + arr[i] + '»); usa U, R, F, D, L o B.');
        }
      }
      faces[face] = arr;
    });
    return { faces: faces, errors: errors };
  }

  function flatten(faces) {
    var out = [];
    FACES.forEach(function (f) { out = out.concat(faces[f]); });
    return out;
  }

  /* Identifica esquinas (y aristas si edgeFacelets no es null) en un array
     plano de pegatinas. Devuelve {cp, co, ep, eo, errors, complete}. */
  function identifyPieces(flat, cornerFacelets, withEdges) {
    var errors = [];
    var cp = new Array(8).fill(-1), co = new Array(8).fill(0);
    var seenCorner = new Array(8).fill(0);
    for (var i = 0; i < 8; i++) {
      var cols = cornerFacelets[i].map(function (idx) { return flat[idx]; });
      var k = CORNER_BY_KEY[pieceKey(cols)];
      if (k === undefined) {
        errors.push('La esquina en la posición ' + CORNER_NAMES[i] + ' tiene colores ' +
          cols.join('-') + ', que no corresponden a ninguna esquina real del cubo.');
      } else {
        cp[i] = k; seenCorner[k]++;
        co[i] = cols.indexOf(CORNER_COLORS[k][0]); /* dónde está el color U/D */
      }
    }
    for (var c = 0; c < 8; c++) {
      if (seenCorner[c] > 1) {
        errors.push('La esquina ' + CORNER_COLORS[c].join('-') + ' aparece ' +
          seenCorner[c] + ' veces; debería aparecer una sola vez.');
      } else if (seenCorner[c] === 0 && errors.length === 0) {
        errors.push('Falta la esquina ' + CORNER_COLORS[c].join('-') + '.');
      }
    }
    var ep = null, eo = null, seenEdge = null;
    if (withEdges) {
      ep = new Array(12).fill(-1); eo = new Array(12).fill(0);
      seenEdge = new Array(12).fill(0);
      for (var e = 0; e < 12; e++) {
        var ecol = EDGE_FACELETS[e].map(function (idx) { return flat[idx]; });
        var ek = EDGE_BY_KEY[pieceKey(ecol)];
        if (ek === undefined) {
          errors.push('La arista en la posición ' + EDGE_NAMES[e] + ' tiene colores ' +
            ecol.join('-') + ', que no corresponden a ninguna arista real del cubo.');
        } else {
          ep[e] = ek; seenEdge[ek]++;
          eo[e] = ecol[0] === EDGE_COLORS[ek][0] ? 0 : 1;
        }
      }
      for (var e2 = 0; e2 < 12; e2++) {
        if (seenEdge[e2] > 1) {
          errors.push('La arista ' + EDGE_COLORS[e2].join('-') + ' aparece ' +
            seenEdge[e2] + ' veces; debería aparecer una sola vez.');
        } else if (seenEdge[e2] === 0 && errors.length === 0) {
          errors.push('Falta la arista ' + EDGE_COLORS[e2].join('-') + '.');
        }
      }
    }
    var complete = cp.indexOf(-1) < 0 && seenCorner.every(function (n) { return n === 1; }) &&
      (!withEdges || (ep.indexOf(-1) < 0 && seenEdge.every(function (n) { return n === 1; })));
    return { cp: cp, co: co, ep: ep, eo: eo, errors: errors, complete: complete };
  }

  function permParity(p) {
    var inv = 0;
    for (var i = 0; i < p.length; i++)
      for (var j = i + 1; j < p.length; j++)
        if (p[i] > p[j]) inv ^= 1;
    return inv;
  }

  function validate(facelets, size) {
    var norm = normalizeInput(facelets, size);
    if (norm.errors.length) return norm.errors;
    var errors = [];
    var flat = flatten(norm.faces);
    var expected = size; /* 9 en 3x3, 4 en 2x2 */
    FACES.forEach(function (color) {
      var n = flat.filter(function (ch) { return ch === color; }).length;
      if (n !== expected) {
        errors.push('El color ' + color + ' (' + COLOR_NAME[color] + ') aparece ' + n +
          ' veces y debería aparecer ' + expected + '.');
      }
    });
    if (size === 9) {
      FACES.forEach(function (face) {
        var center = norm.faces[face][4];
        if (center !== face) {
          errors.push('El centro de la cara ' + face + ' debería ser ' + face + ' (' +
            COLOR_NAME[face] + ') y es ' + center + ' (' + COLOR_NAME[center] +
            '); revisa la orientación del cubo al copiar los colores.');
        }
      });
    }
    var id = identifyPieces(flat, size === 9 ? CORNER_FACELETS : CORNER_FACELETS_2, size === 9);
    errors = errors.concat(id.errors);
    if (id.complete) {
      var twist = id.co.reduce(function (a, b) { return a + b; }, 0);
      if (twist % 3 !== 0) {
        errors.push('Hay una esquina girada en su sitio: la suma de orientaciones de ' +
          'esquinas no es múltiplo de 3, y así el cubo no se puede resolver.');
      }
      if (size === 9) {
        var flip = id.eo.reduce(function (a, b) { return a + b; }, 0);
        if (flip % 2 !== 0) {
          errors.push('Hay una arista volteada en su sitio: la suma de orientaciones de ' +
            'aristas es impar, y así el cubo no se puede resolver.');
        }
        if (permParity(id.cp) !== permParity(id.ep)) {
          errors.push('Hay dos piezas intercambiadas: la paridad de la permutación de ' +
            'esquinas no coincide con la de aristas, y así el cubo no se puede resolver.');
        }
      }
    }
    return errors;
  }

  function invalidError(errors) {
    var err = new Error('Estado imposible: ' + errors.join(' '));
    err.code = 'INVALID_CUBE_STATE';
    err.errors = errors.slice();
    return err;
  }

  /* ---------- Cubie: movimientos ---------- */
  function solvedFacelets() {
    var out = [];
    FACES.forEach(function (f) { for (var i = 0; i < 9; i++) out.push(f); });
    return out;
  }
  function cubieFromFacelets54(flat) {
    var id = identifyPieces(flat, CORNER_FACELETS, true);
    return { cp: id.cp, co: id.co, ep: id.ep, eo: id.eo };
  }
  function identityCubie() {
    return {
      cp: [0, 1, 2, 3, 4, 5, 6, 7], co: [0, 0, 0, 0, 0, 0, 0, 0],
      ep: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
      eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
    };
  }
  /* Aplica el movimiento m (cubie obtenido de girar el cubo resuelto) a s */
  function applyMoveCubie(s, m, out) {
    var i;
    for (i = 0; i < 8; i++) {
      out.cp[i] = s.cp[m.cp[i]];
      out.co[i] = (s.co[m.cp[i]] + m.co[i]) % 3;
    }
    for (i = 0; i < 12; i++) {
      out.ep[i] = s.ep[m.ep[i]];
      out.eo[i] = s.eo[m.ep[i]] ^ m.eo[i];
    }
    return out;
  }
  function cloneCubie(s) {
    return { cp: s.cp.slice(), co: s.co.slice(), ep: s.ep.slice(), eo: s.eo.slice() };
  }

  /* 18 movimientos: índice = cara*3 + potencia (0 = 90º horario, 1 = 180º, 2 = 90º antihorario) */
  var MOVE_CUBIES = [];
  (function buildMoveCubies() {
    var solved = solvedFacelets();
    FACES.forEach(function (face) {
      var t = FACE_TURN[face];
      var perm = rotationPerm(t.axis, t.q, t.layer);
      var cur = solved;
      for (var power = 0; power < 3; power++) {
        var next = new Array(54);
        for (var i = 0; i < 54; i++) next[perm[i]] = cur[i];
        cur = next;
        MOVE_CUBIES.push(cubieFromFacelets54(cur));
      }
    });
  })();
  var MOVE_FACE = [], MOVE_TOKEN = [];
  for (var mi = 0; mi < 18; mi++) {
    MOVE_FACE[mi] = Math.floor(mi / 3);
    MOVE_TOKEN[mi] = FACES[MOVE_FACE[mi]] + ['', '2', "'"][mi % 3];
  }
  function oppositeFace(face) { return (face + 3) % 6; } /* U<->D, R<->L, F<->B */
  function moveAllowed(face, prevFace) {
    if (prevFace < 0) return true;
    if (face === prevFace) return false;
    /* giros de caras opuestas conmutan: se impone un orden canónico */
    if (face === oppositeFace(prevFace) && face < prevFace) return false;
    return true;
  }
  /* Fusiona giros adyacentes de la misma cara (p. ej. en la frontera de fases) */
  function mergeMoves(moves) {
    var out = [];
    moves.forEach(function (m) {
      var face = MOVE_FACE[m], power = (m % 3) + 1; /* cuartos de vuelta 1..3 */
      if (out.length && MOVE_FACE[out[out.length - 1]] === face) {
        var prev = out.pop();
        var total = ((prev % 3) + 1 + power) % 4;
        if (total !== 0) out.push(face * 3 + (total - 1));
      } else {
        out.push(m);
      }
    });
    return out;
  }
  function movesToResult(moves) {
    var tokens = moves.map(function (m) { return MOVE_TOKEN[m]; });
    return { moves: tokens, length: tokens.length };
  }

  /* ---------- Coordenadas de Kociemba ---------- */
  var FACT = [1, 1, 2, 6, 24, 120, 720, 5040, 40320];
  var BINOM = [];
  for (var bn = 0; bn <= 12; bn++) {
    BINOM[bn] = [];
    for (var bk = 0; bk <= 12; bk++) {
      BINOM[bn][bk] = (bk === 0 || bk === bn) ? 1 :
        (bk > bn ? 0 : BINOM[bn - 1][bk - 1] + BINOM[bn - 1][bk]);
    }
  }
  function permRank(p) {
    var rank = 0, n = p.length;
    for (var i = 0; i < n; i++) {
      var smaller = 0;
      for (var j = i + 1; j < n; j++) if (p[j] < p[i]) smaller++;
      rank += smaller * FACT[n - 1 - i];
    }
    return rank;
  }
  function permUnrank(rank, n, out) {
    var avail = [];
    for (var i = 0; i < n; i++) avail.push(i);
    for (var k = 0; k < n; k++) {
      var f = FACT[n - 1 - k];
      var idx = Math.floor(rank / f);
      rank -= idx * f;
      out[k] = avail.splice(idx, 1)[0];
    }
    return out;
  }
  function twistCoord(co) {
    var v = 0;
    for (var i = 0; i < 7; i++) v = v * 3 + co[i];
    return v;
  }
  function flipCoord(eo) {
    var v = 0;
    for (var i = 0; i < 11; i++) v = v * 2 + eo[i];
    return v;
  }
  function sliceCoord(ep) {
    var rank = 0, k = 0;
    for (var i = 0; i < 12; i++) {
      if (ep[i] >= 8) { k++; rank += BINOM[i][k]; }
    }
    return rank;
  }
  var SLICE_GOAL = 494; /* aristas de la capa media en posiciones 8..11 */
  function cornerPermCoord(cp) { return permRank(cp); }
  function udEdgePermCoord(ep) { return permRank(ep.slice(0, 8)); }
  function slicePermCoord(ep) {
    return permRank([ep[8] - 8, ep[9] - 8, ep[10] - 8, ep[11] - 8]);
  }

  /* Tabla de movimientos de una coordenada:
     makeBase(rank, cubie) construye un representante; encode(cubie) la lee. */
  function buildMoveTable(size, moveIndices, makeBase, encode) {
    var table = new Int32Array(size * moveIndices.length);
    var base = identityCubie(), out = identityCubie();
    for (var rank = 0; rank < size; rank++) {
      makeBase(rank, base);
      for (var j = 0; j < moveIndices.length; j++) {
        applyMoveCubie(base, MOVE_CUBIES[moveIndices[j]], out);
        table[rank * moveIndices.length + j] = encode(out);
      }
    }
    return table;
  }
  function resetIdentity(s) {
    var id = identityCubie();
    s.cp = id.cp; s.co = id.co; s.ep = id.ep; s.eo = id.eo;
  }

  /* BFS de distancias sobre el producto de dos coordenadas (tabla de poda) */
  function buildPruning(sizeA, sizeB, tableA, tableB, numMoves, goalA, goalB) {
    var total = sizeA * sizeB;
    var dist = new Uint8Array(total).fill(255);
    var queue = new Int32Array(total);
    var head = 0, tail = 0;
    var start = goalA * sizeB + goalB;
    dist[start] = 0;
    queue[tail++] = start;
    while (head < tail) {
      var idx = queue[head++];
      var a = Math.floor(idx / sizeB), b = idx - a * sizeB;
      var d = dist[idx] + 1;
      var baseA = a * numMoves, baseB = b * numMoves;
      for (var m = 0; m < numMoves; m++) {
        var nidx = tableA[baseA + m] * sizeB + tableB[baseB + m];
        if (dist[nidx] === 255) {
          dist[nidx] = d;
          queue[tail++] = nidx;
        }
      }
    }
    return dist;
  }

  /* Movimientos de la fase 2: U, D (todos) y R2, F2, L2, B2 */
  var PHASE2_MOVES = [0, 1, 2, 9, 10, 11, 4, 7, 13, 16];
  var ALL_MOVES = [];
  for (var am = 0; am < 18; am++) ALL_MOVES.push(am);

  var tables3 = null;
  function ensureTables3() {
    if (tables3) return tables3;

    var twistMove = buildMoveTable(2187, ALL_MOVES, function (rank, s) {
      resetIdentity(s);
      var sum = 0;
      for (var i = 6; i >= 0; i--) { s.co[i] = rank % 3; rank = Math.floor(rank / 3); sum += s.co[i]; }
      s.co[7] = (3 - (sum % 3)) % 3;
    }, function (s) { return twistCoord(s.co); });

    var flipMove = buildMoveTable(2048, ALL_MOVES, function (rank, s) {
      resetIdentity(s);
      var sum = 0;
      for (var i = 10; i >= 0; i--) { s.eo[i] = rank % 2; rank = Math.floor(rank / 2); sum += s.eo[i]; }
      s.eo[11] = sum % 2;
    }, function (s) { return flipCoord(s.eo); });

    var sliceMove = buildMoveTable(495, ALL_MOVES, function (rank, s) {
      resetIdentity(s);
      var pos = [], r = rank;
      for (var k = 4; k >= 1; k--) {
        var p = k - 1;
        while (BINOM[p + 1][k] <= r) p++;
        pos[k - 1] = p;
        r -= BINOM[p][k];
      }
      var sliceEdge = 8, otherEdge = 0;
      for (var i = 0; i < 12; i++) {
        s.ep[i] = pos.indexOf(i) >= 0 ? sliceEdge++ : otherEdge++;
      }
    }, function (s) { return sliceCoord(s.ep); });

    var cornerMove = buildMoveTable(40320, PHASE2_MOVES, function (rank, s) {
      resetIdentity(s);
      permUnrank(rank, 8, s.cp);
    }, function (s) { return cornerPermCoord(s.cp); });

    var udEdgeMove = buildMoveTable(40320, PHASE2_MOVES, function (rank, s) {
      resetIdentity(s);
      var p = permUnrank(rank, 8, []);
      for (var i = 0; i < 8; i++) s.ep[i] = p[i];
    }, function (s) { return udEdgePermCoord(s.ep); });

    var slicePermMove = buildMoveTable(24, PHASE2_MOVES, function (rank, s) {
      resetIdentity(s);
      var p = permUnrank(rank, 4, []);
      for (var i = 0; i < 4; i++) s.ep[8 + i] = p[i] + 8;
    }, function (s) { return slicePermCoord(s.ep); });

    tables3 = {
      twistMove: twistMove, flipMove: flipMove, sliceMove: sliceMove,
      cornerMove: cornerMove, udEdgeMove: udEdgeMove, slicePermMove: slicePermMove,
      pruneTwistSlice: buildPruning(2187, 495, twistMove, sliceMove, 18, 0, SLICE_GOAL),
      pruneFlipSlice: buildPruning(2048, 495, flipMove, sliceMove, 18, 0, SLICE_GOAL),
      pruneCornerSlice: buildPruning(40320, 24, cornerMove, slicePermMove, 10, 0, 0),
      pruneEdgeSlice: buildPruning(40320, 24, udEdgeMove, slicePermMove, 10, 0, 0)
    };
    return tables3;
  }

  function phase1Heuristic(t, twist, flip, slice) {
    var a = t.pruneTwistSlice[twist * 495 + slice];
    var b = t.pruneFlipSlice[flip * 495 + slice];
    return a > b ? a : b;
  }
  function phase2Heuristic(t, corner, udEdge, slicePerm) {
    var a = t.pruneCornerSlice[corner * 24 + slicePerm];
    var b = t.pruneEdgeSlice[udEdge * 24 + slicePerm];
    return a > b ? a : b;
  }

  var BUDGET_EXCEEDED = { budget: true };

  /* DFS de fase 1 con profundidad exacta. visit(path) devuelve true para parar. */
  function phase1DFS(t, twist, flip, slice, remaining, prevFace, path, visit, budget) {
    if (budget && ++budget.nodes > budget.limit) throw BUDGET_EXCEEDED;
    var h = phase1Heuristic(t, twist, flip, slice);
    if (h > remaining) return false;
    if (remaining === 0) {
      return h === 0 ? visit(path.slice()) : false;
    }
    for (var m = 0; m < 18; m++) {
      var face = MOVE_FACE[m];
      if (!moveAllowed(face, prevFace)) continue;
      path.push(m);
      var stop = phase1DFS(t,
        t.twistMove[twist * 18 + m],
        t.flipMove[flip * 18 + m],
        t.sliceMove[slice * 18 + m],
        remaining - 1, face, path, visit, budget);
      path.pop();
      if (stop) return true;
    }
    return false;
  }

  /* DFS de fase 2 con profundidad exacta; devuelve array de movimientos o null */
  function phase2DFS(t, corner, udEdge, slicePerm, remaining, prevFace, path, budget) {
    if (budget && ++budget.nodes > budget.limit) throw BUDGET_EXCEEDED;
    var h = phase2Heuristic(t, corner, udEdge, slicePerm);
    if (h > remaining) return null;
    if (remaining === 0) return h === 0 ? path.slice() : null;
    if (h === 0) return null; /* ya resuelto: una solución más corta existía */
    for (var j = 0; j < 10; j++) {
      var m = PHASE2_MOVES[j], face = MOVE_FACE[m];
      if (!moveAllowed(face, prevFace)) continue;
      path.push(m);
      var found = phase2DFS(t,
        t.cornerMove[corner * 10 + j],
        t.udEdgeMove[udEdge * 10 + j],
        t.slicePermMove[slicePerm * 10 + j],
        remaining - 1, face, path, budget);
      path.pop();
      if (found) return found;
    }
    return null;
  }

  /* Resuelve la fase 2 de un cubie ya en el subgrupo G1, con longitud <= limit.
     Devuelve {moves, optimal} o null. Usa caché por coordenadas. */
  function solvePhase2(t, cubie, limit, budget, cache) {
    var corner = cornerPermCoord(cubie.cp);
    var udEdge = udEdgePermCoord(cubie.ep);
    var slicePerm = slicePermCoord(cubie.ep);
    var h = phase2Heuristic(t, corner, udEdge, slicePerm);
    if (h > limit) return null;
    var key = (corner * 40320 + udEdge) * 24 + slicePerm;
    if (cache && cache[key] !== undefined) {
      var entry = cache[key];
      if (entry.moves) {
        return entry.moves.length <= limit ? entry : null;
      }
      if (limit <= entry.failedUpTo) return null;
    }
    for (var depth = h; depth <= limit; depth++) {
      var found = phase2DFS(t, corner, udEdge, slicePerm, depth, -1, [], budget);
      if (found) {
        var result = { moves: found, optimal: true };
        if (cache) cache[key] = result;
        return result;
      }
    }
    if (cache) cache[key] = { moves: null, failedUpTo: limit };
    return null;
  }

  function applyMovesToCubie(cubie, moves) {
    var cur = cloneCubie(cubie), out = identityCubie();
    moves.forEach(function (m) {
      applyMoveCubie(cur, MOVE_CUBIES[m], out);
      var tmp = cur; cur = out; out = tmp;
    });
    return cur;
  }

  function solve3(facelets) {
    var errors = validate(facelets, 9);
    if (errors.length) throw invalidError(errors);
    var flat = flatten(normalizeInput(facelets, 9).faces);
    var cubie = cubieFromFacelets54(flat);
    var t = ensureTables3();

    var twist = twistCoord(cubie.co);
    var flip = flipCoord(cubie.eo);
    var slice = sliceCoord(cubie.ep);
    var h1 = phase1Heuristic(t, twist, flip, slice);

    /* Primera solución: fase 1 mínima + fase 2 óptima para ese estado */
    var cache = {};
    var firstPhase1 = null, dMin = -1;
    for (var d = h1; d <= 12 && !firstPhase1; d++) {
      phase1DFS(t, twist, flip, slice, d, -1, [], function (path) {
        firstPhase1 = path;
        return true;
      }, null);
      if (firstPhase1) dMin = d;
    }
    if (!firstPhase1) {
      var err = new Error('No se encontró la fase 1 de la solución (estado inesperado).');
      err.code = 'NO_SOLUTION';
      throw err;
    }
    var afterFirst = applyMovesToCubie(cubie, firstPhase1);
    var phase2 = solvePhase2(t, afterFirst, 20, null, cache);
    if (!phase2) {
      var err2 = new Error('No se encontró la fase 2 de la solución (estado inesperado).');
      err2.code = 'NO_SOLUTION';
      throw err2;
    }
    var best = mergeMoves(firstPhase1.concat(phase2.moves));

    /* Mejora: si la solución es larga, se exploran otras fases 1 (misma
       longitud mínima y hasta 4 giros más, que a menudo acortan mucho la
       fase 2) con un presupuesto de nodos para no tardar demasiado. */
    if (best.length > 21) {
      var budget = { nodes: 0, limit: 8000000 };
      try {
        for (var d1 = dMin; d1 <= Math.min(dMin + 4, best.length - 1); d1++) {
          var stopAll = false;
          phase1DFS(t, twist, flip, slice, d1, -1, [], function (path) {
            var after = applyMovesToCubie(cubie, path);
            var limit = best.length - d1 - 1;
            if (limit < 0) return false;
            var p2 = solvePhase2(t, after, limit, budget, cache);
            if (p2) {
              var candidate = mergeMoves(path.concat(p2.moves));
              if (candidate.length < best.length) best = candidate;
              if (best.length <= 21) { stopAll = true; return true; }
            }
            return false;
          }, budget);
          if (stopAll || best.length <= 21) break;
        }
      } catch (e) {
        if (e !== BUDGET_EXCEEDED) throw e;
        /* se devuelve la mejor solución encontrada hasta agotar el presupuesto */
      }
    }
    return movesToResult(best);
  }

  /* ---------- 2x2 óptimo ----------
     Tabla BFS exacta del estado con la esquina DBL fija (giros U, R, F):
     7! permutaciones x 3^6 orientaciones = 3.674.160 estados. Esa distancia
     es la distancia óptima salvo rotación completa del cubo, así que sirve
     como heurística admisible (y muy fuerte) para un IDA* que busca la
     solución óptima con la orientación exacta de la app (amarillo arriba…). */
  var MOVABLE_CORNERS = [0, 1, 2, 3, 4, 5, 7]; /* todas menos DBL (6) */
  var tables2 = null;

  function cornerPerm7Coord(cp) {
    var p = MOVABLE_CORNERS.map(function (pos) {
      var cubie = cp[pos];
      return cubie < 6 ? cubie : 6; /* DRB (7) pasa a ser el 6 */
    });
    return permRank(p);
  }
  function cornerTwist6Coord(co) {
    var v = 0;
    for (var i = 0; i < 6; i++) v = v * 3 + co[i];
    return v;
  }

  function ensureTables2() {
    if (tables2) return tables2;
    var movesURF = ALL_MOVES.slice(0, 9); /* U, R, F con sus 3 potencias */

    var permMove = buildMoveTable(5040, movesURF, function (rank, s) {
      resetIdentity(s);
      var p = permUnrank(rank, 7, []);
      MOVABLE_CORNERS.forEach(function (pos, i) {
        s.cp[pos] = p[i] < 6 ? p[i] : 7;
      });
      s.cp[6] = 6;
    }, function (s) { return cornerPerm7Coord(s.cp); });

    var twistMove = buildMoveTable(729, movesURF, function (rank, s) {
      resetIdentity(s);
      var sum = 0;
      for (var i = 5; i >= 0; i--) { s.co[i] = rank % 3; rank = Math.floor(rank / 3); sum += s.co[i]; }
      s.co[6] = 0;
      s.co[7] = (3 - (sum % 3)) % 3;
    }, function (s) { return cornerTwist6Coord(s.co); });

    /* BFS sobre perm*729 + twist */
    var total = 5040 * 729;
    var dist = new Uint8Array(total).fill(255);
    var queue = new Int32Array(total);
    var head = 0, tail = 0;
    dist[0] = 0;
    queue[tail++] = 0;
    while (head < tail) {
      var idx = queue[head++];
      var perm = Math.floor(idx / 729), twist = idx - perm * 729;
      var d = dist[idx] + 1;
      var baseP = perm * 9, baseT = twist * 9;
      for (var m = 0; m < 9; m++) {
        var nidx = permMove[baseP + m] * 729 + twistMove[baseT + m];
        if (dist[nidx] === 255) {
          dist[nidx] = d;
          queue[tail++] = nidx;
        }
      }
    }

    tables2 = { permMove: permMove, twistMove: twistMove, dist: dist };
    return tables2;
  }

  /* Rotaciones completas del cubo (24), como permutaciones de pegatinas 54.
     De cada una se deriva dónde va cada posición de esquina y cómo cambia
     la orientación, para normalizar un estado poniendo la esquina DBL en
     su sitio y bien orientada. */
  var ROTATIONS = (function buildRotations() {
    var gens = [rotationPerm(0, -1, null), rotationPerm(1, -1, null)]; /* x, y */
    var seen = {}, list = [];
    var identity = [];
    for (var i = 0; i < 54; i++) identity.push(i);
    var queue = [identity];
    seen[identity.join(',')] = true;
    while (queue.length) {
      var perm = queue.shift();
      list.push(perm);
      gens.forEach(function (g) {
        var composed = perm.map(function (dest) { return g[dest]; });
        var key = composed.join(',');
        if (!seen[key]) { seen[key] = true; queue.push(composed); }
      });
    }
    return list.map(function (perm) {
      var faceMap = [];
      FACES.forEach(function (face, fi) {
        faceMap[fi] = Math.floor(perm[fi * 9] / 9);
      });
      var posMap = [], coMap = [];
      for (var pos = 0; pos < 8; pos++) {
        var destSlots = CORNER_FACELETS[pos].map(function (idx) { return perm[idx]; });
        var destPos = -1;
        for (var q = 0; q < 8; q++) {
          if (CORNER_FACELETS[q].indexOf(destSlots[0]) >= 0) { destPos = q; break; }
        }
        posMap[pos] = destPos;
        coMap[pos] = [];
        for (var co = 0; co < 3; co++) {
          /* la pegatina primaria está en la cara de CORNER_FACELETS[pos][co] */
          var fromFace = Math.floor(CORNER_FACELETS[pos][co] / 9);
          var toFace = faceMap[fromFace];
          var newCo = -1;
          for (var j = 0; j < 3; j++) {
            if (Math.floor(CORNER_FACELETS[destPos][j] / 9) === toFace) newCo = j;
          }
          coMap[pos][co] = newCo;
        }
      }
      return { perm: perm, faceMap: faceMap, posMap: posMap, coMap: coMap };
    });
  })();

  /* Rotación que lleva la esquina DBL, si está en la posición p con
     orientación o, a su posición (6) bien orientada. */
  var ROT_FOR_DBL = (function () {
    var table = [];
    for (var p = 0; p < 8; p++) {
      for (var o = 0; o < 3; o++) {
        var fromFace = Math.floor(CORNER_FACELETS[p][o] / 9);
        var found = null;
        ROTATIONS.forEach(function (rot) {
          if (rot.posMap[p] === 6 && rot.faceMap[fromFace] === FACE_INDEX.D) found = rot;
        });
        table[p * 3 + o] = found;
      }
    }
    return table;
  })();

  /* Distancia óptima salvo rotación completa (heurística admisible) */
  function heuristic2(t, cp, co) {
    var p = cp.indexOf(6);
    var rot = ROT_FOR_DBL[p * 3 + co[p]];
    var ncp = new Array(8), nco = new Array(8);
    for (var i = 0; i < 8; i++) {
      ncp[rot.posMap[i]] = cp[i];
      nco[rot.posMap[i]] = rot.coMap[i][co[i]];
    }
    return t.dist[cornerPerm7Coord(ncp) * 729 + cornerTwist6Coord(nco)];
  }

  function cornersSolved(cp, co) {
    for (var i = 0; i < 8; i++) if (cp[i] !== i || co[i] !== 0) return false;
    return true;
  }

  function solve2(facelets) {
    var errors = validate(facelets, 4);
    if (errors.length) throw invalidError(errors);
    var flat = flatten(normalizeInput(facelets, 4).faces);
    var id = identifyPieces(flat, CORNER_FACELETS_2, false);
    var t = ensureTables2();

    var startCp = id.cp, startCo = id.co;
    if (cornersSolved(startCp, startCo)) return { moves: [], length: 0 };

    var h0 = heuristic2(t, startCp, startCo);
    var budget = { nodes: 0, limit: 4000000 };

    function dfs(cp, co, remaining, prevFace, path, visited) {
      if (++budget.nodes > budget.limit) throw BUDGET_EXCEEDED;
      var h = heuristic2(t, cp, co);
      if (h > remaining) return null;
      if (remaining === 0) return cornersSolved(cp, co) ? path.slice() : null;

      /* tabla de transposición: no revisitar con menos margen */
      var key = 0, i;
      for (i = 0; i < 8; i++) key = key * 8 + cp[i];
      for (i = 0; i < 8; i++) key = key * 3 + co[i];
      key = key * 7 + (prevFace + 1);
      if (visited[key] !== undefined && visited[key] >= remaining) return null;
      visited[key] = remaining;

      /* hijos ordenados por heurística creciente (los que acercan, primero) */
      var children = [];
      for (var m = 0; m < 18; m++) {
        var face = MOVE_FACE[m];
        if (!moveAllowed(face, prevFace)) continue;
        var mv = MOVE_CUBIES[m];
        var ncp = new Array(8), nco = new Array(8);
        for (i = 0; i < 8; i++) {
          ncp[i] = cp[mv.cp[i]];
          nco[i] = (co[mv.cp[i]] + mv.co[i]) % 3;
        }
        var ch = heuristic2(t, ncp, nco);
        if (ch <= remaining - 1) children.push({ m: m, cp: ncp, co: nco, h: ch });
      }
      children.sort(function (a, b) { return a.h - b.h; });
      for (var c = 0; c < children.length; c++) {
        path.push(children[c].m);
        var found = dfs(children[c].cp, children[c].co, remaining - 1,
          MOVE_FACE[children[c].m], path, visited);
        path.pop();
        if (found) return found;
      }
      return null;
    }

    try {
      /* IDA*: la primera profundidad con solución es la óptima exacta */
      for (var depth = h0; depth <= h0 + 4; depth++) {
        var found = dfs(startCp, startCo, depth, -1, [], {});
        if (found) return movesToResult(mergeMoves(found));
      }
    } catch (e) {
      if (e === BUDGET_EXCEEDED) {
        var err = new Error('La búsqueda de la solución óptima del 2x2 superó el límite de nodos.');
        err.code = 'SEARCH_LIMIT';
        throw err;
      }
      throw e;
    }
    var err2 = new Error('No se encontró solución para el 2x2 (estado inesperado).');
    err2.code = 'NO_SOLUTION';
    throw err2;
  }

  /* ---------- Helpers desde el motor (cube.js) ---------- */
  function faceletsFromCube(cube) {
    if (!cube || typeof cube.face !== 'function') {
      throw new Error('faceletsFromCube necesita una instancia Cube del motor (con método face).');
    }
    var out = {};
    FACES.forEach(function (face) {
      var grid = cube.face(face);
      out[face] = grid[0].concat(grid[1], grid[2]);
    });
    return out;
  }
  function facelets2FromCube(cube) {
    var full = faceletsFromCube(cube);
    var out = {};
    FACES.forEach(function (face) {
      out[face] = CORNER_SLOTS_2.map(function (idx) { return full[face][idx]; });
    });
    return out;
  }

  var CubeSolver = {
    solve3: solve3,
    validate3: function (facelets) { return validate(facelets, 9); },
    solve2: solve2,
    validate2: function (facelets) { return validate(facelets, 4); },
    faceletsFromCube: faceletsFromCube,
    facelets2FromCube: facelets2FromCube
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = CubeSolver;
  }
  global.CubeSolver = CubeSolver;
})(typeof window !== 'undefined' ? window : globalThis);
