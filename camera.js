'use strict';
/*
 * camera.js — Detección de colores de una cara del cubo por cámara.
 *
 * Sin dependencias. Funciona en navegador (window.CubeCamera) y en
 * Node (module.exports), para poder probarlo con imágenes sintéticas.
 *
 * Idea:
 *  - sampleGrid: de cada celda solo se muestrea el 40 % central, así los
 *    bordes negros entre pegatinas (y un ligero desalineo del encuadre)
 *    quedan fuera. Además se descartan los píxeles muy oscuros y los
 *    atípicos respecto a la mediana (brillos especulares, restos de
 *    borde), y se devuelve la media del resto.
 *  - classify: vecino más cercano en Lab (CIE L*a*b*, D65) con el peso
 *    de L reducido, para que un cambio de brillo no pese tanto como el
 *    tono, más un término de diferencia de matiz (hue HSV) ponderado
 *    por la saturación. El matiz separa bien rojo/naranja; al ponderarlo
 *    por saturación no estorba en blanco/amarillo (el blanco, poco
 *    saturado, se decide por a/b de Lab: el amarillo tiene b muy alto).
 *  - Si se pasan `centers` (colores medidos de las pegatinas centrales
 *    reales del cubo del usuario, con la misma luz), la clasificación
 *    se adapta a su cubo y a su iluminación. Sin calibración se usan
 *    los hex de la app.
 *  - detectFace: localiza la cara en la imagen aunque se enseñe de
 *    lejos (pequeña) o descentrada; la guía en pantalla es solo una
 *    referencia visual, ya no hay que encajar el cubo en ella. Busca
 *    la rejilla (3x3, 2x2 o Skewb) que maximiza consistencia de
 *    color por celda + huecos oscuros entre pegatinas + marco, y
 *    muestrea sobre el rectángulo real detectado.
 */
