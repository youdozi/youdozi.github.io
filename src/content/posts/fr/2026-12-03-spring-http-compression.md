---
{
  "title": "Compression des réponses Spring Boot et requêtes gzip du client — quel corps devient plus petit ?",
  "description": "Distinguez les en-têtes HTTP, activez la compression des réponses Spring Boot et envoyez puis vérifiez une requête JSON compressée.",
  "language": "fr",
  "translationKey": "2026-12-03-spring-http-compression",
  "routeSlug": "2026-12-03-spring-http-compression",
  "kind": "post",
  "publishedAt": "2026-12-03T15:16:35+09:00",
  "categories": [
    "springboot"
  ],
  "tags": [
    "spring-boot",
    "http",
    "gzip"
  ],
  "reviewedAt": "2026-12-03",
  "reviewStatus": "source-audited",
  "reviewScope": "La RFC 9110 et les documentations officielles de Spring Boot et de curl ont été consultées. L’aller-retour gzip et l’égalité des octets ont été vérifiés avec Python 3. Les exemples HTTP n’ont pas été exécutés.",
  "reviewSources": [
    "https://www.rfc-editor.org/rfc/rfc9110.html#section-12.5.3",
    "https://www.rfc-editor.org/rfc/rfc9110.html#section-8.4",
    "https://www.rfc-editor.org/rfc/rfc9110.html#section-12.5.5",
    "https://docs.spring.io/spring-boot/how-to/webserver.html#howto.webserver.enable-response-compression",
    "https://curl.se/docs/manpage.html#--compressed",
    "https://curl.se/docs/manpage.html#--data-binary"
  ]
}
---

