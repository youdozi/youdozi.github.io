---
{
  "title": "Guía de Trivy — revisar Dockerfiles, analizar imágenes de contenedor y generar una SBOM",
  "description": "Analiza el código y la configuración en la pull request, y antes del despliegue analiza la imagen final y genera su SBOM.",
  "language": "es",
  "translationKey": "2026-12-01-trivy-security-guide",
  "routeSlug": "2026-12-01-trivy-security-guide",
  "kind": "post",
  "publishedAt": "2026-12-01T17:42:50+09:00",
  "categories": [
    "security"
  ],
  "tags": [
    "trivy",
    "docker",
    "sbom",
    "ci-cd"
  ],
  "reviewedAt": "2026-12-01",
  "reviewStatus": "source-audited",
  "reviewScope": "Se contrastó la documentación oficial y en macOS ARM64 se ejecutaron la revisión del Dockerfile de prueba, el análisis de la imagen pública de Alpine y la generación de la SBOM. Se comprobó la sintaxis de shell del ejemplo de CI.",
  "reviewSources": [
    "https://trivy.dev/docs/latest/getting-started/installation/",
    "https://trivy.dev/docs/latest/guide/target/filesystem/",
    "https://trivy.dev/docs/latest/guide/target/container_image/",
    "https://trivy.dev/docs/latest/guide/configuration/others/",
    "https://trivy.dev/docs/latest/guide/supply-chain/sbom/",
    "https://trivy.dev/docs/latest/references/configuration/cli/trivy_image/",
    "https://trivy.dev/docs/latest/guide/scanner/vulnerability/",
    "https://github.com/aquasecurity/trivy/releases/tag/v0.76.2"
  ]
}
---

Analiza el código fuente y la configuración en la pull request (PR). Antes de desplegar, analiza la imagen exacta que vas a usar. Aunque corrijas el Dockerfile, revisa en la imagen construida los paquetes que contiene. También puedes generar un inventario de componentes de software (SBOM) a partir de esa misma imagen.

![Guarda el análisis del código y la configuración de la PR en un informe JSON. Registra por separado las vulnerabilidades y la SBOM de la imagen final. En el ejemplo de CI, los hallazgos HIGH y CRITICAL determinan si se continúa con el despliegue.](/assets/img/architecture/trivy-security-guide-es.svg)

## Elige los analizadores según el objetivo

| `--scanners` | Qué comprueba | Qué hacer con el resultado |
| --- | --- | --- |
| `vuln` | Vulnerabilidades conocidas en dependencias del sistema operativo y la aplicación | Comprueba la versión instalada, la versión corregida y cómo se incorporó la dependencia. |
| `misconfig` | Configuración de Dockerfile, Kubernetes y Terraform | Corrige el archivo declarativo que originó el hallazgo. |
| `secret` | Posibles claves o tokens | Si la credencial es real, revócala, emite otra y determina el alcance de la exposición. |
| `license` | Licencias de paquetes y archivos | Compáralas con la política de licencias del equipo. |

