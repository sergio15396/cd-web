# CyberDungeon · web

Web del juego CyberDungeon: exploración y combate por turnos en un complejo corporativo lleno de monstruos cibernéticos.

Rediseño de [cyberdungeon-web](https://github.com/sergio15396/cyberdungeon-web).

## Qué hay

- **Recorrido 3D:** el tablero real del juego (50 × 30 casillas) extruido con Three.js: muros a una sola altura, las 80 salas con sus puertas y su carta boca abajo, y las fichas de Runner, Hacker y Ex-Op en el Main Hall, en una planta alta de su edificio, cuyo contorno sigue el del tablero original con sus salientes y su muesca (con acceso a la calle) dentro de una ciudad a su misma escala: edificios de planta variada (en L, achaflanados, en U, escalonados y torres con retranqueos), avenidas con pasos de cebra y líneas de detención, tráfico que cede el paso y guarda distancias, gente por las aceras, portales, farolas, neones y azoteas con barandilla, caseta, depósitos, placas, antenas y chimeneas con humo denso e irregular. Sin sombras proyectadas sobre el tablero. Al hacer scroll, la cámara baja al hall y la carta de Aegis se levanta en su sala. El scroll es nativo y la escena solo se dibuja cuando cambia.
- **Operativos:** selector con el arte de cada personaje, sus medidores de movimiento y objetivo, y su habilidad.
- **Combate:** cómo se resuelve una tirada en cuatro pasos, con la carta de Oracle (nivel 4, pide un 9 al Runner), dados 3D que el visitante lanza con un botón y la tabla de penalización.
- **Monstruos:** los 24 monstruos por nivel, con el código del mazo (M-01…M-06) en su color; las cartas se dan la vuelta al elegir nivel y al pulsarlas.
- **Reglas:** movimiento, tesoros, salas, tablero, interfaz y multijugador, al día con las reglas de [cd-game](https://github.com/sergio15396/cd-game) (emboscadas, botín y salida dorada, salas comunes, chat y stickers).

- **Movimiento:** indicador de progreso tipo ascensor, operativos que cambian con el scroll, titulares que se decodifican, una losa de color que viaja de izquierda a derecha con cada operativo y cartas que se reparten.

- **Música:** tema synthwave oscuro original (112 BPM, a medio camino entre synthwave y darksynth), generado por síntesis para esta web (sin muestras ni material de terceros, libre de derechos). Suena al 20 % desde la primera pulsación o tecla, en bucle sin corte; en la barra de navegación hay un botón para silenciarla y un control de volumen (en el móvil, el altavoz abre un panel con ambos), y la elección se recuerda.

## Accesibilidad y rendimiento

- Sin WebGL o sin JavaScript se ve el tablero como imagen y todo el contenido.
- Con movimiento reducido, la cámara salta entre escenas fijas en lugar de volar.
- Imágenes en WebP (de 68 MB a menos de 2 MB) y fuentes servidas desde el propio sitio.

## Estructura

```
index.html
css/   tokens.css (colores y tipografía), base.css, styles.css
js/    world.js (escena 3D), operatives3d.js (las fichas), textures.js (texturas procedurales), city.js (la ciudad), map.js (tablero, salas, puertas y muros), main.js (menú, bestiario, tirada, reglas)
img/   cartas/, operativos/, tablero.webp
vendor/three.module.min.js y vendor/addons/ (Three.js r170: postprocesado y entorno)
fonts/ Archivo (variable, ancho y peso; OFL)
```

Es un sitio estático: se puede publicar tal cual en GitHub Pages o cualquier hosting. Para probarlo en local hace falta un servidor (los módulos JS no cargan desde `file://`):

```
python3 -m http.server 8000
```

## Equipo

- Juan Martín
- Sergio Reyes
