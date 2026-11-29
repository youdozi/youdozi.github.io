---
{
  "schemaVersion": 1,
  "state": "approved",
  "language": "ja",
  "translationKey": "2026-11-29-github-pages-live-check",
  "routeSlug": "2026-11-29-github-pages-live-check",
  "kind": "post",
  "title": "GitHub Pagesへのデプロイ後に新しい記事が公開されたか確認する方法",
  "description": "マージコミットからGitHub Pagesのデプロイ実行を探し、公開HTMLで新しい記事のタイトルと紹介リンクを確認します。",
  "categories": [
    "tips"
  ],
  "tags": [
    "github-pages",
    "deployment",
    "shell"
  ],
  "sourcePath": "src/content/posts/en/2026-11-29-github-pages-live-check.md",
  "sourceSha256": "cfb6072b656e432236d156f72c6d31539264e176757a550405fbe93a5b716231",
  "draftSha256": "c1f2936231f8c679316396fba572fc532f792959936c455b2b9d347dc25556aa",
  "manifestPath": ".pipeline/technical-translations/batch-168/manifest.json",
  "manifestSha256": "11dcbd82e9071b6e8418c58141c3ed8960e8352c553eae9948c0c1befad5cb76",
  "publishedAt": "2026-11-29T03:25:05.646Z",
  "updatedAt": "2026-11-29T03:25:05.646Z",
  "approval": {
    "kind": "human",
    "reviewedBy": "youdozi",
    "pullRequest": 235,
    "approvedAt": "2026-11-29T03:25:05.646Z",
    "basis": "The owner explicitly requested publication of the approved GitHub Pages live verification draft, using the standard nine-language publishing workflow."
  }
}
---

PRのビルドが通れば、サイトを生成できることが分かります。マージした記事が公開されたか確かめるには、`main`のデプロイ実行を確認し、読者が開くURLから新しい記事を直接取得します。タイトルと重要なリンクまで確認すれば、別のページがHTTP 200を返す場合も見つけられます。[GitHub Pagesのカスタムワークフローのドキュメント](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)

## マージコミットでデプロイ実行を探す

Spring Bootのロールバック記事を公開したときは、PRをマージした後、GitHub Actionsでマージコミット`8d2e3a9`に対応する実行を確認しました。その実行では`build / build`と`deploy`がどちらも成功し、その後、韓国語版と英語版の公開URLをそれぞれ確認しました。実行が複数ある場合は、コミットを手がかりに探します。[実際のデプロイ記録](https://github.com/youdozi/youdozi.github.io/actions/runs/46211980470)

## 公開HTMLでタイトルとリンクを確認する

![公開URLのHTTPステータスを確認し、同じURLのHTMLからタイトルとリンクを読み取ります。両方が期待値に一致すれば成功を出力します。](/assets/diagrams/technical/ja-2026-11-29-github-pages-live-check.svg)

次の二つのコマンドをBashで順番に実行します。最初のコマンドはHTTPステータスを表示します。次のコマンドはPython 3で取得したHTMLを読み、タイトルとリンクを確認します。

まず、記事URLのHTTPステータスを確認します。この例では`200`が返るはずです。

```sh
post_url='https://youdozi.github.io/ko/posts/2026-11-29-spring-postgres-rollback/'
curl --silent --show-error --max-time 20 \
  --output /dev/null --write-out '%{http_code}\n' "$post_url"
```

次に、同じURLからHTMLを取得し、`<title>`と`<a href>`を読み取ります。今回はタイトルに「PostgreSQL 스키마 변경 후 Spring Boot 앱을 롤백할 수 있을까?」が含まれ、Gumroadリンクの`utm_content`が`spring-postgres-rollback-ko`であることを確認しました。英語版の期待値は`spring-postgres-rollback-en`です。次のコマンドがリクエストするのはブログの記事だけで、外部リンクは取得したHTMLから読み取ります。[検証に使った公開記事](https://youdozi.github.io/ko/posts/2026-11-29-spring-postgres-rollback/)

```sh
set -o pipefail
curl --fail --silent --show-error --max-time 20 "$post_url" | python3 -c '
from html.parser import HTMLParser
from sys import stdin
from urllib.parse import parse_qs, urlsplit

class Post(HTMLParser):
    title = ""
    in_title = False
    expected_link = False

    def handle_starttag(self, tag, attrs):
        if tag == "title":
            self.in_title = True
        if tag == "a":
            link = urlsplit(dict(attrs).get("href") or "")
            if (link.hostname == "dozi3.gumroad.com"
                    and link.path == "/l/cldhfl"
                    and parse_qs(link.query).get("utm_content")
                    == ["spring-postgres-rollback-ko"]):
                self.expected_link = True

    def handle_endtag(self, tag):
        if tag == "title":
            self.in_title = False

    def handle_data(self, text):
        if self.in_title:
            self.title += text

post = Post()
post.feed(stdin.read())
if "PostgreSQL 스키마 변경 후 Spring Boot 앱을 롤백할 수 있을까?" not in post.title:
    raise SystemExit("Unexpected page title")
if not post.expected_link:
    raise SystemExit("Expected referral link missing")
print("Title and referral link OK")
'
```

公開された韓国語版で実行すると、`Title and referral link OK`と表示されました。デプロイが成功しているのに記事URLが`404`を返す場合は、まず言語パスとスラッグを確認してください。`200`でもタイトルが違う場合は、レスポンス本文を開いて目的の記事が返されたか確かめます。
