---
{
  "language": "ja",
  "translationKey": "2026-12-28-fzf-nul-filenames",
  "routeSlug": "2026-12-28-fzf-nul-filenames",
  "title": "find と fzf で改行を含むファイル名をそのまま渡す",
  "description": "find の行区切り出力、fzf に --read0 だけを付けた場合、NUL 区切りを最後まで保った場合を、引数の個数とバイト列で比較します。",
  "categories": [
    "shell"
  ],
  "tags": [
    "shell",
    "find",
    "fzf",
    "xargs"
  ],
  "kind": "post",
  "publishedAt": "2026-12-28T17:49:22+09:00",
  "reviewedAt": "2026-12-28",
  "reviewStatus": "source-audited",
  "reviewScope": "macOS 27.2.1 arm64 上で Bash 3.2.57、fzf 0.77.0、Python 3.13.0 を使用し、実験用ファイルの引数の受け渡しを非対話モードで 5 通り検証しました。",
  "reviewSources": [
    "https://github.com/junegunn/fzf/blob/v0.77.0/man/man1/fzf.1"
  ]
}
---

改行を含むファイル名を `find` から `fzf` を経由して別のコマンドに渡すには、`find -print0`、`fzf --read0 --print0`、`xargs -0` の各段階でパスの区切りに NUL（バイト値 `0x00`）を使います。ファイル名には空白や改行を含められますが、NUL は含められません。fzf の `--read0` は入力項目の区切り方を変え、`--print0` は選択した項目の後に出力する区切り文字を変えます。[fzf 0.77.0 のマニュアル](https://github.com/junegunn/fzf/blob/v0.77.0/man/man1/fzf.1)

## 同じ二つのファイルで区切り文字を変える

macOS 27.2.1（26B131、arm64）で、OS 標準の BSD `find` と `xargs`、Bash 3.2.57、fzf 0.77.0（d93e5f50）、Python 3.13.0 を使って実行しました。BSD `find -s` でパスの出力順を固定します。空のクエリ `--filter=''` で、すべての項目を fzf の非対話モードで通過させます。対話式の選択画面、ほかのシェルやプラットフォームは検証の対象外です。

コードを `demo.sh` に保存し、`/bin/bash --noprofile --norc demo.sh` で実行します。スクリプトは新しい一時ディレクトリに空のファイルを二つ作り、その場所を標準エラー出力に表示します。Python が表示するのは、受け取ったパス引数の個数と各引数のバイト表現だけです。

![find、fzf、xargs -0 を順に通る三つの経路。A は入力の LF でパスが分かれて引数が三つになり、B は出力の LF によってパスが一つの引数にまとまります。C は最後まで NUL で区切り、元の二つのパスを渡します。](/assets/img/architecture/2026-12-28-fzf-nul-filenames-ja.svg)

図の LF は改行バイト（`0x0a`）です。A〜C で `xargs -0` が期待する区切り文字は共通で、`find` と fzf が使う区切り文字が変わります。

```bash
set -eo pipefail
unset FZF_DEFAULT_OPTS FZF_DEFAULT_OPTS_FILE

demo=$(mktemp -d "${TMPDIR:-/tmp}/fzf-nul.XXXXXXXX")
printf 'fixture: %s\n' "$demo" >&2
cd "$demo"
touch $'line\nbreak.txt' 'two words.txt'

show_argv='import os, sys
args = sys.argv[1:]
print(f"argc={len(args)}")
for arg in args:
    print(repr(os.fsencode(arg)))'

selected() {
    find -s . -type f -print0 | fzf --no-sort --filter='' --read0 --print0
}

printf '%s\n' 'A: newline input, NUL output'
find -s . -type f | fzf --no-sort --filter='' --print0 |
    xargs -0 python3 -c "$show_argv"

printf '%s\n' 'B: NUL input, newline output'
find -s . -type f -print0 | fzf --no-sort --filter='' --read0 |
    xargs -0 python3 -c "$show_argv"

printf '%s\n' 'C: NUL input and output'
selected | xargs -0 python3 -c "$show_argv"

printf '%s\n' 'D: command substitution in Bash'
paths=$(selected)
python3 -c "$show_argv" "$paths"

printf '%s\n' 'E: newline reader'
selected | while IFS= read -r path; do
    python3 -c "$show_argv" "$path"
done
```

## 実際の出力からパスの境界が崩れた箇所を読む

以下は標準出力です。`b'…'` の中の `\n` は、引数に改行バイトが含まれていることを示します。

```text
A: newline input, NUL output
argc=3
b'./line'
b'break.txt'
b'./two words.txt'
B: NUL input, newline output
argc=1
b'./line\nbreak.txt\n./two words.txt\n'
C: NUL input and output
argc=2
b'./line\nbreak.txt'
b'./two words.txt'
D: command substitution in Bash
argc=1
b'./line\nbreak.txt./two words.txt'
E: newline reader
argc=1
b'./line'
```

**A は入力でパスが分かれます。** `find` の標準の出力では、ファイル名の中の LF もパス末尾の LF も同じバイトです。fzf は `./line` と `break.txt` を別々の項目として読みます。`--print0` は、分かれた項目それぞれの後に NUL を出力します。

**B は出力でパスが一つにまとまります。** `--read0` で二つのパスをそのまま読み取れます。fzf は各結果の後に LF を出力するため、NUL を区切りとして待つ `xargs -0` は、末尾の LF まで含む一つの引数を渡します。

**C は二つのパスをそのまま渡します。** `xargs -0` は NUL の位置だけで分割します。`./line\nbreak.txt` の LF と `./two words.txt` の空白は、それぞれの引数の中に残ります。

## NUL 区切りの出力もシェルで崩れることがある

D で使った Bash 3.2.57 では、コマンド置換 `$(selected)` が NUL バイトを取り除きました。変数展開を引用符で囲んでも、二つのパスがつながった一つの引数になります。E の `IFS= read -r` は LF までを読み取ります。ファイル名の中の LF より前だけが処理され、残りは LF がないまま EOF に達するためループ本体に渡りません。どちらも C と同じ出力ストリームから始まります。そのまま `xargs -0` にパイプで渡せば NUL の境界を保てます。
