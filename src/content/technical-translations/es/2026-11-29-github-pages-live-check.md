---
{
  "schemaVersion": 1,
  "state": "approved",
  "language": "es",
  "translationKey": "2026-11-29-github-pages-live-check",
  "routeSlug": "2026-11-29-github-pages-live-check",
  "kind": "post",
  "title": "Cómo comprobar que un artículo nuevo está publicado tras desplegar en GitHub Pages",
  "description": "Localiza el despliegue de GitHub Pages a partir del commit de fusión y comprueba el título y el enlace de referencia del artículo nuevo en el HTML público.",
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
  "draftSha256": "815d42d5ae1392cceeb0f1fc69bd8069950cd537e618a85783a35afc8f989c47",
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

Si la compilación de la PR pasa, el sitio se puede generar. Para comprobar si el artículo fusionado ya está publicado, busca la ejecución del despliegue de `main` y obtén el contenido directamente en la URL que abrirán los lectores. Comprobar el título y un enlace importante permite detectar también los casos en que otra página devuelve HTTP 200. [Documentación de GitHub Pages sobre flujos de trabajo personalizados](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)

## Encontrar la ejecución del despliegue por el commit de fusión

Cuando publiqué el artículo sobre la reversión de Spring Boot, fusioné la PR y busqué en GitHub Actions la ejecución correspondiente al commit de fusión `8d2e3a9`. Tanto `build / build` como `deploy` finalizaron correctamente. Después comprobé por separado las URL públicas de las versiones en coreano e inglés. Si hay varias ejecuciones, usa el commit para encontrar la correspondiente. [Registro del despliegue](https://github.com/youdozi/youdozi.github.io/actions/runs/46211980470)

## Comprobar el título y el enlace en el HTML público

![Primero se comprueba el estado HTTP de la URL pública. Después se leen el título y los enlaces en el HTML devuelto por esa misma URL. Si coinciden el título y el enlace, se muestra el mensaje de éxito.](/assets/diagrams/technical/es-2026-11-29-github-pages-live-check.svg)

Ejecuta los dos comandos en orden en Bash. El primero muestra el estado HTTP. El segundo lee el HTML recibido con Python 3 y comprueba el título y el enlace.

Comprueba primero el estado HTTP de la URL del artículo. En este ejemplo debe devolver `200`.

```sh
post_url='https://youdozi.github.io/ko/posts/2026-11-29-spring-postgres-rollback/'
curl --silent --show-error --max-time 20 \
  --output /dev/null --write-out '%{http_code}\n' "$post_url"
```

Después, obtén el HTML de esa misma URL y lee `<title>` y `<a href>`. Comprobé que el título contenía «PostgreSQL 스키마 변경 후 Spring Boot 앱을 롤백할 수 있을까?» y que el parámetro `utm_content` del enlace de Gumroad era `spring-postgres-rollback-ko`. El valor esperado en la versión en inglés es `spring-postgres-rollback-en`. El comando siguiente solo solicita la página del blog y lee el enlace externo en el HTML recibido. [Artículo público que utilicé para la comprobación](https://youdozi.github.io/ko/posts/2026-11-29-spring-postgres-rollback/)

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

Al ejecutar el ejemplo con la versión pública en coreano, apareció `Title and referral link OK`. Si el despliegue se completa pero la URL del artículo devuelve `404`, revisa primero la ruta del idioma y el slug. Si devuelve `200` con otro título, abre el cuerpo de la respuesta para comprobar qué artículo se ha servido.
