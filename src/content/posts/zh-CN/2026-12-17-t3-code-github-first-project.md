---
{
  "title": "T3 Code GitHub 安装指南：运行第一个 Git 项目",
  "description": "从 GitHub 选择适合系统的官方 T3 Code 安装包，检查编码代理是否就绪，并在第一个本地 Git 项目中运行命令。",
  "language": "zh-CN",
  "translationKey": "2026-12-17-t3-code-github-first-project",
  "routeSlug": "2026-12-17-t3-code-github-first-project",
  "kind": "post",
  "publishedAt": "2026-12-17T16:09:28+09:00",
  "categories": [
    "ai"
  ],
  "tags": [
    "t3-code",
    "github",
    "git",
    "codex"
  ],
  "reviewedAt": "2026-12-17",
  "reviewStatus": "source-audited",
  "reviewScope": "在隔离的 macOS arm64 环境中验证了发行版 CLI、本地网页端、Git 项目和终端运行。桌面安装与代理登录依据官方文档核对。",
  "reviewSources": [
    "https://github.com/pingdotgg/t3code/releases/tag/v0.1.16",
    "https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/install.md",
    "https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/welcome-page.md",
    "https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/providers-codex.md",
    "https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/providers-claude.md",
    "https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/cli.md",
    "https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/terminal.md",
    "https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/operations/00_development.md#first-checkout"
  ]
}
---