Dans une requête, `Accept-Encoding: gzip` indique que le client peut recevoir une **réponse** compressée avec gzip. Pour compresser le corps d’une **requête**, le client applique gzip aux octets JSON et ajoute `Content-Encoding: gzip`. Le réglage `server.compression.enabled` de Spring Boot s’applique aux réponses envoyées par le serveur. [RFC 9110 ` 12.5.3](https://www.rfc-editor.org/rfc/rfc9110.html#section-12.5.3) · [Compression des réponses dans Spring Boot](https://docs.spring.io/spring-boot/how-to/webserver.html#howto.webserver.enable-response-compression)

| Objectif | En-tête de la requête | Qui compresse le corps ? |
| --- | --- | --- |
| Recevoir une liste de produits plus légère | `Accept-Encoding: gzip` | Le serveur compresse le corps et ajoute `Content-Encoding: gzip` à la réponse |
| Envoyer un lot d’événements plus léger au serveur de collecte | `Content-Encoding: gzip` | Le client compresse le corps de la requête et le destinataire le décompresse |

Les deux en-têtes peuvent figurer dans la même requête. Le client peut envoyer ses événements compressés avec gzip et signaler qu’il accepte aussi une réponse compressée. `Content-Type: application/json` indique le format des données à lire après décompression. [RFC 9110 ` 8.4](https://www.rfc-editor.org/rfc/rfc9110.html#section-8.4)

![Pour compresser la réponse, le client accepte gzip avec Accept-Encoding et le serveur renvoie du JSON compressé. Pour compresser la requête, le client envoie du JSON déjà compressé et le destinataire le décompresse.](/assets/img/architecture/spring-http-compression-fr.svg)

Dans les deux cas, `Content-Encoding: gzip` accompagne le corps JSON déjà compressé. Le premier parcours illustre le cas où les conditions de compression de la réponse sont remplies.

## Activer la compression des réponses dans Spring Boot

Ajoutez les réglages suivants à `application.yml`. La documentation de Spring Boot fixe le seuil minimal par défaut à 2 Ko (2 048 octets). Cet exemple sélectionne uniquement `application/json`. Si le service doit également compresser du HTML ou du CSS, ajoutez les types nécessaires à `mime-types`. [Compression des réponses dans Spring Boot](https://docs.spring.io/spring-boot/how-to/webserver.html#howto.webserver.enable-response-compression)

```yaml
server:
  compression:
    enabled: true
    min-response-size: 2KB
    mime-types: application/json
```

Supposons que `/api/products` renvoie toujours la même réponse JSON de plus de 2 Ko sur le serveur local. Avec Bash et les outils `curl`, `grep`, `wc`, `gzip` et `cmp`, envoyez une requête avec `identity` puis une autre avec `gzip` à la même URL pour comparer les en-têtes et la taille des corps de réponse.

```bash
url=http://localhost:8080/api/products

curl -fsS -D plain.headers -o response.json \
  -H 'Accept-Encoding: identity' "$url"

curl -fsS -D gzip.headers -o response.gz \
  -H 'Accept-Encoding: gzip' "$url"

grep -i '^content-encoding:' gzip.headers
wc -c response.json response.gz
gzip -dc response.gz | cmp response.json -
```

Si gzip est appliqué, `gzip.headers` affiche `Content-Encoding: gzip`. Le dernier `cmp` réussit si le corps décompressé correspond à l’original. Les commandes enregistrent le corps sous sa forme compressée pour en comparer la taille. Avec `curl --compressed`, curl décompresse le corps automatiquement. La taille du fichier enregistré diffère alors de celle du corps compressé transmis. Les en-têtes enregistrés peuvent toujours indiquer `Content-Encoding: gzip`. [Documentation de `--compressed` dans curl](https://curl.se/docs/manpage.html#--compressed)

## Envoyer une requête gzip depuis le client

Le client peut compresser le corps des requêtes riches en JSON, par exemple pour la collecte d’événements. Cet exemple suppose que le point d’accès local `/api/events` prend explicitement en charge les corps de requête compressés avec gzip. `--data-binary` transmet les octets compressés tels quels. [Documentation de `--data-binary` dans curl](https://curl.se/docs/manpage.html#--data-binary)

```bash
printf '%s' '{"events":[{"type":"page_view","page":"/products"}]}' > events.json
gzip -c events.json > events.json.gz

curl -i http://localhost:8080/api/events \
  -H 'Content-Type: application/json' \
  -H 'Content-Encoding: gzip' \
  --data-binary @events.json.gz
```

Le destinataire doit décompresser le corps avant d’analyser le JSON. Si une passerelle s’en charge, elle transmet le corps décompressé et traite `Content-Encoding` et `Content-Length` en fonction du corps transmis. Si l’application s’en charge, définissez les points d’accès concernés et fixez des limites distinctes pour la taille compressée et la taille décompressée. Si le serveur refuse un codage de contenu non pris en charge, il peut répondre avec `415 Unsupported Media Type` et indiquer les codages acceptés dans `Accept-Encoding` de la réponse. [RFC 9110 ` 12.5.3](https://www.rfc-editor.org/rfc/rfc9110.html#section-12.5.3)

## Que vérifier en production ?

- **Compression des réponses.** Comparez la réponse directe de l’application à celle obtenue en suivant le parcours des utilisateurs. Un CDN ou un proxy peut se charger de la compression. Si le parcours utilise un cache, vérifiez `Vary: Accept-Encoding` et les réglages du cache ensemble. [RFC 9110 ` 12.5.5](https://www.rfc-editor.org/rfc/rfc9110.html#section-12.5.5)
- **Compression des requêtes.** Envoyez le même JSON sans compression et avec gzip, puis vérifiez que le résultat métier est identique. Vérifiez que le service rejette les données gzip corrompues et les requêtes dépassant la taille maximale après décompression avant d’enregistrer des données.
- **Résultats de la compression.** Mesurez la taille du corps, le temps de traitement et la charge CPU avec des données représentatives. Lors d’un essai local avec Python 3, l’événement `page_view` ci-dessus a été répété 100 fois, sérialisé avec `json.dumps(..., separators=(',', ':'))` et compressé avec `gzip.compress(..., mtime=0)`. Le corps est passé de 4 012 à 97 octets et les octets décompressés correspondaient à l’original. L’échantillon contenait beaucoup de répétitions. Le parcours HTTP passant par Spring Boot et un proxy n’a pas été testé.

Un autre guide compare les clients HTTP de Spring. [WebClient ou RestClient](/fr/posts/2026-10-31-webclient-restclient-comparison/)
