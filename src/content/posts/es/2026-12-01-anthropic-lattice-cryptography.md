---
{
  "title": "¿Ha roto la IA la criptografía basada en retículos? Qué cambian los trabajos de Anthropic",
  "description": "Un algoritmo cuántico mejora el crecimiento teórico del coste de ciertos problemas de retículos. ¿Qué significa para ML-KEM y ML-DSA?",
  "language": "es",
  "translationKey": "2026-12-01-anthropic-lattice-cryptography",
  "routeSlug": "2026-12-01-anthropic-lattice-cryptography",
  "kind": "post",
  "publishedAt": "2026-12-01T19:06:21+09:00",
  "categories": [
    "security"
  ],
  "tags": [
    "cryptography",
    "post-quantum",
    "anthropic"
  ],
  "reviewedAt": "2026-12-01",
  "reviewStatus": "source-audited",
  "reviewScope": "Se contrastaron el commit de publicación, el artículo, la evaluación del CIRG, las normas del NIST y la respuesta de Cloudflare. Se ejecutó el ejemplo bidimensional de Python.",
  "reviewSources": [
    "https://github.com/anthropics/formal-math/commit/44431b0b294e191241f480adc840c811fda1f44e",
    "https://github.com/anthropics/formal-math/tree/main/lattices",
    "https://github.com/anthropics/formal-math/blob/main/lattices/papers/01-quasi-polynomial-quantum-algorithms.pdf",
    "https://cirg.org/statements/1/",
    "https://csrc.nist.gov/pubs/fips/203/final",
    "https://csrc.nist.gov/pubs/fips/204/final",
    "https://blog.cloudflare.com/pq-is-still-safe/"
  ]
}
---

