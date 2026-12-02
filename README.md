# CyberDungeon · web

Web del juego CyberDungeon: exploración y combate por turnos en un complejo corporativo lleno de monstruos cibernéticos.

Rediseño de [cyberdungeon-web](https://github.com/sergio15396/cyberdungeon-web).

## Qué hay

- **Recorrido 3D:** el tablero real del juego (50 × 30 casillas), extruido con Three.js. Al hacer scroll, la cámara baja al Main Hall y entra en una sala donde gira la carta de Aegis. El scroll es nativo y la escena solo se dibuja cuando cambia.
- **Operativos:** Runner, Hacker y Ex-Op, con movimiento, objetivo y habilidad.
- **Tirada de prueba:** elige operativo, monstruo y bonificadores, y tira 2d6 contra la cifra real de la carta, con la probabilidad de victoria y la penalización si pierdes.
- **Bestiario:** los 24 monstruos por nivel, con la tirada objetivo de cada operativo. Pulsar una carta la lleva a la tirada.
- **Reglas:** movimiento, tesoros, salas, tablero, interfaz y multijugador.

## Accesibilidad y rendimiento

- Sin WebGL o sin JavaScript se ve el tablero como imagen y todo el contenido.
- Con movimiento reducido, la cámara salta entre escenas fijas en lugar de volar.
- Imágenes en WebP (de 68 MB a menos de 2 MB) y fuentes servidas desde el propio sitio.

## Estructura

```
index.html
css/   tokens.css (colores y tipografía), base.css, styles.css
js/    world.js (escena 3D), map.js (el tablero), main.js (menú, bestiario, tirada, reglas), monsters.js (cifras de las cartas)
img/   cartas/, operativos/, tablero.webp
vendor/three.module.min.js (Three.js r170)
fonts/ Tektur y Golos Text (OFL)
```

Es un sitio estático: se puede publicar tal cual en GitHub Pages o cualquier hosting. Para probarlo en local hace falta un servidor (los módulos JS no cargan desde `file://`):

```
python3 -m http.server 8000
```

## Equipo

- Juan Martín
- Sergio Reyes
