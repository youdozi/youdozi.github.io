---
{
  "title": "Compresión de respuestas en Spring Boot y solicitudes gzip del cliente — ¿qué cuerpo se reduce?",
  "description": "Distingue los encabezados HTTP, activa la compresión de respuestas en Spring Boot y envía y comprueba una solicitud JSON comprimida.",
  "language": "es",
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
  "reviewScope": "Se consultaron RFC 9110 y la documentación oficial de Spring Boot y curl. Se repitió la compresión y se comprobó que Python 3 recuperaba los mismos bytes. Los ejemplos HTTP no se ejecutaron.",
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

En una solicitud, `Accept-Encoding: gzip` indica que el cliente puede recibir una **respuesta** comprimida con gzip. Para comprimir el cuerpo de una **solicitud**, el cliente aplica gzip a los bytes del JSON y añade `Content-Encoding: gzip`. La opción `server.compression.enabled` de Spring Boot se aplica a las respuestas que envía el servidor. [RFC 9110 ` 12.5.3](https://www.rfc-editor.org/rfc/rfc9110.html#section-12.5.3) · [Compresión de respuestas en Spring Boot](https://docs.spring.io/spring-boot/how-to/webserver.html#howto.webserver.enable-response-compression)

| Objetivo | Encabezado de la solicitud | ¿Quién comprime el cuerpo? |
| --- | --- | --- |
| Recibir una lista de productos más pequeña | `Accept-Encoding: gzip` | El servidor comprime el cuerpo y añade `Content-Encoding: gzip` a la respuesta |
| Enviar un lote de eventos más pequeño al servidor de recolección | `Content-Encoding: gzip` | El cliente comprime el cuerpo de la solicitud y el receptor lo descomprime |

Ambos encabezados pueden aparecer en la misma solicitud. El cliente puede comprimir sus eventos y avisar al servidor de que acepta una respuesta comprimida con gzip. `Content-Type: application/json` indica el formato de los datos que se leen después de descomprimir el cuerpo. [RFC 9110 ` 8.4](https://www.rfc-editor.org/rfc/rfc9110.html#section-8.4)

![Para comprimir la respuesta, el cliente admite gzip mediante Accept-Encoding y el servidor devuelve JSON comprimido. Para comprimir la solicitud, el cliente envía JSON que ya ha comprimido y el receptor lo descomprime.](/assets/img/architecture/spring-http-compression-es.svg)

En ambos flujos, `Content-Encoding: gzip` acompaña al cuerpo JSON ya comprimido. El flujo de respuesta muestra el caso en que el servidor cumple las condiciones para comprimirla.

## Activar la compresión de respuestas en Spring Boot

Añade esta configuración a `application.yml`. Spring Boot documenta un tamaño mínimo predeterminado de 2 KB (2048 bytes) para comprimir respuestas. El ejemplo selecciona solo `application/json`. Si el servicio también debe comprimir HTML o CSS, añade los tipos necesarios a `mime-types`. [Compresión de respuestas en Spring Boot](https://docs.spring.io/spring-boot/how-to/webserver.html#howto.webserver.enable-response-compression)

```yaml
server:
  compression:
    enabled: true
    min-response-size: 2KB
    mime-types: application/json
```

Supón que `/api/products` devuelve siempre la misma respuesta JSON, de más de 2 KB, en el servidor local. Con Bash y las herramientas `curl`, `grep`, `wc`, `gzip` y `cmp`, envía una solicitud con `identity` y otra con `gzip` a la misma URL para comparar sus encabezados de respuesta y el tamaño de sus cuerpos.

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

Si se aplica gzip, `gzip.headers` muestra `Content-Encoding: gzip`. El último `cmp` termina correctamente si el cuerpo descomprimido coincide con el original. Los comandos guardan el cuerpo comprimido para comparar los tamaños. Con `curl --compressed`, curl descomprime el cuerpo automáticamente, así que el tamaño del archivo guardado difiere del tamaño del cuerpo comprimido que se transmitió. Los encabezados guardados pueden seguir mostrando `Content-Encoding: gzip`. [Documentación de `--compressed` en curl](https://curl.se/docs/manpage.html#--compressed)

## Enviar una solicitud gzip desde el cliente

El cliente puede comprimir el cuerpo en API que reciben mucho JSON por solicitud, como las de recolección de eventos. Este ejemplo presupone que el endpoint local `/api/events` admite expresamente cuerpos comprimidos con gzip. `--data-binary` transmite los bytes comprimidos tal como están. [Documentación de `--data-binary` en curl](https://curl.se/docs/manpage.html#--data-binary)

```bash
printf '%s' '{"events":[{"type":"page_view","page":"/products"}]}' > events.json
gzip -c events.json > events.json.gz

curl -i http://localhost:8080/api/events \
  -H 'Content-Type: application/json' \
  -H 'Content-Encoding: gzip' \
  --data-binary @events.json.gz
```

El receptor debe descomprimir el cuerpo antes de interpretar el JSON. Si lo hace una puerta de enlace, reenvía el cuerpo descomprimido y ajusta el tratamiento de `Content-Encoding` y `Content-Length` al cuerpo que entrega. Si lo hace la aplicación, define qué endpoints lo admiten y establece límites separados para el tamaño comprimido y el descomprimido. Al rechazar una codificación de contenido no admitida, el servidor puede responder con `415 Unsupported Media Type` e indicar las codificaciones aceptadas en `Accept-Encoding` de la respuesta. [RFC 9110 ` 12.5.3](https://www.rfc-editor.org/rfc/rfc9110.html#section-12.5.3)

## Qué comprobar en producción

- **Compresión de respuestas.** Compara la respuesta directa de la aplicación con la que llega por la ruta real de los usuarios. Una CDN o un proxy pueden encargarse de comprimirla. Si se usa caché, revisa juntos `Vary: Accept-Encoding` y la configuración de la caché. [RFC 9110 ` 12.5.5](https://www.rfc-editor.org/rfc/rfc9110.html#section-12.5.5)
- **Compresión de solicitudes.** Envía el mismo JSON sin comprimir y con gzip y comprueba que ambos producen el mismo resultado en la aplicación. Verifica que el servicio rechace los datos gzip dañados o las solicitudes que superan el límite de tamaño descomprimido antes de guardar datos.
- **Resultados de la compresión.** Mide el tamaño del cuerpo, el tiempo de procesamiento y el uso de CPU con datos representativos. En una prueba local con Python 3 se repitió 100 veces el evento `page_view` anterior, se serializó con `json.dumps(..., separators=(',', ':'))` y se comprimió con `gzip.compress(..., mtime=0)`. El cuerpo pasó de 4012 a 97 bytes y los bytes descomprimidos coincidieron con los originales. La muestra contenía muchas repeticiones. La ruta HTTP a través de Spring Boot y un proxy no se probó.

Otra guía compara los clientes HTTP en Spring. [WebClient frente a RestClient](/es/posts/2026-10-31-webclient-restclient-comparison/)
