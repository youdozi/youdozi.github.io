---
{
  "schemaVersion": 1,
  "state": "approved",
  "language": "de",
  "translationKey": "2026-11-29-github-pages-live-check",
  "routeSlug": "2026-11-29-github-pages-live-check",
  "kind": "post",
  "title": "So prüfen Sie, ob ein neuer Beitrag nach dem GitHub-Pages-Deployment online ist",
  "description": "Finden Sie das GitHub-Pages-Deployment über den Merge-Commit und prüfen Sie Titel und Empfehlungslink des neuen Beitrags im öffentlichen HTML.",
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
  "draftSha256": "bbd8d2af25b2b5cd1fd4f808e971c903e31db1150663b133c3ab99389ada35bb",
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

Ein erfolgreicher PR-Build zeigt, dass sich die Website erzeugen lässt. Ob der zusammengeführte Beitrag öffentlich ist, prüfen Sie über den Deployment-Lauf für `main` und einen direkten Abruf der neuen Seite unter der URL, die Leserinnen und Leser öffnen. Wer Titel und einen wichtigen Link prüft, erkennt auch Fälle, in denen eine andere Seite HTTP 200 zurückgibt. [GitHub-Pages-Dokumentation zu benutzerdefinierten Workflows](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)

## Den Deployment-Lauf über den Merge-Commit finden

Als ich den Beitrag zum Spring-Boot-Rollback veröffentlichte, führte ich den PR zusammen und suchte in GitHub Actions den Lauf zum Merge-Commit `8d2e3a9`. In diesem Lauf waren sowohl `build / build` als auch `deploy` erfolgreich. Danach prüfte ich die öffentlichen URLs der koreanischen und englischen Ausgaben einzeln. Bei mehreren Läufen lässt sich der richtige über den Commit finden. [Tatsächlicher Deployment-Lauf](https://github.com/youdozi/youdozi.github.io/actions/runs/46211980470)

## Titel und Link im öffentlichen HTML prüfen

![Die Prüfung beginnt mit dem HTTP-Status der öffentlichen URL. Anschließend liest sie Titel und Links aus dem HTML derselben URL und meldet Erfolg, wenn beide den erwarteten Werten entsprechen.](/assets/diagrams/technical/de-2026-11-29-github-pages-live-check.svg)

Führen Sie die beiden Befehle nacheinander in Bash aus. Der erste zeigt den HTTP-Status an. Der zweite liest das gelieferte HTML mit Python 3 und prüft Titel und Link.

Prüfen Sie zuerst den HTTP-Status der Beitrags-URL. In diesem Beispiel sollte `200` zurückkommen.

```sh
post_url='https://youdozi.github.io/ko/posts/2026-11-29-spring-postgres-rollback/'
curl --silent --show-error --max-time 20 \
  --output /dev/null --write-out '%{http_code}\n' "$post_url"
```

Rufen Sie dann das HTML derselben URL ab und lesen Sie `<title>` und `<a href>` aus. Ich habe geprüft, ob der Titel „PostgreSQL 스키마 변경 후 Spring Boot 앱을 롤백할 수 있을까?“ enthielt und ob beim Gumroad-Link `utm_content` den Wert `spring-postgres-rollback-ko` hatte. Für die englische Ausgabe ist `spring-postgres-rollback-en` der erwartete Wert. Der folgende Befehl ruft nur die Blogseite ab und liest den externen Link aus dem gelieferten HTML. [Öffentlicher Beitrag für die Prüfung](https://youdozi.github.io/ko/posts/2026-11-29-spring-postgres-rollback/)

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

Bei der öffentlichen koreanischen Ausgabe lautete die Ausgabe `Title and referral link OK`. War das Deployment erfolgreich, liefert die Beitrags-URL aber `404`, prüfen Sie zuerst den Sprachpfad und den Slug. Bei `200` mit einem anderen Titel öffnen Sie den Antworttext und prüfen Sie, welcher Beitrag geliefert wurde.
