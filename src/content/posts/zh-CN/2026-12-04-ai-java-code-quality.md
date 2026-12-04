---
{
  "title": "用 Checkstyle、Qodana 和 SonarQube 提高 AI 生成的 Java 代码质量",
  "description": "用测试守住免运费门槛，在 PR 中运行 Checkstyle、PMD 和 Qodana，并用 SonarQube 跟踪主分支的质量。",
  "language": "zh-CN",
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
  "reviewScope": "在 Java 21.0.1 上复现运费边界和比较运算符改动引发的失败，并依据官方文档核对命令、许可证和功能范围。",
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

假设你让 AI 重构运费计算，它把 `>= 50_000` 改成了 `> 50_000`。两版代码都可能通过编译和风格检查，但金额恰好为 50,000 韩元的订单会失去免运费资格。用测试保护业务规则，用代码检查和静态分析发现评审时容易漏掉的问题。请 AI 修复时，把失败的检查和必须保留的条件一起交给它，以缩小改动范围。

## 决定每个工具负责哪些检查

| 工具 | 检查内容 | 运行时机 |
| --- | --- | --- |
| Checkstyle | 团队约定的 Java 编码规范，例如导入和命名 | 本地和 PR |
| PMD | 选用的 Java 静态分析规则，例如多余的分支和未使用的代码 | 本地和 PR |
| Qodana | 按照 JetBrains 检查配置查找代码异味和潜在缺陷 | 本地和 PR。对照基线审查新增问题 |
| SonarQube Community Build | 分析可维护性、重复率和覆盖率等项目指标，并应用质量门禁 | 分析主分支 |
| JUnit 与 JaCoCo | JUnit 验证业务规则，JaCoCo 记录测试执行过的代码范围 | 本地和 PR。SonarQube 可导入 JaCoCo XML |

Checkstyle 和 PMD 是开源工具。Qodana Community 检查器适用 JetBrains 单独制定的使用条款。SonarQube Community Build 本体采用 LGPLv3，随附的分析器适用 Sonar Source-Available License v1.0。如果团队要求使用开源许可证，可以从 Checkstyle、PMD、JUnit 和 JaCoCo 的组合开始。[Checkstyle 许可证](https://github.com/checkstyle/checkstyle/blob/master/LICENSE)、[PMD 许可证](https://pmd.github.io/pmd/license.html)、[Qodana Community 使用条款](https://www.jetbrains.com/legal/docs/agreements/qodana/community-linters/)、[Sonar 许可证](https://www.sonarsource.com/license/)

## 1. 让 AI 重构之前，先用测试固定业务规则

订单满 50,000 韩元免运费，低于门槛则收取 3,000 韩元。选择刚好低于、等于和刚好高于门槛的三个金额。

| 订单金额 | 预期运费 |
| ---: | ---: |
| 49,999 韩元 | 3,000 韩元 |
| 50,000 韩元 | 0 韩元 |
| 50,001 韩元 | 0 韩元 |

![订单金额达到 50,000 韩元时返回 0 韩元运费，低于该金额时返回 3,000 韩元](/assets/img/architecture/java-code-quality-zh-CN.svg)

本例只比较订单金额。涉及会员身份和偏远地区附加费的例子见[重构运费计算](/zh-CN/posts/2026-12-02-java-shipping-refactoring/)。

把下面的代码保存为 `ShippingFeeCheck.java`。`main` 方法用表中的三个输入检查返回值是否符合预期。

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

在 Java 21.0.1 上运行时，三个结果都符合预期。

```text
All 3 shipping fees matched.
```

在副本中仅把 `>=` 改为 `>` 后，50,000 韩元的订单未通过检查。下面是异常消息的第一行。

```text
Exception in thread "main" java.lang.AssertionError: orderWon=50000, expected=0, actual=3000
```

在项目中，可把这三个输入写入 JUnit 参数化测试，以验证同一条业务规则。上面的验证通过 Java 单文件运行，未涉及 JUnit 或 CI。

## 2. 在本地和 PR 中运行相同的检查

如果项目使用 Maven Wrapper，并在 `pom.xml` 中配置了 Checkstyle 和测试，请在本地与 PR 中运行以下命令。如果 Checkstyle 已绑定到 Maven 的 `verify` 阶段，只需运行 `./mvnw verify`。[Maven Checkstyle 插件](https://maven.apache.org/plugins/maven-checkstyle-plugin/check-mojo.html)

```sh
./mvnw checkstyle:check
./mvnw verify
```

如果项目已有大量警告，先扫描 `main`，将 SARIF 结果保存为基线文件。Qodana Cloud 默认启用基线。显式指定基线文件会覆盖默认设置。文档列出的默认文件路径是 `.qodana/baseline.sarif.json`。

在 PR 中使用相同版本的检查器和相同的检查配置。准备好 Qodana CLI、项目 JDK 和基线文件后，从项目根目录运行以下示例。与基线一起使用时，`--fail-threshold 0` 统计所有无法与基线匹配的发现。只要有一个新增问题，扫描就会失败。[基线](https://www.jetbrains.com/help/qodana/baseline.html)、[CLI 选项](https://www.jetbrains.com/help/qodana/docker-image-configuration.html)、[质量门禁](https://www.jetbrains.com/help/qodana/quality-gate.html)

```sh
qodana scan \
  --linter qodana-jvm-community \
  --within-docker false \
  --baseline .qodana/baseline.sarif.json \
  --fail-threshold 0
```

起初可关闭质量门禁，先审查报告。能区分应修复的问题和误报后，再将其设为必需检查。如果 PMD 和 Qodana 报告相同的问题，请明确合并时以哪个检查为准。例如，Checkstyle 可以检查编码规范，重复代码或多余分支则可在 Qodana 报告中审查。

## 3. 用 SonarQube 跟踪主分支质量

使用 Community Build 时，在合并到 `main` 后运行 Maven 构建和 Sonar 分析。先在构建中生成 JaCoCo XML，再配置 SonarScanner 导入报告，质量门禁就可以考虑新代码的覆盖率和重复率等指标。要让 CI 等待门禁结果，可使用 `sonar.qualitygate.wait=true`。此处的失败反映合并后主分支的状态。合并前使用上面的测试、代码检查和 Qodana 扫描。SonarQube Server 从 Developer Edition 起支持原生 PR 分析。[主分支分析](https://docs.sonarsource.com/sonarqube-community-build/analyzing-source-code/analysis-overview)、[Java 覆盖率](https://docs.sonarsource.com/sonarqube-community-build/analyzing-source-code/test-coverage/java-test-coverage)、[Community Build 的 CI 集成](https://docs.sonarsource.com/sonarqube-community-build/analyzing-source-code/ci-integration/overview)、[Server 的 PR 分析](https://docs.sonarsource.com/sonarqube-server/2025.2/analyzing-source-code/ci-integration/overview)

## 4. 把失败信息交给 AI，只修复相关代码

把失败的检查、相关 diff 和必须保留的业务规则交给 AI。从 SARIF 或 CI 日志中摘取检查规则名、文件位置、预期值和实际值。

```text
这个 PR 的目标是让运费计算更容易阅读。

需要保留的规则
- 49,999 韩元订单的运费为 3,000 韩元。
- 50,000 和 50,001 韩元订单的运费为 0 韩元。

失败日志和相关 diff
[粘贴文件名和行号、检查规则名、预期值和实际值，以及相关 diff。]

请先根据证据说明这次失败属于业务规则被破坏、静态分析告警，
还是需要进一步调查的问题。
只修改相关代码，保留现有测试的预期值和检查设置。
列出修改后运行的命令和实际结果。
注明无法运行的检查及其原因。
```

评审 PR 时，重新运行相同的命令。检查原先失败的检查和现有测试是否通过，以及改动是否仅涉及当前问题。

运费边界和失败案例已在 Java 21.0.1 上复现。Maven、Qodana 和 SonarQube 的设置均已与官方文档核对。本例没有运行完整的 CI 流水线。
