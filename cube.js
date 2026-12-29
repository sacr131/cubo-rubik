/* Motor de cubo 3x3: modelo de cubitos con posición y orientación.
   Ejes: x = derecha, y = arriba, z = frente. Esquema occidental (BOY): U amarillo, D blanco,
   F verde, B azul, R naranja, L rojo. Con blanco arriba y verde delante,
   el rojo queda a la derecha; al poner amarillo arriba con verde delante,
   el naranja queda a la derecha y el rojo a la izquierda. Funciona en navegador y en Node. */
(function (global) {
  'use strict';
  var COLORS = { U: '#ffd500', D: '#ffffff', F: '#009b48', B: '#0051ba', R: '#ff5800', L: '#c41e3a' };
  var FACE_OF_DIR = { '0,1,0': 'U', '0,-1,0': 'D', '0,0,1': 'F', '0,0,-1': 'B', '1,0,0': 'R', '-1,0,0': 'L' };

  function ident() { return [[1,0,0],[0,1,0],[0,0,1]]; }
  function matMul(a, b) {
    var r = [[0,0,0],[0,0,0],[0,0,0]];
    for (var i = 0; i < 3; i++) for (var j = 0; j < 3; j++)
      r[i][j] = a[i][0]*b[0][j] + a[i][1]*b[1][j] + a[i][2]*b[2][j];
    return r;
  }
  function matVec(m, v) {
    return [m[0][0]*v[0]+m[0][1]*v[1]+m[0][2]*v[2],
            m[1][0]*v[0]+m[1][1]*v[1]+m[1][2]*v[2],
            m[2][0]*v[0]+m[2][1]*v[1]+m[2][2]*v[2]];
  }
  function transpose(m) { return [[m[0][0],m[1][0],m[2][0]],[m[0][1],m[1][1],m[2][1]],[m[0][2],m[1][2],m[2][2]]]; }
  /* Rotación de cuartos de vuelta (q = +1 => +90º según regla mano derecha) */
  function rotMat(axis, q) {
    var c = [1,0,-1,0][((q % 4) + 4) % 4], s = [0,1,0,-1][((q % 4) + 4) % 4];
    if (axis === 0) return [[1,0,0],[0,c,-s],[0,s,c]];
    if (axis === 1) return [[c,0,s],[0,1,0],[-s,0,c]];
    return [[c,-s,0],[s,c,0],[0,0,1]];
  }
  function rotMatAngle(axis, rad) {
    var c = Math.cos(rad), s = Math.sin(rad);
    if (axis === 0) return [[1,0,0],[0,c,-s],[0,s,c]];
    if (axis === 1) return [[c,0,s],[0,1,0],[-s,0,c]];
    return [[c,-s,0],[s,c,0],[0,0,1]];
  }

  /* Definición de movimientos: eje, capas afectadas (valores de la coordenada),
     cuartos de vuelta para el giro "en sentido horario" de esa cara. */
  var MOVES = {
    R: { axis: 0, layers: [1], q: -1 }, L: { axis: 0, layers: [-1], q: 1 },
    U: { axis: 1, layers: [1], q: -1 }, D: { axis: 1, layers: [-1], q: 1 },
    F: { axis: 2, layers: [1], q: -1 }, B: { axis: 2, layers: [-1], q: 1 },
    M: { axis: 0, layers: [0], q: 1 },  E: { axis: 1, layers: [0], q: 1 },
    S: { axis: 2, layers: [0], q: -1 },
    r: { axis: 0, layers: [0,1], q: -1 }, l: { axis: 0, layers: [-1,0], q: 1 },
    u: { axis: 1, layers: [0,1], q: -1 }, d: { axis: 1, layers: [-1,0], q: 1 },
    f: { axis: 2, layers: [0,1], q: -1 }, b: { axis: 2, layers: [-1,0], q: 1 },
    x: { axis: 0, layers: [-1,0,1], q: -1 }, y: { axis: 1, layers: [-1,0,1], q: -1 },
    z: { axis: 2, layers: [-1,0,1], q: -1 }
  };

  function parseAlg(alg) {
    if (!alg) return [];
    return alg.replace(/[()]/g, ' ').trim().split(/\s+/).filter(Boolean).map(function (tok) {
      var m = tok.match(/^([A-Za-z])(2|'|2')?$/);
      if (!m || !MOVES[m[1]]) throw new Error('Movimiento no válido: ' + tok);
      var mult = m[2] === '2' || m[2] === "2'" ? 2 : (m[2] === "'" ? -1 : 1);
      return { name: tok, base: m[1], mult: mult };
    });
  }
  function invertAlg(alg) {
    return parseAlg(alg).reverse().map(function (mv) {
      if (mv.mult === 2) return mv.base + '2';
      return mv.mult === 1 ? mv.base + "'" : mv.base;
    }).join(' ');
  }

  function Cube() { this.reset(); }
  Cube.prototype.reset = function () {
    this.cubies = [];
    for (var x = -1; x <= 1; x++) for (var y = -1; y <= 1; y++) for (var z = -1; z <= 1; z++)
      this.cubies.push({ home: [x,y,z], pos: [x,y,z], ori: ident() });
    return this;
  };
  Cube.prototype.clone = function () {
    var c = new Cube();
    c.cubies = this.cubies.map(function (cu) {
      return { home: cu.home.slice(), pos: cu.pos.slice(), ori: cu.ori.map(function (r) { return r.slice(); }) };
    });
    return c;
  };
  Cube.prototype.applyMove = function (mv) {
    var def = MOVES[mv.base], q = def.q * mv.mult, rot = rotMat(def.axis, q);
    this.cubies.forEach(function (cu) {
      if (def.layers.indexOf(cu.pos[def.axis]) >= 0) {
        cu.pos = matVec(rot, cu.pos).map(Math.round);
        cu.ori = matMul(rot, cu.ori);
      }
    });
    return this;
  };
  Cube.prototype.applyAlg = function (alg) {
    var self = this;
    parseAlg(alg).forEach(function (mv) { self.applyMove(mv); });
    return this;
  };
  Cube.prototype.cubieAt = function (pos) {
    for (var i = 0; i < this.cubies.length; i++) {
      var p = this.cubies[i].pos;
      if (p[0] === pos[0] && p[1] === pos[1] && p[2] === pos[2]) return this.cubies[i];
    }
    return null;
  };
  /* Color de la pegatina que mira en dirección dir en la posición pos (o null) */
  Cube.prototype.sticker = function (pos, dir) {
    var cu = this.cubieAt(pos);
    if (!cu) return null;
    var local = matVec(transpose(cu.ori), dir).map(Math.round);
    var axis = local[0] !== 0 ? 0 : (local[1] !== 0 ? 1 : 2);
    if (cu.home[axis] !== local[axis]) return null;
    return FACE_OF_DIR[local.join(',')];
  };
  /* Pegatinas de una cara como matriz 3x3 de letras, vista de frente a esa cara.
     Para U: fila 0 = atrás (B), columna 0 = izquierda (L). */
  Cube.prototype.face = function (face) {
    var dirs = { U:[0,1,0], D:[0,-1,0], F:[0,0,1], B:[0,0,-1], R:[1,0,0], L:[-1,0,0] };
    var dir = dirs[face], out = [];
    for (var r = 0; r < 3; r++) {
      var row = [];
      for (var c = 0; c < 3; c++) {
        var a = c - 1, b = 1 - r, pos;
        if (face === 'U') pos = [a, 1, -b];
        else if (face === 'D') pos = [a, -1, b];
        else if (face === 'F') pos = [a, b, 1];
        else if (face === 'B') pos = [-a, b, -1];
        else if (face === 'R') pos = [1, b, -a];
        else pos = [-1, b, a];
        row.push(this.sticker(pos, dir));
      }
      out.push(row);
    }
    return out;
  };
  Cube.prototype.isSolved = function () {
    var faces = ['U','D','F','B','R','L'];
    for (var i = 0; i < faces.length; i++) {
      var g = this.face(faces[i]);
      for (var r = 0; r < 3; r++) for (var c = 0; c < 3; c++)
        if (g[r][c] !== faces[i]) return false;
    }
    return true;
  };
  /* ¿Están resueltas las dos primeras capas (cruz + 4 pares), con blanco abajo? */
  Cube.prototype.f2lSolved = function () {
    var self = this, ok = true;
    ['F','R','B','L'].forEach(function (f) {
      var g = self.face(f);
      for (var r = 1; r < 3; r++) for (var c = 0; c < 3; c++) if (g[r][c] !== f) ok = false;
    });
    var d = this.face('D');
    for (var r = 0; r < 3; r++) for (var c = 0; c < 3; c++) if (d[r][c] !== 'D') ok = false;
    return ok;
  };
  Cube.prototype.uOriented = function () {
    var g = this.face('U');
    for (var r = 0; r < 3; r++) for (var c = 0; c < 3; c++) if (g[r][c] !== 'U') return false;
    return true;
  };
  Cube.prototype.uEdgesOriented = function () {
    var g = this.face('U');
    return g[0][1] === 'U' && g[1][0] === 'U' && g[1][2] === 'U' && g[2][1] === 'U';
  };
  /* Firma del patrón de orientación de la última capa (invariante a giros U) */
  Cube.prototype.ollSignature = function () {
    var self = this, sigs = [];
    for (var k = 0; k < 4; k++) {
      var parts = [], dirs = [[0,1,0],[0,0,1],[0,0,-1],[1,0,0],[-1,0,0]];
      for (var x = -1; x <= 1; x++) for (var z = -1; z <= 1; z++) {
        if (x === 0 && z === 0) continue;
        var code = '?';
        for (var d = 0; d < dirs.length; d++)
          if (self.sticker([x,1,z], dirs[d]) === 'U') code = String(d);
        parts.push(code);
      }
      sigs.push(parts.join(''));
      this.applyAlg('U');
    }
    return sigs.sort()[0];
  };
  /* Firma de permutación de la última capa (invariante a giros U) */
  Cube.prototype.pllSignature = function () {
    var self = this, sigs = [];
    for (var k = 0; k < 4; k++) {
      var parts = [];
      ['F','R','B','L'].forEach(function (f) { parts.push(self.face(f)[0].join('')); });
      sigs.push(parts.join('|'));
      this.applyAlg('U');
    }
    return sigs.sort()[0];
  };

  global.CubeEngine = {
    Cube: Cube, COLORS: COLORS, MOVES: MOVES,
    parseAlg: parseAlg, invertAlg: invertAlg,
    matMul: matMul, matVec: matVec, rotMatAngle: rotMatAngle, ident: ident
  };
})(typeof window !== 'undefined' ? window : globalThis);
