---
{"updatedAt": "2026-12-15T05:43:00Z"}
---

## Когда можно открыть каталог и приём заказов

На учениях данные каталога могут отставать на 30 секунд. Для заказов допустима потеря данных за 5 секунд, а целевое время восстановления составляет 60 секунд. Через 20 секунд реплика отстаёт на 12 секунд. Каталог можно открыть, а приём заказов пока отложить.

На 75-й секунде отставание сократилось до 3 секунд, запись в прежнюю базу заблокирована. Условия возобновления приёма заказов в этом упражнении выполнены. Зафиксируйте также превышение целевого времени на 15 секунд.

Сначала проверьте свежесть данных для чтения. Возобновлять запись можно, когда разрыв с последним подтверждённым изменением не превышает пяти секунд, а запись на прежнем основном узле заблокирована. Через 40 секунд разрыв составляет три секунды, но прежний узел всё ещё принимает записи. Запись пока не возобновляется. [Документация AWS о RPO, RTO и блокировке записи](https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/aurora-global-database-disaster-recovery.html)

<figure style="margin-inline:0">
<svg xmlns="http://www.w3.org/2000/svg" width="300" height="184" viewBox="0 0 300 184" style="max-width:100%;height:auto" role="img" aria-label="Журнал восстановления → Проверить свежесть данных → Проверить условия записи и время → Решить, что открыть">
<title>Журнал восстановления → Проверить свежесть данных → Проверить условия записи и время → Решить, что открыть</title>
<rect x="2" y="2" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="24" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">Журнал восстановления</text>
<path d="M150 38v9m-4-4 4 4 4-4" fill="none" stroke="#637995" stroke-width="1.5" />
<rect x="2" y="50" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="72" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">Проверить свежесть данных</text>
<path d="M150 86v9m-4-4 4 4 4-4" fill="none" stroke="#637995" stroke-width="1.5" />
<rect x="2" y="98" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="120" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">Проверить условия записи и время</text>
<path d="M150 134v9m-4-4 4 4 4-4" fill="none" stroke="#637995" stroke-width="1.5" />
<rect x="2" y="146" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="168" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">Решить, что открыть</text>
</svg>
<figcaption>Читайте схему принятия решения сверху вниз.</figcaption>
</figure>

Сохраните код как `recovery.py` и запустите `python3 recovery.py`. Строка вывода показывает прошедшее время в секундах, возможность чтения и записи и статус целевого времени. Входные данные условные. Локальный запуск не измеряет переключение базы данных.

~~~python
states = [
    (20, 12, 12, True),
    (40, 3, 3, False),
    (75, 3, 3, True),
]

for elapsed, read_age, write_gap, old_writer_fenced in states:
    reads = read_age <= 30
    writes = write_gap <= 5 and old_writer_fenced
    print(elapsed, reads, writes, "RTO missed" if elapsed > 60 else "within window")
~~~

~~~text
20 True False within window
40 True False within window
75 True True RTO missed
~~~

[Материал на корейском языке · 2026-07-12](/ko/digest/2026-07-12/#3-article-trade-offs-in-multi-region-architectures-latency-vs-cost)
