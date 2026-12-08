---
{
  "title": "Getting started with AWS Amplify Gen 3 — Deploy a React app from GitHub",
  "description": "Connect a React + Vite app on GitHub to Amplify Gen 3, then check the build output, browser routing, and Basic plan limits.",
  "language": "en",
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
  "reviewScope": "I checked the official AWS documentation and built a sample React app locally with Node.js 24.13.0 and Vite 8.4.1. I did not run a console deployment or a redeployment triggered by a GitHub push in an AWS account.",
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

When you run `npm run build` in a React app, it produces the HTML, JavaScript, and CSS the browser needs. Connect a GitHub repository to AWS Amplify and it can build and deploy the app for you. Start with one Vite-based React app and check that changes you push to `main` appear at the public URL.

AWS announced **Amplify Gen 3** on November 30, 2026. It lets you add PostgreSQL, a data API, and user authentication to web hosting. This guide deploys only the frontend of a React + Vite app at the repository root. [AWS announcement](https://aws.amazon.com/about-aws/whats-new/2026/11/reintroducing-aws-amplify-for-web-apps/)

## 1. Check the build output locally

You need an AWS account and a GitHub repository. Commit `package.json` and `package-lock.json` at the repository root and run the build from the same directory.

![React + Vite source → Build locally and on Amplify → dist/index.html output → Deploy to a public URL](/assets/img/architecture/amplify-gen3-deploy-en.svg)

First build the React + Vite source locally to check the output. Amplify builds the source again from the connected `main` branch and deploys the output to a public URL.

```bash
npm ci
npm run build
test -f dist/index.html && echo "dist/index.html"
```

Vite writes its output to `dist` by default. If your project changes `build.outDir`, use the actual output path. Amplify deploys the files from that directory, so locating `index.html` locally tells you which path to use. [AWS guide to creating and deploying an app](https://docs.aws.amazon.com/amplify/latest/userguide/deploy-your-app-app.html)

## 2. Connect the GitHub repository and deploy

1. In the **Amplify Gen 3 console**, choose **Deploy from GitHub**.
2. On the GitHub App installation screen, choose **Only select repositories** and grant access to the repository you want to deploy.
3. Select the repository and `main` as the production branch, then enter an **App name**. If your app is at the repository root, leave **Root directory** set to `./`.
4. Check the detected framework and the build settings. This example uses `npm ci` to install dependencies, `npm run build` to build the app, and `dist` as its output directory. Choose **Create and Deploy**.
5. When deployment finishes, open the URL from the console and check the home screen. Change a line of text on that screen and push to `main`. If the text updates in the new deployment, you have confirmed the GitHub connection. [Deploying from GitHub](https://docs.aws.amazon.com/amplify/latest/userguide/deploy-your-app-app.html)

When looking for build configuration docs, check which product the console is using. **Gen 3** uses `amplify.jsonc` for repository settings. The existing **Amplify Hosting** product uses `amplify.yml` for build settings. To specify the output folder in Gen 3, set `deploy.output_directory` to the actual path. [Gen 3 and Amplify Hosting compared](https://docs.aws.amazon.com/amplify/latest/userguide/amplify-gen3-vs-amplify-hosting.html) · [Gen 3 configuration reference](https://docs.aws.amazon.com/amplify/latest/userguide/yml-specification-syntax.html#config-ref-deploy)

## 3. The home page loads, but refreshing `/settings` returns a 404

With React Router, the browser resolves `/settings` after the app loads. A link inside the app may work, but entering `/settings` directly or refreshing the page asks the server for that path. If there is no corresponding file, the server can return a 404.

If your app routes in the browser, add `"spa_fallback": "/index.html"` at the top level of `amplify.jsonc`. Replace `react-demo` below with the app name you entered in the console.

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

After redeploying, **open `/settings` directly in the address bar and refresh**. It is easy to miss this issue if you only check the home page and links inside the app. [AWS guide to SPA routing](https://docs.aws.amazon.com/amplify/latest/userguide/redirects.html#redirects-example-spa)

## What to check before starting on the free plan

As of December 8, 2026, Gen 3 **Basic** costs **$0 per month** and has usage allowances for builds and compute, data transfer, and CDN requests. If you exceed the data transfer or CDN request allowance on Basic, Amplify stops serving the site until your allowance resets or you upgrade. Connected AWS services such as S3, Route 53, and CloudWatch Logs can incur separate charges. Before using it for more than a personal demo, check the monthly price and **how reaching the allowances affects deployments and site access**. [Amplify pricing](https://aws.amazon.com/amplify/pricing/) · [Usage allowances and what happens when you exceed them](https://docs.aws.amazon.com/amplify/latest/userguide/pricing.html)

---

*I checked the official AWS documentation and built a sample React app locally with Node.js 24.13.0 and Vite 8.4.1. I did not run a console deployment or a redeployment triggered by a GitHub push in an AWS account.*
