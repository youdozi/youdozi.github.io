---
{
  "title": "Zword en GitHub — ¿En qué se basa la explicación de un binario por IA?",
  "description": "Cómo contrastar el pseudocódigo de estilo C y las respuestas MCP de Zword con los bytes originales, y qué abarcan su análisis y sus pruebas comparativas.",
  "language": "es",
  "translationKey": "2026-12-09-zword-binary-analysis-evidence",
  "routeSlug": "2026-12-09-zword-binary-analysis-evidence",
  "kind": "post",
  "publishedAt": "2026-12-09T14:39:07+09:00",
  "categories": [
    "rust"
  ],
  "tags": [
    "rust",
    "zword",
    "binary-analysis",
    "mcp",
    "ai"
  ],
  "reviewedAt": "2026-12-09",
  "reviewStatus": "source-audited",
  "reviewScope": "Se contrastaron la documentación oficial, el código y las pruebas del servidor MCP y el método de evaluación en el commit 13399e6 de sai2fast/zword. No se instaló la herramienta, ni se ejecutó el análisis de binarios, ni se volvió a medir el rendimiento.",
  "reviewSources": [
    "https://github.com/sai2fast/zword/tree/13399e63690f8a15fdede1657a841b2aa420dcf6",
    "https://github.com/sai2fast/zword/blob/13399e63690f8a15fdede1657a841b2aa420dcf6/docs/architecture.md",
    "https://github.com/sai2fast/zword/blob/13399e63690f8a15fdede1657a841b2aa420dcf6/docs/pseudocode-semantics.md",
    "https://github.com/sai2fast/zword/blob/13399e63690f8a15fdede1657a841b2aa420dcf6/src/bin/zword-mcp.rs",
    "https://github.com/sai2fast/zword/blob/13399e63690f8a15fdede1657a841b2aa420dcf6/docs/benchmark-results.md",
    "https://github.com/sai2fast/zword/blob/13399e63690f8a15fdede1657a841b2aa420dcf6/benchmarks/scorecard/README.md"
  ]
}
---

Si solo recibe un ejecutable, una IA podría decir «Esta función compara dos valores». Para comprobarlo hay que saber qué instrucción muestra esa comparación y si el nombre de la función figura en el archivo o si la herramienta lo dedujo. **Zword** es un motor de análisis de binarios de código abierto, escrito en Rust para responder a este tipo de preguntas. Ofrece una interfaz de línea de comandos y un servidor MCP para agentes de IA. Su diseño permite cotejar el análisis con los bytes originales y sus desplazamientos en el archivo. [Repositorio oficial de Zword](https://github.com/sai2fast/zword/tree/13399e63690f8a15fdede1657a841b2aa420dcf6)

## Del ejecutable al pseudocódigo de estilo C

Zword lee formatos ejecutables como ELF, PE y Mach-O y establece qué direcciones de memoria corresponden a los bytes del archivo. Después localiza funciones y saltos y traduce las instrucciones específicas de cada CPU a una representación intermedia común. El descompilador la utiliza para recuperar variables, tipos y flujo de control y producir pseudocódigo de estilo C. Según la documentación del proyecto, el análisis del binario completo abarca **las funciones halladas con el perfil de análisis elegido**. El diseño prevé informar por separado de las regiones ejecutables sin explorar y de los límites de función inciertos. [Arquitectura de Zword](https://github.com/sai2fast/zword/blob/13399e63690f8a15fdede1657a841b2aa420dcf6/docs/architecture.md)

Supongamos que revisas la versión de lanzamiento de una utilidad pequeña que compiló tu equipo. Un `if` en el pseudocódigo permite entender de un vistazo la estructura de la bifurcación. Para ubicarla en el archivo, consulta la instrucción y los bytes originales. La compilación puede descartar nombres de variables y tipos. Que el pseudocódigo se lea con fluidez no permite asegurar que esos nombres y tipos figuraban en el código fuente. La especificación de Zword explica cómo señala valores o comportamientos que no ha podido recuperar, por ejemplo con `unknown` o `partial`. [Especificación del pseudocódigo](https://github.com/sai2fast/zword/blob/13399e63690f8a15fdede1657a841b2aa420dcf6/docs/pseudocode-semantics.md)

## Distinguir observación e inferencia en las respuestas MCP

El código del servidor MCP indica que `named_by` acompaña a los nombres leídos de los símbolos o las tablas de exportación del archivo y `name_inferred_from` a los inferidos por la herramienta. Hay pruebas que comprueban que las respuestas compactas conservan los bytes originales como evidencia. Según la herramienta, una respuesta truncada puede indicar por dónde continuar con `next_offset` o `next_call`. Así, quien revisa una explicación de la IA puede distinguir **lo que consta en el archivo, lo que recuperó el motor y lo que interpreta la IA**. En particular, si falta un elemento en una respuesta `partial`, eso no basta para concluir que falta en el archivo. [Implementación del servidor MCP](https://github.com/sai2fast/zword/blob/13399e63690f8a15fdede1657a841b2aa420dcf6/src/bin/zword-mcp.rs)

El diagrama y el pseudocódigo resumen cómo evaluar, en modo de solo lectura, una afirmación sobre un archivo compilado por el propio equipo. Se contrasta la evidencia de la respuesta con los bytes correspondientes del archivo original. Las cadenas ilustran los posibles juicios de la revisión y son independientes de la salida real de MCP.

![Si los bytes originales respaldan la afirmación, ese respaldo se limita a los bytes revisados. Si no, la decisión queda pendiente cuando la respuesta es partial. En los demás casos, la afirmación queda sin verificar.](/assets/img/architecture/zword-evidence-review-es.svg)

```
review(original_file, reply, claim):
    if original_bytes_support(original_file, reply.evidence, claim):
        return "supported for the checked bytes"
    if reply.status == "partial":
        return "unresolved in a partial response"
    return "unverified"
```

## Qué cubre la evaluación comparativa

El repositorio documenta una comparación de pseudocódigo con una referencia fija de Ghidra 12.2 y **105 funciones seleccionadas de cinco binarios**. Una función quedó sin puntuar porque Ghidra agotó el tiempo de espera. Se cuentan métricas de legibilidad como el número de líneas, la profundidad de anidamiento y las conversiones de tipo. El comportamiento se comprueba por separado. Las entradas y las salidas de referencia se preparan fuera del repositorio. La parte dedicada al recorrido del agente reproduce llamadas a herramientas registradas sin ejecutar un modelo. Las cifras describen los resultados para esa muestra y el alcance de las comprobaciones. Para evaluar la precisión de las respuestas de un agente de IA en uso real o el rendimiento con otros binarios, harían falta mediciones adicionales. [Resultados de la evaluación comparativa](https://github.com/sai2fast/zword/blob/13399e63690f8a15fdede1657a841b2aa420dcf6/docs/benchmark-results.md) · [Método y requisitos de entrada](https://github.com/sai2fast/zword/blob/13399e63690f8a15fdede1657a841b2aa420dcf6/benchmarks/scorecard/README.md)

Lo que destaca de Zword es que la estructura de sus respuestas muestra **hasta dónde se puede comprobar una explicación de la IA**. Incluso al revisar una utilidad pequeña compilada por tu equipo, poder seguir una afirmación hasta los bytes originales y ver qué queda pendiente permite basar el juicio en evidencias concretas.

*Alcance de la revisión · Se contrastaron la documentación oficial, el código y las pruebas del servidor MCP y el método de evaluación en el commit `13399e6` de `sai2fast/zword`. No se instaló la herramienta, ni se ejecutó el análisis de binarios, ni se volvió a medir el rendimiento.*
