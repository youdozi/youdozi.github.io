---
{
  "title": "AWS Amplify Gen 3 入门：部署 GitHub 上的 React 应用",
  "description": "将 GitHub 上的 React + Vite 应用连接到 Amplify Gen 3，并检查构建产物、浏览器路由和 Basic 套餐的用量上限。",
  "language": "zh-CN",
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
  "reviewScope": "本文对照了 AWS 官方文档，并使用 Node.js 24.13.0 和 Vite 8.4.1 在本地构建了 React 示例应用。未在实际的 AWS 账户中执行控制台部署，也未验证推送到 GitHub 后触发的重新部署。",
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

在 React 应用中运行 `npm run build`，就能生成浏览器需要的 HTML、JavaScript 和 CSS。将 GitHub 仓库连接到 AWS Amplify 后，可以由 Amplify 负责构建和部署。先连接一个用 Vite 创建的 React 应用，再检查推送到 `main` 的改动是否出现在公开网址上。

AWS 于 2026 年 11 月 30 日发布了 **Amplify Gen 3**，可以为网站托管添加 PostgreSQL、数据 API 和用户身份验证。本文只部署位于仓库根目录的 React + Vite 应用的前端。[AWS 官方公告](https://aws.amazon.com/about-aws/whats-new/2026/11/reintroducing-aws-amplify-for-web-apps/)

## 1. 在本地检查要部署的文件

你需要一个 AWS 账户和一个 GitHub 仓库。将 `package.json` 和 `package-lock.json` 提交到仓库根目录，再在同一目录运行构建。

![React + Vite 源码 → 本地和 Amplify 构建 → 生成 dist/index.html → 部署到公开网址](/assets/img/architecture/amplify-gen3-deploy-zh-CN.svg)

先在本地构建 React + Vite 源码，检查构建产物。Amplify 从已连接的 `main` 分支重新构建，并将产物部署到公开网址。

```bash
npm ci
npm run build
test -f dist/index.html && echo "dist/index.html"
```

Vite 默认将构建产物写入 `dist`。如果项目修改了 `build.outDir`，请使用实际的输出路径。Amplify 会部署该目录中的文件，所以可以先在本地找到 `index.html`，再确定应填哪个路径。[AWS 应用创建与部署指南](https://docs.aws.amazon.com/amplify/latest/userguide/deploy-your-app-app.html)

## 2. 连接 GitHub 仓库并部署

1. 在 **Amplify Gen 3 控制台**中选择 **Deploy from GitHub**。
2. 在 GitHub App 安装页面选择 **Only select repositories**，并指定要部署的仓库。
3. 选择仓库，将 `main` 设为生产分支，并填写 **App name**。如果应用位于仓库根目录，**Root directory** 保持为 `./`。
4. 检查检测到的框架和构建设置。此示例的安装命令为 `npm ci`，构建命令为 `npm run build`，输出目录为 `dist`。选择 **Create and Deploy**。
5. 部署完成后，打开控制台显示的网址，检查首页。修改首页上的一处文字并推送到 `main`。如果新部署显示了修改后的文字，就验证了 GitHub 连接。[从 GitHub 部署的步骤](https://docs.aws.amazon.com/amplify/latest/userguide/deploy-your-app-app.html)

查找配置文件的资料时，先确认控制台所用的产品。**Gen 3** 使用 `amplify.jsonc` 保存仓库配置。原有的 **Amplify Hosting** 使用 `amplify.yml` 保存构建配置。在 Gen 3 中，可以将 `deploy.output_directory` 设为实际的输出路径。[Gen 3 与 Amplify Hosting 对比](https://docs.aws.amazon.com/amplify/latest/userguide/amplify-gen3-vs-amplify-hosting.html) · [Gen 3 配置参考](https://docs.aws.amazon.com/amplify/latest/userguide/yml-specification-syntax.html#config-ref-deploy)

## 3. 首页能打开，刷新 `/settings` 却返回 404

使用 React Router 时，浏览器会在应用加载后解析 `/settings`。应用内的链接可能可以正常打开，但直接在地址栏输入 `/settings` 或刷新时，浏览器会向服务器请求这个路径。如果服务器没有对应文件，就可能返回 404。

如果应用在浏览器中处理路由，请在 `amplify.jsonc` 的顶层添加 `"spa_fallback": "/index.html"`。将下例中的 `react-demo` 替换成你在控制台输入的应用名称。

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

重新部署后，**在地址栏直接打开 `/settings` 并刷新**。只检查首页和应用内链接，很容易漏掉这个问题。[AWS 单页应用路由配置](https://docs.aws.amazon.com/amplify/latest/userguide/redirects.html#redirects-example-spa)

## 使用免费套餐前要确认什么

截至 2026 年 12 月 8 日，Gen 3 的 **Basic** 套餐**每月 0 美元**，对构建与计算、数据传输和 CDN 请求设有用量上限。如果 Basic 的数据传输或 CDN 请求超出上限，Amplify 会停止提供网站服务，直到用量重置或升级套餐。配套使用的 S3、Route 53、CloudWatch Logs 等服务可能单独计费。除了个人演示，如果打算将它用于正式运行，除了月费，还应确认**达到上限会如何影响部署和网站访问**。[Amplify 定价](https://aws.amazon.com/amplify/pricing/) · [用量上限及超限后的行为](https://docs.aws.amazon.com/amplify/latest/userguide/pricing.html)

---

*本文对照了 AWS 官方文档，并使用 Node.js 24.13.0 和 Vite 8.4.1 在本地构建了 React 示例应用。未在实际的 AWS 账户中执行控制台部署，也未验证推送到 GitHub 后触发的重新部署。*