Los analizadores predeterminados dependen del objetivo. Por ejemplo, en su formato de salida predeterminado, `fs` e `image` activan `vuln` y `secret`. Especifica `--scanners` para definir el alcance. El análisis del sistema de archivos identifica dependencias a partir de entradas compatibles, como los archivos de bloqueo. [Análisis del sistema de archivos](https://trivy.dev/docs/latest/guide/target/filesystem/) · [Selección de analizadores](https://trivy.dev/docs/latest/guide/configuration/others/) · [Análisis de vulnerabilidades](https://trivy.dev/docs/latest/guide/scanner/vulnerability/)

## 1. Revisa la configuración del Dockerfile

Instala Trivy y empieza en un directorio de práctica vacío. Estos comandos comprueban de forma estática un Dockerfile de prueba y no requieren el motor de Docker. El 2026-12-01 se comprobó que el SHA-256 de la descarga oficial coincidía con la suma publicada y se ejecutó Trivy 0.76.2 en macOS ARM64. [Guía de instalación](https://trivy.dev/docs/latest/getting-started/installation/) · [Versión Trivy 0.76.2](https://github.com/aquasecurity/trivy/releases/tag/v0.76.2)

```sh
mkdir -p trivy-demo
printf '%s\n' 'FROM alpine:3.22' 'USER root' > trivy-demo/Dockerfile
trivy fs --scanners misconfig trivy-demo
```

Trivy informó de `DS-0002` (`HIGH`) para `USER root` y de `DS-0026` (`LOW`) por la falta de `HEALTHCHECK`. Filtra por `HIGH,CRITICAL` y establece el código de salida `1` si hay hallazgos en esos niveles.

```sh
trivy fs --scanners misconfig --severity HIGH,CRITICAL --exit-code 1 trivy-demo
echo $?

printf '%s\n' 'FROM alpine:3.22' 'USER 65532:65532' > trivy-demo/Dockerfile
trivy fs --scanners misconfig --severity HIGH,CRITICAL --exit-code 1 trivy-demo
echo $?
trivy fs --scanners misconfig trivy-demo
```

El primer `echo $?` imprimió `1`. Tras cambiar a `USER 65532:65532`, imprimió `0`. El último informe, sin filtros, seguía mostrando el hallazgo `LOW`. En una aplicación real, comprueba que este usuario pueda acceder a los archivos necesarios y que la aplicación arranque.

## 2. Analiza la imagen final y genera su SBOM

Obtén la imagen pública `alpine:3.22` del registro y analiza `linux/arm64`. El primer comando guarda un informe de vulnerabilidades. El segundo guarda una SBOM CycloneDX.

```sh
trivy image --image-src remote --platform linux/arm64 --scanners vuln \
  --format json --output alpine-vuln.json alpine:3.22

trivy image --image-src remote --platform linux/arm64 \
  --format cyclonedx --output alpine.cdx.json alpine:3.22
```

En la ejecución del 2026-12-01 se observaron Alpine 3.22.8, 15 entradas en el informe de vulnerabilidades y 17 componentes de CycloneDX. Las 15 corresponden a entradas del informe. Los CVE distintos se cuentan por separado. El digest de imagen observado fue `alpine@sha256:49340b346798875b5592e5d420241f2f9cfba5f47e62ebb1446a1b34734e898f`. Los resultados pueden variar si cambia la etiqueta o la base de datos de vulnerabilidades.

La salida predeterminada de CycloneDX lista los componentes. Para añadir las vulnerabilidades, indica explícitamente `--scanners vuln`. Antes del despliegue, usa el digest de la imagen que vas a desplegar. Si la imagen admite varias arquitecturas, analiza la que corresponda al entorno de destino. [Imágenes de contenedor](https://trivy.dev/docs/latest/guide/target/container_image/) · [SBOM CycloneDX](https://trivy.dev/docs/latest/guide/supply-chain/sbom/) · [Opciones del comando image](https://trivy.dev/docs/latest/references/configuration/cli/trivy_image/)

## 3. Aplica los informes y el umbral de gravedad en CI

En este ejemplo de CI, ejecuta el análisis de la PR desde el directorio del código extraído para crear el informe JSON. Antes del despliegue, asigna a `IMAGE` la URL o referencia por digest de la imagen que vas a desplegar. Los comandos anteriores de Dockerfile, imagen y SBOM se ejecutaron directamente. Este ejemplo no se instaló ni se ejecutó en CI.

```sh
trivy fs --scanners vuln,misconfig,secret --format json --output trivy-fs.json .
trivy image --scanners vuln --severity HIGH,CRITICAL --exit-code 1 "$IMAGE"
```

Restringe el acceso al informe JSON. En los registros de CI, distingue los errores de descarga de la base de datos o de acceso al registro de los hallazgos de los analizadores. Registra la versión de Trivy, la hora del análisis, el digest de imagen y las opciones.

`--ignore-unfixed` excluye de los resultados mostrados las vulnerabilidades sin versión corregida. Si lo usas, guarda un informe completo sin filtros por separado y asigna un responsable y una fecha de revisión a las entradas pendientes. [Configuración del código de salida](https://trivy.dev/docs/latest/guide/configuration/others/) · [Opciones del comando image](https://trivy.dev/docs/latest/references/configuration/cli/trivy_image/)
