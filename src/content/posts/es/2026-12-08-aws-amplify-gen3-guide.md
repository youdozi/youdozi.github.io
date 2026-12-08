---
{
  "title": "Primeros pasos con AWS Amplify Gen 3 — Cómo desplegar una app de React desde GitHub",
  "description": "Conecta una app de React y Vite en GitHub a Amplify Gen 3 y comprueba el resultado de la compilación, las rutas del navegador y los límites del plan Basic.",
  "language": "es",
  "translationKey": "2026-12-08-aws-amplify-gen3-guide",
  "routeSlug": "2026-12-08-aws-amplify-gen3-guide",
  "kind": "post",
  "publishedAt": "2026-12-08T13:08:22+09:00",
  "categories": [
    "tips"
  ],
  "tags": [
    "aws",
    "deployment",
    "react",
    "vite"
  ],
  "reviewedAt": "2026-12-08",
  "reviewStatus": "source-audited",
  "reviewScope": "Consulté la documentación oficial de AWS y compilé localmente una app de React de ejemplo con Node.js 24.13.0 y Vite 8.4.1. No ejecuté un despliegue desde la consola ni uno iniciado con un push a GitHub en una cuenta de AWS.",
  "reviewSources": [
    "https://aws.amazon.com/about-aws/whats-new/2026/11/reintroducing-aws-amplify-for-web-apps/",
    "https://docs.aws.amazon.com/amplify/latest/userguide/deploy-your-app-app.html",
    "https://docs.aws.amazon.com/amplify/latest/userguide/amplify-gen3-vs-amplify-hosting.html",
    "https://docs.aws.amazon.com/amplify/latest/userguide/yml-specification-syntax.html#config-ref-deploy",
    "https://docs.aws.amazon.com/amplify/latest/userguide/redirects.html#redirects-example-spa",
    "https://aws.amazon.com/amplify/pricing/",
    "https://docs.aws.amazon.com/amplify/latest/userguide/pricing.html"
  ]
}
---

Cuando ejecutas `npm run build` en una app de React, se generan los archivos HTML, JavaScript y CSS que necesita el navegador. Si conectas un repositorio de GitHub a AWS Amplify, el servicio puede encargarse de compilar y desplegar la app. Empieza con una app de React creada con Vite y comprueba que los cambios que envíes a `main` se reflejen en la URL pública.

