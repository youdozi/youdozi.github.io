---
{
  "title": "Antwortkomprimierung in Spring Boot und gzip-Anfragen vom Client — welcher Body wird kleiner?",
  "description": "HTTP-Header unterscheiden, die Antwortkomprimierung in Spring Boot aktivieren und komprimierte JSON-Anfragen senden und prüfen.",
  "language": "de",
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
  "reviewScope": "RFC 9110 und die offiziellen Dokumentationen zu Spring Boot und curl wurden geprüft. Die Komprimierung und der Bytevergleich nach dem Entpacken wurden mit Python 3 wiederholt. Die HTTP-Beispiele wurden nicht ausgeführt.",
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

In einer Anfrage signalisiert `Accept-Encoding: gzip`, dass der Client eine gzip-komprimierte **Antwort** empfangen kann. Um den **Anfragebody** zu komprimieren, verarbeitet der Client die JSON-Bytes mit gzip und setzt `Content-Encoding: gzip`. Die Spring-Boot-Einstellung `server.compression.enabled` gilt für Antworten des Servers. [RFC 9110 ` 12.5.3](https://www.rfc-editor.org/rfc/rfc9110.html#section-12.5.3) · [Spring Boot zur Antwortkomprimierung](https://docs.spring.io/spring-boot/how-to/webserver.html#howto.webserver.enable-response-compression)

| Ziel | Anfrageheader | Wer komprimiert den Body? |
| --- | --- | --- |
| Eine kleinere Produktliste empfangen | `Accept-Encoding: gzip` | Der Server komprimiert den Antwortbody und setzt `Content-Encoding: gzip` in der Antwort |
| Ein kleineres Paket mit Ereignissen an den Erfassungsserver senden | `Content-Encoding: gzip` | Der Client komprimiert den Anfragebody und die Empfängerseite entpackt ihn |

Beide Header können in derselben Anfrage stehen. Der Client kann Ereignisse komprimiert senden und gleichzeitig eine gzip-Antwort akzeptieren. `Content-Type: application/json` beschreibt das Datenformat nach dem Entpacken. [RFC 9110 ` 8.4](https://www.rfc-editor.org/rfc/rfc9110.html#section-8.4)

![Bei der Antwortkomprimierung akzeptiert der Client gzip per Accept-Encoding und der Server sendet komprimiertes JSON zurück. Bei der Anfragekomprimierung sendet der Client bereits komprimiertes JSON, das die Empfängerseite entpackt.](/assets/img/architecture/spring-http-compression-de.svg)

In beiden Abläufen begleitet `Content-Encoding: gzip` den bereits komprimierten JSON-Body. Der obere Ablauf zeigt den Fall, in dem die Bedingungen für die Antwortkomprimierung erfüllt sind.

## Antwortkomprimierung in Spring Boot aktivieren

Die folgenden Einstellungen gehören in `application.yml`. Spring Boot dokumentiert für die Antwortkomprimierung eine Standardmindestgröße von 2 KB (2.048 Byte). Dieses Beispiel wählt nur `application/json` aus. Soll der Dienst auch HTML oder CSS komprimieren, gehören die passenden Typen in `mime-types`. [Spring Boot zur Antwortkomprimierung](https://docs.spring.io/spring-boot/how-to/webserver.html#howto.webserver.enable-response-compression)

```yaml
server:
  compression:
    enabled: true
    min-response-size: 2KB
    mime-types: application/json
```

Angenommen, `/api/products` liefert lokal immer dieselbe JSON-Antwort mit mehr als 2 KB. Mit Bash und den Werkzeugen `curl`, `grep`, `wc`, `gzip` und `cmp` lassen sich die Antwortheader und Bodygrößen vergleichen. Dazu geht je eine Anfrage mit `identity` und `gzip` an dieselbe URL.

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

Bei aktiver gzip-Komprimierung steht `Content-Encoding: gzip` in `gzip.headers`. Der letzte `cmp`-Aufruf ist erfolgreich, wenn der entpackte Body dem Original entspricht. Die Befehle speichern den Body für den Größenvergleich in komprimierter Form. Mit `curl --compressed` entpackt curl die Antwort automatisch. Die Größe der gespeicherten Datei weicht dann von der Größe des übertragenen komprimierten Bodys ab. In den gespeicherten Headern kann `Content-Encoding: gzip` weiterhin stehen. [curl-Dokumentation zu `--compressed`](https://curl.se/docs/manpage.html#--compressed)

## Eine gzip-Anfrage vom Client senden

Bei APIs, die viel JSON pro Anfrage erhalten, etwa bei der Ereigniserfassung, kann der Client den Body komprimieren. Das Beispiel setzt voraus, dass der lokale Endpunkt `/api/events` gzip-Anfragebodys ausdrücklich unterstützt. `--data-binary` sendet die komprimierten Bytes unverändert. [curl-Dokumentation zu `--data-binary`](https://curl.se/docs/manpage.html#--data-binary)

```bash
printf '%s' '{"events":[{"type":"page_view","page":"/products"}]}' > events.json
gzip -c events.json > events.json.gz

curl -i http://localhost:8080/api/events \
  -H 'Content-Type: application/json' \
  -H 'Content-Encoding: gzip' \
  --data-binary @events.json.gz
```

Die Empfängerseite muss gzip vor dem Parsen des JSON entpacken. Übernimmt ein Gateway das Entpacken, leitet es den entpackten Body weiter und behandelt `Content-Encoding` und `Content-Length` passend zum weitergeleiteten Body. Übernimmt die Anwendung das Entpacken, legt sie die unterstützten Endpunkte und getrennte Grenzen für die komprimierte und entpackte Größe fest. Bei einer Ablehnung wegen einer nicht unterstützten Inhaltskodierung kann der Server `415 Unsupported Media Type` senden und die akzeptierten Kodierungen in `Accept-Encoding` der Antwort angeben. [RFC 9110 ` 12.5.3](https://www.rfc-editor.org/rfc/rfc9110.html#section-12.5.3)

## Was im Betrieb zu prüfen ist

- **Antwortkomprimierung.** Die direkte Antwort der Anwendung mit der Antwort auf dem tatsächlichen Nutzerpfad vergleichen. Ein CDN oder Proxy kann die Komprimierung übernehmen. Bei aktivem Caching `Vary: Accept-Encoding` zusammen mit der Cachekonfiguration prüfen. [RFC 9110 ` 12.5.5](https://www.rfc-editor.org/rfc/rfc9110.html#section-12.5.5)
- **Anfragekomprimierung.** Dasselbe JSON unkomprimiert und mit gzip senden und das fachliche Ergebnis vergleichen. Prüfen, ob der Dienst beschädigtes gzip und Anfragen oberhalb der entpackten Größengrenze vor dem Speichern ablehnt.
- **Komprimierungsergebnis.** Bodygröße, Verarbeitungszeit und CPU-Auslastung mit repräsentativen Daten messen. Lokal wurde das obige `page_view`-Ereignis 100-mal wiederholt, mit `json.dumps(..., separators=(',', ':'))` serialisiert und mit `gzip.compress(..., mtime=0)` in Python 3 komprimiert. Die Größe sank von 4.012 auf 97 Byte. Nach dem Entpacken stimmten die Bytes mit dem Original überein. Das Ergebnis gilt für ein Beispiel mit vielen Wiederholungen. Der HTTP-Pfad über Spring Boot und einen Proxy wurde nicht ausgeführt.

Ein eigener Artikel vergleicht die HTTP-Clients in Spring. [WebClient und RestClient im Vergleich](/de/posts/2026-10-31-webclient-restclient-comparison/)
