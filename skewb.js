/* Motor Skewb. Notación oficial WCA de esquina fija: con amarillo
   arriba y verde delante, la esquina de arriba-delante-derecha
   (amarillo-verde-naranja) no se mueve nunca. Cada letra gira la
   mitad del cubo alrededor de una esquina, un tercio de vuelta
   (120°) en sentido horario mirando esa esquina de frente:
     R = esquina de abajo-derecha-detrás
     L = esquina de abajo-izquierda-delante
     U = esquina de arriba-izquierda-detrás
     B = esquina de abajo-izquierda-detrás (la oculta)
   Con apóstrofo (R') gira al revés. No hay medias vueltas: R2 = R'.
   También se aceptan giros enteros x, y, z como en el 3x3.
   Ejes: x derecha, y arriba, z frente. Esquema de la app:
   U amarillo, D blanco, F verde, B azul, R naranja, L rojo.
   Piezas: 8 esquinas y 6 centros. Cada pieza guarda su posición
   y la dirección a la que mira cada pegatina. */
(function (global) {
  'use strict';
  var FACE_OF_DIR = { '0,1,0': 'U', '0,-1,0': 'D', '0,0,1': 'F', '0,0,-1': 'B', '1,0,0': 'R', '-1,0,0': 'L' };
  var DIR_OF_FACE = { U: [0,1,0], D: [0,-1,0], F: [0,0,1], B: [0,0,-1], R: [1,0,0], L: [-1,0,0] };
  /* Esquina alrededor de la que gira cada letra. */
  var MOVE_CORNERS = { R: [1,-1,-1], L: [-1,-1,1], U: [-1,1,-1], B: [-1,-1,-1] };

  function rotVec(v, axis, deg) {
    var len = Math.hypot(axis[0], axis[1], axis[2]);
    var a = [axis[0] / len, axis[1] / len, axis[2] / len];
    var t = deg * Math.PI / 180, c = Math.cos(t), s = Math.sin(t);
    var cross = [a[1]*v[2] - a[2]*v[1], a[2]*v[0] - a[0]*v[2], a[0]*v[1] - a[1]*v[0]];
    var dot = a[0]*v[0] + a[1]*v[1] + a[2]*v[2];
    return v.map(function (x, i) { return Math.round(x * c + cross[i] * s + a[i] * dot * (1 - c)); });
  }
  function rotVecFloat(v, axis, deg) {
    var len = Math.hypot(axis[0], axis[1], axis[2]);
    var a = [axis[0] / len, axis[1] / len, axis[2] / len];
    var t = deg * Math.PI / 180, c = Math.cos(t), s = Math.sin(t);
    var cross = [a[1]*v[2] - a[2]*v[1], a[2]*v[0] - a[0]*v[2], a[0]*v[1] - a[1]*v[0]];
    var dot = a[0]*v[0] + a[1]*v[1] + a[2]*v[2];
    return v.map(function (x, i) { return x * c + cross[i] * s + a[i] * dot * (1 - c); });
  }

  function Skewb() { this.reset(); }
  Skewb.prototype.reset = function () {
    this.pieces = [];
    for (var x = -1; x <= 1; x += 2) for (var y = -1; y <= 1; y += 2) for (var z = -1; z <= 1; z += 2) {
      var st = {};
      [[x,0,0],[0,y,0],[0,0,z]].forEach(function (d) { st[d.join(',')] = FACE_OF_DIR[d.join(',')]; });
      this.pieces.push({ type: 'corner', home: [x,y,z], pos: [x,y,z], st: st });
    }
    var self = this;
    Object.keys(FACE_OF_DIR).forEach(function (d) {
      var p = d.split(',').map(Number), st = {};
      st[d] = FACE_OF_DIR[d];
      self.pieces.push({ type: 'center', home: p, pos: p.slice(), st: st });
    });
    return this;
  };
  Skewb.prototype.clone = function () {
    var c = new Skewb();
    c.pieces = this.pieces.map(function (p) {
      var st = {}; for (var d in p.st) st[d] = p.st[d];
      return { type: p.type, home: p.home.slice(), pos: p.pos.slice(), st: st };
    });
    return c;
  };
  /* Gira las piezas de la mitad de la esquina `corner` (las que
     cumplen pos·corner > 0) 120° alrededor de la diagonal.
     dir = +1 horario mirando la esquina desde fuera. */
  Skewb.prototype.moveCorner = function (corner, dir) {
    this.pieces.forEach(function (p) {
      if (p.pos[0]*corner[0] + p.pos[1]*corner[1] + p.pos[2]*corner[2] > 0) {
        p.pos = rotVec(p.pos, corner, -120 * dir);
        var st = {};
        for (var d in p.st)
          st[rotVec(d.split(',').map(Number), corner, -120 * dir).join(',')] = p.st[d];
        p.st = st;
      }
    });
    return this;
  };
  Skewb.prototype.whole = function (axis, deg) {
    this.pieces.forEach(function (p) {
      p.pos = rotVec(p.pos, axis, deg);
      var st = {};
      for (var d in p.st)
        st[rotVec(d.split(',').map(Number), axis, deg).join(',')] = p.st[d];
      p.st = st;
    });
    return this;
  };
  Skewb.prototype.applyToken = function (tok) {
    if (MOVE_CORNERS[tok.base]) {
      this.moveCorner(MOVE_CORNERS[tok.base], tok.dir);
    } else {
      var axes = { x: [1,0,0], y: [0,1,0], z: [0,0,1] };
      /* x/y/z como en el 3x3: horario mirando desde el extremo
         positivo del eje (y: la cara derecha pasa a delante). */
      this.whole(axes[tok.base], -90 * tok.dir);
    }
    return this;
  };
  Skewb.prototype.applyAlg = function (alg) {
    var self = this;
    parseSkewbAlg(alg).forEach(function (tok) { self.applyToken(tok); });
    return this;
  };
  Skewb.prototype.pieceAt = function (pos) {
    return this.pieces.find(function (p) { return p.pos.join(',') === pos.join(','); }) || null;
  };
  Skewb.prototype.sticker = function (pos, dir) {
    var p = this.pieceAt(pos);
    return p ? (p.st[dir.join(',')] || null) : null;
  };
  Skewb.prototype.isSolved = function () {
    return this.pieces.every(function (p) {
      return p.pos.join(',') === p.home.join(',') &&
        Object.keys(p.st).every(function (d) { return FACE_OF_DIR[d] === p.st[d]; });
    });
  };
  /* Capa de arriba hecha: centro amarillo arriba y las 4 esquinas
     amarillas con sus colores laterales en su sitio. */
  Skewb.prototype.topLayerSolved = function () {
    var self = this;
    if (this.sticker([0,1,0], [0,1,0]) !== 'U') return false;
    return this.pieces.filter(function (p) { return p.type === 'corner' && p.pos[1] === 1; })
      .every(function (p) {
        return Object.keys(p.st).every(function (d) { return FACE_OF_DIR[d] === p.st[d]; });
      }) && !!self;
  };
  Skewb.prototype.cornersSolved = function () {
    return this.pieces.filter(function (p) { return p.type === 'corner'; })
      .every(function (p) {
        return p.pos.join(',') === p.home.join(',') &&
          Object.keys(p.st).every(function (d) { return FACE_OF_DIR[d] === p.st[d]; });
      });
  };
  /* Centros en orden U D F B R L, como letras de color. */
  Skewb.prototype.centers = function () {
    var self = this;
    return ['U','D','F','B','R','L'].map(function (f) {
      return self.sticker(DIR_OF_FACE[f], DIR_OF_FACE[f]);
    }).join('');
  };
  Skewb.prototype.key = function () {
    return this.pieces.map(function (p) {
      return p.pos.join('/') + Object.keys(p.st).sort()
        .map(function (d) { return d + ':' + p.st[d]; }).join(',');
    }).join('|');
  };

  function parseSkewbAlg(alg) {
    if (!alg) return [];
    return alg.replace(/[()]/g, ' ').trim().split(/\s+/).filter(Boolean).map(function (tok) {
      var m = tok.match(/^([RLUBxyz])(2|'|2')?$/);
      if (!m) throw new Error('Movimiento Skewb no válido: ' + tok);
      var dir;
      if (MOVE_CORNERS[m[1]]) dir = m[2] ? -1 : 1; /* R2 = R' */
      else dir = m[2] === '2' || m[2] === "2'" ? 2 : (m[2] === "'" ? -1 : 1);
      return { name: tok, base: m[1], dir: dir };
    });
  }
  function invertSkewbAlg(alg) {
    return parseSkewbAlg(alg).reverse().map(function (tok) {
      if (tok.dir === 2) return tok.base + '2';
      return tok.dir === 1 ? tok.base + "'" : tok.base;
    }).join(' ');
  }

  global.SkewbEngine = {
    Skewb: Skewb,
    parseSkewbAlg: parseSkewbAlg,
    invertSkewbAlg: invertSkewbAlg,
    MOVE_CORNERS: MOVE_CORNERS,
    DIR_OF_FACE: DIR_OF_FACE,
    FACE_OF_DIR: FACE_OF_DIR,
    rotVecFloat: rotVecFloat
  };
})(typeof window !== 'undefined' ? window : globalThis);
