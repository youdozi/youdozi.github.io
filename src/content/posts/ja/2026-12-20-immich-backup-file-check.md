---
{
  "language": "ja",
  "translationKey": "2026-12-20-immich-backup-file-check",
  "routeSlug": "2026-12-20-immich-backup-file-check",
  "title": "Immich の自動バックアップに写真は含まれる？ Python で原本とコピーを照合する",
  "description": "ファイル数と合計サイズが同じでも、相対パスと SHA-256 を使えば欠落、余分なファイル、内容の変更を区別できます。",
  "categories": [
    "security"
  ],
  "tags": [
    "immich",
    "python",
    "backup",
    "sha256"
  ],
  "kind": "post",
  "publishedAt": "2026-12-20T15:41:59+09:00",
  "reviewedAt": "2026-12-20",
  "reviewStatus": "source-audited",
  "reviewScope": "公式バックアップガイドを参照し、Python 3.13.0 で模擬ファイルの差分と修正結果を確認しました。",
  "reviewSources": [
    "https://docs.immich.app/administration/backup-and-restore/",
    "https://docs.python.org/3/library/hashlib.html#hashlib.file_digest",
    "https://github.com/immich-app/immich"
  ]
}
---

昨夜 Immich がデータベースをバックアップしたので、スマホの写真を消しても大丈夫でしょうか。ダンプだけでは原本を復元できません。[Immich 公式ガイド](https://docs.immich.app/administration/backup-and-restore/)によると、自動ダンプの保存先は `UPLOAD_LOCATION/backups` です。写真と動画の原本は別途コピーしておきます。

今回の実験では、どちらのフォルダーもファイルが2個で合計8バイトです。コピー側で一方の名前を変え、もう一方の末尾を1バイトだけ書き換えました。集計値に表れない違いを探します。

## 先にパスを比べる理由

ディスクのマウント先が違っても、各フォルダーを起点にした相対パスなら比較できます。ハッシュ値の集合だけを比べると、中身が同じ b.jpg と c.jpg のパスの違いを見落とします。

![相対パスを照合し、共通のパスで SHA-256 を比較して欠落、余分なファイル、内容の変更を判定](/assets/img/architecture/2026-12-20-immich-backup-file-check-ja.svg)

## 一時フォルダーで差分を作る

コードを check.py に保存し、Python 3.11 以降で `python3 check.py` を実行します。ファイルの読み取りには [file_digest](https://docs.python.org/3/library/hashlib.html#hashlib.file_digest) を使います。拡張子が .jpg の4バイトの模擬ファイルを使うので、実際の写真や Immich サーバーは不要です。終了時に一時フォルダーは削除されます。

```python
from hashlib import file_digest
from pathlib import Path
from tempfile import TemporaryDirectory


def inventory(root):
    files = {}
    for path in sorted(root.rglob("*")):
        if path.is_file():
            with path.open("rb") as f:
                files[path.relative_to(root)] = file_digest(f, "sha256").digest()
    return files


def compare(src, dst):
    a, b = inventory(src), inventory(dst)
    for root, files in [(src, a), (dst, b)]:
        size = sum((root / key).stat().st_size for key in files)
        print(root.name, len(files), size)
    for key in sorted(a.keys() | b.keys()):
        if key not in b:
            print("missing", key)
        elif key not in a:
            print("extra", key)
        elif a[key] != b[key]:
            print("changed", key)
    print("equal", a == b)


with TemporaryDirectory() as tmp:
    src, dst = Path(tmp) / "source", Path(tmp) / "copy"
    for root in (src, dst):
        (root / "upload").mkdir(parents=True)
    (src / "upload/a.jpg").write_bytes(b"ABCD")
    (src / "upload/b.jpg").write_bytes(b"1234")
    (dst / "upload/a.jpg").write_bytes(b"ABCE")
    (dst / "upload/c.jpg").write_bytes(b"1234")
    compare(src, dst)
    (dst / "upload/c.jpg").rename(dst / "upload/b.jpg")
    (dst / "upload/a.jpg").write_bytes(b"ABCD")
    compare(src, dst)
```

## Python 3.13.0 での実行結果

```text
source 2 8
copy 2 8
changed upload/a.jpg
missing upload/b.jpg
extra upload/c.jpg
equal False
source 2 8
copy 2 8
equal True
```

![コピーを修正するとパスの差分2件と内容の差分1件が解消される](/assets/img/architecture/2026-12-20-immich-backup-file-check-terminal.png)

a.jpg は末尾が D から E に変わり、changed と表示されます。今回は1回の名前変更で missing b.jpg と extra c.jpg の2行が出ます。実際のバックアップでは移動か複製かをこの結果だけで判断できません。extra のファイルを削除する前に原本とコピー履歴を確認してください。

## 復元前に確認すること

同じ時点の読み取り専用スナップショットを比較します。走査中にアップロードがあると欠落に見える場合があります。例ではシンボリックリンクのない小さなフォルダーを想定し、全ファイルを読んでパスごとのハッシュ値をメモリに保持します。権限や空のディレクトリは比較しません。

equal True が示すのは、読み取ったパスとファイル内容の一致です。今回は Immich のインストールや DB の復元は行っていません。運用前には隔離環境でダンプと原本を一緒に復元し、アルバムから元の写真をダウンロードするか動画を再生してみてください。

[関連実習 · Trivy で Docker イメージの構成を比較する](/ja/posts/2026-12-20-trivy-docker-image-sbom-diff/)
