/* Solucionador Square-1 (casi óptimo en número de cortes).
 *
 * Método en dos fases:
 *  1) Llevar el cubo a forma cúbica con paridad par (la paridad que
 *     permite terminar sin salir de la forma cúbica). Se guía con una
 *     tabla de distancias sobre el estado abstracto (forma alineada,
 *     paridad generalizada G): 3678 formas alineadas x 2. La distancia
 *     es exacta, así que la fase 1 usa el mínimo número de cortes
 *     posible para llegar a una forma cúbica resoluble, y se enumeran
 *     todos los candidatos alcanzables en esa profundidad.
 *  2) Resolver la forma cúbica con IDA* óptimo usando solo cortes que
 *     preservan la forma cúbica (32 movimientos), con tablas de poda
 *     generadas al primer uso: permutación de esquinas, permutación de
 *     aristas, esquinas+posiciones de aristas U, aristas+posiciones de
 *     esquinas U y posiciones ordenadas de las piezas U. Se prueba
 *     primero el candidato con mejor cota inferior total.
 *
 * Las tablas se generan una sola vez al primer solve() (unos pocos
 * segundos en un PC normal) y quedan en memoria. Sin dependencias.
 *
 * API:
 *   Sq1Solver.solve(state)    -> {moves, notation, slices}
 *   Sq1Solver.validate(state) -> [mensajes en español] ([] si válido)
 * state puede ser {U:[12 slots {id,seg}], D:[12], middleFlipped} con
 * ids 'U0'..'U7'/'D0'..'D7' como en sq1.js, o una instancia Sq1.
 */