T3 Code 的官方 GitHub 仓库是 [pingdotgg/t3code](https://github.com/pingdotgg/t3code)。从 GitHub 安装时，请按操作系统和 CPU 选择发行版文件。安装后，依次确认应用能打开、所选环境中的编码代理已就绪，以及项目中的命令成功运行。遇到问题时，可以据此判断卡在哪一步。

截至 2026 年 12 月 17 日，核对到的最新稳定版是 [v0.1.16](https://github.com/pingdotgg/t3code/releases/tag/v0.1.16)。GitHub 标注的发布时间为 2026 年 12 月 12 日 12:02 UTC。

![选择与操作系统和 CPU 匹配的发行版，打开应用并查看代理状态。在 Git 项目的终端运行命令，再检查输出和工作区状态。](/assets/img/architecture/2026-12-17-t3-code-github-first-project-zh-CN.svg)

## 为当前系统选安装包

首次安装时，可以从[发行页的 Assets](https://github.com/pingdotgg/t3code/releases/tag/v0.1.16#assets)选择桌面安装文件。macOS 和 Linux 可以用 `uname -m` 查看 CPU 架构，Windows 可以在设置中查看系统类型。

| 环境 | v0.1.16 桌面文件 |
| --- | --- |
| macOS | Apple 芯片用 `arm64.dmg`，Intel 芯片用 `x64.dmg` |
| Windows | `arm64.exe` 或 `x64.exe` |
| Linux | Debian 和 Ubuntu 用 `arm64.deb` 或 `amd64.deb`。AppImage 分为 `arm64` 和 `x86_64` |

如果要用网页端，请按[官方安装文档](https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/install.md)选择 CLI 路径。已安装 Node.js 时，可以运行 `npx t3@latest` 体验当前稳定版。Intel Mac 可用桌面应用，v0.1.16 没有面向 Intel Mac 的独立 `t3` 压缩包。要修改 T3 Code 源码，可以参考[开发文档](https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/operations/00_development.md#first-checkout)。

## 打开应用并确认代理就绪

打开桌面应用，或连接本地网页端。桌面首次启动时如果出现 T3 Connect，可以选择 **Skip for now** 继续本地练习。在 Welcome 页面选择一个代理并点击 **Set up**，或到 **Settings → Providers** 检查对应环境。已经安装并登录过的代理，应确认状态为就绪。例如可以在运行该环境的电脑上执行 `codex login` 或 `claude auth login`。如果应用和代理在不同电脑上运行，请在代理所在的电脑安装 CLI 并登录。

[Welcome 页面](https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/welcome-page.md) · [Codex 设置](https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/providers-codex.md) · [Claude Code 设置](https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/providers-claude.md)

终端可以在没有代理时使用。发送消息则需要已就绪的代理。

## 运行第一个本地 Git 项目

在已安装 Git 和 Python 3 的 POSIX shell 中运行下面的命令。它在临时仓库中提交一个文件，Git 身份只对这次提交生效。复制最后一行输出的路径。

```sh
set -eu
lab=$(mktemp -d)
git init -q -b main "$lab/project"
cd "$lab/project"
printf '%s\n' 'print("T3 Code first run")' > hello.py
git add hello.py
git -c user.name="T3 Lab" -c user.email="lab@example.invalid" commit -qm "Add hello script"
git rev-parse --show-toplevel
```

在 T3 Code 中把该目录添加为项目。可以将文件夹拖到已打开的桌面应用侧栏。如果用 `t3 serve` 启动本地服务，请打开服务输出的配对 URL。运行 `t3 project add /absolute/path/to/project` 时，把示例路径换成刚才复制的路径。如果启动服务时设置了 `--base-dir`，执行项目命令时也将 `T3CODE_HOME` 指向同一目录。在项目中打开一个新会话草稿，确认 **Current checkout** 和 `main`，再通过 **Toggle terminal drawer** 打开终端。运行下面的命令。

[CLI](https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/cli.md) · [Terminal](https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/terminal.md)

```sh
git rev-parse --show-toplevel && python3 hello.py && git status --short && echo RUN_OK
```

实测第一行显示准备阶段打印的项目路径，第二行显示 `T3 Code first run`。`git status --short` 没有输出，随后出现 `RUN_OK`。可以据此确认命令在刚才复制的 Git 根目录中运行，工作区没有改动。

如果还要验证代理，请选中已就绪的提供方和模型，在同一个会话中请求：“不要修改文件，运行 `python3 hello.py` 并显示输出。”等本轮结束后，在工具执行记录里检查命令、输出和退出状态。本次实测未覆盖这一步的模型和回复。

## 实测环境与故障排查

实测前，macOS 27.2.1 arm64 环境有 8.7 GiB 可用空间。我将 GitHub 的 `t3-0.1.16-darwin-arm64.tar.gz` 解压到临时目录，把 SHA-256 与发行文件元数据核对，再用 `t3 --version` 确认返回 `t3 v0.1.16`。我用独立的数据目录和绑定回环地址的 `t3 serve` 连接网页端，选择 **Start without an agent** 后运行了上面的示例。桌面安装包、Intel Mac、Windows、Linux、包管理器和 `npx` 命令，以及代理安装、登录和模型执行均以文档核对为限。

- 文件无法启动时，先核对发行页上标注的操作系统和 CPU。PATH 中找不到 `t3` 时，检查桌面应用的 **Settings → About → t3 command** 或安装文档的 PATH 说明，然后打开新终端。
- 如果提示已有服务运行，使用 `t3 pair` 连接使用该数据目录的实例。需要单独运行时，指定 `--base-dir` 和空闲端口。
- 应用可以打开但发不出消息时，到 **Settings → Providers** 确认当前环境的代理已启用、安装并完成认证。如果就绪检查超时，在同一环境运行该代理的 CLI，并查安装文档中该代理的超时设置。
- 找不到 `hello.py` 或 Git 根目录不一致时，用 `git rev-parse --show-toplevel` 确认路径，再回到准备阶段输出目录对应的 **Current checkout**。代理是否实际执行需要单独核对本轮记录。

## 相关阅读

- [11 月 12 日的 T3 Code 工作流程](/zh-CN/posts/2026-11-12-t3-code-workflow/)
- [12 月 17 日的 T3 Code、Orca 和 Herdr 对比实测](/zh-CN/posts/2026-12-17-t3-code-orca-herdr-same-task/)
