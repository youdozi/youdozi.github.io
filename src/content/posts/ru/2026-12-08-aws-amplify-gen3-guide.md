---
{
  "title": "Введение в AWS Amplify Gen 3 — развёртывание React-приложения из GitHub",
  "description": "Подключите приложение на React и Vite из GitHub к Amplify Gen 3 и проверьте результат сборки, маршруты в браузере и лимиты тарифа Basic.",
  "language": "ru",
  "translationKey": "2026-12-08-aws-amplify-gen3-guide",
  "routeSlug": "2026-12-08-aws-amplify-gen3-guide",
  "kind": "post",
  "publishedAt": "2026-12-08T13:08:22+09:00",
  "categories": [
    "tips"
  ],
  "tags": [
    "aws",
    "deployment",
    "react",
    "vite"
  ],
  "reviewedAt": "2026-12-08",
  "reviewStatus": "source-audited",
  "reviewScope": "Я сверил инструкцию с официальной документацией AWS и собрал пример React-приложения локально с Node.js 24.13.0 и Vite 8.4.1. Развёртывание через консоль и повторное развёртывание после отправки изменений в GitHub в аккаунте AWS не выполнялись.",
  "reviewSources": [
    "https://aws.amazon.com/about-aws/whats-new/2026/11/reintroducing-aws-amplify-for-web-apps/",
    "https://docs.aws.amazon.com/amplify/latest/userguide/deploy-your-app-app.html",
    "https://docs.aws.amazon.com/amplify/latest/userguide/amplify-gen3-vs-amplify-hosting.html",
    "https://docs.aws.amazon.com/amplify/latest/userguide/yml-specification-syntax.html#config-ref-deploy",
    "https://docs.aws.amazon.com/amplify/latest/userguide/redirects.html#redirects-example-spa",
    "https://aws.amazon.com/amplify/pricing/",
    "https://docs.aws.amazon.com/amplify/latest/userguide/pricing.html"
  ]
}
---

Команда `npm run build` в React-приложении создаёт HTML, JavaScript и CSS, которые получает браузер. Подключив репозиторий GitHub к AWS Amplify, вы можете поручить сервису сборку и развёртывание. Начните с одного React-приложения на Vite и проверьте, появились ли по публичному адресу изменения, отправленные в `main`.

30 ноября 2026 года AWS представила **Amplify Gen 3**. К веб-хостингу можно добавить PostgreSQL, API данных и аутентификацию пользователей. В этом руководстве мы развёртываем только фронтенд приложения на React и Vite в корне репозитория. [Официальный анонс AWS](https://aws.amazon.com/about-aws/whats-new/2026/11/reintroducing-aws-amplify-for-web-apps/)

## 1. Проверьте файлы для развёртывания локально

Вам понадобятся аккаунт AWS и репозиторий GitHub. Включите `package.json` и `package-lock.json` в коммит в корне репозитория и запустите сборку из того же каталога.

![Исходный код React + Vite → Сборка локально и в Amplify → Результат dist/index.html → Развёртывание по публичному URL](/assets/img/architecture/amplify-gen3-deploy-ru.svg)

Сначала соберите приложение на React и Vite локально, чтобы проверить выходные файлы. Amplify повторит сборку из подключённой ветки `main` и опубликует результат по публичному URL.

```bash
npm ci
npm run build
test -f dist/index.html && echo "dist/index.html"
```

По умолчанию Vite записывает результат в каталог `dist`. Если в проекте изменено значение `build.outDir`, используйте фактический выходной путь. Amplify развёртывает файлы из этого каталога. Найдя `index.html` локально, вы сможете определить нужный путь. [Руководство AWS по созданию и развёртыванию приложения](https://docs.aws.amazon.com/amplify/latest/userguide/deploy-your-app-app.html)

## 2. Подключите репозиторий GitHub и разверните приложение

1. В **консоли Amplify Gen 3** выберите **Deploy from GitHub**.
2. На экране установки GitHub App выберите **Only select repositories** и укажите нужный репозиторий.
3. Выберите репозиторий и ветку `main` для рабочей среды, затем введите **App name**. Если приложение лежит в корне репозитория, оставьте `./` в поле **Root directory**.
4. Проверьте распознанный фреймворк и настройки сборки. В примере используется команда установки `npm ci`, команда сборки `npm run build` и каталог вывода `dist`. Нажмите **Create and Deploy**.
5. Когда развёртывание завершится, откройте URL из консоли и проверьте главную страницу. Измените на ней одну надпись и отправьте изменения в `main`. Если после нового развёртывания надпись обновилась, подключение GitHub работает. [Развёртывание из GitHub](https://docs.aws.amazon.com/amplify/latest/userguide/deploy-your-app-app.html)

При поиске документации по файлам конфигурации проверьте, какой продукт открыт в консоли. В **Gen 3** для настроек репозитория используется `amplify.jsonc`. В прежнем сервисе **Amplify Hosting** настройки сборки задаются в `amplify.yml`. Чтобы указать каталог вывода в Gen 3, задайте фактический путь в `deploy.output_directory`. [Сравнение Gen 3 и Amplify Hosting](https://docs.aws.amazon.com/amplify/latest/userguide/amplify-gen3-vs-amplify-hosting.html) · [Справочник по настройкам Gen 3](https://docs.aws.amazon.com/amplify/latest/userguide/yml-specification-syntax.html#config-ref-deploy)

## 3. Главная открывается, но при обновлении `/settings` появляется ошибка 404

React Router обрабатывает путь `/settings` в браузере после загрузки приложения. Внутренняя ссылка может работать, но, когда вы вводите `/settings` в адресной строке или обновляете страницу, браузер запрашивает этот путь у сервера. Если подходящего файла нет, сервер может вернуть 404.

Если приложение обрабатывает маршруты в браузере, добавьте `"spa_fallback": "/index.html"` на верхнем уровне `amplify.jsonc`. Замените `react-demo` названием приложения, которое указали в консоли.

```json
{
  "name": "react-demo",
  "deploy": {
    "install": "npm ci",
    "build": "npm run build",
    "output_directory": "dist"
  },
  "spa_fallback": "/index.html"
}
```

После повторного развёртывания **откройте `/settings` напрямую через адресную строку и обновите страницу**. Если проверять только главную и внутренние ссылки, эту проблему легко пропустить. [Настройка маршрутов SPA в AWS](https://docs.aws.amazon.com/amplify/latest/userguide/redirects.html#redirects-example-spa)

## Что проверить перед переходом на бесплатный тариф

На 8 декабря 2026 года тариф **Basic** для Gen 3 стоит **0 долларов США в месяц** и ограничивает объём сборок и вычислений, передачу данных и число запросов к CDN. Если на Basic превысить лимит на передачу данных или запросы к CDN, Amplify перестанет обслуживать сайт до обновления квоты или перехода на более высокий тариф. Подключённые сервисы, например S3, Route 53 и CloudWatch Logs, могут оплачиваться отдельно. Если вы собираетесь использовать сервис не только для личного демо, проверьте месячную стоимость и **влияние лимитов на развёртывание и доступ к сайту**. [Тарифы Amplify](https://aws.amazon.com/amplify/pricing/) · [Лимиты и последствия их превышения](https://docs.aws.amazon.com/amplify/latest/userguide/pricing.html)

---

*Я сверил инструкцию с официальной документацией AWS и собрал пример React-приложения локально с Node.js 24.13.0 и Vite 8.4.1. Развёртывание через консоль и повторное развёртывание после отправки изменений в GitHub в аккаунте AWS не выполнялись.*
