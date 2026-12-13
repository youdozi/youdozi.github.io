---
updatedAt: "2026-12-12T16:27:00Z"
description: "정제 함수와 검증 함수를 CodeQL에서 구분하고, 허용 입력과 거부 입력으로 오염 흐름 모델을 점검하는 방법입니다."
---

## 값을 바꾸는 함수와 사용을 허용하는 함수

함수가 반환값을 안전한 형태로 바꾸면 `barrierModel`로 해당 반환값을 모델링합니다. 원래 입력은 그대로 두고 참·거짓으로 사용 여부만 알려주면 `barrierGuardModel`로 안전한 분기를 모델링합니다. 가령 사내 템플릿 라이브러리가 HTML 텍스트를 이스케이프하고, 별도 라우팅 도우미가 리디렉션 대상을 허용 목록과 대조하는 Python 웹 서비스라면 두 모델을 각각 적용할 수 있습니다. [CodeQL Python 라이브러리 모델 문서](https://codeql.github.com/docs/codeql-language-guides/customizing-library-models-for-python/)

| 가상 점검 입력 | 애플리케이션에서 기대하는 동작 | CodeQL 모델에서 확인할 점 |
| --- | --- | --- |
| 화면에 표시할 평문 `A & B` | HTML 텍스트용 정제 함수가 `A &amp; B`를 반환하고 화면에는 원래 텍스트가 보입니다. | 지정한 HTML 쿼리에서 정제된 반환값의 흐름만 멈춥니다. 같은 호출의 원본 입력과 다른 쿼리 종류는 모델 적용 범위 밖에 둡니다. |
| 허용 목록에 있는 내부 경로 `/help` | 검증 결과가 참일 때만 리디렉션에 원래 값을 사용합니다. | 참 분기에서만 해당 입력의 리디렉션 관련 오염 흐름이 멈춥니다. |
| 허용 목록에 없는 경로 `/other` | 검증 결과가 거짓이면 리디렉션 없이 요청을 거부합니다. | 거짓 분기에서는 모델이 입력을 안전하다고 표시하지 않습니다. 정상 구현에서는 이 분기가 리디렉션 호출에 도달하지 않습니다. |

4월 21일 GitHub 공지는 4월 15일에 나온 CodeQL **2.25.2**부터 이 모델을 지원한다고 명시했습니다. 공지 당시 대상은 C/C++, C#, Go, Java/Kotlin, JavaScript/TypeScript, Python, Ruby, Rust였습니다. 후속 **2.27.3**부터는 데이터 확장에 JSON 형식도 사용할 수 있습니다. 적용하는 언어의 모델 문서에서 인수·반환값 위치와 쿼리 종류를 확인하고, 분석 로그에서 실제 CLI 버전과 모델 팩이 로드됐는지 확인하세요. 위 표는 문서에 따른 예상이며 CodeQL이나 웹 앱을 실행한 결과는 포함하지 않습니다. [4월 21일 공지](https://github.blog/changelog/2026-04-21-codeql-now-supports-sanitizers-and-validators-in-models-as-data/) · [2.25.2 릴리스](https://codeql.github.com/docs/codeql-overview/codeql-changelog/codeql-cli-2.25.2/) · [2.27.3 릴리스](https://codeql.github.com/docs/codeql-overview/codeql-changelog/codeql-cli-2.27.3/)

[5월 6일 다이제스트의 CodeQL 정정](/ko/digest/2026-05-06/#1-github-enhances-codeql-with-declarative-security-modeling-for-faster-more-flexible-analysis)
