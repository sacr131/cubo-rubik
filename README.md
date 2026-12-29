# Cubo de Rubik rápido v22 · minimalista — 3x3 CFOP, 2x2 Ortega, Square-1 y Skewb en tu PC y tu móvil

Web local para aprender a resolver el cubo más rápido. La primera pantalla son cuatro cubos grandes, 3×3, 2×2, Square-1 y Skewb: pulsa uno y entras en su página, con sus niveles y algoritmos. Arriba tienes siempre los cuatro cubos en miniatura para cambiar de cubo desde cualquier pantalla.

- **3×3 · CFOP**, por niveles: F2L intuitivo (los 41 casos), OLL con 2 algoritmos
  (A = F R U R' U' F' para la cruz y Sune/Anti-Sune para las esquinas,
  con los 3 casos de cruz y los 7 casos con la cruz hecha), OLL reducido, PLL reducido,
  PLL completo (21), OLL completo (57) y F2L avanzado (41).
- **2×2 · Ortega**: paso 1 cara intuitiva (sin algoritmos), paso 2 OLL
  (los 7 casos para hacer la cara amarilla) y paso 3 PBL (los 5 casos
  estándar para colocar las esquinas de las dos capas a la vez).
- **Square-1 · Principiante**, en 6 pasos: forma cúbica con la estrella
  de 6 esquinas (5 casos), separar colores de esquinas y de aristas,
  colocar esquinas y aristas, y paridad y capa media (15 casos).
  Se ve en 3D como un cubo normal que se deforma al girar y cortar,
  con el diagrama de las dos capas debajo como apoyo.
- **Skewb · Principiante**, en 3 pasos con la notación oficial de
  esquina fija (amarillo arriba, verde delante, la esquina
  amarillo-verde-naranja no se mueve nunca): primera capa amarilla
  intuitiva, esquinas blancas de abajo con el sledgehammer
  (R' B R B') y su inverso, y centros con un ciclo de 3 y los
  laterales U/H (13 casos). Se ve en 3D girando por las esquinas,
  con el diagrama de la cara debajo como apoyo.

## Cómo abrirla en Windows

1. Descomprime el ZIP: todo queda dentro de la carpeta cubo-rubik-pc-v22. Ábrela.
2. Haz doble clic en **`Abrir-Cubo-Rubik.bat`** — o directamente en `index.html`.
3. Se abre en tu navegador habitual. No hay que instalar nada.

Funciona sin conexión; solo necesitas internet para los enlaces a vídeos.
En PC se usa con ratón y teclado
(atajos: 1-9 secciones, / buscar, flechas y espacio en las animaciones).
En el móvil la misma web se adapta: barra inferior con Inicio,
Entrenador, Cronómetro y Solucionador, menú lateral con los niveles,
el progreso y el tema, selector de cubos arriba y todo tocable con
el dedo (arrastra los cubos 3D y las piezas del Square-1 sin que la
página se mueva).

## Qué incluye

- Ruta de aprendizaje por niveles con progreso. Al acabar un caso,
  la ficha y el entrenador te ofrecen el siguiente caso y el
  siguiente paso de la ruta (por ejemplo, de un OLL de Ortega al PBL).
- Los disparadores reconocidos (sexy move, sledgehammer, Sune...)
  van marcados solo con su color, sin el nombre dentro, en los
  algoritmos de toda la web (tarjetas, ficha, entrenador y
  solucionador), cada familia siempre con el mismo color, para
  leerlos por bloques. El nombre de cada color va aparte en una
  leyenda discreta (en cada nivel, bajo el algoritmo en ficha,
  entrenador y solucionador, y completa en Notación). En
  Square-1 el disparador es el M2.
- Cada caso con diagrama de reconocimiento, algoritmo, notas y
  animación 3D del cubo movimiento a movimiento (arrastra para girar la vista).