(function (global) {
  var LETTERS = ['U', 'D', 'F', 'B', 'R', 'L'];

  // Colores de la app (referencia sin calibración).
  var DEFAULT_HEX = {
    U: '#ffd500', // amarillo
    D: '#ffffff', // blanco
    F: '#009b48', // verde
    B: '#0051ba', // azul
    R: '#ff5800', // naranja
    L: '#c41e3a'  // rojo
  };

  function hexToRgb(hex) {
    var m = /^#?([0-9a-f]{6})$/i.exec(String(hex).trim());
    if (!m) throw new TypeError('Color hex no válido: ' + hex);
    var v = parseInt(m[1], 16);
    return { r: (v >> 16) & 255, g: (v >> 8) & 255, b: v & 255 };
  }

  var DEFAULT_CENTERS = {};
  LETTERS.forEach(function (letter) {
    DEFAULT_CENTERS[letter] = hexToRgb(DEFAULT_HEX[letter]);
  });

  function parseColor(color) {
    if (typeof color === 'string') return hexToRgb(color);
    if (color && isFinite(color.r) && isFinite(color.g) && isFinite(color.b)) {
      return { r: +color.r, g: +color.g, b: +color.b };
    }
    throw new TypeError('Color no válido: se esperaba {r,g,b} o "#rrggbb"');
  }

  /* ---------------- muestreo ---------------- */

  function median(values) {
    var sorted = values.slice().sort(function (a, b) { return a - b; });
    var mid = sorted.length >> 1;
    return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  }

  // Color medio robusto de la zona rectangular centrada en (cx, cy).
  function sampleRegion(imageData, cx, cy, halfW, halfH) {
    var data = imageData.data;
    var width = imageData.width;
    var height = imageData.height;

    var x0 = Math.max(0, Math.floor(cx - halfW));
    var x1 = Math.min(width - 1, Math.ceil(cx + halfW) - 1);
    var y0 = Math.max(0, Math.floor(cy - halfH));
    var y1 = Math.min(height - 1, Math.ceil(cy + halfH) - 1);

    // Rectángulo totalmente fuera de la imagen: píxel más cercano al centro.
    if (x1 < x0 || y1 < y0) {
      var px = Math.min(width - 1, Math.max(0, Math.round(cx)));
      var py = Math.min(height - 1, Math.max(0, Math.round(cy)));
      var i = (py * width + px) * 4;
      return { r: data[i], g: data[i + 1], b: data[i + 2] };
    }

    // Limitar el número de píxeles leídos (~48x48 por celda basta).
    var stride = Math.max(1, Math.floor(Math.min(x1 - x0 + 1, y1 - y0 + 1) / 48));

    var pixels = [];
    for (var y = y0; y <= y1; y += stride) {
      for (var x = x0; x <= x1; x += stride) {
        var idx = (y * width + x) * 4;
        pixels.push([data[idx], data[idx + 1], data[idx + 2]]);
      }
    }

    // Descartar píxeles muy oscuros: son el borde negro entre pegatinas
    // (o el fondo), no la pegatina. Ni el azul en sombra baja de ahí.
    var lit = pixels.filter(function (p) {
      return Math.max(p[0], p[1], p[2]) >= 38;
    });
    if (lit.length >= Math.max(4, pixels.length * 0.1)) pixels = lit;

    // Mediana por canal como referencia y descarte de atípicos
    // (brillos, restos de borde gris, otra pegatina si hay desalineo).
    var med = [
      median(pixels.map(function (p) { return p[0]; })),
      median(pixels.map(function (p) { return p[1]; })),
      median(pixels.map(function (p) { return p[2]; }))
    ];
    var MAX_DIST2 = 85 * 85;
    var kept = pixels.filter(function (p) {
      var dr = p[0] - med[0], dg = p[1] - med[1], db = p[2] - med[2];
      return dr * dr + dg * dg + db * db <= MAX_DIST2;
    });
    if (kept.length >= Math.max(4, pixels.length * 0.25)) pixels = kept;

    var sr = 0, sg = 0, sb = 0;
    pixels.forEach(function (p) { sr += p[0]; sg += p[1]; sb += p[2]; });
    return { r: sr / pixels.length, g: sg / pixels.length, b: sb / pixels.length };
  }

  function checkImageData(imageData) {
    if (!imageData || !imageData.data ||
        !isFinite(imageData.width) || !isFinite(imageData.height) ||
        imageData.width <= 0 || imageData.height <= 0) {
      throw new TypeError('imageData debe ser {data, width, height}');
    }
  }

  function checkRect(rect) {
    if (!rect || !isFinite(rect.x) || !isFinite(rect.y) ||
        !isFinite(rect.size) || rect.size <= 0) {
      throw new TypeError('rect debe ser {x, y, size} con size > 0');
    }
  }

  /*
   * sampleGrid(imageData, rect, n) -> [{r,g,b} x n*n]
   * rect = cuadrado {x, y, size} en píxeles donde está encuadrada la
   * cara; n = 3 o 2. Orden: filas de arriba abajo, izquierda a derecha.
   * De cada celda se muestrea solo el 40 % central.
   */
  function sampleGrid(imageData, rect, n) {
    checkImageData(imageData);
    checkRect(rect);
    if (!Number.isInteger(n) || n <= 0) {
      throw new TypeError('n debe ser un entero positivo (3 o 2)');
    }
    var cell = rect.size / n;
    var half = cell * 0.2; // 40 % central de la celda
    var samples = [];
    for (var row = 0; row < n; row++) {
      for (var col = 0; col < n; col++) {
        samples.push(sampleRegion(
          imageData,
          rect.x + cell * (col + 0.5),
          rect.y + cell * (row + 0.5),
          half, half
        ));
      }
    }
    return samples;
  }

  /*
   * sampleSkewb(imageData, rect) -> [{r,g,b} x5]
   * Cara Skewb: [centro (rombo), esquina arriba-izquierda,
   * arriba-derecha, abajo-derecha, abajo-izquierda], el mismo
   * orden que la plantilla manual del solucionador. Cada triángulo
   * de esquina se muestrea cerca de su centroide (a 1/6 del lado
   * desde la esquina) con una zona pequeña para no salir del
   * triángulo; el rombo, en el centro.
   */
  function sampleSkewb(imageData, rect) {
    checkImageData(imageData);
    checkRect(rect);
    var pts = [[0.5, 0.5], [1/6, 1/6], [5/6, 1/6], [5/6, 5/6], [1/6, 5/6]];
    return pts.map(function (pt, i) {
      var half = rect.size * (i === 0 ? 0.055 : 0.045);
      return sampleRegion(imageData,
        rect.x + rect.size * pt[0], rect.y + rect.size * pt[1], half, half);
    });
  }

  /*
   * centerSample(imageData, rect) -> {r,g,b}
   * Color del centro de la cara encuadrada: la pegatina central de una
   * cara 3x3, para calibrar los `centers` de classify.
   */
  function centerSample(imageData, rect) {
    return sampleGrid(imageData, rect, 3)[4];
  }

  /* ---------------- clasificación ---------------- */

  function rgbToLab(rgb) {
    function linear(c) {
      c /= 255;
      return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    }
    var r = linear(rgb.r), g = linear(rgb.g), b = linear(rgb.b);
    // sRGB -> XYZ (D65), normalizado por el blanco de referencia.
    var x = (r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047;
    var y = (r * 0.2126 + g * 0.7152 + b * 0.0722) / 1.0;
    var z = (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883;
    function f(t) {
      return t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
    }
    var fx = f(x), fy = f(y), fz = f(z);
    return { L: 116 * fy - 16, a: 500 * (fx - fy), b: 200 * (fy - fz) };
  }

  function rgbToHueSat(rgb) {
    var r = rgb.r / 255, g = rgb.g / 255, b = rgb.b / 255;
    var max = Math.max(r, g, b), min = Math.min(r, g, b);
    var d = max - min;
    var hue = 0;
    if (d > 0) {
      if (max === r) hue = 60 * (((g - b) / d) % 6);
      else if (max === g) hue = 60 * ((b - r) / d + 2);
      else hue = 60 * ((r - g) / d + 4);
      if (hue < 0) hue += 360;
    }
    return { hue: hue, sat: max === 0 ? 0 : d / max };
  }

  function features(rgb) {
    var lab = rgbToLab(rgb);
    var hs = rgbToHueSat(rgb);
    return { L: lab.L, a: lab.a, b: lab.b, hue: hs.hue, sat: hs.sat };
  }

  function colorDistance(f, ref) {
    // L con peso reducido: el brillo cambia mucho con la luz y la
    // exposición; a*/b* (el tono) es lo que distingue las pegatinas.
    var dL = (f.L - ref.L) * 0.45;
    var da = f.a - ref.a;
    var db = f.b - ref.b;
    // Matiz: ayuda en rojo/naranja y en naranja claro/amarillo.
    // Ponderado por la menor saturación, para que el blanco (matiz
    // sin sentido) no se penalice.
    var dh = Math.abs(f.hue - ref.hue);
    if (dh > 180) dh = 360 - dh;
    var dHue = 0.85 * dh * Math.min(f.sat, ref.sat);
    // Una muestra claramente saturada no es la pegatina blanca, aunque
    // en Lab un azul oscuro desaturado quede cerca del blanco. Si el
    // centro blanco calibrado también salió saturado (luz cálida), la
    // penalización desaparece sola.
    var dAchromatic = 0;
    if (ref.sat < 0.25 && f.sat > 0.30) {
      dAchromatic = 30 * (f.sat - 0.30) * (1 - ref.sat / 0.25);
    }
    return Math.sqrt(dL * dL + da * da + db * db + dHue * dHue) + dAchromatic;
  }

  /*
   * classify(samples, centers) -> [letras]
   * samples = [{r,g,b}]; centers = {U:{r,g,b}, D:..., F, B, R, L} con
   * los colores medidos de los centros reales del cubo (calibración),
   * o null para usar los hex de la app.
   */
  function classify(samples, centers) {
    return classifyDetailed(samples, centers).map(function (r) { return r.letter; });
  }

  /*
   * classifyDetailed(samples, centers)
   *   -> [{letter, dist, margin}] por muestra. margin = distancia
   *   al segundo color más parecido menos la del elegido: cuanto
   *   mayor, más segura es la lectura. La captura automática lo
   *   usa para no guardar caras dudosas.
   */
  function classifyDetailed(samples, centers) {
    if (!Array.isArray(samples)) throw new TypeError('samples debe ser un array');
    var refs = [];
    LETTERS.forEach(function (letter) {
      /* Calibración parcial (caras ya capturadas): los colores
         que aún no se han medido usan la referencia de la app,
         para que siempre se pueda clasificar entre los 6. */
      var center = (centers && centers[letter] != null)
        ? centers[letter] : DEFAULT_CENTERS[letter];
      refs.push({ letter: letter, f: features(parseColor(center)) });
    });
    if (!refs.length) throw new TypeError('centers no contiene ningún color válido');
    return samples.map(function (sample) {
      var f = features(parseColor(sample));
      var best = null, bestDist = Infinity, secondDist = Infinity;
      refs.forEach(function (ref) {
        var d = colorDistance(f, ref.f);
        if (d < bestDist) { secondDist = bestDist; bestDist = d; best = ref.letter; }
        else if (d < secondDist) secondDist = d;
      });
      return { letter: best, dist: bestDist, margin: secondDist - bestDist };
    });
  }

  /*
   * classifyFace(imageData, rect, n, centers)
   *   -> {letters: [n*n], samples: [{r,g,b}]}
   */
  function classifyFace(imageData, rect, n, centers) {
    var samples = sampleGrid(imageData, rect, n);
    return { letters: classify(samples, centers || null), samples: samples };
  }

  /*
   * unmirrorSamples(samples, n) -> samples con las columnas de cada
   * fila invertidas. La vista previa de la cámara va en espejo
   * (invertida horizontalmente) para mover el cubo de forma natural,
   * y la captura se hace también en espejo, tal como la ve el
   * usuario; esta función devuelve cada pegatina a su posición real
   * de la cara, para que izquierda y derecha no queden cruzadas.
   */
  function unmirrorSamples(samples, n) {
    if (!Array.isArray(samples) || samples.length !== n * n) {
      throw new TypeError('samples debe tener n*n elementos');
    }
    var out = [];
    for (var row = 0; row < n; row++) {
      for (var col = 0; col < n; col++) {
        out.push(samples[row * n + (n - 1 - col)]);
      }
    }
    return out;
  }

  /*
   * unmirrorSkewbSamples(samples) -> lo mismo que unmirrorSamples
   * pero para el orden Skewb [centro, TL, TR, BR, BL]: en espejo
   * la esquina que se ve arriba a la izquierda es la real de
   * arriba a la derecha, y así con las demás.
   */
  function unmirrorSkewbSamples(samples) {
    if (!Array.isArray(samples) || samples.length !== 5) {
      throw new TypeError('samples debe tener 5 elementos');
    }
    return [samples[0], samples[2], samples[1], samples[4], samples[3]];
  }

  /* ---------------- detección de la cara ----------------
   * detectFace(imageData, kind, centers, opts) -> null | {
   *   rect: {x, y, size} en píxeles de imageData,
   *   score, sizeRatio (size / lado de la región buscada),
   *   samples, detailed, letters, margin, maxDist }
   * kind: 3 | '3x3' | 2 | '2x2' | 'skewb'.
   * opts.region: cuadrado {x, y, size} donde buscar (por defecto el
   *   cuadrado central de la imagen, lo que se ve en pantalla).
   * opts.hint: rect de la lectura anterior; se usa como semilla y
   *   con una pequeña bonificación para que el recuadro no salte
   *   entre rectángulos casi igual de buenos.
   * opts.threshold: puntuación mínima para dar la cara por vista.
   *
   * Cómo: la región se reduce a ~168 px y se construyen imágenes
   * integrales (media y varianza por caja en O(1)). Se puntúan
   * rectángulos candidatos de muchos tamaños (del 98 % al 17 % del
   * encuadre) y posiciones con una distancia de color rápida, más
   * semillas (la guía clásica, la pista anterior y componentes de
   * píxeles «de cubo»), y los mejores se refinan subiendo la
   * puntuación completa (distancia Lab como classify):
   *  - cada celda, uniforme y cerca de un color de cubo, con margen;
   *  - las líneas entre pegatinas, oscuras (huecos/marco negro; en
   *    cubos sin pegatinas la costura también oscurece algo);
   *  - contraste con lo que rodea al rectángulo;
   *  - algo de variedad de colores (una pared blanca uniforme no
   *    tiene huecos ni variedad y queda por debajo del umbral).
   * Si nada supera el umbral devuelve null: no se ve el cubo.
   * Las muestras van en el orden de la imagen (en espejo si la
   * imagen va en espejo); desinvertir sigue siendo cosa de
   * unmirrorSamples/unmirrorSkewbSamples, como antes.
   */
  function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }

  function detectFace(imageData, kind, centers, opts) {
    checkImageData(imageData);
    opts = opts || {};
    var isSkewb = kind === 'skewb';
    var n = isSkewb ? 0 : (kind === 2 || kind === '2x2' ? 2 : 3);
    var region = opts.region || null;
    if (!region) {
      var side0 = Math.min(imageData.width, imageData.height);
      region = { x: (imageData.width - side0) / 2,
                 y: (imageData.height - side0) / 2, size: side0 };
    }
    checkRect(region);
    var threshold = opts.threshold != null ? opts.threshold : 4.75;

    var refs = LETTERS.map(function (letter) {
      var center = (centers && centers[letter] != null)
        ? centers[letter] : DEFAULT_CENTERS[letter];
      var rgb = parseColor(center);
      return { letter: letter, rgb: rgb, f: features(rgb) };
    });

    /* --- reducción + integrales --- */
    var ds = Math.max(48, Math.min(144, Math.round(region.size)));
    var scale = ds / region.size; /* px reducidos por px real */
    var block = region.size / ds;
    var sub = block > 3 ? 3 : block > 1.5 ? 2 : 1;
    var data = imageData.data, iw = imageData.width, ih = imageData.height;
    var dsR = new Float32Array(ds * ds), dsG = new Float32Array(ds * ds),
        dsB = new Float32Array(ds * ds);
    for (var dy = 0; dy < ds; dy++) {
      for (var dx = 0; dx < ds; dx++) {
        var sr = 0, sg = 0, sb = 0, cnt = 0;
        for (var sy = 0; sy < sub; sy++) {
          var py = Math.min(ih - 1, Math.max(0, Math.floor(
            region.y + (dy + (sy + 0.5) / sub) * block)));
          for (var sx = 0; sx < sub; sx++) {
            var px = Math.min(iw - 1, Math.max(0, Math.floor(
              region.x + (dx + (sx + 0.5) / sub) * block)));
            var ii = (py * iw + px) * 4;
            sr += data[ii]; sg += data[ii + 1]; sb += data[ii + 2]; cnt++;
          }
        }
        var di = dy * ds + dx;
        dsR[di] = sr / cnt; dsG[di] = sg / cnt; dsB[di] = sb / cnt;
      }
    }
    var CH = 8; /* r g b rr gg bb max oscuro */
    var integ = [];
    for (var c = 0; c < CH; c++) integ.push(new Float64Array((ds + 1) * (ds + 1)));
    for (var y = 0; y < ds; y++) {
      var rowSum = [0, 0, 0, 0, 0, 0, 0, 0];
      for (var x = 0; x < ds; x++) {
        var i2 = y * ds + x;
        var r = dsR[i2], g = dsG[i2], b = dsB[i2];
        var mx = Math.max(r, g, b);
        var vals = [r, g, b, r * r, g * g, b * b, mx, mx < 62 ? 1 : 0];
        for (var k = 0; k < CH; k++) {
          rowSum[k] += vals[k];
          integ[k][(y + 1) * (ds + 1) + x + 1] =
            integ[k][y * (ds + 1) + x + 1] + rowSum[k];
        }
      }
    }
    function boxMean(ch, x0, y0, x1, y1) {
      x0 = x0 < 0 ? 0 : x0 > ds ? ds : (x0 + 0.5) | 0;
      x1 = x1 < 0 ? 0 : x1 > ds ? ds : (x1 + 0.5) | 0;
      y0 = y0 < 0 ? 0 : y0 > ds ? ds : (y0 + 0.5) | 0;
      y1 = y1 < 0 ? 0 : y1 > ds ? ds : (y1 + 0.5) | 0;
      if (x1 <= x0 || y1 <= y0) return null;
      var I = integ[ch], w = ds + 1;
      var sum = I[y1 * w + x1] - I[y0 * w + x1] - I[y1 * w + x0] + I[y0 * w + x0];
      return sum / ((x1 - x0) * (y1 - y0));
    }

    /* --- puntuación de un rectángulo (coords reducidas) --- */
    var skewbPts = [[0.5, 0.5], [1/6, 1/6], [5/6, 1/6], [5/6, 5/6], [1/6, 5/6]];
    function cellBoxes(x, y, s) {
      var boxes = [];
      if (isSkewb) {
        skewbPts.forEach(function (pt, i) {
          var half = s * (i === 0 ? 0.05 : 0.042);
          boxes.push([x + s * pt[0] - half, y + s * pt[1] - half,
                      x + s * pt[0] + half, y + s * pt[1] + half]);
        });
      } else {
        var half2 = s * 0.17 / n;
        for (var row = 0; row < n; row++) {
          for (var col = 0; col < n; col++) {
            var cx = x + s * (col + 0.5) / n, cy = y + s * (row + 0.5) / n;
            boxes.push([cx - half2, cy - half2, cx + half2, cy + half2]);
          }
        }
      }
      return boxes;
    }
    function stripDark(x0, y0, x1, y1, cellMx) {
      var dark = boxMean(7, x0, y0, x1, y1);
      var meanMx = boxMean(6, x0, y0, x1, y1);
      if (dark == null || meanMx == null) return null;
      var rel = clamp01(1 - meanMx / Math.max(40, cellMx));
      /* Oscuro en absoluto solo cuenta si las celdas son claras:
         sobre un fondo oscuro cualquier rectángulo tendría
         «huecos» y «marco» gratis. */
      return clamp01(rel * 0.9 +
                     dark * clamp01((cellMx - 70) / 90) * 0.5);
    }
    function scoreRect(x, y, s, fast, medium) {
      if (s < ds * 0.13 || s > ds * 1.05) return null;
      var cxr = x + s / 2, cyr = y + s / 2;
      if (cxr < -ds * 0.05 || cxr > ds * 1.05 ||
          cyr < -ds * 0.05 || cyr > ds * 1.05) return null;
      var boxes = cellBoxes(x, y, s);
      var sumDist = 0, worstDist = 0, sumMargin = 0, sumStd = 0,
          sumMx = 0, sumR = 0, sumG = 0, sumB = 0, distinct = {};
      for (var i = 0; i < boxes.length; i++) {
        var bx = boxes[i];
        var mr = boxMean(0, bx[0], bx[1], bx[2], bx[3]);
        if (mr == null) return null;
        var mg = boxMean(1, bx[0], bx[1], bx[2], bx[3]);
        var mb = boxMean(2, bx[0], bx[1], bx[2], bx[3]);
        if (fast && !medium) {
          sumStd += 14; /* constante: no ordena en el barrido */
        } else {
          var vr = Math.max(0, boxMean(3, bx[0], bx[1], bx[2], bx[3]) - mr * mr);
          var vg = Math.max(0, boxMean(4, bx[0], bx[1], bx[2], bx[3]) - mg * mg);
          var vb = Math.max(0, boxMean(5, bx[0], bx[1], bx[2], bx[3]) - mb * mb);
          sumStd += (Math.sqrt(vr) + Math.sqrt(vg) + Math.sqrt(vb)) / 3;
        }
        sumMx += Math.max(mr, mg, mb); sumR += mr; sumG += mg; sumB += mb;
        var best = Infinity, second = Infinity, bestLetter = null;
        if (fast) {
          for (var j = 0; j < refs.length; j++) {
            var dr = mr - refs[j].rgb.r, dg = mg - refs[j].rgb.g,
                db = mb - refs[j].rgb.b;
            var dFast2 = 0.30 * dr * dr + 0.59 * dg * dg + 0.11 * db * db;
            if (dFast2 < best) { second = best; best = dFast2; bestLetter = refs[j].letter; }
            else if (dFast2 < second) second = dFast2;
          }
          best = Math.sqrt(best) * 0.55;
          second = Math.sqrt(second) * 0.55;
        } else {
          var f = features({ r: mr, g: mg, b: mb });
          for (var j2 = 0; j2 < refs.length; j2++) {
            var d = colorDistance(f, refs[j2].f);
            if (d < best) { second = best; best = d; bestLetter = refs[j2].letter; }
            else if (d < second) second = d;
          }
        }
        /* Una celda muy oscura no es una pegatina (ni siquiera la
           blanca: en Lab con L atenuada un gris oscuro se parece
           al blanco, y un fondo oscuro puntuaría como cara). */
        var cellMxI = Math.max(mr, mg, mb);
        if (cellMxI < 62) best += (62 - cellMxI) * 1.1;
        sumDist += best;
        if (best > worstDist) worstDist = best;
        sumMargin += second - best;
        distinct[bestLetter] = true;
      }
      var cells = boxes.length;
      var meanDist = sumDist / cells, avgStd = sumStd / cells,
          cellMx = sumMx / cells;
      /* Huecos entre pegatinas */
      var gapSum = 0, gapCnt = 0, strip;
      if (isSkewb) {
        /* Las costuras son el perímetro del rombo central
           (vértices en los puntos medios de los lados). */
        var mids = [[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]];
        var halfD = Math.max(0.9, s * 0.016);
        for (var e = 0; e < 4; e++) {
          var a2 = mids[e], b4 = mids[(e + 1) % 4];
          for (var t = 0.10; t <= 0.91; t += fast ? 0.20 : 0.10) {
            var px2 = x + s * (a2[0] + (b4[0] - a2[0]) * t);
            var py2 = y + s * (a2[1] + (b4[1] - a2[1]) * t);
            strip = stripDark(px2 - halfD, py2 - halfD,
                              px2 + halfD, py2 + halfD, cellMx);
            if (strip != null) { gapSum += strip; gapCnt++; }
          }
        }
      } else {
        var wStrip = Math.max(1.1, s * 0.03);
        for (var k2 = 1; k2 < n; k2++) {
          var lx = x + s * k2 / n, ly = y + s * k2 / n;
          strip = stripDark(lx - wStrip / 2, y + s * 0.05,
                            lx + wStrip / 2, y + s * 0.95, cellMx);
          if (strip != null) { gapSum += strip; gapCnt++; }
          strip = stripDark(x + s * 0.05, ly - wStrip / 2,
                            x + s * 0.95, ly + wStrip / 2, cellMx);
          if (strip != null) { gapSum += strip; gapCnt++; }
        }
      }
      var gapScore = gapCnt ? gapSum / gapCnt : 0;
      /* Marco interior (borde negro de la cara) */
      var bw = Math.max(1, s * 0.035), borderSum = 0, borderCnt = 0;
      [[x + s * 0.04, y, x + s * 0.96, y + bw],
       [x + s * 0.04, y + s - bw, x + s * 0.96, y + s],
       [x, y + s * 0.04, x + bw, y + s * 0.96],
       [x + s - bw, y + s * 0.04, x + s, y + s * 0.96]].forEach(function (b2) {
        var v = stripDark(b2[0], b2[1], b2[2], b2[3], cellMx);
        if (v != null) { borderSum += v; borderCnt++; }
      });
      var borderScore = borderCnt ? borderSum / borderCnt : 0;
      /* Contraste con el entorno inmediato */
      var outR = 0, outG = 0, outB = 0, outCnt = 0, ow = Math.max(1.2, s * 0.05);
      if (!fast || medium)
      [[x, y - ow, x + s, y - 1], [x, y + s + 1, x + s, y + s + ow],
       [x - ow, y, x - 1, y + s], [x + s + 1, y, x + s + ow, y + s]
      ].forEach(function (b3) {
        var mr2 = boxMean(0, b3[0], b3[1], b3[2], b3[3]);
        if (mr2 == null) return;
        outR += mr2; outCnt++;
        outG += boxMean(1, b3[0], b3[1], b3[2], b3[3]);
        outB += boxMean(2, b3[0], b3[1], b3[2], b3[3]);
      });
      var outsideScore = 0;
      if (outCnt) {
        var odr = outR / outCnt - sumR / cells,
            odg = outG / outCnt - sumG / cells,
            odb = outB / outCnt - sumB / cells;
        outsideScore = clamp01(Math.sqrt(odr * odr + odg * odg + odb * odb) / 150);
      }
      var distinctCount = Object.keys(distinct).length;
      var score =
        2.00 * clamp01(1 - meanDist / 58) +
        0.95 * clamp01(1 - worstDist / 78) +
        0.60 * clamp01((sumMargin / cells) / 30) +
        2.00 * gapScore +
        0.70 * borderScore +
        0.35 * outsideScore +
        0.65 * clamp01(1 - avgStd / 42) +
        0.35 * (Math.min(distinctCount, 4) / 4);
      return { score: score, meanDist: meanDist, worstDist: worstDist,
               gapScore: gapScore, avgStd: avgStd };
    }

    /* --- candidatos: barrido multiescala + semillas --- */
    var candidates = [];
    var bestPerBand = [];
    for (var ratio = 0.98; ratio >= 0.165; ratio *= 0.855) {
      var bandBest = null;
      var s = ds * ratio;
      /* Paso ~0,45 celdas: con paso mayor el rectángulo verdadero
         puede caer entre posiciones y puntuar mal en el barrido. */
      var stepPos = Math.max(2.4, s * (isSkewb ? 0.16 : 1 / (n * 2.2)));
      var lo = -ds * 0.03, hi = ds - s + ds * 0.03;
      for (var yy = lo; yy <= hi; yy += stepPos) {
        for (var xx = lo; xx <= hi; xx += stepPos) {
          var sc = scoreRect(xx, yy, s, true);
          if (sc) {
            var cand0 = { x: xx, y: yy, s: s, score: sc.score };
            candidates.push(cand0);
            if (!bandBest || sc.score > bandBest.score) bandBest = cand0;
          }
        }
      }
      if (bandBest) bestPerBand.push(bandBest);
    }
    candidates.sort(function (a, b) { return b.score - a.score; });
    var seeds = [];
    var taken = [];
    for (var ci = 0; ci < candidates.length && seeds.length < 6; ci++) {
      var cand = candidates[ci], suppressed = false;
      for (var ti = 0; ti < taken.length; ti++) {
        var tc = taken[ti];
        var dcx = (cand.x + cand.s / 2) - (tc.x + tc.s / 2);
        var dcy = (cand.y + cand.s / 2) - (tc.y + tc.s / 2);
        if (Math.hypot(dcx, dcy) < 0.30 * Math.min(cand.s, tc.s) &&
            Math.max(cand.s, tc.s) / Math.min(cand.s, tc.s) < 1.4) {
          suppressed = true; break;
        }
      }
      if (!suppressed) { seeds.push(cand); taken.push(cand); }
    }
    /* El mejor de cada tamaño: el verdadero puede no estar entre
       los mejores globales si un sub-rectángulo puntúa alto. */
    bestPerBand.sort(function (a, b) { return b.score - a.score; });
    bestPerBand.slice(0, 6).forEach(function (cand) {
      if (!candidates.length || cand.score >= candidates[0].score - 1.3)
        seeds.push(cand);
    });
    /* Semilla guía clásica (82 % centrado) y pista anterior. */
    seeds.push({ x: ds * 0.09, y: ds * 0.09, s: ds * 0.82 });
    var hintDs = null;
    if (opts.hint && isFinite(opts.hint.x) && isFinite(opts.hint.size)) {
      hintDs = { x: (opts.hint.x - region.x) * scale,
                 y: (opts.hint.y - region.y) * scale,
                 s: opts.hint.size * scale };
      seeds.push(hintDs);
    }
    /* Semillas por componentes de píxeles «de cubo» (saturados,
       blancos brillantes u oscuros de marco): si el fondo es claro,
       la cara entera es un componente y su caja la localiza. */
    (function componentSeeds() {
      var mask = new Uint8Array(ds * ds);
      for (var i = 0; i < ds * ds; i++) {
        var r = dsR[i], g = dsG[i], b = dsB[i];
        var mx = Math.max(r, g, b), mn = Math.min(r, g, b);
        var sat = mx === 0 ? 0 : (mx - mn) / mx;
        /* Saturado de verdad (los colores del cubo lo son; la
           madera o la piel, menos) u oscuro de marco/hueco. El
           blanco no entra: una pared blanca taparía todo, y la
           pegatina blanca ya queda dentro de la caja que forman
           los huecos y las demás pegatinas. */
        if ((sat > 0.62 && mx > 80) || mx < 62)
          mask[i] = 1;
      }
      var seen = new Uint8Array(ds * ds);
      var stack = new Int32Array(ds * ds);
      var comps = [];
      for (var start = 0; start < ds * ds; start++) {
        if (!mask[start] || seen[start]) continue;
        var sp = 0, area = 0;
        var minX = ds, maxX = 0, minY = ds, maxY = 0;
        stack[sp++] = start; seen[start] = 1;
        while (sp > 0) {
          var cur = stack[--sp], px = cur % ds, py = (cur / ds) | 0;
          area++;
          if (px < minX) minX = px; if (px > maxX) maxX = px;
          if (py < minY) minY = py; if (py > maxY) maxY = py;
          var nb = [cur - 1, cur + 1, cur - ds, cur + ds];
          for (var q = 0; q < 4; q++) {
            var np = nb[q];
            if (np < 0 || np >= ds * ds || seen[np] || !mask[np]) continue;
            if ((q === 0 && px === 0) || (q === 1 && px === ds - 1)) continue;
            seen[np] = 1; stack[sp++] = np;
          }
        }
        var bw2 = maxX - minX + 1, bh2 = maxY - minY + 1;
        if (area >= ds * ds * 0.004 && bw2 >= ds * 0.12 && bh2 >= ds * 0.12 &&
            bw2 / bh2 > 0.55 && bw2 / bh2 < 1.8)
          comps.push({ area: area, x: minX, y: minY, w: bw2, h: bh2 });
      }
      comps.sort(function (a, b) { return b.area - a.area; });
      comps.slice(0, 3).forEach(function (comp) {
        var size = Math.max(comp.w, comp.h);
        [1.0, 1.12].forEach(function (mul) {
          var ss = size * mul;
          seeds.push({ x: comp.x + comp.w / 2 - ss / 2,
                       y: comp.y + comp.h / 2 - ss / 2, s: ss });
        });
      });
    })();

    /* --- refinado hill-climbing con la puntuación completa --- */
    function refine(seed, fast, stepRatio, guardMax, simpleMoves, medium) {
      var x = seed.x, y = seed.y, s = seed.s;
      var cur = scoreRect(x, y, s, fast, medium);
      if (!cur) return null;
      var step = Math.max(1.6, s * stepRatio);
      var guard = 0;
      while (step > 0.55 && guard++ < guardMax) {
        var moves = simpleMoves
          ? [[step, 0, 0], [-step, 0, 0], [0, step, 0], [0, -step, 0],
             [0, 0, step * 0.8], [0, 0, -step * 0.8]]
          : [[step, 0, 0], [-step, 0, 0], [0, step, 0], [0, -step, 0],
             [step, step, 0], [-step, -step, 0],
             [0, 0, step * 0.8], [0, 0, -step * 0.8],
             [-step * 0.4, -step * 0.4, step * 0.8],
             [step * 0.4, step * 0.4, -step * 0.8]];
        var bestMove = null, bestScore = cur;
        for (var mi = 0; mi < moves.length; mi++) {
          var m = moves[mi];
          var trial = scoreRect(x + m[0], y + m[1], s + m[2], fast, medium);
          if (trial && trial.score > bestScore.score + 1e-4) {
            bestScore = trial; bestMove = m;
          }
        }
        if (bestMove) {
          x += bestMove[0]; y += bestMove[1]; s += bestMove[2];
          cur = bestScore;
        } else {
          step /= 2;
        }
      }
      return { x: x, y: y, s: s, score: cur.score, stats: cur };
    }

    var stageSummary = null;
    var best = null, bestRank = -Infinity;
    var uniqueSeeds = [];
    seeds.forEach(function (seed) {
      var dup = uniqueSeeds.some(function (u) {
        var dcx = (seed.x + seed.s / 2) - (u.x + u.s / 2);
        var dcy = (seed.y + seed.s / 2) - (u.y + u.s / 2);
        return Math.hypot(dcx, dcy) < 0.16 * Math.min(seed.s, u.s) &&
          Math.max(seed.s, u.s) / Math.min(seed.s, u.s) < 1.18;
      });
      if (!dup) uniqueSeeds.push(seed);
    });
    /* Etapa A: refinado rápido de todas las semillas; etapa B:
       refinado completo solo de las mejores. */
    var stageA = [];
    uniqueSeeds.forEach(function (seed) {
      var r = refine(seed, true, 0.30, 26, true, true);
      if (r) stageA.push(r);
    });
    stageA.sort(function (a, b) {
      return (b.score + 0.55 * b.s / ds) - (a.score + 0.55 * a.s / ds);
    });
    var stageBSeeds = [];
    stageA.forEach(function (r) {
      if (stageBSeeds.length >= 6) return;
      var dup = stageBSeeds.some(function (u) {
        var dcx = (r.x + r.s / 2) - (u.x + u.s / 2);
        var dcy = (r.y + r.s / 2) - (u.y + u.s / 2);
        return Math.hypot(dcx, dcy) < 0.20 * Math.min(r.s, u.s) &&
          Math.max(r.s, u.s) / Math.min(r.s, u.s) < 1.25;
      });
      if (!dup) stageBSeeds.push(r);
    });
    /* También las mejores semillas originales del barrido, sin
       refinar: la etapa A a veces deriva una semilla buena a un
       sub-rectángulo y se pierde el rectángulo verdadero. */
    seeds.filter(function (seed) { return seed.score != null; })
      .sort(function (a, b) { return b.score - a.score; })
      .slice(0, 4)
      .forEach(function (seed) {
        var dup = stageBSeeds.some(function (u) {
          var dcx = (seed.x + seed.s / 2) - (u.x + u.s / 2);
          var dcy = (seed.y + seed.s / 2) - (u.y + u.s / 2);
          return Math.hypot(dcx, dcy) < 0.20 * Math.min(seed.s, u.s) &&
            Math.max(seed.s, u.s) / Math.min(seed.s, u.s) < 1.25;
        });
        if (!dup) stageBSeeds.push(seed);
      });
    if (opts.debugStages) {
      var fmt = function (r) {
        return { x: Math.round(region.x + r.x / scale),
                 y: Math.round(region.y + r.y / scale),
                 size: Math.round(r.s / scale),
                 score: +r.score.toFixed(2) };
      };
      stageSummary = { seeds: uniqueSeeds.length,
        stageA: stageA.map(fmt), stageB: stageBSeeds.map(fmt) };
    }
    stageBSeeds.forEach(function (seed) {
      var refined = refine(seed, false, 0.14, 42);
      if (!refined) return;
      var rank = refined.score + 0.55 * (refined.s / ds);
      if (hintDs) {
        var hdx = (refined.x + refined.s / 2) - (hintDs.x + hintDs.s / 2);
        var hdy = (refined.y + refined.s / 2) - (hintDs.y + hintDs.s / 2);
        rank += 0.18 * Math.exp(-(hdx * hdx + hdy * hdy) /
                                Math.pow(0.5 * refined.s, 2));
      }
      if (rank > bestRank) { bestRank = rank; best = refined; }
    });
    var debugScores = null;
    if (opts.debugRects) {
      debugScores = opts.debugRects.map(function (r) {
        var sc = scoreRect((r.x - region.x) * scale,
                           (r.y - region.y) * scale,
                           r.size * scale, false);
        return sc ? sc.score : null;
      });
    }
    if (!best || best.score < threshold) {
      return debugScores
        ? { rect: null, score: best ? best.score : null,
            debugScores: debugScores,
            debugStages: opts.debugStages ? stageSummary : null }
        : null;
    }

    var rect = { x: region.x + best.x / scale,
                 y: region.y + best.y / scale,
                 size: best.s / scale };
    var samples = isSkewb ? sampleSkewb(imageData, rect)
                          : sampleGrid(imageData, rect, n);
    var detailed = classifyDetailed(samples, centers || null);
    return {
      rect: rect,
      score: best.score,
      sizeRatio: rect.size / region.size,
      samples: samples,
      detailed: detailed,
      letters: detailed.map(function (d) { return d.letter; }),
      margin: Math.min.apply(null, detailed.map(function (d) { return d.margin; })),
      maxDist: Math.max.apply(null, detailed.map(function (d) { return d.dist; })),
      debugScores: debugScores,
      debugStages: opts.debugStages ? stageSummary : null
    };
  }

  /* ---------------- captura automática ----------------
   * Máquina de estados pura (probable sin cámara): se le pasan
   * lecturas sucesivas de la cara encuadrada y decide cuándo la
   * cara está quieta y clara para guardarla sola, sin que el
   * usuario pulse capturar. Una lectura es
   * {letters, samples, margin, now} con margin = el menor margen
   * de classifyDetailed de la cara.
   *
   * Reglas:
   *  - Cara en movimiento (las letras cambian, los colores
   *    muestreados se mueven mucho entre lecturas, o el rectángulo
   *    detectado se desplaza/cambia de tamaño desde que empezó a
   *    contar la estabilidad: con la detección adaptativa el
   *    muestreo sigue al cubo, así que el movimiento se mira en
   *    el rectángulo, obs.rect opcional): no captura.
   *  - Cara dudosa (margin bajo): no captura.
   *  - Cara repetida: tras capturar, exige que la lectura cambie
   *    de verdad (estás girando el cubo a la siguiente cara)
   *    antes de armar la siguiente captura; y una cara idéntica
   *    a una ya guardada no se vuelve a guardar.
   *  - Cara estable y clara durante stableMs: captura.
   * push() devuelve {status, progress} con status en
   * 'esperando' | 'quieta' | 'capturada' | 'repetida' |
   * 'dudosa' | 'moviendo' y progress 0..1 de estabilidad.
   */
  function sampleDiff(a, b) {
    if (!a || !b || a.length !== b.length) return Infinity;
    var sum = 0;
    for (var i = 0; i < a.length; i++) {
      sum += Math.abs(a[i].r - b[i].r) + Math.abs(a[i].g - b[i].g) +
        Math.abs(a[i].b - b[i].b);
    }
    return sum / (a.length * 3);
  }
  function createAutoCapture(opts) {
    opts = opts || {};
    var stableMs = opts.stableMs != null ? opts.stableMs : 650;
    var minMargin = opts.minMargin != null ? opts.minMargin : 6;
    var maxDist = opts.maxDist != null ? opts.maxDist : 38;
    var maxMove = opts.maxMove != null ? opts.maxMove : 16;
    var candidate = null;   /* {key, since, samples} */
    var captured = (opts.captured || []).slice(); /* caras ya guardadas */
    var needChangeFrom = opts.needChange || null; /* última captura */
    function reset() { candidate = null; }
    return {
      reset: reset,
      capturedCount: function () { return captured.length; },
      push: function (obs) {
        var key = obs.letters.join('');
        var now = obs.now != null ? obs.now : Date.now();
        /* Tras una captura, la misma cara sigue delante mientras
           giras el cubo: hasta que la lectura cambie de verdad
           no se arma la siguiente. */
        if (needChangeFrom) {
          if (key === needChangeFrom.key &&
              sampleDiff(obs.samples, needChangeFrom.samples) < maxMove * 1.6) {
            reset();
            return { status: 'repetida', progress: 0, letters: obs.letters };
          }
          needChangeFrom = null;
        }
        if (captured.indexOf(key) >= 0) {
          reset();
          return { status: 'repetida', progress: 0, letters: obs.letters };
        }
        if ((obs.margin != null && obs.margin < minMargin) ||
            (obs.maxDist != null && obs.maxDist > maxDist)) {
          reset();
          return { status: 'dudosa', progress: 0, letters: obs.letters };
        }
        if (!candidate || candidate.key !== key) {
          var moved = candidate && sampleDiff(obs.samples, candidate.samples) >= maxMove;
          candidate = { key: key, since: now, samples: obs.samples,
                        rect: obs.rect || null };
          return { status: moved ? 'moviendo' : 'esperando',
                   progress: 0, letters: obs.letters };
        }
        if (sampleDiff(obs.samples, candidate.samples) >= maxMove) {
          candidate = { key: key, since: now, samples: obs.samples,
                        rect: obs.rect || null };
          return { status: 'moviendo', progress: 0, letters: obs.letters };
        }
        /* El cubo se ha desplazado o acercado/alejado de verdad
           desde que empezó a contar: a empezar de nuevo. El
           temblor de la mano y el ruido de detección quedan muy
           por debajo de estos umbrales. */
        if (obs.rect && candidate.rect) {
          var dcx = (obs.rect.x + obs.rect.size / 2) -
                    (candidate.rect.x + candidate.rect.size / 2);
          var dcy = (obs.rect.y + obs.rect.size / 2) -
                    (candidate.rect.y + candidate.rect.size / 2);
          var avgSize = (obs.rect.size + candidate.rect.size) / 2;
          var sizeRatio = obs.rect.size / candidate.rect.size;
          if (Math.hypot(dcx, dcy) > avgSize * 0.26 ||
              sizeRatio > 1.18 || sizeRatio < 0.85) {
            candidate = { key: key, since: now, samples: obs.samples,
                          rect: obs.rect };
            return { status: 'moviendo', progress: 0, letters: obs.letters };
          }
        }
        var held = now - candidate.since;
        if (held >= stableMs) {
          captured.push(key);
          needChangeFrom = { key: key, samples: obs.samples };
          reset();
          return { status: 'capturada', progress: 1, letters: obs.letters };
        }
        return { status: 'quieta', progress: held / stableMs, letters: obs.letters };
      }
    };
  }

  var CubeCamera = {
    sampleGrid: sampleGrid,
    sampleSkewb: sampleSkewb,
    unmirrorSamples: unmirrorSamples,
    unmirrorSkewbSamples: unmirrorSkewbSamples,
    classify: classify,
    classifyDetailed: classifyDetailed,
    createAutoCapture: createAutoCapture,
    sampleDiff: sampleDiff,
    classifyFace: classifyFace,
    detectFace: detectFace,
    centerSample: centerSample,
    DEFAULT_CENTERS: DEFAULT_CENTERS
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = CubeCamera;
  }
  if (global) global.CubeCamera = CubeCamera;
})(typeof window !== 'undefined' ? window
  : typeof globalThis !== 'undefined' ? globalThis : this);
