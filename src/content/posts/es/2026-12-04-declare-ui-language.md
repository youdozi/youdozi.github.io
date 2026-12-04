---
{
  "title": "Declare y las interfaces generadas por IA — ¿qué puede comprobar el compilador?",
  "description": "Un contador de clics muestra cómo Declare actualiza las propiedades dependientes y qué puede comprobar declare-verify en el comportamiento y la imagen.",
  "language": "es",
  "translationKey": "2026-12-04-declare-ui-language",
  "routeSlug": "2026-12-04-declare-ui-language",
  "kind": "post",
  "publishedAt": "2026-12-04T15:01:23+09:00",
  "categories": [
    "ai"
  ],
  "tags": [
    "frontend",
    "typescript",
    "testing"
  ],
  "reviewedAt": "2026-12-04",
  "reviewStatus": "source-audited",
  "reviewScope": "Se contrastaron la guía del lenguaje, el código del compilador y del entorno de ejecución, el ejemplo del calendario y la documentación del verificador en el commit 91a0be6. La revisión no incluyó la ejecución del ejemplo ni mediciones de rendimiento o accesibilidad.",
  "reviewSources": [
    "https://github.com/davidtemkin/declarelang",
    "https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/docs/declare.md",
    "https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/compiler/src/compile.ts",
    "https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/runtime/src/reactive.ts",
    "https://davidtemkin.github.io/declarelang/apps/calendar/",
    "https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/apps/calendar/calendar.declare",
    "https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/docs/operational/verify.md",
    "https://davidtemkin.github.io/declarelang/",
    "https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/docs/guide/19-accessibility.md",
    "https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/LICENSE"
  ]
}
---

La IA puede crear botones y pantallas rápidamente, pero todavía hay que comprobar qué elementos se actualizan cuando cambia el estado. Declare, creado por David Temkin, es un lenguaje específico para describir la estructura de una interfaz, su estado y las propiedades que dependen de él. La pantalla se describe en un archivo `.declare` y los eventos y cálculos se escriben en TypeScript. El compilador comprueba las relaciones declaradas en la interfaz. Otra herramienta maneja la aplicación en ejecución y comprueba su estado y su aspecto. [Repositorio de Declare](https://github.com/davidtemkin/declarelang)

## ¿Qué se actualiza al pulsar el botón?

Este contador parte del ejemplo de la guía del lenguaje. `App` es el elemento raíz y `count: number = 0` declara un estado numérico que empieza en cero. Los corchetes `[...]` agrupan las propiedades, los manejadores y los elementos hijos. `View` coloca el botón y el texto en vertical. En `onClick() { ... }`, las llaves contienen el código TypeScript que se ejecuta al pulsar el botón. En `text = { ... }`, contienen una expresión que lee `app.count` para formar el mensaje. [Contador de la guía del lenguaje](https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/docs/declare.md)

```declare
App [
    width = 400, height = 140,
    fill = darkslategray, textColor = whitesmoke,
    count: number = 0,
    col: View [
        x = center, y = center,
        layout: SimpleLayout [ axis = y, spacing = 14, align = center ],
        Button [
            label = "Sumar uno",
            onClick() { app.count = app.count + 1 }
        ],
        Text [
            text = { `Clics: ${app.count}` }
        ]
    ]
]
```

![Al pulsar el botón se ejecuta onClick y aumenta count en uno. El entorno de ejecución recalcula Text.text y muestra el nuevo total.](/assets/img/architecture/declare-counter-es.svg)

Con el primer clic, `count` pasa de cero a uno. El entorno de ejecución recalcula `Text.text` porque depende de ese valor, así que el mensaje esperado es «Clics: 1». La expresión de `text = { ... }` es una restricción (*constraint*) que mantiene el entorno de ejecución. Si la activación de otro botón o un mensaje de ayuda leen ese mismo estado, también se actualizan al cambiar el valor. Una vía usa las dependencias enlazadas de antemano por el compilador y otra sigue los valores que la expresión lee al ejecutarse. [Código del compilador](https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/compiler/src/compile.ts), [Código del entorno reactivo](https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/runtime/src/reactive.ts)

El calendario oficial utiliza el mismo modelo. Las vistas de día, semana, mes y año comparten una superficie por la que se puede desplazar y cambiar la escala de forma continua. En el contador, el estado cambia el mensaje. En el calendario, el estado del arrastre y el nivel de zoom cambian la posición y el intervalo visible. [Demo del calendario](https://davidtemkin.github.io/declarelang/apps/calendar/), [Código del calendario](https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/apps/calendar/calendar.declare)

## ¿Qué conviene comprobar después de compilar?

`declare-verify` ejecuta primero las comprobaciones de menor coste y se detiene en el primer fallo. Comprueba la sintaxis y los tipos antes de arrancar la aplicación. Si se proporcionan scripts, también puede comprobar el efecto de entradas reales y comparar estados de la pantalla. [Documentación de declare-verify](https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/docs/operational/verify.md)

| Etapa | Qué se comprueba |
| --- | --- |
| 1–3 Estructura, resolución de nombres y análisis | Errores de sintaxis, nombres sin resolver y errores de tipo, entre otros |
| 4 Arranque | Si aparece la pantalla inicial, si el texto visible se desborda o se recorta y si las zonas pulsables son demasiado pequeñas en modo táctil |
| 5 Comportamiento | Si los clics y arrastres del script llevan al estado esperado |
| 6 Comparación visual | Si los estados de pantalla indicados coinciden con las imágenes de referencia |

Que la aplicación arranque correctamente no indica si al arrastrar un evento a otro día también cambia la fecha guardada. Para comprobar ese requisito, se necesita un script de comportamiento. El script debe abrir las pantallas que no aparecen al inicio. El Inspector en vivo permite rastrear la expresión y las entradas que determinan un valor. Un problema detectado puede quedar registrado en un script de verificación para descubrir si reaparece. [Sitio oficial de Declare](https://davidtemkin.github.io/declarelang/)

## ¿En qué proyectos vale la pena probar Declare?

Una pequeña pantalla de ajustes o un prototipo interactivo con varias propiedades ligadas al mismo estado es un buen punto de partida. Elige un panel con un cambio de estado, controles de teclado y una disposición para pantallas estrechas. Comprueba si el mismo script sirve para verificar los tres aspectos después de un cambio hecho por IA. Antes de adoptar Declare en una aplicación, revisa el foco y el comportamiento del lector de pantalla en el motor de renderizado elegido. El proyecto admite DOM y Canvas y presenta WebGPU y macOS nativo como opciones experimentales. El repositorio usa la licencia MIT. [Repositorio de Declare](https://github.com/davidtemkin/declarelang), [Guía de accesibilidad](https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/docs/guide/19-accessibility.md), [Licencia MIT](https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/LICENSE)

El sitio oficial muestra una implementación del mismo encargo de compra de entradas con Declare y React. El proyecto publicó una única comparación, de modo que las cifras corresponden a esa tarea. Para evaluarlo en un equipo, conviene determinar qué requisitos se pueden convertir en comprobaciones y qué comportamientos se pueden volver a comprobar después de un cambio hecho por IA. [Sitio oficial de Declare](https://davidtemkin.github.io/declarelang/)

Se contrastaron la guía del lenguaje, el código del compilador y del entorno de ejecución, el ejemplo del calendario y la documentación del verificador en el commit 91a0be6. La revisión no incluyó la ejecución del ejemplo ni mediciones de rendimiento o accesibilidad.

Lectura relacionada — [Mejorar el código Java generado por IA](/es/posts/2026-12-04-ai-java-code-quality/)