- Entrenador por cubo (solo salen casos del cubo en el que estás),
  con tutorial paso a paso para montar el caso en tu cubo físico
  desde resuelto, práctica cronometrada y repaso espaciado.
  «Otra vez» repite el mismo caso con otra orientación, puedes
  elegir qué casos o niveles practicar (se guarda por cubo),
  hay grupo de fallados con aciertos/fallos por caso, modo
  reconocimiento contra el reloj y racha de la sesión.
- Favoritos, notas personales, buscador y filtros por estado.
- **Solucionador automático** (también desde la página de cada cubo,
  que abre el de ese cubo): mete tu cubo deshecho con la cámara
  (3×3, 2×2 y Skewb: enseñas el cubo y lo vas girando, con la
  imagen en espejo para moverlo de forma natural, y cada cara se
  guarda sola al quedarse quieta y leerse bien, con corrección a
  mano después y botón de captura manual de respaldo; no hace falta
  encajarlo en el recuadro guía: la web localiza el cubo en la
  imagen aunque se vea pequeño o descentrado y lo marca con un
  recuadro) o a mano
  color a color en la plantilla (en Square-1, montando el cubo
  fantasma 3D capa a capa —abajo, centro y arriba— arrastrando
  las piezas en 3D de la bandeja; en Skewb, pintando el rombo y
  los triángulos de cada cara), y te da la solución óptima en 2×2 y en
  Skewb (11 movimientos como mucho), casi óptima en 3×3 (Kociemba,
  unos 21 movimientos como mucho) y de pocos cortes en Square-1,
  animada paso a paso en el 3D. Todo se
  calcula en tu PC, sin internet. Si el navegador no deja usar la
  cámara desde un archivo local, la entrada a mano da la misma solución.
- Cronómetro 3×3, 2×2, Square-1 y Skewb (mezclas en cada uno, tiempos guardados por separado),
  inspección opcional de 15 s, +2/DNF y medias ao5/ao12.
- Notación interactiva y disparadores.
- Tema claro/oscuro/automático y exportar/importar tu progreso en JSON.
- Diseño minimalista: lo básico a la vista y las explicaciones en desplegables
  «Más información». La velocidad 1× de la animación es tranquila
  (860 ms por movimiento); puedes subirla a 1,5× o 2× en cada reproductor.

## Tu progreso

Se guarda en el navegador de este PC (localStorage), en el perfil donde abras
la web. Usa siempre el mismo navegador para conservarlo y exporta una copia
de vez en cuando desde **Ajustes**.

## Convenciones

Blanco abajo, amarillo arriba, verde delante, naranja a la derecha, rojo a la izquierda.
Los algoritmos son los estándar y están verificados con un modelo de cubo:
cada uno resuelve su paso desde su caso, los 57 OLL, 21 PLL y 41 F2L
dan patrones todos distintos, y los 7 OLL + 5 PBL de Ortega resuelven
su paso sin deshacer la cara ya hecha. El Square-1 sigue el método
principiante por pasos y sus 15 algoritmos están verificados con un
modelo Square-1 propio (cada setup produce el patrón del diagrama y
el algoritmo lo resuelve sin romper lo anterior). El Skewb sigue el
método principiante en 3 pasos y sus 13 algoritmos están verificados
con un modelo Skewb propio; el procedimiento completo resuelve los
540 estados posibles tras la primera capa (enumeración completa del
espacio de estados, 3.149.280 posiciones).

## Archivos

- `index.html` — entrada (doble clic y listo)
- `styles.css` — diseño
- `cube.js` — motor del cubo
- `sq1.js` — motor del Square-1
- `skewb.js` — motor del Skewb
- `data.js` — biblioteca de algoritmos
- `solver-cube.js` — solucionador 3×3 (Kociemba) y 2×2 (óptimo)
- `solver-sq1.js` — solucionador Square-1
- `solver-skewb.js` — solucionador Skewb óptimo
- `camera.js` — detección de colores y captura automática por cámara
- `triggers.js` — detección de disparadores en los algoritmos
- `solver-ui.js` — pantalla del solucionador
- `app.js` — la aplicación
- `Abrir-Cubo-Rubik.bat` — lanzador para Windows