AWS anunció **Amplify Gen 3** el 30 de noviembre de 2026. Permite añadir PostgreSQL, una API de datos y autenticación de usuarios al alojamiento web. En esta guía solo desplegarás el frontend de una app de React y Vite situada en la raíz del repositorio. [Anuncio oficial de AWS](https://aws.amazon.com/about-aws/whats-new/2026/11/reintroducing-aws-amplify-for-web-apps/)

## 1. Comprueba en local los archivos que vas a desplegar

Necesitas una cuenta de AWS y un repositorio de GitHub. Incluye `package.json` y `package-lock.json` en un commit en la raíz del repositorio y ejecuta la compilación desde ese directorio.

![Código de React y Vite → Compilación local y en Amplify → Salida dist/index.html → Despliegue en una URL pública](/assets/img/architecture/amplify-gen3-deploy-es.svg)

Compila primero el código de React y Vite en local para comprobar la salida. Amplify vuelve a compilar el código de la rama `main` conectada y despliega el resultado en una URL pública.

```bash
npm ci
npm run build
test -f dist/index.html && echo "dist/index.html"
```

Vite escribe la salida en `dist` de forma predeterminada. Si el proyecto cambia `build.outDir`, usa la ruta de salida real. Amplify despliega los archivos de ese directorio, así que localizar `index.html` en tu equipo te indica qué ruta debes usar. [Guía de AWS para crear y desplegar una app](https://docs.aws.amazon.com/amplify/latest/userguide/deploy-your-app-app.html)

## 2. Conecta el repositorio de GitHub y despliega la app

1. En la **consola de Amplify Gen 3**, selecciona **Deploy from GitHub**.
2. En la pantalla de instalación de la GitHub App, selecciona **Only select repositories** e indica el repositorio que quieres desplegar.
3. Selecciona el repositorio y `main` como rama de producción. Introduce un **App name**. Si la app está en la raíz del repositorio, deja **Root directory** en `./`.
4. Revisa el framework detectado y la configuración de compilación. En este ejemplo, el comando de instalación es `npm ci`, el de compilación es `npm run build` y el directorio de salida es `dist`. Selecciona **Create and Deploy**.
5. Cuando termine el despliegue, abre la URL que muestra la consola y comprueba la pantalla inicial. Cambia un texto de esa pantalla y envía el cambio a `main`. Si el nuevo despliegue muestra el texto actualizado, la conexión con GitHub funciona. [Pasos para desplegar desde GitHub](https://docs.aws.amazon.com/amplify/latest/userguide/deploy-your-app-app.html)

Cuando busques documentación sobre archivos de configuración, fíjate en qué producto usa la consola. **Gen 3** usa `amplify.jsonc` para la configuración del repositorio. El servicio **Amplify Hosting** anterior usa `amplify.yml` para la configuración de compilación. Para indicar el directorio de salida en Gen 3, asigna su ruta real a `deploy.output_directory`. [Comparación de Gen 3 y Amplify Hosting](https://docs.aws.amazon.com/amplify/latest/userguide/amplify-gen3-vs-amplify-hosting.html) · [Referencia de configuración de Gen 3](https://docs.aws.amazon.com/amplify/latest/userguide/yml-specification-syntax.html#config-ref-deploy)

## 3. La página inicial funciona, pero al recargar `/settings` aparece un 404

Con React Router, el navegador resuelve la ruta `/settings` después de cargar la app. Un enlace dentro de la app puede funcionar, pero si escribes `/settings` en la barra de direcciones o recargas, el navegador solicita esa ruta al servidor. Si el servidor no tiene el archivo correspondiente, puede devolver un 404.

Si la app resuelve las rutas en el navegador, añade `"spa_fallback": "/index.html"` en el nivel superior de `amplify.jsonc`. Sustituye `react-demo` por el nombre de la app que escribiste en la consola.

```json
{
  "name": "react-demo",
  "deploy": {
    "install": "npm ci",
    "build": "npm run build",
    "output_directory": "dist"
  },
  "spa_fallback": "/index.html"
}
```

Vuelve a desplegar la app. Después, **abre `/settings` directamente desde la barra de direcciones y recarga la página**. Si solo compruebas la página inicial y los enlaces internos, es fácil pasar por alto este problema. [Configuración de rutas para una SPA en AWS](https://docs.aws.amazon.com/amplify/latest/userguide/redirects.html#redirects-example-spa)

## Qué comprobar antes de usar el plan gratuito

A fecha del 8 de diciembre de 2026, el plan **Basic** de Gen 3 cuesta **0 USD al mes** y tiene límites de uso para compilaciones y cómputo, transferencia de datos y solicitudes a la CDN. Si superas el límite de transferencia o de solicitudes a la CDN en Basic, Amplify deja de servir el sitio hasta que se restablece la cuota o pasas a un plan superior. Servicios asociados como S3, Route 53 y CloudWatch Logs pueden tener cargos aparte. Si vas a usarlo para algo más que una demo personal, comprueba el precio mensual y **cómo afecta alcanzar los límites a los despliegues y al acceso al sitio**. [Precios de Amplify](https://aws.amazon.com/amplify/pricing/) · [Límites de uso y qué ocurre al superarlos](https://docs.aws.amazon.com/amplify/latest/userguide/pricing.html)

---

*Consulté la documentación oficial de AWS y compilé localmente una app de React de ejemplo con Node.js 24.13.0 y Vite 8.4.1. No ejecuté un despliegue desde la consola ni uno iniciado con un push a GitHub en una cuenta de AWS.*
