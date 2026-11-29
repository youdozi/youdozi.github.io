---
{
  "schemaVersion": 1,
  "state": "approved",
  "language": "ru",
  "translationKey": "2026-11-29-github-pages-live-check",
  "routeSlug": "2026-11-29-github-pages-live-check",
  "kind": "post",
  "title": "Как проверить, что новая статья появилась на сайте после развёртывания в GitHub Pages",
  "description": "Найдите развёртывание GitHub Pages по коммиту слияния и проверьте заголовок новой статьи и реферальную ссылку в общедоступном HTML.",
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
  "draftSha256": "1565e738f07be6acff54a171639bafc62f619863fe7b8cfaf474213fa716361d",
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

Если сборка PR прошла, сайт можно сгенерировать. Чтобы проверить, опубликована ли статья после слияния, найдите запуск развёртывания для `main` и получите новую статью по адресу, который откроют читатели. Проверка заголовка и важной ссылки также помогает обнаружить случаи, когда HTTP 200 возвращает другая страница. [Документация GitHub Pages по пользовательским рабочим процессам](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)

## Найти запуск развёртывания по коммиту слияния

Когда я публиковал статью об откате Spring Boot, после слияния PR я нашёл в GitHub Actions запуск для коммита слияния `8d2e3a9`. В этом запуске и `build / build`, и `deploy` завершились успешно. Затем я по отдельности проверил общедоступные адреса корейской и английской версий. Если запусков несколько, нужный можно найти по коммиту. [Запись о развёртывании](https://github.com/youdozi/youdozi.github.io/actions/runs/46211980470)

## Проверить заголовок и ссылку в общедоступном HTML

![Сначала проверяется HTTP-статус общедоступного URL. Затем из HTML по тому же адресу считываются заголовок и ссылки. Если оба значения соответствуют ожидаемым, выводится сообщение об успехе.](/assets/diagrams/technical/ru-2026-11-29-github-pages-live-check.svg)

Выполните обе команды по порядку в Bash. Первая выводит HTTP-статус. Вторая использует Python 3, чтобы прочитать полученный HTML и проверить заголовок и ссылку.

Сначала проверьте HTTP-статус по адресу статьи. В этом примере ожидается `200`.

```sh
post_url='https://youdozi.github.io/ko/posts/2026-11-29-spring-postgres-rollback/'
curl --silent --show-error --max-time 20 \
  --output /dev/null --write-out '%{http_code}\n' "$post_url"
```

Затем получите HTML по тому же адресу и прочитайте `<title>` и `<a href>`. Я проверил, что заголовок содержит «PostgreSQL 스키마 변경 후 Spring Boot 앱을 롤백할 수 있을까?», а параметр `utm_content` в ссылке Gumroad равен `spring-postgres-rollback-ko`. Для английской версии ожидаемое значение — `spring-postgres-rollback-en`. Следующая команда запрашивает только страницу блога и считывает внешнюю ссылку из полученного HTML. [Статья, использованная для проверки](https://youdozi.github.io/ko/posts/2026-11-29-spring-postgres-rollback/)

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

При запуске примера для общедоступной корейской версии появилось сообщение `Title and referral link OK`. Если развёртывание прошло успешно, но URL статьи возвращает `404`, сначала проверьте языковой сегмент пути и слаг. Если URL возвращает `200`, а заголовок отличается, откройте тело ответа и проверьте, какая статья была возвращена.
