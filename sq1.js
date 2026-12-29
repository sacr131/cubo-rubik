/* Motor Square-1.
   Cada capa es un anillo de 12 unidades de 30°: una esquina ocupa 2 y
   una arista 1. Las unidades se numeran en sentido antihorario visto
   desde arriba empezando en la arista delantera (0 = F, 3 = R, 6 = B,
   9 = L). La mitad derecha que gira con el corte (/) son las unidades
   0-5. (a,b) gira la capa de arriba a unidades en sentido horario
   visto desde arriba y la de abajo b unidades en sentido horario
   visto desde abajo. Esquema de colores de la app: U amarillo,
   D blanco, F verde, B azul, R naranja, L rojo. */
(function (global) {
  'use strict';

  function solvedPieces(face, prefix) {
    var defs = [
      ['e', ['F']], ['c', ['F', 'R']], ['e', ['R']], ['c', ['R', 'B']],
      ['e', ['B']], ['c', ['B', 'L']], ['e', ['L']], ['c', ['L', 'F']]
    ];
    return defs.map(function (d, i) {
      return { id: prefix + i, type: d[0], width: d[0] === 'c' ? 2 : 1, face: face, sides: d[1].slice() };
    });
  }
  function slotsFromPieces(pieces) {
    var slots = [];
    pieces.forEach(function (p) {
      for (var i = 0; i < p.width; i++) slots.push({ id: p.id, seg: i });
    });
    return slots;
  }

  function Sq1() { this.reset(); }
  Sq1.prototype.reset = function () {
    this.pieces = {};
    var self = this;
    var up = solvedPieces('U', 'U'), down = solvedPieces('D', 'D');
    up.concat(down).forEach(function (p) { self.pieces[p.id] = p; });
    this.U = slotsFromPieces(up);
    this.D = slotsFromPieces(down);
    this.middleFlipped = false;
    return this;
  };
  Sq1.prototype.clone = function () {
    var c = new Sq1();
    c.pieces = {};
    for (var id in this.pieces) {
      var p = this.pieces[id];
      c.pieces[id] = { id: p.id, type: p.type, width: p.width, face: p.face, sides: p.sides.slice() };
    }
    c.U = this.U.map(function (s) { return { id: s.id, seg: s.seg }; });
    c.D = this.D.map(function (s) { return { id: s.id, seg: s.seg }; });
    c.middleFlipped = this.middleFlipped;
    return c;
  };
  /* a: horario visto desde arriba (las unidades bajan de índice);
     b: horario visto desde abajo = antihorario desde arriba. */
  Sq1.prototype.rotate = function (a, b) {
    var rot = function (slots, shift) {
      return slots.map(function (_, i) { return slots[((i + shift) % 12 + 12) % 12]; });
    };
    this.U = rot(this.U, a);
    this.D = rot(this.D, -b);
    return this;
  };
  Sq1.prototype.canSlice = function () {
    var self = this;
    return ['U', 'D'].every(function (layer) {
      var s = self[layer];
      return s[11].id !== s[0].id && s[5].id !== s[6].id;
    });
  };
  Sq1.prototype.slice = function () {
    if (!this.canSlice()) throw new Error('Corte imposible: una esquina cruza la línea de corte');
    var moved = {};
    var self = this;
    var transfer = function (from, to) {
      for (var i = 0; i <= 5; i++) {
        var slot = from[i], piece = self.pieces[slot.id];
        to[5 - i] = { id: slot.id, seg: piece.width - 1 - slot.seg };
        if (!moved[slot.id]) {
          moved[slot.id] = true;
          /* Las pegatinas laterales conservan su color al voltear la
             pieza; solo se invierte su orden en los slots. */
          piece.sides = piece.sides.slice().reverse();
        }
      }
    };
    var newU = this.U.slice(), newD = this.D.slice();
    transfer(this.D, newU);
    transfer(this.U, newD);
    this.U = newU; this.D = newD;
    this.middleFlipped = !this.middleFlipped;
    return this;
  };
  function parseSq1Alg(alg) {
    if (!alg) return [];
    var tokens = [], re = /\((-?\d+)\s*,\s*(-?\d+)\)|\//g, m;
    var rest = alg.replace(re, function (tok, a, b) {
      if (tok === '/') tokens.push({ slash: true, name: '/' });
      else tokens.push({ a: parseInt(a, 10), b: parseInt(b, 10), name: '(' + a + ',' + b + ')' });
      return ' ';
    });
    if (rest.trim()) throw new Error('Notación Square-1 no válida: ' + alg);
    return tokens;
  }
  function invertSq1Alg(alg) {
    return parseSq1Alg(alg).reverse().map(function (t) {
      return t.slash ? '/' : '(' + (-t.a) + ',' + (-t.b) + ')';
    }).join(' ');
  }
  Sq1.prototype.applyToken = function (t) {
    if (t.slash) this.slice(); else this.rotate(t.a, t.b);
    return this;
  };
  Sq1.prototype.applyAlg = function (alg) {
    var self = this;
    parseSq1Alg(alg).forEach(function (t) { self.applyToken(t); });
    return this;
  };
  /* Piezas de una capa en orden, con su unidad inicial (puede envolver). */
  Sq1.prototype.layerPieces = function (layer) {
    var slots = this[layer], seen = {}, out = [];
    for (var i = 0; i < 12; i++) {
      var id = slots[i].id;
      if (seen[id]) continue;
      seen[id] = true;
      var piece = this.pieces[id];
      var start = i - slots[i].seg;
      out.push({ piece: piece, start: ((start % 12) + 12) % 12, width: piece.width });
    }
    return out.sort(function (x, y) { return x.start - y.start; });
  };
  Sq1.prototype.isCubeShape = function () {
    var self = this;
    return ['U', 'D'].every(function (layer) {
      var ps = self.layerPieces(layer);
      return ps.length === 8 &&
        ps.filter(function (x) { return x.piece.type === 'c'; }).length === 4;
    });
  };
  /* Resuelto salvo giros de capa y capa media. */
  Sq1.prototype.isSolved = function () {
    var solved = new Sq1();
    for (var a = 0; a < 12; a += 3) for (var b = 0; b < 12; b += 3) {
      var t = solved.clone().rotate(a, b), ok = true;
      var self = this;
      ['U', 'D'].forEach(function (layer) {
        for (var i = 0; i < 12; i++) {
          var p1 = self.pieces[self[layer][i].id], p2 = t.pieces[t[layer][i].id];
          if (p1.face !== p2.face || p1.sides[self[layer][i].seg] !== p2.sides[t[layer][i].seg]) ok = false;
        }
      });
      if (ok) return true;
    }
    return false;
  };
  Sq1.prototype.exactSolved = function () {
    var solved = new Sq1(), self = this, ok = true;
    ['U', 'D'].forEach(function (layer) {
      for (var i = 0; i < 12; i++)
        if (self[layer][i].id !== solved[layer][i].id || self[layer][i].seg !== solved[layer][i].seg) ok = false;
    });
    return ok;
  };

  global.Sq1Engine = { Sq1: Sq1, parseSq1Alg: parseSq1Alg, invertSq1Alg: invertSq1Alg };
})(typeof window !== 'undefined' ? window : globalThis);
