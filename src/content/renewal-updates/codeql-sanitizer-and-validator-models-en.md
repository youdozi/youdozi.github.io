---
updatedAt: "2026-12-13T04:42:42Z"
description: "Decide whether to model a sanitized return value or a validation branch, then check the scope of the CodeQL model."
---

Use `barrierModel` when a function returns a value made safe for a specific sink. Use `barrierGuardModel` when a predicate tells the caller which branch can safely use the original value. Both can be declared in CodeQL data extensions. The distinction matters if a Python web app uses one library to escape text and another to check redirect destinations against an allowlist. [CodeQL Python library models](https://codeql.github.com/docs/codeql-language-guides/customizing-library-models-for-python/)

| Example input | Expected application behavior | What the model should cover |
| --- | --- | --- |
| Display text `A & B` | The HTML text escaper returns `A &amp; B`, which displays as the original text. | Stop the flow of the escaped return value for the intended HTML query. Keep tracking the raw argument and flows for other query kinds. |
| Allowed path `/help` | The true branch can pass the original path to the redirect helper. | Stop redirect-related taint for the validated argument on the true branch only. |
| Disallowed path `/other` | The false branch rejects the request before a redirect. | The guard leaves the false branch untrusted. The application must enforce the rejection. |

GitHub announced this support on April 21, 2026, with CodeQL 2.25.2, released April 15, as the minimum. The announcement covered C/C++, C#, Go, Java/Kotlin, JavaScript/TypeScript, Python, Ruby, and Rust. The October 20 release, 2.27.3, added JSON data extensions alongside YAML. Check the language guide for argument and return-value positions and the query kind you intend to model. Then check the analysis log for the CLI version and the model pack loaded by the job. The examples describe expected flows from the documentation. No CodeQL analysis or web app was run. [April 21 announcement](https://github.blog/changelog/2026-04-21-codeql-now-supports-sanitizers-and-validators-in-models-as-data/) · [CodeQL 2.25.2](https://codeql.github.com/docs/codeql-overview/codeql-changelog/codeql-cli-2.25.2/) · [CodeQL 2.27.3](https://codeql.github.com/docs/codeql-overview/codeql-changelog/codeql-cli-2.27.3/)

[May 6 digest and the CodeQL item (Korean)](/ko/digest/2026-05-06/#1-github-enhances-codeql-with-declarative-security-modeling-for-faster-more-flexible-analysis)