Anthropic mostró que, para ciertos problemas de retículos, la cantidad de cálculo cuántico crece con el tamaño de la entrada más despacio de lo que se sabía hasta ahora. Según la evaluación inicial del Cryptography Incident Review Group (CIRG), aplicar el algoritmo a los parámetros actuales de ML-KEM y ML-DSA todavía exigiría mucho más cómputo que los mejores ataques conocidos hasta entonces. [Evaluación inicial del CIRG](https://cirg.org/statements/1/)

El 30 de noviembre de 2026 a las 20:54 UTC (el 1 de diciembre a las 05:54 en Corea), Anthropic publicó cuatro artículos y una formalización en Lean 4. Según la empresa, un modelo interno de investigación de Claude que no se ha publicado descubrió los resultados y varios modelos de IA escribieron la formalización. El primer artículo presenta algoritmos cuánticos de tiempo cuasipolinómico para ciertos problemas difíciles de retículos y para Ring-LWE y Module-LWE bajo condiciones específicas. [Commit de publicación](https://github.com/anthropics/formal-math/commit/44431b0b294e191241f480adc840c811fda1f44e) · [Materiales de investigación](https://github.com/anthropics/formal-math/tree/main/lattices) · [Primer artículo](https://github.com/anthropics/formal-math/blob/main/lattices/papers/01-quasi-polynomial-quantum-algorithms.pdf)

## Retículos y pequeños errores

Un retículo es el conjunto de puntos que se obtienen al multiplicar flechas linealmente independientes (vectores de una base) por números enteros y sumarlas. Distintas bases pueden generar el mismo retículo. A la izquierda se avanza dos veces a la derecha y una hacia arriba. A la derecha se avanza una vez en diagonal hacia arriba y a la derecha, y luego una vez a la derecha. Ambos recorridos llegan a (2, 1).

![Dos vistas del mismo retículo. A la izquierda, dos pasos a la derecha y uno hacia arriba. A la derecha, un paso en diagonal hacia arriba y a la derecha y otro a la derecha. Ambos recorridos llegan al mismo punto rojo.](/assets/img/architecture/lattice-two-bases.svg)

Con Python 3 se pueden calcular las coordenadas de la figura a partir de las dos bases y de sus respectivos multiplicadores enteros.

```python
def lattice_point(u, v, a, b):
    return (a * u[0] + b * v[0], a * u[1] + b * v[1])


print(lattice_point((1, 0), (0, 1), 2, 1))
print(lattice_point((1, 1), (1, 0), 1, 1))
```

En Python 3.13, ambas líneas muestran `(2, 1)`. En el plano se puede marcar un objetivo y encontrar a simple vista el punto más cercano del retículo. En el problema general del vector más cercano en dimensión alta hay que considerar distancias al objetivo en muchas direcciones. La figura muestra cómo generar un punto del retículo.

En el problema de aprendizaje con errores (LWE), se observan los resultados de ecuaciones que incluyen un valor secreto. A cada resultado se le suma un pequeño error. Se supone que recuperar el secreto a partir de esas observaciones es difícil. Module-LWE usa la estructura algebraica de los polinomios y los módulos. La estructura hace más eficientes el cálculo y la representación y ofrece regularidades que se pueden estudiar en el criptoanálisis.

## Para qué sirven las dos normas del NIST

| Norma | Función |
| --- | --- |
| ML-KEM · [FIPS 203](https://csrc.nist.gov/pubs/fips/203/final) | Permite que dos partes establezcan un secreto compartido. Un cifrado simétrico usa ese secreto para cifrar los datos. |
| ML-DSA · [FIPS 204](https://csrc.nist.gov/pubs/fips/204/final) | Genera y verifica firmas digitales. La clave pública permite comprobar que la firma corresponde a la clave de firma y que el mensaje está intacto. Un sistema de confianza separado, como los certificados, vincula la clave pública con la identidad de una persona u organización. |

## Qué cambia el primer artículo

Una de las herramientas principales del primer artículo es el muestreo de una distribución gaussiana discreta sobre el retículo dual, asociado al original. Con una ponderación en forma de campana, los puntos más alejados del centro tienen menos probabilidades de ser elegidos. Claude se usó para descubrir los resultados matemáticos. El artículo analiza los algoritmos cuánticos en un modelo de cómputo. Los materiales públicos de Lean ayudan a comprobar los enunciados y las demostraciones. Contrastamos las fuentes públicas sin volver a ejecutar las comprobaciones de Lean ni probar la recuperación de claves de las normas en hardware cuántico. [Primer artículo](https://github.com/anthropics/formal-math/blob/main/lattices/papers/01-quasi-polynomial-quantum-algorithms.pdf) · [Materiales de Lean 4](https://github.com/anthropics/formal-math/tree/main/lattices)

La complejidad temporal describe cuánto crece el trabajo de cómputo al aumentar el tamaño de la entrada. La nota del CIRG explica la mejora cuando el rango <var>k</var> del módulo (el número de componentes) se mantiene fijo y el grado <var>n</var> de los componentes polinómicos aumenta sobre anillos ciclotómicos de grado igual a una potencia de dos. Si se omiten los factores polinómicos en la longitud de la entrada, la cota de tiempo es <var>n</var><sup>O(log <var>n</var>)</sup>. Los niveles de seguridad superiores de ML-KEM y ML-DSA mantienen <var>n</var> = 256 y aumentan el rango del módulo. El cómputo que requieren los parámetros desplegados necesita una evaluación propia. El artículo aborda problemas específicos y no permite extraer conclusiones sobre todos los retículos, RSA o AES. [Evaluación y notas del CIRG](https://cirg.org/statements/1/)

## Qué observar en producción

El CIRG recomienda continuar la transición a la criptografía poscuántica y diseñar sistemas en los que se puedan sustituir algoritmos individuales cuando haga falta. Un inventario de los algoritmos y parámetros que usan las bibliotecas TLS, los certificados y los sistemas de gestión de claves ayuda a identificar qué se vería afectado por un cambio. El 1 de diciembre, Cloudflare también publicó su evaluación, según la cual los resultados no afectan a la seguridad de los sistemas desplegados. La pregunta para las próximas investigaciones es si reducirán el coste de los ataques para los parámetros que se usan en la práctica. [Recomendaciones del CIRG](https://cirg.org/statements/1/) · [Evaluación de Cloudflare](https://blog.cloudflare.com/pq-is-still-safe/)

Fuentes públicas revisadas a fecha del 1 de diciembre de 2026.
