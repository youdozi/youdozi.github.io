---
{
  "title": "Cómo usar PixelCore para iluminar escenas de pixel art con un agente de IA",
  "description": "Descubre cómo el motor WebGL2 de PixelCore combina las capas y la iluminación, y prueba un prompt para crear un bucle de seis segundos en una parada de autobús después de la lluvia.",
  "language": "es",
  "translationKey": "2026-12-07-pixelcore-guide",
  "routeSlug": "2026-12-07-pixelcore-guide",
  "kind": "post",
  "publishedAt": "2026-12-07T18:36:21+09:00",
  "categories": [
    "ai"
  ],
  "tags": [
    "pixelcore",
    "pixel-art",
    "ai-agent"
  ],
  "reviewedAt": "2026-12-07",
  "reviewStatus": "source-audited",
  "reviewScope": "Alcance de la verificación. Contrasté el README, el punto de entrada del motor y los scripts de grabación y de comprobación del entorno en el commit indicado de xikhar/pixelcore. El prompt de la parada de autobús es un ejemplo. No instalé la habilidad ni rendericé una escena nueva.",
  "reviewSources": [
    "https://github.com/xikhar/pixelcore",
    "https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/skills/pixelcore/assets/engine/pixelcore.js",
    "https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/skills/pixelcore/assets/gallery/source/render-passes-sheet.png",
    "https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/README.md",
    "https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/skills/pixelcore/scripts/record.mjs",
    "https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/skills/pixelcore/scripts/shot.mjs",
    "https://github.com/xikhar/pixelcore/tree/d6ed15e496217985402e6ef0f6c37bb6d35d7b42",
    "https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/skills/pixelcore/assets/engine/gfx/renderer.js",
    "https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/skills/pixelcore/scripts/selftest.mjs",
    "https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/skills/pixelcore/scripts/harness.mjs"
  ]
}
---

En una noche lluviosa se enciende la lámpara de la parada de autobús y su luz se refleja en un charco. Al mover la cámara, el cartel cercano y los edificios lejanos pasan a distinta velocidad. **PixelCore es una habilidad de código abierto que permite crear escenas de pixel art como esta con un agente de programación de IA.** Incluye instrucciones, un motor de renderizado WebGL2 y herramientas de captura para crear imágenes fijas, animaciones en bucle y pequeños juegos de navegador. [Repositorio oficial de PixelCore](https://github.com/xikhar/pixelcore)

## Divide la escena en capas, superficies, luz y movimiento

Para hacer la escena de la parada, empieza por dar profundidades distintas al cartel del primer plano, al refugio del plano medio y a los edificios del fondo. Si al mover la cámara el cartel cercano se desplaza más en la pantalla, la escena gana profundidad. Define luego la forma del techo y el suelo, y elige materiales adecuados para las superficies cuyo aspecto cambia con la luz, como el pavimento mojado.

El motor combina la iluminación y las sombras a partir del color, la orientación, la profundidad y la emisión de luz de las superficies. Después ajusta los colores finales a la paleta elegida. Así, al mover la lámpara, el motor puede recalcular la iluminación en toda la escena. La galería oficial muestra en una sola lámina de pases de renderizado el color base, la orientación de las superficies, la profundidad, la emisión, la iluminación y el fotograma final. [Punto de entrada del motor](https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/skills/pixelcore/assets/engine/pixelcore.js) · [Ejemplo de pases de renderizado](https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/skills/pixelcore/assets/gallery/source/render-passes-sheet.png)

![Capas, superficies, luz y movimiento → Color, orientación, profundidad y emisión → Combinar iluminación y sombras → Fotograma final con la paleta elegida.](/assets/img/architecture/pixelcore-guide-es.svg)

## Primer ejercicio · Una parada nocturna en un bucle de seis segundos

El README oficial indica cómo instalar la habilidad en el proyecto actual con el siguiente comando. Para ver el resultado necesitas un navegador compatible con WebGL2. Los scripts de captura y grabación usan Node.js 22 o posterior y Chrome o Chromium. Con `ffmpeg` puedes generar un MP4 o un GIF. Si no está disponible, el grabador guarda una secuencia de fotogramas PNG. [Instalación y requisitos](https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/README.md) · [Script de grabación](https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/skills/pixelcore/scripts/record.mjs)

```bash
npx skills add xikhar/pixelcore
```

Para empezar, **una escena con una luz y un movimiento en bucle** es más fácil de manejar que un juego completo. Indica en el prompt la resolución, la composición, el elemento que quieres animar y los formatos de entrega.

```text
Crea con PixelCore una escena de pixel art de 320×180 píxeles
y una animación en bucle de seis segundos.

La escena transcurre en una pequeña parada de autobús de noche,
justo después de la lluvia. Pon un cartel en primer plano, la parada
y un charco en el plano medio, y edificios al fondo. Usa tonos azul marino
oscuro para el fondo y haz que la luz naranja de la parada se refleje
sobre el suelo mojado.

Mantén la cámara fija y haz que el agua ondule suavemente.
Evita saltos en la luz o el agua cuando el bucle vuelva a empezar
al cabo de seis segundos.

Entrega un HTML que pueda abrir en el navegador y un PNG representativo.
Si hay ffmpeg, crea también un MP4.
```

Primero, comprueba en un fotograma fijo **qué parte del suelo ilumina la lámpara y dónde aparece el reflejo**. Después reproduce varias veces la transición del final al principio. Si las ondas o el brillo cambian de golpe en ese punto, ajusta primero el período de esa animación. `shot.mjs` de PixelCore puede capturar un fotograma y las imágenes de los distintos pases de iluminación. `record.mjs` graba fotogramas a intervalos regulares. [Script de captura](https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/skills/pixelcore/scripts/shot.mjs) · [Script de grabación](https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/skills/pixelcore/scripts/record.mjs)

Si quieres usar PixelCore para un juego, puedes empezar con **un prototipo de una sola pantalla para definir la iluminación y el movimiento**. Una vez fijado el ambiente, es fácil comparar variantes del color de la lámpara, las sombras y las ondas dentro de la misma escena. Si añades controles de personaje, juega para comprobar las teclas, el movimiento y las colisiones, además del aspecto de los fotogramas.

*Alcance de la verificación. Contrasté el README, el punto de entrada del motor y los scripts de grabación y de comprobación del entorno en el commit indicado de `xikhar/pixelcore`. El prompt de la parada de autobús es un ejemplo. No instalé la habilidad ni rendericé una escena nueva.* [Commit revisado](https://github.com/xikhar/pixelcore/tree/d6ed15e496217985402e6ef0f6c37bb6d35d7b42)
