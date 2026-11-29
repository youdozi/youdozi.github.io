---
{
  "schemaVersion": 1,
  "state": "approved",
  "language": "fr",
  "translationKey": "2026-11-29-github-pages-live-check",
  "routeSlug": "2026-11-29-github-pages-live-check",
  "kind": "post",
  "title": "Comment vérifier qu’un nouvel article est en ligne après un déploiement GitHub Pages",
  "description": "Retrouvez le déploiement GitHub Pages à partir du commit de fusion, puis vérifiez le titre du nouvel article et son lien de parrainage dans le HTML public.",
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
  "draftSha256": "edc65f47df4d57f9bcff8e5f6c7c3d95a6c83d3d2e8ddc13457e9c3272f636a3",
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

Si le build de la PR réussit, le site peut être généré. Pour vérifier que l’article fusionné est en ligne, consultez l’exécution du déploiement de `main` et récupérez directement le nouvel article à l’URL qu’ouvriront les lecteurs. En vérifiant le titre et un lien important, vous pouvez aussi repérer les cas où une autre page renvoie un statut HTTP 200. [Documentation GitHub Pages sur les workflows personnalisés](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)

## Retrouver le déploiement à partir du commit de fusion

Pour publier l’article sur le retour à une version antérieure de Spring Boot, j’ai fusionné la PR, puis cherché dans GitHub Actions l’exécution associée au commit de fusion `8d2e3a9`. Les jobs `build / build` et `deploy` ont tous deux réussi. J’ai ensuite vérifié séparément les URL publiques des versions coréenne et anglaise. S’il y a plusieurs exécutions, le commit permet de retrouver la bonne. [Historique du déploiement](https://github.com/youdozi/youdozi.github.io/actions/runs/46211980470)

## Vérifier le titre et le lien dans le HTML public

![La vérification commence par le statut HTTP de l’URL publique. Elle lit ensuite le titre et les liens dans le HTML renvoyé par la même URL et affiche un message de réussite si les deux valeurs correspondent.](/assets/diagrams/technical/fr-2026-11-29-github-pages-live-check.svg)

Exécutez les deux commandes dans l’ordre avec Bash. La première affiche le statut HTTP. La seconde lit le HTML reçu avec Python 3 et vérifie le titre et le lien.

Vérifiez d’abord le statut HTTP de l’URL de l’article. Dans cet exemple, vous devez obtenir `200`.

```sh
post_url='https://youdozi.github.io/ko/posts/2026-11-29-spring-postgres-rollback/'
curl --silent --show-error --max-time 20 \
  --output /dev/null --write-out '%{http_code}\n' "$post_url"
```

Récupérez ensuite le HTML à la même URL et lisez `<title>` et `<a href>`. J’ai vérifié que le titre contenait « PostgreSQL 스키마 변경 후 Spring Boot 앱을 롤백할 수 있을까? » et que le paramètre `utm_content` du lien Gumroad valait `spring-postgres-rollback-ko`. Pour la version anglaise, la valeur attendue est `spring-postgres-rollback-en`. La commande ci-dessous interroge uniquement la page du blog et lit le lien externe dans le HTML reçu. [Article public utilisé pour la vérification](https://youdozi.github.io/ko/posts/2026-11-29-spring-postgres-rollback/)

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

En exécutant l’exemple sur la version coréenne publique, j’ai obtenu `Title and referral link OK`. Si le déploiement a réussi mais que l’URL de l’article renvoie `404`, vérifiez d’abord le chemin de langue et le slug. Si elle renvoie `200` avec un titre différent, ouvrez le corps de la réponse pour voir quel article a été servi.
