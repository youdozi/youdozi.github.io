---
{
  "title": "Cómo mejorar el código Java generado por IA con Checkstyle, Qodana y SonarQube",
  "description": "Protege con pruebas el umbral de envío gratuito, ejecuta Checkstyle, PMD y Qodana en los PR y analiza la calidad de la rama principal con SonarQube.",
  "language": "es",
  "translationKey": "2026-12-04-ai-java-code-quality",
  "routeSlug": "2026-12-04-ai-java-code-quality",
  "kind": "post",
  "publishedAt": "2026-12-04T10:47:43+09:00",
  "categories": [
    "java"
  ],
  "tags": [
    "java",
    "refactoring"
  ],
  "reviewedAt": "2026-12-04",
  "reviewStatus": "source-audited",
  "reviewScope": "Se reprodujeron el caso límite y el fallo al cambiar el operador de comparación en Java 21.0.1. Se cotejaron los comandos, las licencias y las funciones con la documentación oficial.",
  "reviewSources": [
    "https://github.com/checkstyle/checkstyle/blob/master/LICENSE",
    "https://maven.apache.org/plugins/maven-checkstyle-plugin/check-mojo.html",
    "https://pmd.github.io/pmd/license.html",
    "https://www.jetbrains.com/legal/docs/agreements/qodana/community-linters/",
    "https://www.jetbrains.com/help/qodana/baseline.html",
    "https://www.jetbrains.com/help/qodana/docker-image-configuration.html",
    "https://www.jetbrains.com/help/qodana/quality-gate.html",
    "https://www.sonarsource.com/license/",
    "https://docs.sonarsource.com/sonarqube-community-build/analyzing-source-code/analysis-overview",
    "https://docs.sonarsource.com/sonarqube-community-build/analyzing-source-code/ci-integration/overview",
    "https://docs.sonarsource.com/sonarqube-server/2025.2/analyzing-source-code/ci-integration/overview",
    "https://docs.sonarsource.com/sonarqube-community-build/analyzing-source-code/test-coverage/java-test-coverage"
  ]
}
---

Imagina que le pides a una IA que refactorice el cálculo de los gastos de envío y cambia `>= 50_000` por `> 50_000`. Ambas versiones pueden compilar y superar las comprobaciones de estilo. Sin embargo, un pedido de exactamente 50.000 wones deja de tener envío gratuito. Usa pruebas para proteger la regla de negocio y recurre al lint y al análisis estático para detectar problemas que pueden pasar desapercibidos durante la revisión. Cuando pidas una corrección a la IA, dale la comprobación fallida y la regla que debe respetar.

## Define qué comprueba cada herramienta

| Herramienta | Qué comprueba | Cuándo ejecutarla |
| --- | --- | --- |
| Checkstyle | Convenciones de Java del equipo, como las de importación y nomenclatura | En local y en los PR |
| PMD | Reglas de análisis estático de Java, como las de ramas innecesarias y código sin usar | En local y en los PR |
| Qodana | Indicios de código problemático y posibles defectos mediante perfiles de inspección de JetBrains | En local y en los PR. Revisa los nuevos hallazgos frente a una línea base |
| SonarQube Community Build | Estado del proyecto, con métricas de mantenibilidad, duplicación y cobertura y un umbral de calidad | Análisis de la rama principal |
| JUnit y JaCoCo | JUnit comprueba las reglas de negocio y JaCoCo registra qué código ejercitan las pruebas | En local y en los PR. SonarQube puede importar el XML de JaCoCo |

