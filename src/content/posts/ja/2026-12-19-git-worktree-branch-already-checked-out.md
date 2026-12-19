---
{
  "title": "Git worktreeでブランチがチェックアウト済みのときに未コミットの変更を残す",
  "description": "Gitのalready checked outエラーを再現し、対象ブランチの作業ツリーで変更を再開する方法と、別ブランチで並行作業を始める方法を確認します。",
  "language": "ja",
  "translationKey": "2026-12-19-git-worktree-branch-already-checked-out",
  "routeSlug": "2026-12-19-git-worktree-branch-already-checked-out",
  "kind": "post",
  "publishedAt": "2026-12-19T23:10:55+09:00",
  "categories": [
    "util"
  ],
  "tags": [
    "git",
    "git-worktree",
    "troubleshooting"
  ],
  "reviewedAt": "2026-12-19",
  "reviewStatus": "source-audited",
  "reviewScope": "macOS（arm64）のGit 2.42.0と独立した一時リポジトリを使い、重複チェックアウトの拒否、各パスの状態、分岐前後のステージ済み・未ステージの差分と未追跡ファイルのバイト列を自己検証しました。",
  "reviewSources": [
    "https://git-scm.com/docs/git-worktree/2.42.0",
    "https://git-scm.com/docs/git-status#_short_format"
  ]
}
---
`git worktree add` が `already checked out at` で失敗したら、エラーに出たパスで対象ブランチを探します。**未コミットの変更を引き継ぐなら、その作業ツリーを開き直します。別の作業を始めるなら、必要なコミットから新しい名前でブランチを作ります。** 作業ツリーはブランチ参照を共有し、それぞれに作業ディレクトリとインデックスがあります。[Git 2.42.0のworktreeドキュメント](https://git-scm.com/docs/git-worktree/2.42.0)

[Orca Worktree入門（英語）](/en/posts/2026-11-12-orca-worktree-guide/)では作業スペースの開き方と確認方法を、[Spring Bootの並行作業の実習](/ja/posts/2026-12-17-orca-worktree-spring-boot/)では開いてある二つの作業ツリーでアプリのポートが競合したときの対処を扱います。今回のエラーはアプリの起動前に、Gitが同じブランチの重複チェックアウトを拒否したときに発生します。

![重複チェックアウトが拒否されたら、既存ブランチのパスを探して各パスの状態を確認する。変更を引き継ぐか、同じコミットから新しいブランチを作って両方の状態を確認する。](/assets/img/architecture/2026-12-19-git-worktree-branch-already-checked-out-ja.svg)

図では、まずエラーに出た作業ツリーの状態を調べ、変更を引き継ぐか、別の作業を始めるかを決めます。

## 一時リポジトリでエラーを再現する

macOS（arm64）でGit 2.42.0とPOSIXシェルを使って確認しました。各ブロックを同じ新しいシェルで順番に実行します。最初のブロックは `/tmp` に実習用リポジトリを作り、そのシェルでGitのグローバル設定とシステム設定の読み込みを省きます。`report` の同じファイルにステージ済みと未ステージの変更を加え、未追跡のメモを一つ作ります。

```sh
lab=$(mktemp -d /tmp/git-worktree-lab.XXXXXX) || exit 1
export LC_ALL=C GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1
git --version
git init -q -b main "$lab/main"
printf 'base\n' > "$lab/main/feature.txt"
git -C "$lab/main" add feature.txt
git -C "$lab/main" -c user.name='Lab' -c user.email='lab@example.invalid' \
  commit -qm 'Add feature file'
git -C "$lab/main" worktree add -b feature/report "$lab/report"
printf 'staged edit\n' >> "$lab/report/feature.txt"
git -C "$lab/report" add feature.txt
printf 'unstaged edit\n' >> "$lab/report/feature.txt"
printf 'draft note\n' > "$lab/report/notes.txt"
```

`parallel` でも同じ `feature/report` ブランチをチェックアウトしてみます。この実習では最初のコマンドが失敗します。続けて作業ツリーの一覧と各パスの状態を確認します。

```sh
git -C "$lab/main" worktree add "$lab/parallel" feature/report
git -C "$lab/main" worktree list --porcelain
git -C "$lab/main" status --short --branch --untracked-files=all
git -C "$lab/report" status --short --branch --untracked-files=all
```

`worktree list --porcelain` で `branch refs/heads/feature/report` と同じレコードの `worktree` 行が既存のパスです。`HEAD` はチェックアウト中のコミットを示します。未コミットの変更は各パスの `status` で確認します。実習では `main` に変更がなく、`report` の `MM feature.txt` はインデックスと作業ディレクトリの両方に変更があること、`?? notes.txt` は未追跡ファイルであることを示しました。`--untracked-files=all` を付けても、無視ルールの対象ファイルは表示されません。[Git statusの短縮形式](https://git-scm.com/docs/git-status#_short_format)

![Git 2.42.0のターミナル出力。feature/reportの重複チェックアウトが拒否された。新しいブランチに変更はなく、元のパスにMM feature.txtと?? notes.txtが残った。](/assets/img/architecture/2026-12-19-git-worktree-branch-already-checked-out-terminal.png)

画像は実際のターミナル出力の抜粋です。重複追加の終了コードは128で、`parallel` のパスは作られませんでした。パスを開けない場合や、一覧に `locked` または `prunable` と出た場合は、作業ツリーの場所と使用状況を先に確認します。変更のない作業ツリーでも、そのブランチがチェックアウトされている場合があります。

## 既存の変更を引き継ぐ

同じ作業を続ける場合は、別のシェルやエディタがそのパスを使用中か確認してから `report` を開きます。ステージ済みの差分、未ステージの差分、未追跡ファイルをそれぞれ読み、引き継ぐ変更かどうかを確認します。

```sh
cd "$lab/report" || exit 1
git status --short --branch --untracked-files=all
git --no-pager diff --cached
git --no-pager diff
cat notes.txt
```

元の変更を比較するには、前節の差分とメモの確認コマンドをもう一度実行します。実行結果では、`git diff --cached` に `staged edit`、`git diff` に `unstaged edit` が現れ、`cat` は `draft note` を出力しました。

## 別ブランチで並行作業を始める

別の作業には、新しいパスと未使用のブランチ名を選びます。この例では `feature/report` の現在のコミットから始めます。`main` を起点にする場合は、最後の引数を `main` にします。

```sh
git -C "$lab/main" worktree add -b feature/report-followup \
  "$lab/parallel" feature/report
git -C "$lab/main" worktree list --porcelain
git -C "$lab/main" status --short --branch --untracked-files=all
git -C "$lab/parallel" status --short --branch --untracked-files=all
git -C "$lab/report" status --short --branch --untracked-files=all
```

実行結果では、二つの機能用作業ツリーの `HEAD` は同じでした。新しい `parallel` にはコミット済みの `base` の行だけがあり、変更はありませんでした。ブランチ作成の前後で、`report` の状態、二つの差分、`notes.txt` の内容はバイト単位で一致しました。次の作業で未コミットの変更が必要なら、その変更がある `report` に戻ります。
