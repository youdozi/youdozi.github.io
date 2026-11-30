---
{
  "title": "每月零成本搭建网站 — GitHub Pages、Cloudflare 与免费数据库",
  "description": "博客可以选静态托管，需要保存数据的应用可以选 Workers 搭配 D1 或 Neon。比较免费额度并提前安排备份。",
  "language": "zh-CN",
  "translationKey": "2026-12-01-free-hosting-zero-cost",
  "routeSlug": "2026-12-01-free-hosting-zero-cost",
  "kind": "post",
  "publishedAt": "2026-12-01T00:14:59+09:00",
  "categories": [
    "tips"
  ],
  "tags": [
    "deployment",
    "hosting",
    "postgresql"
  ],
  "reviewedAt": "2026-12-01",
  "reviewStatus": "source-audited",
  "reviewScope": "依据官方文档和价格表核对了免费额度，并在本地运行了保存响应示例。",
  "reviewSources": [
    "https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages",
    "https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits",
    "https://developers.cloudflare.com/pages/platform/limits/",
    "https://developers.cloudflare.com/d1/",
    "https://developers.cloudflare.com/workers/platform/limits/",
    "https://developers.cloudflare.com/pages/functions/pricing/",
    "https://developers.cloudflare.com/d1/platform/pricing/",
    "https://developers.cloudflare.com/d1/platform/limits/",
    "https://neon.com/docs/introduction/plans",
    "https://neon.com/pricing",
    "https://developers.cloudflare.com/workers/configuration/secrets/",
    "https://developers.cloudflare.com/d1/best-practices/import-export-data/",
    "https://developers.cloudflare.com/pages/get-started/git-integration/"
  ]
}
---

个人博客、文档站或作品集，用 **GitHub Pages 或 Cloudflare Pages** 就能起步。需要保存笔记或收藏时，可以考虑 **Cloudflare Pages + Workers Free + D1 Free**。应用已经使用 PostgreSQL，则可以考虑 **Cloudflare Pages + Workers Free + Neon Free**。

使用托管服务提供的地址，可以省去购买域名的费用。用完免费构建额度，下一次部署可能要等。触及 API 或数据库限额，已上线应用的用户也可能无法保存数据。

| 方案 | 优先关注 |
| --- | --- |
| GitHub Pages 或 Cloudflare Pages | 构建次数与使用条款 |
| Cloudflare Pages + Workers Free + D1 Free | 每日 API 请求数、读取与写入的行数 |
| Cloudflare Pages + Workers Free + Neon Free | 每日 API 请求数、每月数据库计算用量与传输量 |

**套餐信息核对于 2026 年 12 月 1 日。** 下文的用量仅用于演算。本次没有新建云端部署，也没有做负载测试。

## 1. 博客和文档用静态托管