(function (global) {
  'use strict';

  /* ---------- utilidades básicas ---------- */

  // Piezas numeradas 0..15: 0..7 = U0..U7, 8..15 = D0..D7.
  // Pares = arista (ancho 1), impares = esquina (ancho 2).
  function widthOf(p) { return (p & 1) ? 2 : 1; }
  function norm12(x) { return (((x + 5) % 12) + 12) % 12 - 5; } // -5..6

  var SOLVED_U = [0, 1, 1, 2, 3, 3, 4, 5, 5, 6, 7, 7];
  var SOLVED_D = [8, 9, 9, 10, 11, 11, 12, 13, 13, 14, 15, 15];
  // Pegatinas laterales canónicas por índice dentro de la capa (sq1.js).
  var CANON_SIDES = [['F'], ['F', 'R'], ['R'], ['R', 'B'],
                     ['B'], ['B', 'L'], ['L'], ['L', 'F']];

  function rotateSlots(U, D, a, b) {
    var nU = new Array(12), nD = new Array(12), i;
    for (i = 0; i < 12; i++) {
      nU[i] = U[(((i + a) % 12) + 12) % 12];
      nD[i] = D[(((i - b) % 12) + 12) % 12];
    }
    return [nU, nD];
  }
  function canSliceSlots(U, D) {
    return U[11] !== U[0] && U[5] !== U[6] && D[11] !== D[0] && D[5] !== D[6];
  }
  function sliceSlots(U, D) {
    var nU = U.slice(), nD = D.slice(), i;
    for (i = 0; i < 6; i++) { nU[5 - i] = D[i]; nD[5 - i] = U[i]; }
    return [nU, nD];
  }
  // Piezas de una capa en orden de su slot inicial (seg 0).
  function layerPieces(s) {
    var out = [], i;
    for (i = 0; i < 12; i++) {
      if (s[i] !== s[(i + 11) % 12]) out.push({ p: s[i], start: i, w: widthOf(s[i]) });
    }
    return out;
  }
  // Piezas en orden de aparición escaneando slots 0..11 (orden S).
  function seqS(s) {
    var out = [s[0]], i;
    for (i = 1; i < 12; i++) if (s[i] !== s[i - 1]) out.push(s[i]);
    return out;
  }
  function isCubeShape(U, D) {
    return [U, D].every(function (s) {
      var ps = layerPieces(s);
      if (ps.length !== 8) return false;
      for (var i = 0; i < 8; i++) if (ps[i].w === ps[(i + 1) % 8].w) return false;
      return true;
    });
  }
  function permParity(p) {
    var inv = 0, i, j;
    for (i = 0; i < p.length; i++)
      for (j = i + 1; j < p.length; j++) if (p[i] > p[j]) inv ^= 1;
    return inv;
  }
  // Paridad generalizada: en forma cúbica vale la paridad
  // (esquinas XOR aristas) que debe ser 0 para poder terminar
  // sin salir de la forma cúbica.
  function gValue(U, D) {
    return permParity(seqS(U).concat(seqS(D))) ^
      (widthOf(U[0]) === 2 ? 1 : 0) ^ (widthOf(D[0]) === 2 ? 1 : 0);
  }
  function cyclicKey(U, D) {
    function f(s) {
      var ps = layerPieces(s).map(function (x) { return x.p; });
      var best = null, i;
      for (i = 0; i < ps.length; i++) {
        var t = ps.slice(i).concat(ps.slice(0, i)).join(',');
        if (best === null || t < best) best = t;
      }
      return best;
    }
    return f(U) + '|' + f(D);
  }
  // Giros (a para U, b para D) que dejan un segmento de 6 unidades
  // en la mitad derecha, listos para cortar.
  function segmentOptions(s, isU) {
    var ps = layerPieces(s), n = ps.length, opts = [], i, k;
    for (i = 0; i < n; i++) {
      var tot = 0;
      for (k = 0; k < n; k++) {
        tot += ps[(i + k) % n].w;
        if (tot === 6) { opts.push(isU ? norm12(ps[i].start) : norm12(-ps[i].start)); break; }
        if (tot > 6) break;
      }
    }
    return opts;
  }

  /* ---------- lectura y validación del estado ---------- */

  function idToNum(id) {
    if (typeof id !== 'string' || id.length !== 2) return -1;
    var n = id.charCodeAt(1) - 48;
    if (n < 0 || n > 7) return -1;
    if (id[0] === 'U') return n;
    if (id[0] === 'D') return 8 + n;
    return -1;
  }
  function numToId(p) { return (p < 8 ? 'U' : 'D') + (p & 7); }

  // Extrae slots numéricos; devuelve null y acumula errores si no puede.
  function extractSlots(state, errors) {
    if (!state || typeof state !== 'object') {
      errors.push('El estado no es un objeto válido.');
      return null;
    }
    var out = {};
    var ok = true;
    ['U', 'D'].forEach(function (layer) {
      var arr = state[layer];
      if (!Array.isArray(arr) || arr.length !== 12) {
        errors.push('La capa ' + layer + ' debe tener exactamente 12 slots.');
        ok = false;
        return;
      }
      out[layer] = arr.map(function (slot, i) {
        if (!slot || typeof slot !== 'object' || idToNum(slot.id) < 0) {
          errors.push('Slot ' + layer + '[' + i + '] con id de pieza no válido: ' +
            (slot && slot.id !== undefined ? slot.id : '(sin id)') + '.');
          ok = false;
          return { p: -1, seg: -1 };
        }
        if (!Number.isInteger(slot.seg)) {
          errors.push('Slot ' + layer + '[' + i + '] (' + slot.id + ') sin seg entero.');
          ok = false;
          return { p: idToNum(slot.id), seg: -1 };
        }
        return { p: idToNum(slot.id), seg: slot.seg };
      });
    });
    if (state.middleFlipped !== undefined && typeof state.middleFlipped !== 'boolean') {
      errors.push('middleFlipped debe ser true o false.');
      ok = false;
    }
    return ok ? out : null;
  }

  // Formas cíclicas alcanzables (para validate; se genera aparte, es barato).
  var shapeSetCache = null;
  function cyclicShapeKeyFromWidths(wU, wD) {
    function cyc(w) {
      var best = null, i;
      for (i = 0; i < w.length; i++) {
        var t = w.slice(i).concat(w.slice(0, i)).join('');
        if (best === null || t < best) best = t;
      }
      return best;
    }
    return cyc(wU) + '|' + cyc(wD);
  }
  function reachableShapeSet() {
    if (shapeSetCache) return shapeSetCache;
    function segs(seq) {
      var out = [], n = seq.length, s, k;
      for (s = 0; s < n; s++) {
        var tot = 0, seg = [];
        for (k = 0; k < n; k++) {
          seg.push(seq[(s + k) % n]); tot += seq[(s + k) % n];
          if (tot === 6) {
            var rest = [];
            for (var j = 0; j < n - seg.length; j++) rest.push(seq[(s + k + 1 + j) % n]);
            out.push([seg, rest]);
            break;
          }
          if (tot > 6) break;
        }
      }
      return out;
    }
    var start = '12121212|12121212';
    var seen = new Set([start]), queue = [start];
    while (queue.length) {
      var cur = queue.shift().split('|');
      var U = cur[0].split('').map(Number), D = cur[1].split('').map(Number);
      segs(U).forEach(function (us) {
        segs(D).forEach(function (ds) {
          var key = cyclicShapeKeyFromWidths(
            ds[0].slice().reverse().concat(us[1]),
            us[0].slice().reverse().concat(ds[1]));
          if (!seen.has(key)) { seen.add(key); queue.push(key); }
        });
      });
    }
    shapeSetCache = seen;
    return seen;
  }

  function validate(state) {
    var errors = [];
    var slots = extractSlots(state, errors);
    if (!slots) return errors;

    // Posiciones de cada pieza.
    var pos = {}; // p -> [{layer, i, seg}]
    ['U', 'D'].forEach(function (layer) {
      slots[layer].forEach(function (slot, i) {
        (pos[slot.p] = pos[slot.p] || []).push({ layer: layer, i: i, seg: slot.seg });
      });
    });

    var structural = true;
    for (var p = 0; p < 16; p++) {
      var id = numToId(p), w = widthOf(p), occ = pos[p] || [];
      if (occ.length !== w) {
        errors.push(occ.length === 0
          ? 'Falta la pieza ' + id + '.'
          : 'La pieza ' + id + ' aparece ' + occ.length + ' veces y debería ocupar ' +
            w + (w === 1 ? ' slot.' : ' slots.'));
        structural = false;
        continue;
      }
      if (w === 1) {
        if (occ[0].seg !== 0) {
          errors.push('La arista ' + id + ' tiene seg=' + occ[0].seg + ' y debería ser 0.');
          structural = false;
        }
      } else {
        var s0 = occ.filter(function (o) { return o.seg === 0; });
        var s1 = occ.filter(function (o) { return o.seg === 1; });
        if (s0.length !== 1 || s1.length !== 1) {
          errors.push('La esquina ' + id + ' debe tener un slot con seg=0 y otro con seg=1.');
          structural = false;
        } else if (s0[0].layer !== s1[0].layer) {
          errors.push('La esquina ' + id + ' está partida entre las capas U y D, lo cual es imposible.');
          structural = false;
        } else if (s1[0].i !== (s0[0].i + 1) % 12) {
          errors.push('La esquina ' + id + ' no ocupa dos slots consecutivos en el orden seg=0, seg=1.');
          structural = false;
        }
      }
    }

    // Unidades por capa (suma de anchos de piezas distintas presentes).
    ['U', 'D'].forEach(function (layer) {
      var seen = {}, sum = 0;
      slots[layer].forEach(function (slot) {
        if (!seen[slot.p]) { seen[slot.p] = true; sum += widthOf(slot.p); }
      });
      if (sum !== 12) {
        errors.push('Las piezas de la capa ' + layer + ' suman ' + sum +
          ' unidades y deberían sumar 12.');
        structural = false;
      }
    });

    // Si viene una instancia Sq1 con pieces, comprobar cara y pegatinas:
    // una pieza en su capa lleva las pegatinas canónicas y en la otra
    // capa las lleva invertidas (efecto del corte en el motor).
    if (state.pieces && typeof state.pieces === 'object') {
      for (var q = 0; q < 16; q++) {
        var piece = state.pieces[numToId(q)];
        if (!piece) continue;
        var occ2 = pos[q] || [];
        if (!occ2.length) continue;
        var inOwnLayer = (q < 8) === (occ2[0].layer === 'U');
        var expectedFace = q < 8 ? 'U' : 'D';
        var canon = CANON_SIDES[q & 7];
        var expectedSides = inOwnLayer ? canon : canon.slice().reverse();
        if (piece.face !== expectedFace ||
            !Array.isArray(piece.sides) ||
            piece.sides.length !== expectedSides.length ||
            piece.sides.some(function (s, i) { return s !== expectedSides[i]; })) {
          errors.push('La orientación (cara/pegatinas) de la pieza ' + numToId(q) +
            ' no es alcanzable en la capa donde está.');
          structural = false;
        }
      }
    }

    if (structural) {
      var wU = layerPieces(slots.U.map(function (s) { return s.p; }))
        .map(function (x) { return x.w; });
      var wD = layerPieces(slots.D.map(function (s) { return s.p; }))
        .map(function (x) { return x.w; });
      if (!reachableShapeSet().has(cyclicShapeKeyFromWidths(wU, wD))) {
        errors.push('La forma del cubo (distribución de esquinas y aristas por capa) ' +
          'no es alcanzable con cortes legales.');
      }
    }
    return errors;
  }

  /* ---------- tablas (se generan al primer solve) ---------- */

  var T = null; // tablas

  var FACT = [1, 1, 2, 6, 24, 120, 720, 5040, 40320];
  var POPCNT = new Uint8Array(256);
  for (var pc = 1; pc < 256; pc++) POPCNT[pc] = POPCNT[pc >> 1] + (pc & 1);

  function encodePerm(p) {
    var code = 0, used = 0, i;
    for (i = 0; i < 8; i++) {
      var digit = p[i] - POPCNT[used & ((1 << p[i]) - 1)];
      code += digit * FACT[7 - i];
      used |= 1 << p[i];
    }
    return code;
  }
  function decodePerm(code, out) {
    var avail = [0, 1, 2, 3, 4, 5, 6, 7], i;
    for (i = 0; i < 8; i++) {
      var f = FACT[7 - i], k = Math.floor(code / f);
      code -= k * f;
      out[i] = avail.splice(k, 1)[0];
    }
    return out;
  }
  // Posiciones ordenadas de 4 piezas distinguidas entre 8 slots: 1680.
  function encodePos(pos) {
    var code = 0, i, j;
    for (i = 0; i < 4; i++) {
      var d = pos[i];
      for (j = 0; j < i; j++) if (pos[j] < pos[i]) d--;
      code = code * (8 - i) + d;
    }
    return code;
  }
  function decodePos(code) {
    var digits = [0, 0, 0, 0], i;
    for (i = 3; i >= 0; i--) {
      var base = 8 - i;
      digits[i] = code % base;
      code = Math.floor(code / base);
    }
    var avail = [0, 1, 2, 3, 4, 5, 6, 7], pos = [];
    for (i = 0; i < 4; i++) pos.push(avail.splice(digits[i], 1)[0]);
    return pos;
  }

  function canonRotation(U, D) {
    var a, b;
    for (a = -1; a <= 1; a++) for (b = -1; b <= 1; b++) {
      var r = rotateSlots(U, D, a, b);
      var ok = [r[0], r[1]].every(function (s) {
        for (var i = 0; i < 12; i++) if (widthOf(s[i]) !== (i % 3 === 0 ? 1 : 2)) return false;
        return true;
      });
      if (ok) return { a: a, b: b, U: r[0], D: r[1] };
    }
    return null;
  }

  function buildTables() {
    if (T) return T;
    var tables = {};

    /* --- movimientos de fase 2: cortes que preservan forma cúbica --- */
    var moves = [];
    var a, b;
    for (a = 0; a < 12; a++) for (b = 0; b < 12; b++) {
      var r = rotateSlots(SOLVED_U, SOLVED_D, a, b);
      if (!canSliceSlots(r[0], r[1])) continue;
      var s = sliceSlots(r[0], r[1]);
      if (!isCubeShape(s[0], s[1])) continue;
      var c = canonRotation(s[0], s[1]);
      var corners = [c.U[1], c.U[4], c.U[7], c.U[10], c.D[1], c.D[4], c.D[7], c.D[10]];
      var edges = [c.U[0], c.U[3], c.U[6], c.U[9], c.D[0], c.D[3], c.D[6], c.D[9]];
      moves.push({
        a: norm12(a), b: norm12(b), cu: c.a, cd: c.b,
        srcC: corners.map(function (p) { return (p >> 3) * 4 + ((p & 7) - 1) / 2; }),
        srcE: edges.map(function (p) { return (p >> 3) * 4 + (p & 7) / 2; })
      });
    }
    // El corte que deshace el anterior depende solo de su tipo:
    // tras un corte tipo (1 mod 3, 0) deshace (1,0); tras uno tipo
    // (0, 2 mod 3) deshace (0,-1) (el giro entre cortes queda 0,0).
    var invA = -1, invB = -1;
    moves.forEach(function (m, i) {
      if (m.a === 1 && m.b === 0) invA = i;
      if (m.a === 0 && m.b === -1) invB = i;
    });
    moves.forEach(function (m) {
      m.inv = (((m.a % 3) + 3) % 3 === 1) ? invA : invB;
    });
    tables.moves = moves;
    var NM = moves.length; // 32

    /* --- transiciones de coordenadas de permutación --- */
    var perms = new Uint8Array(40320 * 8);
    var tmp = new Array(8), code, i, m;
    for (code = 0; code < 40320; code++) {
      decodePerm(code, tmp);
      for (i = 0; i < 8; i++) perms[code * 8 + i] = tmp[i];
    }
    function buildTrans(srcKey) {
      var trans = new Int32Array(40320 * NM);
      var np = new Array(8);
      for (var cd = 0; cd < 40320; cd++) {
        var base = cd * 8;
        for (var mv = 0; mv < NM; mv++) {
          var src = moves[mv][srcKey];
          for (var k = 0; k < 8; k++) np[k] = perms[base + src[k]];
          trans[cd * NM + mv] = encodePerm(np);
        }
      }
      return trans;
    }
    tables.transC = buildTrans('srcC');
    tables.transE = buildTrans('srcE');

    /* --- objetivos salvo giros de capa (múltiplos de 3) --- */
    tables.goalShiftC = new Int8Array(40320).fill(-1);
    tables.goalShiftE = new Int8Array(40320).fill(-1);
    var su, sd;
    for (su = 0; su < 4; su++) for (sd = 0; sd < 4; sd++) {
      var cp = [0, 1, 2, 3].map(function (x) { return (x + su) % 4; })
        .concat([0, 1, 2, 3].map(function (x) { return 4 + (x + sd) % 4; }));
      tables.goalShiftC[encodePerm(cp)] = su * 4 + sd;
      tables.goalShiftE[encodePerm(cp)] = su * 4 + sd;
    }

    function bfsDist(size, goalCodes, expand) {
      var dist = new Int8Array(size).fill(-1);
      var queue = new Int32Array(size), qh = 0, qt = 0;
      goalCodes.forEach(function (g) { dist[g] = 0; queue[qt++] = g; });
      while (qh < qt) {
        var cur = queue[qh++], d = dist[cur] + 1;
        expand(cur, function (next) {
          if (dist[next] < 0) { dist[next] = d; queue[qt++] = next; }
        });
      }
      return dist;
    }
    var goalCoords = [];
    for (code = 0; code < 40320; code++) if (tables.goalShiftC[code] >= 0) goalCoords.push(code);

    tables.distC = bfsDist(40320, goalCoords, function (cur, emit) {
      for (var mv = 0; mv < NM; mv++) emit(tables.transC[cur * NM + mv]);
    });
    tables.distE = bfsDist(40320, goalCoords, function (cur, emit) {
      for (var mv = 0; mv < NM; mv++) emit(tables.transE[cur * NM + mv]);
    });

    /* --- máscaras de posiciones de piezas U (70) --- */
    var maskRank = new Int16Array(256).fill(-1), maskOfRank = [];
    for (i = 0; i < 256; i++) if (POPCNT[i] === 4) { maskRank[i] = maskOfRank.length; maskOfRank.push(i); }
    tables.maskRank = maskRank;
    function maskTrans(srcKey) {
      var tr = new Uint8Array(70 * NM), r2, mv, k;
      for (r2 = 0; r2 < 70; r2++) {
        var mask = maskOfRank[r2];
        for (mv = 0; mv < NM; mv++) {
          var src = moves[mv][srcKey], nm = 0;
          for (k = 0; k < 8; k++) if ((mask >> src[k]) & 1) nm |= 1 << k;
          tr[r2 * NM + mv] = maskRank[nm];
        }
      }
      return tr;
    }
    tables.maskTransE = maskTrans('srcE'); // posiciones de aristas U
    tables.maskTransC = maskTrans('srcC'); // posiciones de esquinas U

    function buildCombined(transCoord, transMask) {
      var size = 40320 * 70;
      var dist = new Int8Array(size).fill(-1);
      var queue = new Int32Array(size), qh = 0, qt = 0;
      var goalMask = maskRank[15];
      goalCoords.forEach(function (g) {
        var cd = g * 70 + goalMask;
        dist[cd] = 0; queue[qt++] = cd;
      });
      while (qh < qt) {
        var cur = queue[qh++], d = dist[cur] + 1;
        var c0 = Math.floor(cur / 70), r0 = cur - c0 * 70;
        var cb = c0 * NM, rb = r0 * NM;
        for (var mv = 0; mv < NM; mv++) {
          var next = transCoord[cb + mv] * 70 + transMask[rb + mv];
          if (dist[next] < 0) { dist[next] = d; queue[qt++] = next; }
        }
      }
      return dist;
    }
    tables.distCM = buildCombined(tables.transC, tables.maskTransE);
    tables.distEM = buildCombined(tables.transE, tables.maskTransC);

    /* --- posiciones ordenadas de piezas U (1680 x 1680) --- */
    function posTrans(srcKey) {
      var dest = moves.map(function (mv) {
        var d = new Array(8);
        mv[srcKey].forEach(function (srcSlot, slot) { d[srcSlot] = slot; });
        return d;
      });
      var tr = new Int32Array(1680 * NM), cd, mv;
      for (cd = 0; cd < 1680; cd++) {
        var pos = decodePos(cd);
        for (mv = 0; mv < NM; mv++) {
          tr[cd * NM + mv] = encodePos(pos.map(function (s) { return dest[mv][s]; }));
        }
      }
      return tr;
    }
    tables.posTransC = posTrans('srcC');
    tables.posTransE = posTrans('srcE');
    (function () {
      var size = 1680 * 1680;
      var dist = new Int8Array(size).fill(-1);
      var queue = new Int32Array(size), qh = 0, qt = 0;
      for (var s2 = 0; s2 < 4; s2++) {
        var gp = encodePos([0, 1, 2, 3].map(function (p) { return (p - s2 + 4) % 4; }));
        var cd = gp * 1680 + gp;
        dist[cd] = 0; queue[qt++] = cd;
      }
      while (qh < qt) {
        var cur = queue[qh++], d = dist[cur] + 1;
        var c0 = Math.floor(cur / 1680), e0 = cur - c0 * 1680;
        var cb = c0 * NM, eb = e0 * NM;
        for (var mv = 0; mv < NM; mv++) {
          var next = tables.posTransC[cb + mv] * 1680 + tables.posTransE[eb + mv];
          if (dist[next] < 0) { dist[next] = d; queue[qt++] = next; }
        }
      }
      tables.distPos = dist;
    })();

    /* --- grafo abstracto (forma alineada, G) para la fase 1 --- */
    buildAbstractGraph(tables);

    T = tables;
    return T;
  }

  function alignedShapeKey(U, D) {
    function f(s) {
      return seqS(s).map(widthOf).join('');
    }
    return f(U) + '|' + f(D);
  }

  // Transiciones abstractas desde una forma alineada (offset 0):
  // elegir segmento de 6 unidades en cada capa, girar y cortar.
  // Devuelve [{shape, dG}] con el cambio de la paridad G.
  function abstractTransitions(shapeKey) {
    var parts = shapeKey.split('|');
    var wU = parts[0].split('').map(Number), wD = parts[1].split('').map(Number);
    function segOpts(w) {
      var opts = [], n = w.length, starts = [], s = 0, i, k;
      for (i = 0; i < n; i++) { starts.push(s); s += w[i]; }
      for (i = 0; i < n; i++) {
        var tot = 0;
        for (k = 0; k < n; k++) {
          tot += w[(i + k) % n];
          if (tot === 6) { opts.push(starts[i]); break; }
          if (tot > 6) break;
        }
      }
      return opts;
    }
    function tokenSlots(w, base) {
      var s = new Array(12), pos = 0;
      w.forEach(function (width, idx) {
        for (var k = 0; k < width; k++) s[pos++] = base + idx;
      });
      return s;
    }
    var tokU = tokenSlots(wU, 0), tokD = tokenSlots(wD, wU.length);
    function tokWidth(p) { return p < wU.length ? wU[p] : wD[p - wU.length]; }
    var cU = wU[0] === 2 ? 1 : 0, cD = wD[0] === 2 ? 1 : 0;
    var res = new Map();
    segOpts(wU).forEach(function (startU) {
      segOpts(wD).forEach(function (startD) {
        var r = rotateSlots(tokU, tokD, norm12(startU), norm12(-startD));
        if (!canSliceSlots(r[0], r[1])) return;
        var s = sliceSlots(r[0], r[1]);
        function widthsOf(slots) {
          return seqS(slots).map(tokWidth).join('');
        }
        var newKey = widthsOf(s[0]) + '|' + widthsOf(s[1]);
        var seq = seqS(s[0]).concat(seqS(s[1]));
        var dG = permParity(seq) ^
          (tokWidth(s[0][0]) === 2 ? 1 : 0) ^ (tokWidth(s[1][0]) === 2 ? 1 : 0) ^ cU ^ cD;
        res.set(newKey + '_' + dG, { shape: newKey, dG: dG });
      });
    });
    return Array.from(res.values());
  }

  function buildAbstractGraph(tables) {
    var cubeShapes = ['12121212|12121212', '12121212|21212121',
                      '21212121|12121212', '21212121|21212121'];
    var shapeIndex = new Map(), shapes = [], trans = [], queue = [];
    cubeShapes.forEach(function (s) {
      shapeIndex.set(s, shapes.length); shapes.push(s); queue.push(s);
    });
    while (queue.length) {
      var cur = queue.shift(), idx = shapeIndex.get(cur);
      var tr = abstractTransitions(cur);
      trans[idx] = tr;
      tr.forEach(function (e) {
        if (!shapeIndex.has(e.shape)) {
          shapeIndex.set(e.shape, shapes.length);
          shapes.push(e.shape);
          queue.push(e.shape);
        }
      });
    }
    var nNodes = shapes.length * 2;
    var revAdj = new Array(nNodes);
    for (var i = 0; i < nNodes; i++) revAdj[i] = [];
    shapes.forEach(function (_, si) {
      trans[si].forEach(function (e) {
        var sj = shapeIndex.get(e.shape);
        for (var P = 0; P < 2; P++) revAdj[sj * 2 + (P ^ e.dG)].push(si * 2 + P);
      });
    });
    var dist = new Int16Array(nNodes).fill(-1);
    var q = [], qh = 0;
    cubeShapes.forEach(function (s) {
      var node = shapeIndex.get(s) * 2;
      dist[node] = 0; q.push(node);
    });
    while (qh < q.length) {
      var node = q[qh++];
      revAdj[node].forEach(function (pre) {
        if (dist[pre] < 0) { dist[pre] = dist[node] + 1; q.push(pre); }
      });
    }
    tables.shapeIndex = shapeIndex;
    tables.distAbs = dist;
  }

  function absDistOfState(U, D) {
    if (U[11] === U[0] || D[11] === D[0]) return null; // esquina envolviendo
    var idx = T.shapeIndex.get(alignedShapeKey(U, D));
    if (idx === undefined) return null;
    var d = T.distAbs[idx * 2 + gValue(U, D)];
    return d < 0 ? null : d;
  }

  /* ---------- fase 1: a forma cúbica con paridad par ---------- */

  function cubeCoords(U, D) {
    var c = canonRotation(U, D);
    if (!c) return null;
    var corners = [c.U[1], c.U[4], c.U[7], c.U[10], c.D[1], c.D[4], c.D[7], c.D[10]];
    var edges = [c.U[0], c.U[3], c.U[6], c.U[9], c.D[0], c.D[3], c.D[6], c.D[9]];
    var cp = corners.map(function (p) { return (p >> 3) * 4 + ((p & 7) - 1) / 2; });
    var ep = edges.map(function (p) { return (p >> 3) * 4 + (p & 7) / 2; });
    var cmask = 0, emask = 0, i;
    for (i = 0; i < 8; i++) {
      if (ep[i] < 4) cmask |= 1 << i;
      if (cp[i] < 4) emask |= 1 << i;
    }
    return {
      c: encodePerm(cp), e: encodePerm(ep),
      cm: T.maskRank[cmask], em: T.maskRank[emask],
      cp: encodePos([0, 1, 2, 3].map(function (p) { return cp.indexOf(p); })),
      ep: encodePos([0, 1, 2, 3].map(function (p) { return ep.indexOf(p); })),
      canonA: c.a, canonB: c.b,
      parity: permParity(cp) ^ permParity(ep)
    };
  }

  function heuristic(co) {
    var h = T.distC[co.c], x;
    x = T.distE[co.e]; if (x > h) h = x;
    x = T.distCM[co.c * 70 + co.cm]; if (x > h) h = x;
    x = T.distEM[co.e * 70 + co.em]; if (x > h) h = x;
    x = T.distPos[co.cp * 1680 + co.ep]; if (x > h) h = x;
    return h;
  }

  function phase1(U0, D0) {
    if (isCubeShape(U0, D0)) {
      var co0 = cubeCoords(U0, D0);
      if (co0 && co0.parity === 0) {
        return { depth: 0, candidates: [{ U: U0, D: D0, path: [] }] };
      }
    }
    var depth = absDistOfState(U0, D0);
    if (depth === null) {
      var best = Infinity;
      segmentOptions(U0, true).forEach(function (a) {
        segmentOptions(D0, false).forEach(function (b) {
          var r = rotateSlots(U0, D0, a, b);
          var s = sliceSlots(r[0], r[1]);
          var d = absDistOfState(s[0], s[1]);
          if (d !== null && d + 1 < best) best = d + 1;
        });
      });
      depth = best;
    }
    if (!isFinite(depth)) throw new Error('Estado Square-1 imposible: forma no alcanzable.');

    var frontier = new Map();
    frontier.set(cyclicKey(U0, D0), { U: U0, D: D0, path: [] });
    for (var step = 0; step < depth; step++) {
      var remaining = depth - step;
      var next = new Map();
      frontier.forEach(function (node) {
        segmentOptions(node.U, true).forEach(function (a) {
          segmentOptions(node.D, false).forEach(function (b) {
            var r = rotateSlots(node.U, node.D, a, b);
            if (!canSliceSlots(r[0], r[1])) return;
            var s = sliceSlots(r[0], r[1]);
            if (absDistOfState(s[0], s[1]) !== remaining - 1) return;
            var key = cyclicKey(s[0], s[1]);
            if (!next.has(key)) {
              next.set(key, { U: s[0], D: s[1], path: node.path.concat([[a, b]]) });
            }
          });
        });
      });
      frontier = next;
      if (frontier.size === 0) break;
    }
    var candidates = Array.from(frontier.values()).filter(function (cand) {
      if (!isCubeShape(cand.U, cand.D)) return false;
      var co = cubeCoords(cand.U, cand.D);
      return co && co.parity === 0;
    });
    if (!candidates.length) {
      throw new Error('Estado Square-1 imposible: no se alcanza una forma cúbica resoluble.');
    }
    return { depth: depth, candidates: candidates };
  }

  /* ---------- fase 2: IDA* en forma cúbica ---------- */

  // goalParity (opcional): exige que la longitud de la solución de
  // fase 2 tenga esa paridad (para dejar también la capa media bien).
  function idaPhase2(co, maxBound, nodeLimit, goalParity) {
    var NM = T.moves.length;
    var S = [co.c, co.e, co.cm, co.em, co.cp, co.ep];
    var path = [];
    var nodes = 0, aborted = false;
    var bufM = [], bufH = [], bufS = [], d;
    for (d = 0; d < 20; d++) {
      bufM.push(new Int8Array(NM));
      bufH.push(new Int8Array(NM));
      bufS.push(new Int32Array(NM * 6));
    }
    function dfs(g, bound, prevMove) {
      if (aborted) return Infinity;
      if (++nodes > nodeLimit) { aborted = true; return Infinity; }
      var c = S[0], e = S[1];
      if (T.goalShiftC[c] >= 0 && T.goalShiftC[c] === T.goalShiftE[e] &&
          (goalParity === undefined || goalParity === null || (g & 1) === goalParity)) return -1;
      var cm = S[2], em = S[3], cp = S[4], ep = S[5];
      var forbidden = prevMove >= 0 ? T.moves[prevMove].inv : -1;
      var bm = bufM[g], bh = bufH[g], bs = bufS[g];
      var count = 0, minNext = Infinity, m;
      for (m = 0; m < NM; m++) {
        if (m === forbidden) continue;
        var nc = T.transC[c * NM + m], ne = T.transE[e * NM + m];
        var h = T.distC[nc], x = T.distE[ne];
        if (x > h) h = x;
        var ncm = T.maskTransE[cm * NM + m];
        x = T.distCM[nc * 70 + ncm]; if (x > h) h = x;
        var nem = T.maskTransC[em * NM + m];
        x = T.distEM[ne * 70 + nem]; if (x > h) h = x;
        var ncp = T.posTransC[cp * NM + m], nep = T.posTransE[ep * NM + m];
        x = T.distPos[ncp * 1680 + nep]; if (x > h) h = x;
        var f = g + 1 + h;
        if (f <= bound) {
          bm[count] = m; bh[count] = h;
          var o = count * 6;
          bs[o] = nc; bs[o + 1] = ne; bs[o + 2] = ncm;
          bs[o + 3] = nem; bs[o + 4] = ncp; bs[o + 5] = nep;
          count++;
        } else if (f < minNext) minNext = f;
      }
      // Ordenar hijos por h ascendente (inserción, count <= 31).
      var i, j, k;
      for (i = 1; i < count; i++) {
        var mv = bm[i], hv = bh[i];
        var tmp = [bs[i * 6], bs[i * 6 + 1], bs[i * 6 + 2],
                   bs[i * 6 + 3], bs[i * 6 + 4], bs[i * 6 + 5]];
        j = i - 1;
        while (j >= 0 && bh[j] > hv) {
          bm[j + 1] = bm[j]; bh[j + 1] = bh[j];
          for (k = 0; k < 6; k++) bs[(j + 1) * 6 + k] = bs[j * 6 + k];
          j--;
        }
        bm[j + 1] = mv; bh[j + 1] = hv;
        for (k = 0; k < 6; k++) bs[(j + 1) * 6 + k] = tmp[k];
      }
      for (i = 0; i < count; i++) {
        var o2 = i * 6;
        S[0] = bs[o2]; S[1] = bs[o2 + 1]; S[2] = bs[o2 + 2];
        S[3] = bs[o2 + 3]; S[4] = bs[o2 + 4]; S[5] = bs[o2 + 5];
        path.push(bm[i]);
        var res = dfs(g + 1, bound, bm[i]);
        if (res === -1) return -1;
        if (res < minNext) minNext = res;
        path.pop();
        if (aborted) return Infinity;
      }
      return minNext;
    }
    var bound = heuristic(co);
    if (goalParity !== undefined && goalParity !== null && (bound & 1) !== goalParity) bound++;
    while (bound <= maxBound) {
      S = [co.c, co.e, co.cm, co.em, co.cp, co.ep];
      path.length = 0;
      var res = dfs(0, bound, -1);
      if (res === -1) return { path: path.slice(), nodes: nodes, aborted: false };
      if (aborted) return { path: null, nodes: nodes, aborted: true };
      bound = res;
      if (goalParity !== undefined && goalParity !== null && (bound & 1) !== goalParity) bound++;
    }
    return { path: null, nodes: nodes, aborted: false };
  }

  /* ---------- solve ---------- */

  function solve(state) {
    var errors = validate(state);
    if (errors.length) {
      throw new Error('Estado Square-1 imposible: ' + errors.join(' '));
    }
    var slots = extractSlots(state, []);
    var U0 = slots.U.map(function (s) { return s.p; });
    var D0 = slots.D.map(function (s) { return s.p; });

    buildTables();
    var started = Date.now();

    var p1 = phase1(U0, D0);
    var depth = p1.depth;

    // Candidatos ordenados por cota inferior total, sin duplicados.
    var seen = new Set(), cands = [];
    p1.candidates.forEach(function (cand) {
      var co = cubeCoords(cand.U, cand.D);
      var key = co.c + '_' + co.e;
      if (seen.has(key)) return;
      seen.add(key);
      cands.push({ cand: cand, co: co, lb: depth + heuristic(co) });
    });
    cands.sort(function (x, y) { return x.lb - y.lb; });
    var bestLb = cands[0].lb;

    var best = null; // {total, cand, co, moveIdx[]}
    var tried = 0;
    for (var ci = 0; ci < cands.length && tried < 6; ci++) {
      var entry = cands[ci];
      if (best && entry.lb >= best.total) break;
      if (best && Date.now() - started > 3500) break;
      tried++;
      var maxBound = best ? Math.min(16, best.total - 1 - depth) : 16;
      var res = idaPhase2(entry.co, maxBound, 700000);
      if (res.path) {
        var total = depth + res.path.length;
        if (!best || total < best.total) {
          best = { total: total, cand: entry.cand, co: entry.co, moveIdx: res.path };
        }
        if (best.total <= bestLb) break;
      }
    }
    if (!best) {
      // Reintento sin límite de nodos con el mejor candidato: garantiza
      // solución en estados válidos aunque la búsqueda sea dura.
      var entry0 = cands[0];
      var res0 = idaPhase2(entry0.co, 16, Infinity);
      if (!res0.path) {
        throw new Error('Estado Square-1 imposible: no se encontró solución en forma cúbica.');
      }
      best = { total: depth + res0.path.length, cand: entry0.cand, co: entry0.co, moveIdx: res0.path };
    }

    /* Preferir, si cuesta como mucho un corte más, una solución que
       también deje la capa media en su sitio: eso exige que la
       paridad del total de cortes coincida con middleFlipped inicial.
       Búsqueda acotada; si no aparece, se queda la solución anterior
       (resuelta según isSolved del motor, que ignora la capa media). */
    var desiredParity = state.middleFlipped ? 1 : 0;
    if ((best.total & 1) !== desiredParity) {
      var phase2Parity = desiredParity ^ (depth & 1);
      var triedMiddle = 0;
      for (var mi2 = 0; mi2 < cands.length && triedMiddle < 4; mi2++) {
        var entry2 = cands[mi2];
        if (entry2.lb > best.total + 1) break;
        if (Date.now() - started > 4000) break;
        triedMiddle++;
        var res2 = idaPhase2(entry2.co, best.total + 1 - depth, 500000, phase2Parity);
        if (res2.path && depth + res2.path.length <= best.total + 1) {
          best = {
            total: depth + res2.path.length,
            cand: entry2.cand, co: entry2.co, moveIdx: res2.path
          };
          break;
        }
      }
    }

    /* Construir tokens: fase 1 + fase 2 + giro final exacto. */
    var moves = [];
    function pushRot(a, b) {
      a = norm12(a); b = norm12(b);
      moves.push({ a: a, b: b, name: '(' + a + ',' + b + ')' });
    }
    function pushSlash() { moves.push({ slash: true, name: '/' }); }

    best.cand.path.forEach(function (ab) { pushRot(ab[0], ab[1]); pushSlash(); });

    var prevCu = best.co.canonA, prevCd = best.co.canonB;
    best.moveIdx.forEach(function (mi) {
      var mv = T.moves[mi];
      pushRot(prevCu + mv.a, prevCd + mv.b);
      pushSlash();
      prevCu = mv.cu; prevCd = mv.cd;
    });

    // Simular y añadir el giro final que lo deja exacto.
    var U = U0, D = D0;
    moves.forEach(function (tok) {
      if (tok.slash) {
        var s = sliceSlots(U, D); U = s[0]; D = s[1];
      } else {
        var r = rotateSlots(U, D, tok.a, tok.b); U = r[0]; D = r[1];
      }
    });
    var finalRot = null, fa, fb;
    for (fa = 0; fa < 12 && !finalRot; fa++) for (fb = 0; fb < 12; fb++) {
      var rr = rotateSlots(U, D, fa, fb);
      var exact = rr[0].every(function (p, i) { return p === SOLVED_U[i]; }) &&
                  rr[1].every(function (p, i) { return p === SOLVED_D[i]; });
      if (exact) { finalRot = [norm12(fa), norm12(fb)]; break; }
    }
    if (!finalRot) {
      throw new Error('Error interno del solucionador: la solución no deja el cubo resuelto.');
    }
    if (finalRot[0] !== 0 || finalRot[1] !== 0) pushRot(finalRot[0], finalRot[1]);

    return {
      moves: moves,
      notation: moves.map(function (t) { return t.name; }).join(' '),
      slices: moves.filter(function (t) { return t.slash; }).length
    };
  }

  var Sq1Solver = { solve: solve, validate: validate };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = Sq1Solver;
  }
  global.Sq1Solver = Sq1Solver;
})(typeof window !== 'undefined' ? window : globalThis);
