---
{
  "title": "T3 Code GitHub Install Guide: Run Your First Git Project",
  "description": "Choose the official T3 Code GitHub release for your system, check provider readiness, and run a command in your first local Git project.",
  "language": "en",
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
  "reviewScope": "Verified the release CLI, local web app, Git project and terminal run in an isolated macOS arm64 environment. Checked desktop installation and provider sign-in against the official docs.",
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

The official T3 Code GitHub repository is [pingdotgg/t3code](https://github.com/pingdotgg/t3code). To install from GitHub, pick the release asset for your operating system and CPU. Then check that the app opens, that a coding agent is ready in the selected environment, and that a real command succeeds in your project. Each check tells you where to look if the next step fails.

The latest stable release checked on December 17, 2026 was [v0.1.16](https://github.com/pingdotgg/t3code/releases/tag/v0.1.16). GitHub lists its publication time as December 12, 2026 at 12:02 UTC.

![Choose a release for your OS and CPU, open the app, and check provider status. Run the command in the Git project terminal and check its output and the working tree.](/assets/img/architecture/2026-12-17-t3-code-github-first-project-en.svg)

## Choose an installer for your system

For a first install, pick a desktop asset under [Assets on the release page](https://github.com/pingdotgg/t3code/releases/tag/v0.1.16#assets). Check the CPU architecture with `uname -m` on macOS or Linux, or look up System type in Windows Settings.

| Environment | v0.1.16 desktop asset |
| --- | --- |
| macOS | `arm64.dmg` for Apple silicon, `x64.dmg` for Intel |
| Windows | `arm64.exe` or `x64.exe` |
| Linux | `arm64.deb` or `amd64.deb` for Debian and Ubuntu. `arm64` or `x86_64` for AppImage |

For the browser app, follow the CLI path in the [official installation guide](https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/install.md). With Node.js installed, you can try the current stable release with `npx t3@latest`. Use the desktop app on Intel Macs. v0.1.16 has no standalone `t3` archive for Intel Macs. To work on T3 Code itself, see the [development runbook](https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/operations/00_development.md#first-checkout).

## Open the app and check provider readiness

Open the desktop app or connect to the local web app. If T3 Connect appears on first desktop launch, choose **Skip for now** for this local exercise. Select **Set up** next to one agent on the Welcome page, or check the environment in **Settings → Providers**. If you already installed and signed into an agent, check that it reports ready. For example, run `codex login` or `claude auth login` on the environment’s machine. If you view the app from a different computer, install the provider CLI and sign in on the machine that runs the agent.

[Welcome page](https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/welcome-page.md) · [Codex setup](https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/providers-codex.md) · [Claude Code setup](https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/providers-claude.md)

The terminal works without an agent. Sending a message requires a ready provider.

## Run your first local Git project

Run the following in a POSIX shell with Git and Python 3 available. It commits one file in a temporary repository and sets the Git identity for that commit only. Copy the path printed on the last line.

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

Add that folder as a project in T3 Code. In a running desktop app, you can drag the folder onto the sidebar. If you started a local server with `t3 serve`, open the pairing URL it prints. In `t3 project add /absolute/path/to/project`, replace the example path with the path you copied. If you set `--base-dir` on the server, set `T3CODE_HOME` to that same directory for the project command. Open a new thread draft for the project, check **Current checkout** and `main`, then open the terminal with **Toggle terminal drawer**. Run the following command.

[CLI](https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/cli.md) · [Terminal](https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/terminal.md)

```sh
git rev-parse --show-toplevel && python3 hello.py && git status --short && echo RUN_OK
```

In the lab, the first line showed the project path printed during setup and the second line showed `T3 Code first run`. `git status --short` printed nothing, then `RUN_OK` appeared. Use these observations to confirm that the command ran from the Git root you copied and that the working tree is clean.

To check an agent as well, select a ready provider and model and ask in the same thread, “Run `python3 hello.py` without editing any files and show the output.” In the completed turn, check the tool record for the command, output, and exit status. This lab does not verify a model or response for that step.

## Lab environment and troubleshooting

The macOS 27.2.1 arm64 machine had 8.7 GiB free before the lab. I extracted `t3-0.1.16-darwin-arm64.tar.gz` from GitHub in a temporary folder, matched its SHA-256 to the release asset metadata, and checked that `t3 --version` returned `t3 v0.1.16`. I ran `t3 serve` bound to loopback with a separate data directory, connected to the web app, chose **Start without an agent**, and ran the example above. The desktop installers, Intel Mac, Windows, Linux, package managers and `npx` commands, and provider installation, sign-in, and model execution were covered through documentation.

- If the file will not launch, check the OS and CPU labels on the release. If `t3` is missing from PATH, check **Settings → About → t3 command** in the desktop app or the PATH instructions in the install guide, then open a new terminal.
- If a server is already running, use `t3 pair` to connect to the instance using that data directory. For a separate server, specify `--base-dir` and a free port.
- If the app opens but you cannot send a message, check that a provider is enabled, installed, and authenticated for the selected environment under **Settings → Providers**. If the readiness check times out, try the provider CLI in that environment and check the provider-specific timeout in the installation guide.
- If `hello.py` is missing or the Git root differs, check `git rev-parse --show-toplevel` and return to **Current checkout** for the folder printed during setup. Check the turn record separately for agent execution.

## Related reading

- [November 12 T3 Code workflow](/en/posts/2026-11-12-t3-code-workflow/)
- [December 17 T3 Code, Orca, and Herdr comparison](/en/posts/2026-12-17-t3-code-orca-herdr-same-task/)
