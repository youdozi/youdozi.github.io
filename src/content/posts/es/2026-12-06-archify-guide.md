---
{
  "title": "Cómo usar Archify para crear diagramas de arquitectura con respaldo en el código",
  "description": "Descubre cómo Archify v3.3.5 crea diagramas con referencias al código, con un ejemplo de instrucción para una API de creación de pedidos y puntos para la revisión.",
  "language": "es",
  "translationKey": "2026-12-06-archify-guide",
  "routeSlug": "2026-12-06-archify-guide",
  "kind": "post",
  "publishedAt": "2026-12-06T23:08:33+09:00",
  "categories": [
    "ai"
  ],
  "tags": [
    "archify",
    "architecture-diagram",
    "ai-agent"
  ],
  "reviewedAt": "2026-12-06",
  "reviewStatus": "source-audited",
  "reviewScope": "Alcance de la verificación. Se cotejaron la documentación, el JSON de ejemplo y el código fuente del HTML generado de v3.3.5, publicada el 6 de diciembre de 2026. La instrucción anterior es un ejemplo. La revisión no incluyó instalar Archify, generar un diagrama nuevo ni probar su interacción en un navegador.",
  "reviewSources": [
    "https://github.com/tt-a1i/archify",
    "https://github.com/tt-a1i/archify/blob/v3.3.5/archify/references/repository-authoring.md",
    "https://github.com/tt-a1i/archify/blob/v3.3.5/archify/SKILL.md",
    "https://github.com/tt-a1i/archify/blob/v3.3.5/archify/references/delivery-contract.md",
    "https://github.com/tt-a1i/archify/blob/v3.3.5/examples/archify-repo.architecture.json",
    "https://github.com/tt-a1i/archify/blob/v3.3.5/examples/archify-repo.html",
    "https://archify.si/",
    "https://github.com/tt-a1i/archify/blob/v3.3.5/README.md",
    "https://github.com/tt-a1i/archify/blob/v3.3.5/README.md#1-install",
    "https://github.com/tt-a1i/archify/releases/tag/v3.3.5"
  ]
}
---

