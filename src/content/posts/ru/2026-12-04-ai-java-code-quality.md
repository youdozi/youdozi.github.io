---
{
  "title": "Как улучшить Java-код, написанный ИИ, с Checkstyle, Qodana и SonarQube",
  "description": "Закрепите порог бесплатной доставки тестами, запускайте Checkstyle, PMD и Qodana в PR и отслеживайте качество основной ветки в SonarQube.",
  "language": "ru",
  "translationKey": "2026-12-04-ai-java-code-quality",
  "routeSlug": "2026-12-04-ai-java-code-quality",
  "kind": "post",
  "publishedAt": "2026-12-04T10:47:43+09:00",
  "categories": [
    "java"
  ],
  "tags": [
    "java",
    "refactoring"
  ],
  "reviewedAt": "2026-12-04",
  "reviewStatus": "source-audited",
  "reviewScope": "Граничные значения и ошибка при замене оператора проверены на Java 21.0.1. Команды, лицензии и возможности сверены с официальной документацией.",
  "reviewSources": [
    "https://github.com/checkstyle/checkstyle/blob/master/LICENSE",
    "https://maven.apache.org/plugins/maven-checkstyle-plugin/check-mojo.html",
    "https://pmd.github.io/pmd/license.html",
    "https://www.jetbrains.com/legal/docs/agreements/qodana/community-linters/",
    "https://www.jetbrains.com/help/qodana/baseline.html",
    "https://www.jetbrains.com/help/qodana/docker-image-configuration.html",
    "https://www.jetbrains.com/help/qodana/quality-gate.html",
    "https://www.sonarsource.com/license/",
    "https://docs.sonarsource.com/sonarqube-community-build/analyzing-source-code/analysis-overview",
    "https://docs.sonarsource.com/sonarqube-community-build/analyzing-source-code/ci-integration/overview",
    "https://docs.sonarsource.com/sonarqube-server/2025.2/analyzing-source-code/ci-integration/overview",
    "https://docs.sonarsource.com/sonarqube-community-build/analyzing-source-code/test-coverage/java-test-coverage"
  ]
}
---

Допустим, вы попросили ИИ упростить расчёт стоимости доставки, а он заменил `>= 50_000` на `> 50_000`. Оба варианта могут успешно скомпилироваться и пройти проверку стиля. Однако заказ ровно на 50 000 вон лишится бесплатной доставки. Закрепите бизнес-правило тестами, а линтеры и статический анализ используйте для поиска проблем, которые легко пропустить при ревью. Передайте ИИ результат проверки и условие, которое нужно сохранить, чтобы ограничить объём исправления.

## Определите, что проверяет каждый инструмент

| Инструмент | Что проверяет | Когда запускать |
| --- | --- | --- |
| Checkstyle | Принятые в команде соглашения Java, например об импортах и именовании | Локально и в PR |
| PMD | Выбранные правила статического анализа Java, например для лишних ветвлений и неиспользуемого кода | Локально и в PR |
| Qodana | Признаки проблем в коде и потенциальные дефекты по профилям инспекций JetBrains | Локально и в PR. Сравнивайте новые замечания с базовым снимком |
| SonarQube Community Build | Сопровождаемость, дублирование, покрытие и другие показатели проекта с проверкой порога качества | Анализ основной ветки |
| JUnit и JaCoCo | JUnit проверяет бизнес-правила, JaCoCo фиксирует, какой код выполняют тесты | Локально и в PR. SonarQube может импортировать XML JaCoCo |

