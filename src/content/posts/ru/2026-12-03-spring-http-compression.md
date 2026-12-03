---
{
  "title": "Сжатие ответов в Spring Boot и gzip-запросы клиента — какое тело станет меньше?",
  "description": "Разберитесь в назначении HTTP-заголовков, включите сжатие ответов в Spring Boot и проверьте отправку JSON-запроса в gzip.",
  "language": "ru",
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
  "reviewScope": "Сведения сверены с RFC 9110 и официальной документацией Spring Boot и curl. В Python 3 повторены сжатие и распаковка gzip, проверено совпадение байтов. Примеры HTTP не запускались.",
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

Заголовок запроса `Accept-Encoding: gzip` сообщает, что клиент может принять **ответ**, сжатый gzip. Чтобы сжать тело **запроса**, клиент сжимает байты JSON и добавляет `Content-Encoding: gzip`. Настройка Spring Boot `server.compression.enabled` применяется к ответам сервера. [RFC 9110 ` 12.5.3](https://www.rfc-editor.org/rfc/rfc9110.html#section-12.5.3) · [Сжатие ответов в Spring Boot](https://docs.spring.io/spring-boot/how-to/webserver.html#howto.webserver.enable-response-compression)

| Цель | Заголовок запроса | Кто сжимает тело? |
| --- | --- | --- |
| Получить список товаров меньшего размера | `Accept-Encoding: gzip` | Сервер сжимает тело ответа и добавляет в ответ `Content-Encoding: gzip` |
| Отправить на сервер сбора событий пакет меньшего размера | `Content-Encoding: gzip` | Клиент сжимает тело запроса, а получатель распаковывает его |

В одном запросе могут быть оба заголовка. Клиент может отправить события в gzip и одновременно указать, что принимает сжатый ответ. `Content-Type: application/json` описывает формат данных после распаковки. [RFC 9110 ` 8.4](https://www.rfc-editor.org/rfc/rfc9110.html#section-8.4)

![При сжатии ответа клиент сообщает о поддержке gzip через Accept-Encoding, а сервер возвращает сжатый JSON. При сжатии запроса клиент отправляет уже сжатый JSON, а получатель распаковывает его.](/assets/img/architecture/spring-http-compression-ru.svg)

В обоих случаях `Content-Encoding: gzip` сопровождает уже сжатое тело JSON. Схема ответа показывает случай, когда сервер выполняет условия для сжатия.

## Включение сжатия ответов в Spring Boot

Добавьте настройки в `application.yml`. По документации Spring Boot минимальный размер ответа для сжатия по умолчанию составляет 2 КБ (2 048 байт). В примере выбран только `application/json`. Если службе нужно сжимать HTML или CSS, добавьте нужные типы в `mime-types`. [Сжатие ответов в Spring Boot](https://docs.spring.io/spring-boot/how-to/webserver.html#howto.webserver.enable-response-compression)

```yaml
server:
  compression:
    enabled: true
    min-response-size: 2KB
    mime-types: application/json
```

Допустим, локальный `/api/products` всегда возвращает один и тот же ответ JSON размером более 2 КБ. В Bash с доступными `curl`, `grep`, `wc`, `gzip` и `cmp` отправьте на один URL два запроса с `identity` и `gzip` соответственно, чтобы сравнить заголовки ответов и размеры тел.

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

Если gzip применяется, в `gzip.headers` будет `Content-Encoding: gzip`. Последняя команда `cmp` завершится успешно, если распакованное тело совпадает с исходным. Эти команды сохраняют тело в сжатом виде для сравнения размеров. С `curl --compressed` curl автоматически распаковывает тело ответа, поэтому размер сохранённого файла отличается от размера переданного сжатого тела. В сохранённых заголовках при этом может остаться `Content-Encoding: gzip`. [Документация curl по `--compressed`](https://curl.se/docs/manpage.html#--compressed)

## Отправка gzip-запроса с клиента

Клиент может сжимать тело запросов с большим объёмом JSON, например при сборе событий. Пример предполагает, что локальная конечная точка `/api/events` явно поддерживает тела запросов в gzip. `--data-binary` отправляет сжатые байты без изменений. [Документация curl по `--data-binary`](https://curl.se/docs/manpage.html#--data-binary)

```bash
printf '%s' '{"events":[{"type":"page_view","page":"/products"}]}' > events.json
gzip -c events.json > events.json.gz

curl -i http://localhost:8080/api/events \
  -H 'Content-Type: application/json' \
  -H 'Content-Encoding: gzip' \
  --data-binary @events.json.gz
```

Получатель должен распаковать gzip до разбора JSON. Если это делает шлюз, он передаёт приложению распакованное тело и обрабатывает `Content-Encoding` и `Content-Length` в соответствии с передаваемым телом. Если распаковкой занимается приложение, определите поддерживаемые конечные точки и установите отдельные ограничения на размер до и после распаковки. При отклонении запроса из-за неподдерживаемого кодирования содержимого сервер может вернуть `415 Unsupported Media Type` и указать допустимые способы кодирования в `Accept-Encoding` ответа. [RFC 9110 ` 12.5.3](https://www.rfc-editor.org/rfc/rfc9110.html#section-12.5.3)

## Что проверить в рабочей среде

- **Сжатие ответов.** Сравните прямой ответ приложения с ответом, который получает пользователь по реальному маршруту. За сжатие может отвечать CDN или прокси. Если по пути используется кеш, проверьте `Vary: Accept-Encoding` вместе с настройками кеша. [RFC 9110 ` 12.5.5](https://www.rfc-editor.org/rfc/rfc9110.html#section-12.5.5)
- **Сжатие запросов.** Отправьте одинаковый JSON без сжатия и в gzip. Убедитесь, что приложение в обоих случаях даёт один и тот же результат. Проверьте, что повреждённые данные gzip и запросы, превышающие лимит размера после распаковки, отклоняются до записи данных.
- **Эффект сжатия.** Измеряйте размер тела, время обработки и загрузку CPU на типичных данных. В локальном опыте на Python 3 событие `page_view` из примера повторили 100 раз, сериализовали через `json.dumps(..., separators=(',', ':'))` и сжали через `gzip.compress(..., mtime=0)`. Размер уменьшился с 4 012 до 97 байт. После распаковки байты совпали с исходными. В образце много повторений. HTTP-маршрут через Spring Boot и прокси не проверялся.

В отдельной статье сравниваются HTTP-клиенты Spring. [Сравнение WebClient и RestClient](/ru/posts/2026-10-31-webclient-restclient-comparison/)
