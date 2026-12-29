/* Biblioteca de algoritmos CFOP.
   OLL completo y PLL completo: listas estándar (numeración habitual),
   contrastadas con guías públicas y verificadas con el motor de cubo
   (ver herramientas/verificar.js). F2L: 41 casos para el hueco
   delantero-derecho (FR), cruz blanca abajo y amarillo arriba. */
(function (global) {
  'use strict';

  var OLL_GROUPS = [
    ['Punto', 'Ninguna arista amarilla mira hacia arriba. Son los más largos: déjalos para el final, con el OLL reducido ya sales de ellos en dos pasos.'],
    ['Cuadrado', 'Dos esquinas amarillas juntas forman un cuadrado en una esquina de la cara.'],
    ['Rayo pequeño', 'La forma amarilla parece un rayo pequeño. Fíjate en hacia dónde apunta.'],
    ['Pez', 'Forma de pez: una esquina orientada y la «cola» de dos esquinas sin orientar.'],
    ['Caballo', 'El amarillo dibuja el salto del caballo de ajedrez.'],
    ['Cruz', 'La cruz amarilla ya está hecha: solo faltan las esquinas. Son los 7 del OLL reducido.'],
    ['Esquinas orientadas', 'Las 4 esquinas miran hacia arriba y solo faltan dos aristas opuestas.'],
    ['Incómodos', 'Formas sin nombre claro: apréndelos por la posición de las esquinas amarillas laterales.'],
    ['P', 'La forma amarilla dibuja una P.'],
    ['T', 'La forma amarilla dibuja una T.'],
    ['C', 'La forma amarilla dibuja una C.'],
    ['W', 'La forma amarilla dibuja una W.'],
    ['Rayo grande', 'Rayo grande: una esquina orientada y una línea de aristas.'],
    ['L pequeña', 'La forma amarilla dibuja una L pequeña.'],
    ['Línea', 'Dos aristas opuestas orientadas forman una línea que cruza la cara.']
  ];

  /* [número, grupo, algoritmo, nombre] */
  var OLL = [
    [1,'Punto',"R U2 R2 F R F' U2 R' F R F'",''],
    [2,'Punto',"F R U R' U' F' f R U R' U' f'",''],
    [3,'Punto',"f R U R' U' f' U' F R U R' U' F'",''],
    [4,'Punto',"f R U R' U' f' U F R U R' U' F'",''],
    [17,'Punto',"R U R' U R' F R F' U2 R' F R F'",''],
    [18,'Punto',"r U R' U R U2 r2 U' R U' R' U2 r",''],
    [19,'Punto',"M U R U R' U' M' R' F R F'",''],
    [20,'Punto',"M U R U R' U' M2 U R U' r'",'Tablero'],
    [5,'Cuadrado',"r' U2 R U R' U r",''],
    [6,'Cuadrado',"r U2 R' U' R U' r'",''],
    [7,'Rayo pequeño',"r U R' U R U2 r'",''],
    [8,'Rayo pequeño',"r' U' R U' R' U2 r",''],
    [11,'Rayo pequeño',"r U R' U R' F R F' R U2 r'",''],
    [12,'Rayo pequeño',"F R U R' U' F' U F R U R' U' F'",''],
    [9,'Pez',"R U R' U' R' F R2 U R' U' F'",''],
    [10,'Pez',"R U R' U R' F R F' R U2 R'",''],
    [35,'Pez',"R U2 R2 F R F' R U2 R'",''],
    [37,'Pez',"F R' F' R U R U' R'",''],
    [13,'Caballo',"F U R U' R2 F' R U R U' R'",''],
    [14,'Caballo',"R' F R U R' F' R F U' F'",''],
    [15,'Caballo',"r' U' r R' U' R U r' U r",''],
    [16,'Caballo',"r U r' R U R' U' r U' r'",''],
    [21,'Cruz',"R U2 R' U' R U R' U' R U' R'",'Doble faro (H)'],
    [22,'Cruz',"R U2 R2 U' R2 U' R2 U2 R",'Pi'],
    [23,'Cruz',"R2 D' R U2 R' D R U2 R",'Faros'],
    [24,'Cruz',"r U R' U' r' F R F'",'Camaleón (T)'],
    [25,'Cruz',"F' r U R' U' r' F R",'Pajarita (L)'],
    [26,'Cruz',"R U2 R' U' R U' R'",'Antisune'],
    [27,'Cruz',"R U R' U R U2 R'",'Sune'],
    [28,'Esquinas orientadas',"r U R' U' r' R U R U' R'",'Flecha'],
    [57,'Esquinas orientadas',"R U R' U' M' U R U' r'",'H de aristas'],
    [29,'Incómodos',"R U R' U' R U' R' F' U' F R U R'",''],
    [30,'Incómodos',"F R' F R2 U' R' U' R U R' F2",''],
    [41,'Incómodos',"R U R' U R U2 R' F R U R' U' F'",''],
    [42,'Incómodos',"R' U' R U' R' U2 R F R U R' U' F'",''],
    [31,'P',"R' U' F U R U' R' F' R",''],
    [32,'P',"L U F' U' L' U L F L'",''],
    [43,'P',"F' U' L' U L F",''],
    [44,'P',"F U R U' R' F'",''],
    [33,'T',"R U R' U' R' F R F'",''],
    [45,'T',"F R U R' U' F'",''],
    [34,'C',"R U R2 U' R' F R U R U' F'",''],
    [46,'C',"R' U' R' F R F' U R",''],
    [36,'W',"L' U' L U' L' U L U L F' L' F",''],
    [38,'W',"R U R' U R U' R' U' R' F R F'",''],
    [39,'Rayo grande',"L F' L' U' L U F U' L'",''],
    [40,'Rayo grande',"R' F R U R' U' F' U R",''],
    [47,'L pequeña',"F' L' U' L U L' U' L U F",''],
    [48,'L pequeña',"F R U R' U' R U R' U' F'",''],
    [49,'L pequeña',"r U' r2 U r2 U r2 U' r",''],
    [50,'L pequeña',"r' U r2 U' r2 U' r2 U r'",''],
    [53,'L pequeña',"r' U' R U' R' U R U' R' U2 r",''],
    [54,'L pequeña',"r U R' U R U' R' U R U2 r'",''],
    [51,'Línea',"f R U R' U' R U R' U' f'",''],
    [52,'Línea',"R U R' U R U' B U' B' R'",''],
    [55,'Línea',"R U2 R2 U' R U' R' U2 F R F'",''],
    [56,'Línea',"r U r' U R U' R' U R U' R' r U' r'",'']
  ];

  var PLL_GROUPS = [
    ['Solo aristas', 'Las esquinas ya están en su sitio: solo se mueven aristas.'],
    ['Solo esquinas', 'Las aristas ya están en su sitio: solo se mueven esquinas.'],
    ['Esquinas vecinas', 'Dos esquinas vecinas se intercambian. Busca los «faros»: dos esquinas del mismo color en un lateral.'],
    ['Esquinas en diagonal', 'Dos esquinas en diagonal se intercambian: ningún lateral tiene faros.'],
    ['Permutaciones G', 'Tres esquinas y tres aristas giran a la vez. Se distinguen por dónde está el bloque de dos pegatinas iguales.']
  ];

  /* [nombre, grupo, algoritmo, nota de reconocimiento] */
  var PLL = [
    ['Ua','Solo aristas',"R U' R U R U R U' R' U' R2",'Tres aristas giran en ciclo. La barra de tres colores iguales va detrás.'],
    ['Ub','Solo aristas',"R2 U R U R' U' R' U' R' U R'",'Tres aristas giran en el sentido contrario al Ua. Barra detrás.'],
    ['H','Solo aristas',"M2 U M2 U2 M2 U M2",'Las aristas opuestas se intercambian. Todo simétrico.'],
    ['Z','Solo aristas',"M' U M2 U M2 U M' U2 M2",'Dos parejas de aristas vecinas se intercambian.'],
    ['Aa','Solo esquinas',"x R' U R' D2 R U' R' D2 R2 x'",'Tres esquinas giran en ciclo. Faros detrás.'],
    ['Ab','Solo esquinas',"x R2 D2 R U R' D2 R U' R x'",'Tres esquinas giran en el sentido contrario al Aa.'],
    ['E','Solo esquinas',"x' R U' R' D R U R' D' R U R' D R U' R' D' x",'Dos parejas de esquinas se intercambian. Sin faros.'],
    ['T','Esquinas vecinas',"R U R' U' R' F R2 U' R' U' R U R' F'",'Faros a la izquierda. Es el de las esquinas del PLL reducido.'],
    ['F','Esquinas vecinas',"R' U' F' R U R' U' R' F R2 U' R' U' R U R' U R",'Barra completa de tres a la izquierda y nada más.'],
    ['Ja','Esquinas vecinas',"R' U L' U2 R U' R' U2 R L",'Barra completa delante; bloque de dos detrás.'],
    ['Jb','Esquinas vecinas',"R U R' F' R U R' U' R' F R2 U' R'",'Barra completa detrás; bloque de dos delante.'],
    ['Ra','Esquinas vecinas',"R U' R' U' R U R D R' U' R D' R' U2 R'",'Faros a la izquierda y bloque de dos delante.'],
    ['Rb','Esquinas vecinas',"R2 F R U R U' R' F' R U2 R' U2 R",'Faros a la izquierda y bloque de dos detrás.'],
    ['Y','Esquinas en diagonal',"F R U' R' U' R U R' F' R U R' U' R' F R F'",'Sin faros. Es el diagonal del PLL reducido.'],
    ['V','Esquinas en diagonal',"R U' R U R' D R D' R U' D R2 U R2 D' R2",'Bloques de dos detrás y a la izquierda; sin faros.'],
    ['Na','Esquinas en diagonal',"R U R' U R U R' F' R U R' U' R' F R2 U' R' U2 R U' R'",'Bloques de dos desplazados a la derecha en todos los laterales.'],
    ['Nb','Esquinas en diagonal',"R' U R U' R' F' U' F R U R' F R' F' R U' R",'Bloques de dos desplazados a la izquierda en todos los laterales.'],
    ['Ga','Permutaciones G',"R2 U R' U R' U' R U' R2 D U' R' U R D'",'Faros a la izquierda, bloque de dos delante a la derecha.'],
    ['Gb','Permutaciones G',"R' U' R U D' R2 U R' U R U' R U' R2 D",'Faros a la izquierda, bloque de dos a la derecha.'],
    ['Gc','Permutaciones G',"R2 U' R U' R U R' U R2 D' U R U' R' D",'Faros a la izquierda, bloque de dos detrás.'],
    ['Gd','Permutaciones G',"R U R' U' D R2 U' R U' R' U R' U R2 D'",'Faros a la izquierda, bloque de dos a la derecha.']
  ];

  var F2L_GROUPS = [
    ['Parejas libres', 'Esquina y arista arriba, ya unidas o a un giro de estarlo: se insertan en 3-4 movimientos. Son la base de todo el F2L.'],
    ['Parejas separadas', 'Esquina y arista arriba pero separadas: primero se juntan formando la pareja y luego se insertan como una libre.'],
    ['Parejas unidas mal', 'Están tocándose pero mal unidas: hay que separarlas y volver a juntarlas bien antes de insertar.'],
    ['Esquina en el hueco', 'La esquina ya está abajo en su hueco y la arista arriba: se saca la esquina uniéndola con la arista.'],
    ['Arista en el hueco', 'La arista ya está en su hueco y la esquina arriba: se une la esquina con la arista sin deshacer lo demás.'],
    ['Ambas en el hueco', 'Esquina y arista están en el hueco pero mal puestas: se sacan juntas y se insertan bien.']
  ];

  /* [número, grupo, algoritmo] — hueco delantero-derecho (FR) */
  var F2L = [
    [1,'Parejas libres',"U R U' R'"],
    [2,'Parejas libres',"F R' F' R"],
    [3,'Parejas libres',"F' U' F"],
    [4,'Parejas libres',"R U R'"],
    [5,'Parejas separadas',"U' R U R' U2 R U' R'"],
    [6,'Parejas separadas',"U' r U' R' U R U r'"],
    [7,'Parejas separadas',"U' R U2 R' U' R U2 R'"],
    [8,'Parejas separadas',"r' U2 R2 U R2 U r"],
    [9,'Parejas separadas',"U' R U' R' U F' U' F"],
    [10,'Parejas separadas',"U' R U R' U R U R'"],
    [19,'Parejas separadas',"U R U2 R' U R U' R'"],
    [20,'Arista en el hueco',"U' R U R' U2 R U R'"],
    [21,'Parejas separadas',"U2 R U R' U R U' R'"],
    [22,'Parejas separadas',"r U' r' U2 r U r'"],
    [11,'Parejas unidas mal',"U' R U2 R' U F' U' F"],
    [12,'Parejas unidas mal',"R U' R' U R U' R' U2 R U' R'"],
    [13,'Arista en el hueco',"R U' R' U2 R U' R'"],
    [14,'Parejas unidas mal',"U' R U' R' U R U R'"],
    [15,'Parejas unidas mal',"M U r U' r' U' M'"],
    [16,'Parejas unidas mal',"R U' R' U2 F' U' F"],
    [17,'Parejas unidas mal',"R U2 R' U' R U R'"],
    [18,'Parejas unidas mal',"U R U' R' U' R U R'"],
    [23,'Parejas unidas mal',"U R U' R' U' R U' R' U R U' R'"],
    [24,'Parejas unidas mal',"F U R U' R' F' R U' R'"],
    [25,'Esquina en el hueco',"U' R' F R F' R U R'"],
    [26,'Esquina en el hueco',"U R U' R' F R' F' R"],
    [27,'Esquina en el hueco',"R U' R' U R U' R'"],
    [28,'Esquina en el hueco',"R U R' U' F R' F' R"],
    [29,'Esquina en el hueco',"R' F R F' U R U' R'"],
    [30,'Esquina en el hueco',"R U R' U' R U R'"],
    [31,'Arista en el hueco',"U' R' F R F' R U' R'"],
    [32,'Arista en el hueco',"U R U' R' U R U' R' U R U' R'"],
    [33,'Arista en el hueco',"U' R U' R' U2 R U' R'"],
    [34,'Arista en el hueco',"U R U R' U2 R U R'"],
    [35,'Arista en el hueco',"U' R U R' U F' U' F"],
    [36,'Arista en el hueco',"U F' U' F U' R U R'"],
    [37,'Ambas en el hueco',"R2 U2 F R2 F' U2 R' U R'"],
    [38,'Ambas en el hueco',"R U' R' U' R U R' U2 R U' R'"],
    [39,'Ambas en el hueco',"R U' R' U R U2 R' U R U' R'"],
    [40,'Ambas en el hueco',"r U' r' U2 r U r' R U R'"],
    [41,'Ambas en el hueco',"R U' R' r U' r' U2 r U r'"]
  ];

  /* OLL reducido (2-look): 3 de aristas + 7 de cruz */
  var OLL_REDUCED = [
    { id: 'ollr-punto', name: 'Punto', group: 'Aristas', alg: "F R U R' U' F' f R U R' U' f'",
      note: 'Ninguna arista amarilla mira hacia arriba. Haces la secuencia de la línea y la de la L seguidas y sale la cruz.' },
    { id: 'ollr-l', name: 'Forma L', group: 'Aristas', alg: "f R U R' U' f'",
      note: 'Dos aristas amarillas vecinas forman una L. Colócala como en el dibujo (atrás e izquierda) y aplica el algoritmo.' },
    { id: 'ollr-linea', name: 'Línea', group: 'Aristas', alg: "F R U R' U' F'",
      note: 'Dos aristas amarillas opuestas forman una línea. Ponla horizontal, de izquierda a derecha.' }
  ];

  var TRIGGERS = [
    ['Sexy move', "R U R' U'", 'El disparador más usado: aparece dentro de muchísimos algoritmos.'],
    ['Sexy move inverso', "U R U' R'", 'El mismo gesto empezando por U.'],
    ['Sledgehammer', "R' F R F'", 'Compañero habitual del sexy move (OLL 33 es sexy + sledgehammer).'],
    ['Hedgeslammer', "F R' F' R", 'El sledgehammer al revés.'],
    ['Sexy con F', "F R U R' U' F'", 'Es el OLL 45 y la base del OLL reducido de aristas.'],
    ['Sune', "R U R' U R U2 R'", 'OLL 27; también sirve para orientar esquinas en el reducido.']
  ];

  /* Ortega 2x2: paso 1 cara (intuitivo), paso 2 OLL (7 casos),
     paso 3 PBL (5 casos estándar). Algoritmos estándar (J Perm),
     verificados con el motor de cubo en herramientas/verificar.js.
     Convención: cara blanca abajo ya hecha, amarillo arriba. */
  var ORTEGA_OLL = [
    { id: 'ortega-oll-sune', name: 'Sune', group: '1 esquina amarilla arriba', alg: "R U R' U R U2 R'",
      note: 'Una sola esquina amarilla mira hacia arriba: ponla delante a la izquierda y haz Sune. Es el mismo que en el 3x3.' },
    { id: 'ortega-oll-antisune', name: 'Anti-Sune', group: '1 esquina amarilla arriba', alg: "R U2 R' U' R U' R'",
      note: 'Una sola esquina amarilla mira hacia arriba, pero el caso es el espejo del Sune: en el dibujo queda delante a la derecha.' },
    { id: 'ortega-oll-h', name: 'H · doble faro', group: '0 esquinas amarillas arriba', alg: "R2 U2 R U2 R2",
      note: 'Ninguna esquina amarilla arriba y faros amarillos delante y detrás. Solo 5 movimientos: en el 2x2 es mucho más corto que en el 3x3.' },
    { id: 'ortega-oll-pi', name: 'Pi', group: '0 esquinas amarillas arriba', alg: "F R U R' U' R U R' U' F'",
      note: 'Ninguna esquina amarilla arriba y faros amarillos solo a la izquierda, como en el dibujo.' },
    { id: 'ortega-oll-u', name: 'U · faros', group: '2 esquinas amarillas arriba', alg: "F R U R' U' F'",
      note: 'Dos esquinas amarillas arriba detrás y los faros amarillos mirándote delante. Es el algoritmo A del 3x3.' },
    { id: 'ortega-oll-t', name: 'T · camaleón', group: '2 esquinas amarillas arriba', alg: "R U R' U' R' F R F'",
      note: 'Dos esquinas amarillas arriba a la derecha, como en el dibujo. Sexy move + sledgehammer.' },
    { id: 'ortega-oll-l', name: 'L · pajarita', group: '2 esquinas amarillas arriba', alg: "F R' F' R U R U' R'",
      note: 'Dos esquinas amarillas arriba en diagonal, como en el dibujo.' }
  ];

  /* PBL: cada capa puede estar resuelta, necesitar un intercambio
     adyacente (una barra: un lateral con dos pegatinas iguales) o uno
     diagonal (sin barras). Los 5 casos estándar cubren todo: si solo
     falla la capa de abajo, o arriba diagonal y abajo adyacente, se
     gira el cubo entero (x2) y se usa el caso equivalente. */
  var ORTEGA_PBL = [
    { id: 'ortega-pbl-adj-u', name: 'Adyacente arriba', group: 'Capa de abajo resuelta', alg: "R U R' U' R' F R2 U' R' U' R U R' F'",
      note: 'Abajo ya está bien y arriba dos esquinas vecinas están intercambiadas: pon la barra a la izquierda, como en el dibujo, y haz el T perm de siempre.' },
    { id: 'ortega-pbl-diag-u', name: 'Diagonal arriba', group: 'Capa de abajo resuelta', alg: "F R U' R' U' R U R' F' R U R' U' R' F R F'",
      note: 'Abajo ya está bien y arriba dos esquinas en diagonal están intercambiadas (sin barra arriba): Y perm desde cualquier ángulo.' },
    { id: 'ortega-pbl-adj-adj', name: 'Adyacente / adyacente', group: 'Las dos capas', alg: "R2 U' B2 U2 R2 U' R2",
      note: 'Barra arriba y barra abajo: pon las dos barras delante, como en el dibujo (en la tarjeta se ven las dos capas).' },
    { id: 'ortega-pbl-adj-diag', name: 'Adyacente / diagonal', group: 'Las dos capas', alg: "R U' R F2 R' U R'",
      note: 'Barra arriba y sin barra abajo: pon la barra de arriba delante. Si es al revés (diagonal arriba, barra abajo), gira el cubo entero (x2) y es este mismo caso.' },
    { id: 'ortega-pbl-diag-diag', name: 'Diagonal / diagonal', group: 'Las dos capas', alg: "R2 F2 R2",
      note: 'Sin barras ni arriba ni abajo. Solo 3 movimientos y vale desde cualquier ángulo.' }
  ];


  /* Square-1 principiante (método por pasos tipo Vandenbergh/Basic Lars):
     1 forma cúbica con la estrella de 6 esquinas, 2 separar colores de
     esquinas, 3 separar colores de aristas, 4 permutar esquinas,
     5 permutar aristas, 6 paridad y capa media. Notación (a,b) / :
     a/b son unidades de 30° de la capa de arriba/abajo y / es el corte.
     Verificado con el modelo de sq1.js en herramientas/verificar.js. */
  var SQUARE1 = [
    { id:'sq1-forma-08', level:'sq1-forma', name:'Estrella · 0+8', group:'Huecos entre las 2 esquinas de arriba',
      alg:'/ (2,4) / (-2,-1) / (3,3) /',
      note:'Estrella de 6 esquinas abajo y arriba las 8 aristas seguidas en un solo hueco, como en el dibujo. Al terminar, las dos capas son cuadrados.' },
    { id:'sq1-forma-44', level:'sq1-forma', name:'Estrella · 4+4', group:'Huecos entre las 2 esquinas de arriba',
      alg:'/ (2,2) / (0,-1) / (3,3) /',
      note:'Estrella abajo y arriba 4 aristas en cada hueco entre las dos esquinas, como en el dibujo.' },
    { id:'sq1-forma-26', level:'sq1-forma', name:'Estrella · 2+6', group:'Huecos entre las 2 esquinas de arriba',
      alg:'/ (-4,-2) / (-1,4) / (-3,0) /',
      note:'Estrella abajo y arriba un hueco con 2 aristas y el otro con 6, como en el dibujo.' },
    { id:'sq1-forma-35', level:'sq1-forma', name:'Estrella · 3+5', group:'Huecos entre las 2 esquinas de arriba',
      alg:'/ (4,0) / (1,2) / (3,-2) / (2,1) / (0,3) /',
      note:'Estrella abajo y arriba un hueco con 3 aristas y el otro con 5, como en el dibujo.' },
    { id:'sq1-forma-17', level:'sq1-forma', name:'Estrella · 1+7', group:'Huecos entre las 2 esquinas de arriba',
      alg:'/ (2,0) / (1,2) / (3,-2) / (2,1) / (0,3) /',
      note:'Estrella abajo y arriba un hueco con 1 arista y el otro con 7, como en el dibujo.' },
    { id:'sq1-co-una', level:'sq1-co', name:'Intercambiar 1 esquina', group:'Separar colores',
      alg:'(1,0) / (3,0) / (-1,0)',
      note:'Una esquina blanca arriba y una amarilla abajo, colocadas como en el dibujo: se intercambian y el resto de esquinas se queda en su capa. Repite hasta que arriba solo haya esquinas amarillas y abajo blancas.' },
    { id:'sq1-co-mitades', level:'sq1-co', name:'Intercambiar las mitades derechas', group:'Separar colores',
      alg:'(1,0) / (-1,0)',
      note:'Dos esquinas de cada color en la capa contraria, en la mitad derecha como en el dibujo: un solo corte las intercambia todas.' },
    { id:'sq1-eo-una', level:'sq1-eo', name:'Intercambiar 1 arista', group:'Separar colores',
      alg:'(1,0) / (3,0) / (3,0) / (-1,-1) / (-2,1) / (-3,0) / (-1,0)',
      note:'Una arista blanca arriba (a la derecha en el dibujo) y una amarilla abajo (detrás): se intercambian sin sacar las esquinas de su capa. Repite con cada pareja.' },
    { id:'sq1-eo-m2', level:'sq1-eo', name:'M2 · intercambiar 2 aristas', group:'Separar colores',
      alg:'(1,0) / (-1,-1) / (0,1)', quick:'M2',
      note:'Dos aristas de cada color en la capa contraria, enfrentadas como en el dibujo: el M2 las intercambia a la vez. Este gesto vuelve en el paso 5.' },
    { id:'sq1-cp-adyacente', level:'sq1-cp', name:'Esquinas vecinas', group:'Faros',
      alg:'/ (-3,0) / (3,3) / (0,-3) /',
      note:'Faros (dos pegatinas laterales iguales) detrás en las dos capas, como en el dibujo: intercambia las dos esquinas delanteras de arriba y las dos de abajo.' },
    { id:'sq1-cp-diagonal', level:'sq1-cp', name:'Esquinas en diagonal', group:'Sin faros',
      alg:'/ (3,-3) / (-3,3) /',
      note:'Sin faros en ninguna capa: intercambia una pareja diagonal de esquinas en cada capa. Si solo una capa tiene faros, usa primero el de vecinas y vuelve a mirar.' },
    { id:'sq1-ep-adyacente', level:'sq1-ep', name:'Aristas vecinas', group:'Intercambiar parejas',
      alg:'(-2,0) / (3,0) / (-1,-1) / (-2,1) / (2,0)',
      note:'Intercambia las dos aristas traseras de arriba y las dos traseras de abajo, como en el dibujo. Gira cada capa para poner detrás la pareja que quieras intercambiar y repite.' },
    { id:'sq1-ep-opuestas', level:'sq1-ep', name:'Aristas opuestas', group:'Intercambiar parejas',
      alg:'(1,0) / (-1,-1) / (0,1) (6,0) (1,0) / (-1,-1) / (0,1) (6,0)', quick:'M2 · (6,0) · M2 · (6,0)',
      note:'Intercambia las aristas delantera y trasera en las dos capas, como en el dibujo. Es el M2 del paso 3, media vuelta arriba y otra vez M2.' },
    { id:'sq1-paridad', level:'sq1-final', name:'Paridad', group:'Final',
      alg:'/ (-3,0) / (0,3) / (0,-3) / (0,3) / (2,0) / (0,2) / (-2,0) / (4,0) / (0,-2) / (0,2) / (-1,4) / (0,-3) / (0,3)',
      note:'Solo quedan dos aristas vecinas intercambiadas arriba (delantera y derecha en el dibujo) y todo lo demás resuelto: eso es la paridad. Hazlo tal cual y termina de colocar las aristas con el paso 5 si hace falta.' },
    { id:'sq1-centro', level:'sq1-final', name:'Girar la capa media', group:'Final',
      alg:'(1,0) / (-6,0) / (-6,0) / (5,0)',
      note:'Todo resuelto pero la capa media está girada (el rectángulo pequeño queda a la derecha en vez de a la izquierda): esta secuencia la gira sin mover ninguna pieza.' }
  ];

  /* Skewb principiante en 3 pasos, notación WCA de esquina fija
     (amarillo arriba, verde delante, esquina amarillo-verde-naranja
     arriba-delante-derecha sin moverse nunca):
     1 primera capa amarilla intuitiva (centro + 4 esquinas),
     2 esquinas blancas de abajo con el sledgehammer
       S = R' B R B' y su inverso,
     3 centros: bajar el blanco con un ciclo de 3 centros
       (dos sledgehammers seguidos) y laterales U/H.
     Verificado con el modelo de skewb.js en herramientas/verificar.js:
     cada setup produce el patrón del diagrama y el algoritmo lo
     resuelve sin romper lo anterior; además el procedimiento de los
     pasos 2 y 3 resuelve los 540 estados posibles tras la primera
     capa (enumeración completa del espacio de estados). */
  var SKEWB = [
    { id:'skewb-capa-centro', level:'skewb-capa', name:'Centro amarillo arriba', group:'Ejemplos de inserción',
      alg:'U',
      note:'El centro amarillo está detrás y arriba hay uno rojo: un giro U lo sube. Hazlo antes de colocar las esquinas amarillas; la esquina fija amarillo-verde-naranja no se mueve con ningún giro.' },
    { id:'skewb-capa-derecha', level:'skewb-capa', name:'Última esquina · derecha', group:'Ejemplos de inserción',
      alg:'R',
      note:'Solo falta la esquina amarillo-azul-naranja de arriba-derecha-detrás: está abajo-delante-derecha con el amarillo mirando delante, y un giro R la sube a su sitio.' },
    { id:'skewb-capa-izquierda', level:'skewb-capa', name:'Última esquina · izquierda', group:'Ejemplos de inserción',
      alg:'L',
      note:'Solo falta la esquina amarillo-verde-rojo de arriba-izquierda-delante: está abajo-izquierda-detrás con el amarillo mirando detrás, y un giro L la sube.' },
    { id:'skewb-capa-trasera', level:'skewb-capa', name:'Última esquina · trasera', group:'Ejemplos de inserción',
      alg:'B',
      note:'Solo falta la esquina amarillo-azul-rojo de arriba-izquierda-detrás: está abajo-derecha-detrás con el amarillo mirando a la derecha. El giro B es el de la esquina oculta de abajo-izquierda-detrás.' },
    { id:'skewb-capa-tres', level:'skewb-capa', name:'Última esquina · en tres giros', group:'Ejemplos de inserción',
      alg:"U' L' U",
      note:'Falta la de arriba-derecha-detrás, pero su esquina está abajo-izquierda-detrás con el amarillo mirando a la izquierda: U\' la acerca, L\' la inserta y U devuelve el centro amarillo arriba.' },
    { id:'skewb-esquinas-faros-derecha', level:'skewb-esquinas', name:'Ninguna blanca abajo · faros a la derecha', group:'Sledgehammer',
      alg:"R' B R B'", quick:'Sledgehammer',
      note:'Ninguna pegatina blanca mira hacia abajo y a la derecha hay dos blancas seguidas (faros). Pon los faros a la derecha, como en el dibujo, y haz el sledgehammer: las 4 esquinas blancas quedan abajo sin tocar la capa amarilla.' },
    { id:'skewb-esquinas-faros-izquierda', level:'skewb-esquinas', name:'Ninguna blanca abajo · faros a la izquierda', group:'Sledgehammer',
      alg:"B R' B' R", quick:'Sledgehammer inverso',
      note:'Ninguna blanca mira hacia abajo y los faros blancos están a la izquierda: es el caso espejo, se resuelve con el sledgehammer al revés. Si los faros quedan delante o detrás, gira el cubo entero (y) hasta ponerlos a un lado.' },
    { id:'skewb-esquinas-diagonal', level:'skewb-esquinas', name:'Dos blancas abajo en diagonal', group:'Sledgehammer',
      alg:"R' B R B' y R' B R B'", quick:'Sledge · y · Sledge',
      note:'Dos blancas ya miran hacia abajo en diagonal y las otras dos miran delante y a la izquierda, como en el dibujo: sledgehammer, gira el cubo entero un cuarto (y) y otro sledgehammer. En general, un sledgehammer te lleva al caso de ninguna blanca abajo y el segundo lo termina.' },
    { id:'skewb-centros-blanco-detras', level:'skewb-centros', name:'Bajar el blanco · desde detrás', group:'Ciclo de 3 centros',
      alg:"R' B R B' L' U R U'", quick:'Sledge + sledge izquierdo',
      note:'Esquinas resueltas y solo quedan centros: el blanco está detrás, el verde abajo y el azul delante. Dos sledgehammers seguidos ciclan esos 3 centros sin tocar ninguna esquina. Gira el cubo (y) hasta que el centro blanco quede detrás y hazlo para bajarlo.' },
    { id:'skewb-centros-blanco-delante', level:'skewb-centros', name:'Bajar el blanco · desde delante', group:'Ciclo de 3 centros',
      alg:"L' U R U' R' B R B'", quick:'Sledge izquierdo + sledge',
      note:'El centro blanco está delante, el azul abajo y el verde detrás: el mismo ciclo de 3 centros en el otro sentido, empezando por el sledgehammer izquierdo.' },
    { id:'skewb-centros-u', level:'skewb-centros', name:'U · laterales', group:'Centros laterales',
      alg:"z R' B R B' L' U R U' z'", quick:'z · ciclo de 3 · z\'',
      note:'Amarillo y blanco ya están en su sitio y quedan 3 centros laterales ciclando (delante, derecha y detrás en el dibujo; el de la izquierda está bien). Tumba el cubo a la derecha (z), haz el ciclo de 3 centros y vuelve (z\'). Gira el cubo (y) hasta que el centro lateral bueno quede a la izquierda.' },
    { id:'skewb-centros-u-inverso', level:'skewb-centros', name:'U · laterales inverso', group:'Centros laterales',
      alg:"z L' U R U' R' B R B' z'", quick:'z · ciclo inverso · z\'',
      note:'Los 3 centros laterales ciclan en el sentido contrario: tumba el cubo (z), ciclo de 3 en el otro sentido y vuelve (z\').' },
    { id:'skewb-centros-h', level:'skewb-centros', name:'H · laterales', group:'Centros laterales',
      alg:"R' B R B' U R' U' L R' B R B'", quick:'Sledge · inverso izquierdo · sledge',
      note:'Los 4 centros laterales están intercambiados en parejas opuestas: delante con detrás y derecha con izquierda. Tres sledgehammers y queda resuelto; a mitad de camino las esquinas se tuercen, pero al final vuelven a su sitio.' }
  ];

  global.CubeData = {
    OLL_GROUPS: OLL_GROUPS, OLL: OLL,
    PLL_GROUPS: PLL_GROUPS, PLL: PLL,
    F2L_GROUPS: F2L_GROUPS, F2L: F2L,
    OLL_REDUCED: OLL_REDUCED, TRIGGERS: TRIGGERS,
    ORTEGA_OLL: ORTEGA_OLL, ORTEGA_PBL: ORTEGA_PBL,
    SQUARE1: SQUARE1, SKEWB: SKEWB
  };
})(typeof window !== 'undefined' ? window : globalThis);