Checkstyle и PMD имеют открытый исходный код. На анализаторы Qodana Community распространяются отдельные условия JetBrains. Сам SonarQube Community Build распространяется по LGPLv3, а входящие в поставку анализаторы — по Sonar Source-Available License v1.0. Если для внедрения нужны лицензии с открытым исходным кодом, можно начать с Checkstyle, PMD, JUnit и JaCoCo. [Лицензия Checkstyle](https://github.com/checkstyle/checkstyle/blob/master/LICENSE), [лицензия PMD](https://pmd.github.io/pmd/license.html), [условия Qodana Community](https://www.jetbrains.com/legal/docs/agreements/qodana/community-linters/), [лицензии Sonar](https://www.sonarsource.com/license/)

## 1. Закрепите бизнес-правило тестами перед рефакторингом с ИИ

От 50 000 вон доставка бесплатна, при меньшей сумме она стоит 3 000 вон. Возьмите значение чуть ниже порога, сам порог и значение чуть выше него.

| Сумма заказа | Ожидаемая стоимость доставки |
| ---: | ---: |
| 49 999 вон | 3 000 вон |
| 50 000 вон | 0 вон |
| 50 001 вона | 0 вон |

![При сумме заказа от 50 000 вон доставка стоит 0 вон, а при меньшей сумме — 3 000 вон](/assets/img/architecture/java-code-quality-ru.svg)

В этом примере учитывается только сумма заказа. В статье о [рефакторинге расчёта доставки](/ru/posts/2026-12-02-java-shipping-refactoring/) рассматриваются также членство и надбавка за доставку в отдалённые районы.

Сохраните код в файле `ShippingFeeCheck.java`. Метод `main` сравнивает результаты для трёх входных значений с ожидаемой стоимостью из таблицы.

```java
public class ShippingFeeCheck {
    static int shippingFee(long orderWon) {
        return orderWon >= 50_000L ? 0 : 3_000;
    }

    public static void main(String[] args) {
        long[] orders = {49_999L, 50_000L, 50_001L};
        int[] expectedFees = {3_000, 0, 0};
        for (int index = 0; index < orders.length; index++) {
            int actualFee = shippingFee(orders[index]);
            if (actualFee != expectedFees[index]) {
                throw new AssertionError(
                    "orderWon=%d, expected=%d, actual=%d"
                        .formatted(orders[index], expectedFees[index], actualFee)
                );
            }
        }
        System.out.println("All 3 shipping fees matched.");
    }
}
```

```sh
java ShippingFeeCheck.java
```

На Java 21.0.1 все три результата совпали с ожидаемыми.

```text
All 3 shipping fees matched.
```

В копии с единственной заменой `>=` на `>` проверка не прошла на сумме 50 000 вон. Вот первая строка исключения.

```text
Exception in thread "main" java.lang.AssertionError: orderWon=50000, expected=0, actual=3000
```

В проекте поместите эти три входных значения в параметризованный тест JUnit. Так он будет проверять то же бизнес-правило. Здесь пример запускался как один файл Java. JUnit и CI в этом запуске не использовались.

## 2. Запускайте одинаковые проверки локально и в PR

Если в проекте есть Maven Wrapper, а в `pom.xml` настроены Checkstyle и тесты, выполняйте эти команды локально и в PR. Если Checkstyle привязан к фазе `verify` Maven, достаточно `./mvnw verify`. [Плагин Maven Checkstyle](https://maven.apache.org/plugins/maven-checkstyle-plugin/check-mojo.html)

```sh
./mvnw checkstyle:check
./mvnw verify
```

Если в проекте уже много предупреждений, сначала просканируйте `main` и сохраните результат SARIF как файл базового снимка. Qodana Cloud включает базовый снимок по умолчанию. Явно заданный файл переопределяет эту настройку. В документации указан путь по умолчанию `.qodana/baseline.sarif.json`.

Используйте в PR ту же версию анализатора и тот же профиль. Запускайте пример из корня проекта, где доступны Qodana CLI, JDK проекта и подготовленный файл базового снимка. Вместе с базовым снимком `--fail-threshold 0` учитывает все замечания, которые Qodana не может сопоставить с ним. Одного нового замечания достаточно, чтобы анализ завершился ошибкой. [Базовый снимок](https://www.jetbrains.com/help/qodana/baseline.html), [параметры CLI](https://www.jetbrains.com/help/qodana/docker-image-configuration.html), [порог качества](https://www.jetbrains.com/help/qodana/quality-gate.html)

```sh
qodana scan \
  --linter qodana-jvm-community \
  --within-docker false \
  --baseline .qodana/baseline.sarif.json \
  --fail-threshold 0
```

Сначала просматривайте отчёты с отключённой проверкой порога качества. Сделайте проверку обязательной, когда сможете отличать проблемы, требующие исправления, от ложных срабатываний. Если PMD и Qodana сообщают об одной проблеме, решите, какая проверка будет блокировать слияние по этому замечанию. Например, Checkstyle может проверять соглашения о коде, а дублирование или лишние ветвления можно разбирать в отчёте Qodana.

## 3. Отслеживайте качество основной ветки в SonarQube

В Community Build запускайте сборку Maven и анализ Sonar после слияния в `main`. Настройте сборку так, чтобы она сперва создавала XML JaCoCo, и настройте его импорт в SonarScanner. Тогда при проверке порога качества можно учитывать покрытие и дублирование нового кода. Чтобы CI дождалась результата проверки, задайте `sonar.qualitygate.wait=true`. Ошибка на этом этапе отражает состояние основной ветки после слияния. До слияния используйте описанные тесты, линтеры и Qodana. В SonarQube Server встроенный анализ PR доступен начиная с Developer Edition. [Анализ основной ветки](https://docs.sonarsource.com/sonarqube-community-build/analyzing-source-code/analysis-overview), [покрытие Java](https://docs.sonarsource.com/sonarqube-community-build/analyzing-source-code/test-coverage/java-test-coverage), [интеграция Community Build с CI](https://docs.sonarsource.com/sonarqube-community-build/analyzing-source-code/ci-integration/overview), [анализ PR в Server](https://docs.sonarsource.com/sonarqube-server/2025.2/analyzing-source-code/ci-integration/overview)

## 4. Передайте ИИ результат проверки и попросите исправить конкретную проблему

Передайте ИИ результат неудачной проверки, относящийся к ней diff и бизнес-правило, которое нужно сохранить. Возьмите из SARIF или журнала CI имя правила, место в файле, ожидаемое и фактическое значения.

```text
Цель этого PR — сделать расчёт стоимости доставки понятнее.

Правила, которые нужно сохранить
- Доставка заказа на 49 999 вон стоит 3 000 вон.
- Доставка заказов на 50 000 вон и 50 001 вону стоит 0 вон.

Журнал ошибки и относящийся к ней diff
[Вставьте файл и номер строки, имя правила проверки, ожидаемое и фактическое значения и относящийся к ошибке diff.]

Сначала объясни с опорой на данные, нарушено ли бизнес-правило,
это предупреждение статического анализа или нужна дополнительная проверка.
Измени только относящийся к проблеме код. Сохрани ожидаемые значения
существующих тестов и настройки проверок.
Укажи команды, выполненные после изменения, и их фактические результаты.
Перечисли проверки, которые не удалось запустить, и объясни почему.
```

При ревью PR повторите те же команды. Убедитесь, что ранее неудачная проверка и существующие тесты проходят, а diff ограничен кодом, относящимся к проблеме.

Граничные значения и случай с ошибкой воспроизведены на Java 21.0.1. Настройки Maven, Qodana и SonarQube сверены с официальной документацией. Полный описанный CI-пайплайн не запускался.
