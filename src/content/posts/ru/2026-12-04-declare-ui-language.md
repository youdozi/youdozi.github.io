---
{
  "title": "Declare и интерфейсы, созданные ИИ — что может проверить компилятор?",
  "description": "Счётчик нажатий показывает, как Declare обновляет зависимые свойства и какие проверки поведения и внешнего вида доступны в declare-verify.",
  "language": "ru",
  "translationKey": "2026-12-04-declare-ui-language",
  "routeSlug": "2026-12-04-declare-ui-language",
  "kind": "post",
  "publishedAt": "2026-12-04T15:01:23+09:00",
  "categories": [
    "ai"
  ],
  "tags": [
    "frontend",
    "typescript",
    "testing"
  ],
  "reviewedAt": "2026-12-04",
  "reviewStatus": "source-audited",
  "reviewScope": "Руководство по языку, код компилятора и среды выполнения, пример с календарём и документация инструмента проверки сверены по коммиту 91a0be6. Пример не запускали, производительность и доступность не измеряли.",
  "reviewSources": [
    "https://github.com/davidtemkin/declarelang",
    "https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/docs/declare.md",
    "https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/compiler/src/compile.ts",
    "https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/runtime/src/reactive.ts",
    "https://davidtemkin.github.io/declarelang/apps/calendar/",
    "https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/apps/calendar/calendar.declare",
    "https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/docs/operational/verify.md",
    "https://davidtemkin.github.io/declarelang/",
    "https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/docs/guide/19-accessibility.md",
    "https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/LICENSE"
  ]
}
---

ИИ может быстро создать кнопки и экраны, но всё равно нужно выяснить, какие элементы обновятся вместе при изменении состояния. Declare, разработанный Дэвидом Темкином, — язык для описания структуры интерфейса, его состояния и зависящих от состояния свойств. Экран описывают в файле `.declare`, а обработку событий и вычисления пишут на TypeScript. Компилятор проверяет связи, заданные в интерфейсе. Отдельный инструмент управляет работающим приложением и проверяет его состояние и внешний вид. [Репозиторий Declare](https://github.com/davidtemkin/declarelang)

## Что обновляется при нажатии кнопки?

Счётчик основан на примере из руководства по Declare. `App` — корневой элемент, а `count: number = 0` объявляет числовое состояние с начальным значением ноль. Квадратные скобки `[...]` объединяют свойства, обработчики и дочерние элементы. `View` размещает кнопку и текст друг под другом. В фигурных скобках `onClick() { ... }` находится код TypeScript, который выполняется при нажатии. В скобках `text = { ... }` находится выражение, которое читает `app.count` и формирует текст для экрана. [Счётчик в руководстве по языку](https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/docs/declare.md)

```declare
App [
    width = 400, height = 140,
    fill = darkslategray, textColor = whitesmoke,
    count: number = 0,
    col: View [
        x = center, y = center,
        layout: SimpleLayout [ axis = y, spacing = 14, align = center ],
        Button [
            label = "Ещё раз",
            onClick() { app.count = app.count + 1 }
        ],
        Text [
            text = { `Число нажатий: ${app.count}` }
        ]
    ]
]
```

![Нажатие запускает onClick, который увеличивает count на единицу. Среда выполнения пересчитывает Text.text и выводит новое число.](/assets/img/architecture/declare-counter-ru.svg)

Первое нажатие меняет `count` с нуля на единицу. Среда выполнения пересчитывает `Text.text`, поскольку это свойство зависит от счётчика. Ожидаемый текст — «Число нажатий: 1». Выражение в `text = { ... }` задаёт ограничение (*constraint*), которое поддерживает среда выполнения. Если условие доступности кнопки или подсказка читают то же состояние, они тоже обновятся при его изменении. В одном случае среда использует зависимости, которые заранее связал компилятор, в другом — отслеживает значения, прочитанные при вычислении выражения. [Код компилятора](https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/compiler/src/compile.ts), [Код реактивной среды выполнения](https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/runtime/src/reactive.ts)

Официальный календарь использует ту же модель. День, неделя, месяц и год представлены на общей поверхности, где видимая область плавно перемещается и масштабируется. В счётчике состояние меняет текст, а в календаре состояние перетаскивания и значение масштаба меняют положение и видимый диапазон. [Демонстрация календаря](https://davidtemkin.github.io/declarelang/apps/calendar/), [Код календаря](https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/apps/calendar/calendar.declare)

## Что проверить после компиляции?

`declare-verify` начинает с наименее затратных проверок и останавливается при первом сбое. Сначала он проверяет синтаксис и типы, затем запускает приложение. Если передать сценарии, инструмент также проверит последствия реального ввода и сравнит состояния экрана. [Документация declare-verify](https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/docs/operational/verify.md)

| Этап | Что проверяется |
| --- | --- |
| 1–3 Структура, разрешение имён и анализ | Синтаксические ошибки, неразрешённые имена, ошибки типов и другие проблемы |
| 4 Запуск | Открывается ли начальный экран, выходит ли видимый текст за границы или обрезается, достаточно ли велики области нажатия в сенсорном режиме |
| 5 Поведение | Приводят ли нажатия и перетаскивания из сценария к ожидаемому состоянию |
| 6 Визуальное сравнение | Совпадают ли заданные состояния экрана с эталонными изображениями |

Успешный запуск ещё не показывает, изменится ли сохранённая дата события, если перетащить его на другой день. Это требование проверяет сценарий поведения. Экраны, которых нет при запуске, сценарий должен открыть. Inspector позволяет в работающем приложении узнать, из какого выражения и входных значений получился результат. Обнаруженную проблему можно зафиксировать в сценарии проверки, чтобы заметить её повторное появление. [Официальный сайт Declare](https://davidtemkin.github.io/declarelang/)

## В каких проектах стоит попробовать Declare?

Для начала подойдёт небольшой экран настроек или интерактивный прототип, где несколько свойств интерфейса зависят от одного состояния. Возьмите панель со сменой состояния, управлением с клавиатуры и компоновкой для узкого экрана. Проверьте, можно ли после правки ИИ проверить все три пункта тем же сценарием. Перед внедрением Declare проверьте работу фокуса и программы экранного доступа в выбранном рендерере. Проект поддерживает рендеринг через DOM и Canvas, а WebGPU и нативный macOS отмечены как экспериментальные. Репозиторий распространяется по лицензии MIT. [Репозиторий Declare](https://github.com/davidtemkin/declarelang), [Руководство по доступности](https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/docs/guide/19-accessibility.md), [Лицензия MIT](https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/LICENSE)

На официальном сайте показано, как одну и ту же задачу покупки билетов реализовали на Declare и React. Проект опубликовал одно сравнение, поэтому цифры описывают результат именно этой задачи. При оценке в команде важно выяснить, какие требования удалось выразить в проверках и какое поведение можно проверить снова после правки ИИ. [Официальный сайт Declare](https://davidtemkin.github.io/declarelang/)

Руководство по языку, код компилятора и среды выполнения, пример с календарём и документация инструмента проверки сверены по коммиту 91a0be6. Пример не запускали, производительность и доступность не измеряли.

По теме — [Как улучшить Java-код, созданный ИИ](/ru/posts/2026-12-04-ai-java-code-quality/)