发布 Astro 或 Hugo 构建生成的 HTML、CSS 和 JavaScript。发新文章时提交到 Git，再部署一次即可。这种方式无需自建数据库。托管服务提供的地址例如 `username.github.io` 和 `project.pages.dev`。Cloudflare Pages Free 的构建服务每月可构建 500 次。 [GitHub Pages 简介](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages) · [Cloudflare Pages 限制](https://developers.cloudflare.com/pages/platform/limits/) · [通过 Git 集成部署](https://developers.cloudflare.com/pages/get-started/git-integration/)

GitHub Pages 禁止用于经营线上业务或托管电商网站。以促成商业交易或提供商用 SaaS 为主要用途的网站也受此限制。 [GitHub Pages 使用限制](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits)

## 2. 用 Workers 和 D1 保存笔记

Pages 提供静态页面，Worker 处理 `GET /api/notes` 以读取列表，并通过 `POST /api/notes` 将笔记保存到基于 SQLite 的 D1。让页面在 API 故障时依然能打开，并分别提示列表加载失败和保存结果无法确认。 [D1 简介](https://developers.cloudflare.com/d1/)

Workers Free 每个账户每天可处理 100,000 次请求。Pages Functions 请求也计入同一额度，每天在 UTC 零点（韩国时间上午 9 点）重置。Worker 超出限额时会返回错误 `1027`。 [Workers 限制](https://developers.cloudflare.com/workers/platform/limits/) · [Pages Functions 计费](https://developers.cloudflare.com/pages/functions/pricing/)

D1 Free 每个账户每天最多读取 500 万行、写入 10 万行。每个数据库最多 500 MB，账户合计最多 5 GB。任何一项每日行数用完，D1 查询都会报错。存储空间用满后，需要先释放空间再插入数据。 [D1 计费](https://developers.cloudflare.com/d1/platform/pricing/) · [D1 限制](https://developers.cloudflare.com/d1/platform/limits/)

列表每天请求 1,000 次，每次平均读取 5,000 行，一天就会读 500 万行。即使只返回 20 行，查询也可能扫描更多行。为筛选列建立索引前后，用同一条查询对比 `meta.rows_read`，再通过 `meta.rows_written` 查看维护索引带来的额外写入。 [D1 用量指标](https://developers.cloudflare.com/d1/platform/pricing/)

![保存请求收到 HTTP 201 时显示保存成功，其他响应或网络错误则显示保存结果未确认](/assets/img/architecture/free-hosting-zero-cost-zh-CN.svg)

这个示例演示界面如何处理保存响应。假设 API 只在数据库提交成功后返回 HTTP 201。将代码保存为 `save-note.mjs`，用 Node.js 24 运行 `node save-note.mjs`。示例模拟 HTTP 201、503 和网络错误，无需在线 API。

```javascript
async function saveNote(text, request = fetch) {
  try {
    const response = await request('/api/notes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
    });
    return response.status === 201 ? 'saved' : 'unconfirmed';
  } catch {
    return 'unconfirmed';
  }
}

for (const status of [201, 503]) {
  console.log(await saveNote('Read the limits', async () => new Response(null, { status })));
}
console.log(await saveNote('Read the limits', async () => {
  throw new TypeError('Network error');
}));
```

本地运行输出依次为 `saved`、`unconfirmed`、`unconfirmed`。

## 3. 已使用 PostgreSQL 时选 Workers 和 Neon

如果要保留现有的 PostgreSQL 迁移脚本、查询以及 PostgreSQL 特有功能，可以把数据库放到 Neon，由 Workers 连接。连接字符串存入 Worker 的 secret。 [Workers 密钥配置](https://developers.cloudflare.com/workers/configuration/secrets/)

Neon Free 每个项目每月有 100 CU-hours 的计算额度、1 GB PostgreSQL 存储空间，以及每月 5 GB 的公网传输额度。PostgreSQL 存储空间还有 20 GB 的账户总上限。项目内的 Postgres、Object Storage 和 Neon Functions 共享传输额度。以 0.25 CU 运行 4 小时会消耗 1 CU-hour。空闲 5 分钟后计算实例会暂停，检查唤醒后第一条请求的响应时间。如果因计算或传输超限导致实例暂停，`pg_dump` 也可能连不上。 [Neon 套餐与限制](https://neon.com/docs/introduction/plans) · [Neon 价格表](https://neon.com/pricing)

## 部署前检查

- 确认服务提供的地址和选用的免费套餐，并检查另行使用的域名、邮件和存储的收费条件。
- 记录 Workers 请求数，以及 D1 的读取与写入行数，或 Neon 的计算用量与传输量。确认保存后再显示成功。
- 在用完额度前，通过 `wrangler d1 export` 导出 D1，或用 `pg_dump` 导出 PostgreSQL。在独立环境恢复，检查表和代表性查询。根据实际用量和可接受的停机时间决定何时迁移或升级付费套餐。 [D1 导出和导入](https://developers.cloudflare.com/d1/best-practices/import-export-data/) · [Neon 导出条件](https://neon.com/docs/introduction/plans)

先用静态托管，等到访客需要保存数据时，再添加 API 和数据库。

## 相关阅读

- [免费部署平台对比](/zh-CN/posts/2026-11-28-free-deployment-guide/)
- [用 Cloudflare Workers 和 Neon 搭建笔记应用](/zh-CN/posts/2026-11-28-cloudflare-workers-neon-notes/)
