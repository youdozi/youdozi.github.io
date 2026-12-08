---
{
  "title": "¿Cómo confiar en el código Rust escrito por IA? Verificación formal con Google Anneal",
  "description": "Cómo relaciona Google Anneal el código Rust con las pruebas de Lean 4, por qué hay que revisar la especificación y qué admite la versión alfa.",
  "language": "es",
  "translationKey": "2026-12-09-google-anneal-formal-verification",
  "routeSlug": "2026-12-09-google-anneal-formal-verification",
  "kind": "post",
  "publishedAt": "2026-12-09T08:31:28+09:00",
  "categories": [
    "rust"
  ],
  "tags": [
    "rust",
    "anneal",
    "formal-verification",
    "lean",
    "ai"
  ],
  "reviewedAt": "2026-12-09",
  "reviewStatus": "source-audited",
  "reviewScope": "Se contrastaron el README, la guía de la versión alfa, la arquitectura y los principios de verificación y el modelo de amenazas con el commit 874f2bb del repositorio oficial de Google. Los resultados de zero() proceden de la guía oficial. El ejemplo no se ejecutó por separado.",
  "reviewSources": [
    "https://github.com/google/anneal/tree/874f2bbef8c60b04f6475f862fef9338689ced97",
    "https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/docs/alpha.md#try-a-proof",
    "https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/docs/how-anneal-earns-trust.md",
    "https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/THREAT_MODEL.md",
    "https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/PRINCIPLES.md",
    "https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/docs/alpha.md",
    "https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/docs/alpha.md#stage-0--mir-profile-v1-supported-vs-refused"
  ]
}
---

Imagina que le pides a una IA que escriba una función que reciba dos números y devuelva el mayor. La función supera las pruebas con todas las entradas que has usado. ¿Qué más haría falta para confirmar que cumple el requisito con cualquier entrada posible?

**Anneal**, que Google ha publicado como una versión alfa de código abierto, permite plantear esa pregunta sobre código Rust. Usa Lean 4 para comprobar que la función verificada no presenta comportamiento indefinido y cumple las condiciones que establece el desarrollador. La IA puede ayudar a elaborar la prueba y el núcleo de Lean comprueba su validez. [Repositorio oficial de Google Anneal](https://github.com/google/anneal/tree/874f2bbef8c60b04f6475f862fef9338689ced97)

## ¿Qué ocurre si cambia la función y se conserva la prueba?

La guía oficial incluye un ejemplo que demuestra que `zero()` devuelve `0`. Esta es la función Rust que se incluye en el ejemplo.

```rust
pub fn zero() -> u64 {
    0
}
```

La guía oficial verifica el ejemplo con versiones fijas de las herramientas en Linux x86-64. Después propone cambiar el valor devuelto a `1` y volver a comprobar la misma especificación y la misma prueba. Según la guía, el código original supera la verificación de la función y el modificado da `[FAIL]` (código de salida `1`). El enunciado que se debe demostrar incorpora el comportamiento de la función extraído del código fuente. [Ejemplo de la guía oficial de la versión alfa](https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/docs/alpha.md#try-a-proof)

![Anneal captura MIR del código Rust de zero() y vuelve a comprobar la misma especificación y prueba en Lean 4. Devolver 0 supera la verificación. Devolver 1 hace que falle.](/assets/img/architecture/google-anneal-verification-es.svg)

Anneal captura **MIR**, la representación intermedia del compilador de Rust, y la convierte a un formato que Lean puede manejar. Comprueba la prueba frente a la especificación a partir de las bifurcaciones y operaciones que interpreta el compilador. Para que el núcleo acepte la prueba, esta tiene que demostrar ese enunciado. Una explicación convincente o un resultado favorable comunicado por la propia IA no bastan para superar la verificación. [Arquitectura de verificación de Anneal](https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/docs/how-anneal-earns-trust.md)

## Aunque la prueba sea válida, las personas deben revisar la especificación

Volvamos a la función que debe devolver el máximo. Si la especificación solo dice **«el resultado es una de las dos entradas»**, también la cumple una función que devuelve siempre la primera entrada. Para expresar el comportamiento deseado hace falta añadir **«el resultado es mayor o igual que cada una de las entradas»**. Si tanto la implementación como la especificación se encargan a la IA, hay que revisar si la prueba pasa y si la especificación recoge el requisito original. [Especificaciones débiles en el modelo de amenazas de Anneal](https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/THREAT_MODEL.md)

La validez de la prueba también depende de las premisas del verificador. El código que captura MIR debe ser correcto, y el modelo del comportamiento de Rust empleado en Lean debe corresponder al código verificado. Anneal registra los componentes cuya corrección da por sentada y sus supuestos en el registro de auditoría de la **base de computación de confianza (TCB)**. Al consultar el resultado se puede ver qué funciones y opciones de compilación se comprobaron y de qué supuestos dependió la verificación. Según la documentación oficial, la función para informar automáticamente de todo lo que requiere revisión humana sigue en desarrollo. [Principios de verificación del proyecto](https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/PRINCIPLES.md) · [Guía de la versión alfa](https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/docs/alpha.md)

## Para probarlo, empieza por una función pequeña

Según la consulta del 9 de diciembre de 2026, el perfil predeterminado de la versión alfa verifica un subconjunto de **código Rust escalar sin punteros en Linux x86-64**. Las funciones pequeñas con enteros o booleanos son un punto de partida. Un perfil experimental admite algunos usos de slices prestados y punteros sin procesar. La verificación rechaza las construcciones no admitidas. El proyecto aún no ha completado una auditoría independiente de seguridad de su TCB y desaconseja usar los resultados de la versión alfa como garantía de seguridad en producción. [Compatibilidad de la versión alfa](https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/docs/alpha.md#stage-0--mir-profile-v1-supported-vs-refused)

Si tu CI ya ejecuta pruebas y análisis estático, puedes probar Anneal con una función cuya **condición imprescindible se pueda expresar en una sola frase**. Fija esa condición en la especificación y comprueba si la prueba sigue pasando al cambiar la implementación. Así podrás indicar en la revisión qué se comprobó exactamente en el código que modificó la IA. [Lectura relacionada · Cómo mejorar la calidad del código Java escrito por IA](https://youdozi.github.io/ko/posts/2026-12-04-ai-java-code-quality/)

*Alcance de la revisión · Se contrastaron el README, la guía de la versión alfa, la arquitectura y los principios de verificación y el modelo de amenazas con el commit `874f2bb` del repositorio oficial de Google. Los resultados de `zero()` proceden de la guía oficial. El ejemplo no se ejecutó por separado.*