Checkstyle y PMD son de código abierto. Los analizadores de Qodana Community están sujetos a condiciones específicas de JetBrains. SonarQube Community Build se distribuye bajo LGPLv3 y sus analizadores incluidos bajo la Sonar Source-Available License v1.0. Si las licencias de código abierto son un requisito, puedes empezar con Checkstyle, PMD, JUnit y JaCoCo. [Licencia de Checkstyle](https://github.com/checkstyle/checkstyle/blob/master/LICENSE), [licencia de PMD](https://pmd.github.io/pmd/license.html), [condiciones de Qodana Community](https://www.jetbrains.com/legal/docs/agreements/qodana/community-linters/), [licencias de Sonar](https://www.sonarsource.com/license/)

## 1. Fija la regla de negocio con pruebas antes de pedir una refactorización a la IA

El envío es gratuito a partir de 50.000 wones. Por debajo cuesta 3.000 wones. Elige un importe justo por debajo del límite, el propio límite y otro justo por encima.

| Importe del pedido | Gastos de envío esperados |
| ---: | ---: |
| 49.999 wones | 3.000 wones |
| 50.000 wones | 0 wones |
| 50.001 wones | 0 wones |

![El envío cuesta 0 wones para pedidos de 50.000 wones o más, y 3.000 wones por debajo del umbral](/assets/img/architecture/java-code-quality-es.svg)

Este ejemplo solo compara el importe del pedido. La [refactorización del cálculo de envío](/es/posts/2026-12-02-java-shipping-refactoring/) incluye la condición de afiliación y un recargo por zonas remotas.

Guarda el código en `ShippingFeeCheck.java`. El método `main` compara los tres resultados con los valores esperados de la tabla.

```java
public class ShippingFeeCheck {
    static int shippingFee(long orderWon) {
        return orderWon >= 50_000L ? 0 : 3_000;
    }

    public static void main(String[] args) {
        long[] orders = {49_999L, 50_000L, 50_001L};
        int[] expectedFees = {3_000, 0, 0};
        for (int index = 0; index < orders.length; index++) {
            int actualFee = shippingFee(orders[index]);
            if (actualFee != expectedFees[index]) {
                throw new AssertionError(
                    "orderWon=%d, expected=%d, actual=%d"
                        .formatted(orders[index], expectedFees[index], actualFee)
                );
            }
        }
        System.out.println("All 3 shipping fees matched.");
    }
}
```

```sh
java ShippingFeeCheck.java
```

Los tres valores coincidieron con lo esperado en Java 21.0.1.

```text
All 3 shipping fees matched.
```

Una copia en la que solo se cambió `>=` por `>` falló con el pedido de 50.000 wones. Esta es la primera línea de la excepción.

```text
Exception in thread "main" java.lang.AssertionError: orderWon=50000, expected=0, actual=3000
```

En el proyecto puedes usar las tres entradas en una prueba parametrizada de JUnit para mantener la misma regla. Esta comprobación se ejecutó como un único archivo Java. La ejecución no incluyó JUnit ni CI.

## 2. Ejecuta las mismas comprobaciones en local y en los PR

Si el proyecto usa Maven Wrapper y configura Checkstyle y las pruebas en `pom.xml`, ejecuta estos comandos en local y en los PR. Si has vinculado Checkstyle a la fase `verify` de Maven, basta con `./mvnw verify`. [Plugin Checkstyle de Maven](https://maven.apache.org/plugins/maven-checkstyle-plugin/check-mojo.html)

```sh
./mvnw checkstyle:check
./mvnw verify
```

Si el proyecto arrastra muchas advertencias, analiza primero `main` y guarda el resultado SARIF como archivo de línea base. Qodana Cloud activa una línea base de forma predeterminada. Especificar un archivo reemplaza esa configuración. La ruta predeterminada que indica la documentación es `.qodana/baseline.sarif.json`.

Usa la misma versión del analizador y el mismo perfil en los PR. Ejecuta el ejemplo desde la raíz con Qodana CLI, el JDK del proyecto y el archivo de línea base ya preparados. Con una línea base, `--fail-threshold 0` cuenta todos los hallazgos que Qodana no puede asociar con ella. Un solo hallazgo nuevo hace fallar el análisis. [Línea base](https://www.jetbrains.com/help/qodana/baseline.html), [opciones de la CLI](https://www.jetbrains.com/help/qodana/docker-image-configuration.html), [umbral de calidad](https://www.jetbrains.com/help/qodana/quality-gate.html)

```sh
qodana scan \
  --linter qodana-jvm-community \
  --within-docker false \
  --baseline .qodana/baseline.sarif.json \
  --fail-threshold 0
```

Empieza por revisar los informes con el umbral de calidad desactivado. Haz obligatoria la comprobación cuando puedas distinguir los problemas que necesitan corrección de los falsos positivos. Si PMD y Qodana señalan el mismo problema, decide cuál usará ese hallazgo como requisito para fusionar. Por ejemplo, usa Checkstyle para las convenciones de código y revisa las duplicaciones o las ramas innecesarias en el informe de Qodana.

## 3. Sigue la calidad de la rama principal en SonarQube

Con Community Build, ejecuta la compilación de Maven y el análisis de Sonar tras fusionar en `main`. Configura la compilación para generar primero el XML de JaCoCo y SonarScanner para importarlo. Así, el umbral de calidad puede tener en cuenta la cobertura y la duplicación del código nuevo. Usa `sonar.qualitygate.wait=true` para que CI espere el resultado. Un fallo en este punto refleja el estado de la rama principal después de la fusión. Antes de fusionar, usa las pruebas, el lint y el análisis con Qodana. El análisis nativo de PR en SonarQube Server está disponible a partir de Developer Edition. [Análisis de la rama principal](https://docs.sonarsource.com/sonarqube-community-build/analyzing-source-code/analysis-overview), [cobertura de Java](https://docs.sonarsource.com/sonarqube-community-build/analyzing-source-code/test-coverage/java-test-coverage), [integración de Community Build con CI](https://docs.sonarsource.com/sonarqube-community-build/analyzing-source-code/ci-integration/overview), [análisis de PR en Server](https://docs.sonarsource.com/sonarqube-server/2025.2/analyzing-source-code/ci-integration/overview)

## 4. Dale a la IA el fallo y pide una corrección acotada

Comparte con la IA la comprobación fallida, el diff pertinente y la regla de negocio que debe respetar. Extrae de SARIF o del registro de CI el nombre de la comprobación, la ubicación en el archivo y los valores esperado y real.

```text
El objetivo de este PR es facilitar la lectura del cálculo de los gastos de envío.

Reglas que se deben conservar
- El envío de un pedido de 49.999 wones cuesta 3.000 wones.
- El envío de pedidos de 50.000 y 50.001 wones cuesta 0 wones.

Registro del fallo y diff pertinente
[Pega el archivo y la línea, la regla de comprobación, los valores esperado y real y el diff pertinente.]

Explica primero con pruebas si el fallo incumple una regla de negocio, es una
advertencia de análisis estático o requiere más investigación.
Modifica solo el código pertinente y conserva los valores esperados de las pruebas
y la configuración de las comprobaciones.
Indica los comandos que ejecutaste tras el cambio y sus resultados reales.
Señala las comprobaciones que no pudiste ejecutar y explica el motivo.
```

En la revisión del PR, vuelve a ejecutar los mismos comandos. Comprueba que pasan tanto la comprobación que falló como las pruebas existentes y que el diff se limita al problema.

Los valores límite y el fallo se reprodujeron en Java 21.0.1. La configuración de Maven, Qodana y SonarQube se cotejó con la documentación oficial. La ejecución del ejemplo no abarcó todo el pipeline de CI.