Al dibujar la estructura de una API de pedidos para el equipo, es habitual empezar con una flecha entre el controlador y la base de datos. Las preguntas importantes llegan en la revisión. ¿Dónde se guarda exactamente el pedido? ¿Qué rama se ejecuta si falla el pago? **Archify es una habilidad de código abierto que convierte el código y la configuración que lee un agente de programación con IA en un HTML interactivo para explorar los componentes y sus conexiones.** En un diagrama basado en el código también puedes dejar constancia del commit y los archivos que respaldan lo dibujado. [Repositorio de Archify](https://github.com/tt-a1i/archify) · [Guía para citar evidencias del repositorio](https://github.com/tt-a1i/archify/blob/v3.3.5/archify/references/repository-authoring.md)

## El agente lee la estructura y el renderizador genera el diagrama

Archify se puede usar con Claude Code, Codex CLI, Cursor, OpenCode y otros agentes. El agente lee los requisitos o el repositorio y describe los componentes y sus conexiones en una **representación intermedia (IR) en JSON**. El renderizador genera HTML a partir de ese JSON. El comando `finalize` entrega el resultado tras validar el esquema, generar el HTML, comprobar el artefacto y comprobarlo en el navegador. [Definición de la habilidad Archify](https://github.com/tt-a1i/archify/blob/v3.3.5/archify/SKILL.md) · [Contrato de validación de artefactos](https://github.com/tt-a1i/archify/blob/v3.3.5/archify/references/delivery-contract.md)

![Flujo de entrega cuando se superan las comprobaciones. Requisitos o repositorio → El agente escribe la IR en JSON → Validar el esquema → Generar el HTML → Comprobar el artefacto → Comprobarlo en el navegador → Entregar el HTML interactivo.](/assets/img/architecture/archify-guide-es.svg)

El ejemplo oficial incluye el JSON que describe el propio Archify y el HTML renderizado que le corresponde. El JSON de ejemplo de `v3.3.5` contiene 11 `components` y 10 `connections`. El HTML correspondiente lleva los scripts dentro del archivo y no tiene etiquetas de script con un `src` externo. Según la documentación oficial, se puede abrir el HTML en el navegador sin instalar Archify. Para abrir los enlaces a documentación externa hace falta conexión de red. [JSON de ejemplo](https://github.com/tt-a1i/archify/blob/v3.3.5/examples/archify-repo.architecture.json) · [HTML correspondiente](https://github.com/tt-a1i/archify/blob/v3.3.5/examples/archify-repo.html) · [Demo oficial](https://archify.si/)

## Decide primero qué pregunta debe responder el diagrama

Archify admite diez tipos de diagramas. Incluso para la misma función de pedidos, el tipo depende de lo que quiera saber quien lo lee. [Tipos de diagramas y esquemas](https://github.com/tt-a1i/archify/blob/v3.3.5/archify/SKILL.md)

| Pregunta | Tipo adecuado | Qué mostrar |
|---|---|---|
| ¿En qué servicio está la función de pedidos y de qué depende? | Arquitectura | API de pedidos, servicio, repositorio, integraciones externas y límites |
| ¿En qué orden se producen las llamadas cuando entra un pedido? | Secuencia | Orden de las llamadas, respuesta de éxito y rama de error |
| ¿En qué condiciones pasa un pedido al estado cancelado? | Transición de estados | Condiciones de transición, reintentos y estados terminales |
| ¿Cómo se relacionan los pedidos con sus artículos? | ERD | Claves primarias y foráneas, y cardinalidades |

Si necesitas responder a varias preguntas a la vez, un **Explainer** reúne conclusiones, tablas, código y diagramas en un solo HTML. **Architecture Diagnosis** sirve para examinar dependencias cíclicas o acoplamiento en un repositorio. Un **PR walkthrough** permite explicar cambios en las rutas de llamadas durante la revisión de una PR. [README oficial de Archify](https://github.com/tt-a1i/archify/blob/v3.3.5/README.md)

## Ejercicio de ejemplo · Dibuja una ruta por la API de creación de pedidos

Sigue la guía oficial de instalación para añadir Archify al agente que utilizas. Si quieres probarlo primero en un solo proyecto, puedes limitar la instalación a ese proyecto. Una vez instalado, elige un punto de entrada que puedas revisar, como la creación de un pedido, antes de diagramar todo el repositorio. Esta es una instrucción de ejemplo para un repositorio de Spring Boot. [Guía oficial de instalación](https://github.com/tt-a1i/archify/blob/v3.3.5/README.md#1-install)

```text
Usa Archify para crear un diagrama de secuencia de la API de creación de pedidos de este repositorio.

A partir del commit actual, sigue el endpoint de creación hasta el punto en el que se
guarda el pedido y después hasta la respuesta HTTP. Incluye el flujo de éxito y una
rama de error que puedas comprobar en el código.

Enlaza cada llamada y rama principal con el archivo y el rango de líneas que la respaldan.
Si hay una llamada de pago externa, localiza el código que realmente la realiza.
Si solo hay configuración o no puedes verificar la implementación, indícalo.

Lee el código de la aplicación sin modificarlo. Entrega el JSON y el HTML del diagrama.
```

Cuando recibas el diagrama, **empieza por cotejar dos flechas con el código fuente**. Comprueba primero si la flecha que guarda el pedido llega al método de escritura o al SQL que realiza la operación. Luego verifica que la condición y el resultado de la ruta de error coincidan con el código. La guía de Archify vincula las evidencias a un commit concreto. Si necesitas explicar cambios que aún no están en un commit, comprueba aparte qué partes corresponden al código del árbol de trabajo actual. [Guía para citar evidencias del repositorio](https://github.com/tt-a1i/archify/blob/v3.3.5/archify/references/repository-authoring.md)

## Qué comprueban las validaciones y qué revisar en el código

Superar las comprobaciones indica que el artefacto cumple los requisitos de esquema y renderizado. Para usar el diagrama como respaldo del diseño, el equipo debe revisar si el código citado se ejecuta con la configuración real y si están representadas todas las ramas de guardado y error. Por ejemplo, la configuración puede registrar un cliente de pagos. Abre el punto de llamada para comprobar si la ruta de creación de pedidos lo utiliza. [Contrato de validación de artefactos](https://github.com/tt-a1i/archify/blob/v3.3.5/archify/references/delivery-contract.md) · [Guía para citar evidencias de las rutas de llamadas](https://github.com/tt-a1i/archify/blob/v3.3.5/archify/references/repository-authoring.md)

*Alcance de la verificación. Se cotejaron la documentación, el JSON de ejemplo y el código fuente del HTML generado de `v3.3.5`, publicada el 6 de diciembre de 2026. La instrucción anterior es un ejemplo. La revisión no incluyó instalar Archify, generar un diagrama nuevo ni probar su interacción en un navegador.* [Publicación de v3.3.5](https://github.com/tt-a1i/archify/releases/tag/v3.3.5)
