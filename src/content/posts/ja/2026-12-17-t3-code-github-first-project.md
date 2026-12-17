---
{
  "title": "T3 CodeのGitHubからのインストール手順と最初のGitプロジェクトの実行",
  "description": "公式GitHubリリースから環境に合うT3 Codeを選び、エージェントの準備状況と最初のローカルGitプロジェクトの実行を確認します。",
  "language": "ja",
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
  "reviewScope": "隔離したmacOS arm64環境でリリース版CLI、ローカルWebアプリ、Gitプロジェクト、ターミナル実行を確認しました。デスクトップ版のインストールとエージェントのログインは公式文書で確認しました。",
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

T3 Codeの公式GitHubリポジトリは [pingdotgg/t3code](https://github.com/pingdotgg/t3code) です。GitHubからインストールするには、ReleasesでOSとCPUに合うファイルを選びます。アプリの起動、選んだ環境でのエージェントの準備、プロジェクトでのコマンド実行を順に確認すると、どこでつまずいたかを切り分けられます。

2026年12月17日に確認した最新の安定版は [v0.1.16](https://github.com/pingdotgg/t3code/releases/tag/v0.1.16) です。GitHubの公開日時は2026年12月12日12:02 UTCです。

![OSとCPUに合うリリースを選び、アプリを開いてエージェントの状態を確認します。Gitプロジェクトのターミナルでコマンドを実行し、出力と作業ツリーを確認します。](/assets/img/architecture/2026-12-17-t3-code-github-first-project-ja.svg)

## OSとCPUに合うファイルを選ぶ

初めてインストールする場合は、[リリースページのAssets](https://github.com/pingdotgg/t3code/releases/tag/v0.1.16#assets)からデスクトップ版を選びます。macOSとLinuxでは `uname -m`、Windowsでは設定のシステムの種類でCPUアーキテクチャを確認できます。

| 環境 | v0.1.16のデスクトップ用ファイル |
| --- | --- |
| macOS | Appleシリコンは `arm64.dmg`、Intel Macは `x64.dmg` |
| Windows | `arm64.exe` または `x64.exe` |
| Linux | Debian・Ubuntuは `arm64.deb` または `amd64.deb`。AppImageは `arm64` または `x86_64` |

ブラウザーで使う場合は、[公式インストール手順](https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/install.md)のCLIの項目を参照します。Node.jsがあれば `npx t3@latest` で現在の安定版を試せます。Intel Macではデスクトップ版を使えます。v0.1.16にはIntel Mac向けの単体 `t3` アーカイブがありません。T3 Code自体を開発する場合は[開発手順](https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/operations/00_development.md#first-checkout)を参照してください。

## アプリを開いてエージェントの状態を確認する

デスクトップアプリを開くか、ローカルのWebアプリにつなぎます。デスクトップの初回起動でT3 Connectが表示されたら、ローカルでの実習は **Skip for now** で続けられます。Welcome画面で使いたいエージェントの **Set up** を選ぶか、**Settings → Providers** で対象の環境を確認します。すでにインストールしてログイン済みなら、利用できる状態かを確認します。たとえば、対象の環境が動くコンピューターで `codex login` または `claude auth login` を実行できます。アプリを開く端末とエージェントを動かす端末が異なる場合は、エージェントを動かす側でCLIをインストールしてログインします。

[Welcome画面](https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/welcome-page.md) · [Codexの設定](https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/providers-codex.md) · [Claude Codeの設定](https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/providers-claude.md)

ターミナルはエージェントなしでも使えます。メッセージを送るにはエージェントの準備が必要です。

## 最初のローカルGitプロジェクトを実行する

GitとPython 3を使えるPOSIXシェルで、次のコマンドを実行します。一時リポジトリにファイルを1つコミットします。Gitのユーザー名とメールアドレスはそのコミットにだけ適用されます。最後の行に表示されたパスをコピーします。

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

T3 Codeでそのフォルダーをプロジェクトとして追加します。起動中のデスクトップアプリには、フォルダーをサイドバーへドラッグできます。`t3 serve` でローカルサーバーを起動した場合は、表示されるペアリングURLを開きます。`t3 project add /absolute/path/to/project` のパスをコピーしたものに置き換えて実行します。起動時に `--base-dir` を指定した場合は、プロジェクト追加コマンドの `T3CODE_HOME` にも同じディレクトリを指定します。プロジェクトで新規スレッドの下書きを開き、**Current checkout** と `main` を確認してから **Toggle terminal drawer** でターミナルを開きます。次のコマンドを実行します。

[CLI](https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/cli.md) · [Terminal](https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/terminal.md)

```sh
git rev-parse --show-toplevel && python3 hello.py && git status --short && echo RUN_OK
```

実習では1行目に準備で表示されたプロジェクトのパス、2行目に `T3 Code first run` が表示されました。`git status --short` の出力は空で、続いて `RUN_OK` が表示されました。コピーしたGitのルートで実行できたことと、作業ツリーに変更がないことを確認できます。

エージェントの動作も確認するには、利用できるプロバイダーとモデルを選び、同じスレッドで「ファイルを変更せずに `python3 hello.py` を実行し、出力を表示してください」と依頼します。ターンが完了したら、ツールの記録でコマンド、出力、終了ステータスを確認します。この実習では、そのモデルの動作と応答までは検証していません。

## 実行環境とトラブルの切り分け

実習前のmacOS 27.2.1 arm64環境には8.7 GiBの空きがありました。GitHubの `t3-0.1.16-darwin-arm64.tar.gz` を一時フォルダーに展開し、SHA-256をリリースファイルのメタデータと照合しました。`t3 --version` の結果は `t3 v0.1.16` でした。独立したデータディレクトリを指定し、ループバックにバインドした `t3 serve` でWebアプリに接続して、**Start without an agent** から上の例を実行しました。デスクトップ用インストーラー、Intel Mac・Windows・Linux、パッケージマネージャーと `npx` のコマンド、エージェントのインストール・ログイン・モデル実行は文書で確認した範囲です。

- ファイルが起動しない場合は、リリースのOSとCPUの表記を確認します。`t3` がPATHにない場合は、デスクトップ版の **Settings → About → t3 command** またはインストール文書のPATH設定を確認し、新しいターミナルを開きます。
- すでにサーバーが動いていると表示されたら、そのデータディレクトリを使うインスタンスに `t3 pair` で接続します。別サーバーが必要なら `--base-dir` と空いているポートを指定します。
- アプリからメッセージを送れない場合は、**Settings → Providers** で現在の環境に対してエージェントが有効で、インストールと認証が済んでいることを確認します。準備状況の確認でタイムアウトする場合は、同じ環境でエージェントのCLIを試し、インストール文書のプロバイダー別タイムアウトを確認します。
- `hello.py` が見つからない場合やGitルートが異なる場合は `git rev-parse --show-toplevel` でパスを確認し、準備で表示されたフォルダーの **Current checkout** に戻ります。エージェントの実行結果はターンの記録で別に確認します。

## 関連記事

- [11月12日のT3 Code作業手順](/ja/posts/2026-11-12-t3-code-workflow/)
- [12月17日のT3 Code・Orca・Herdr比較実習](/ja/posts/2026-12-17-t3-code-orca-herdr-same-task/)
