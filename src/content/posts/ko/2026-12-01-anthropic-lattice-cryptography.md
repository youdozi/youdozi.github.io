---
{
  "title": "AI가 격자 기반 암호를 뚫었나? Anthropic 논문이 바꾼 것",
  "description": "일부 격자 문제의 양자 해법이 이론적으로 빨라졌습니다. ML-KEM과 ML-DSA의 실제 비용 평가가 왜 다른지 살펴봅니다.",
  "language": "ko",
  "translationKey": "2026-12-01-anthropic-lattice-cryptography",
  "routeSlug": "2026-12-01-anthropic-lattice-cryptography",
  "kind": "post",
  "publishedAt": "2026-12-01T19:06:21+09:00",
  "categories": [
    "security"
  ],
  "tags": [
    "cryptography",
    "post-quantum",
    "anthropic"
  ],
  "reviewedAt": "2026-12-01",
  "reviewStatus": "source-audited",
  "reviewScope": "공개 커밋, 논문, CIRG 평가, NIST 표준, Cloudflare 후속 입장을 대조했습니다. Python 평면 예제를 실행했습니다.",
  "reviewSources": [
    "https://github.com/anthropics/formal-math/commit/44431b0b294e191241f480adc840c811fda1f44e",
    "https://github.com/anthropics/formal-math/tree/main/lattices",
    "https://github.com/anthropics/formal-math/blob/main/lattices/papers/01-quasi-polynomial-quantum-algorithms.pdf",
    "https://cirg.org/statements/1/",
    "https://csrc.nist.gov/pubs/fips/203/final",
    "https://csrc.nist.gov/pubs/fips/204/final",
    "https://blog.cloudflare.com/pq-is-still-safe/"
  ]
}
---

Anthropic은 일부 격자 문제를 풀 때 입력 크기에 따라 양자 계산량이 늘어나는 속도를 이론적으로 낮췄습니다. CIRG(암호 분석 결과를 검토하는 연구자 그룹)의 초기 평가에 따르면, 현행 ML-KEM과 ML-DSA의 파라미터로 이 알고리즘을 적용하면 기존에 알려진 최선의 공격보다도 훨씬 많은 계산이 필요합니다. [CIRG 초기 평가](https://cirg.org/statements/1/)

2026년 11월 30일 20:54 UTC(한국시간 12월 1일 오전 5시 54분), Anthropic은 논문 네 편과 Lean 4 형식화를 공개했습니다. 회사에 따르면 미공개 내부 Claude 연구 모델이 결과를 발견했고, AI 모델들이 형식화를 작성했습니다. 첫 논문은 일부 격자 난제와 특정 조건의 Ring-LWE 및 Module-LWE에 대한 준다항 시간 양자 알고리즘을 다룹니다. [공개 커밋](https://github.com/anthropics/formal-math/commit/44431b0b294e191241f480adc840c811fda1f44e) · [연구 자료](https://github.com/anthropics/formal-math/tree/main/lattices) · [첫 논문](https://github.com/anthropics/formal-math/blob/main/lattices/papers/01-quasi-polynomial-quantum-algorithms.pdf)

## 격자와 작은 오차

격자는 서로 독립인 화살표(기저 벡터)에 정수를 곱해 더했을 때 나오는 점들의 집합입니다. 같은 격자에도 여러 기저가 있습니다. 그림의 왼쪽에서는 오른쪽으로 두 번, 위로 한 번 움직입니다. 오른쪽에서는 대각선으로 한 번, 오른쪽으로 한 번 움직여 같은 점 (2, 1)에 도달합니다.

![같은 격자의 두 그림. 왼쪽은 오른쪽 두 번과 위쪽 한 번, 오른쪽은 오른쪽 위 대각선 한 번과 오른쪽 한 번을 더해 같은 빨간 점에 도달한다.](/assets/img/architecture/lattice-two-bases.svg)

Python 3에서 두 기저와 각각의 정수 배수를 넣어 그림과 같은 좌표를 계산할 수 있습니다.

```python
def lattice_point(u, v, a, b):
    return (a * u[0] + b * v[0], a * u[1] + b * v[1])


print(lattice_point((1, 0), (0, 1), 2, 1))
print(lattice_point((1, 1), (1, 0), 1, 1))
```

Python 3.13에서 실행하면 두 줄 모두 `(2, 1)`이 출력됩니다. 평면에서는 점 하나를 찍고 가장 가까운 격자점을 눈으로 찾을 수 있습니다. 일반적인 고차원 최근접 벡터 문제에서는 주어진 점까지의 거리를 여러 방향에 걸쳐 비교해야 합니다. 이 그림은 격자점을 만드는 예입니다.

LWE(Learning With Errors)에서는 비밀값이 들어간 식의 결과에 작은 오차가 더해진 관측값이 주어집니다. 그 관측값들로 비밀을 알아내는 것이 어렵다는 가정이 쓰입니다. Module-LWE는 이 관계에 다항식과 모듈의 대수적 구조를 사용합니다. 이 구조는 계산과 표현을 효율적으로 만들고, 암호를 분석할 때도 활용할 수 있는 규칙을 제공합니다.

## NIST 표준 두 가지의 역할

| 표준 | 하는 일 |
| --- | --- |
| ML-KEM · [FIPS 203](https://csrc.nist.gov/pubs/fips/203/final) | 두 당사자가 공유 비밀을 수립합니다. 데이터는 그 비밀을 이용하는 대칭 암호가 암호화합니다. |
| ML-DSA · [FIPS 204](https://csrc.nist.gov/pubs/fips/204/final) | 전자서명을 만들고 검증합니다. 검증자는 공개키로 해당 서명 키와 메시지의 무결성을 확인합니다. 공개키를 사람이나 조직의 신원에 연결하는 일은 인증서 같은 별도 신뢰 체계가 담당합니다. |

## 첫 논문은 무엇을 바꿨나

첫 논문의 핵심 도구 중 하나는 원래 격자와 짝을 이루는 쌍대 격자 위의 이산 가우스 샘플링입니다. 격자의 점들에 종 모양으로 가중치를 주면 중심에서 멀수록 선택될 가능성이 작아집니다. Claude의 역할은 이런 수학적 결과를 발견하는 것이었습니다. 양자 알고리즘은 논문 속 계산 모델에서 분석됐습니다. 공개 Lean 자료는 명시된 정리와 증명을 검토하는 데 쓰입니다. 이 글은 공개 자료를 읽고 대조했으며, Lean 검사를 직접 재실행하거나 양자 장비에서 표준 키 복구를 실험하지 않았습니다. [첫 논문](https://github.com/anthropics/formal-math/blob/main/lattices/papers/01-quasi-polynomial-quantum-algorithms.pdf) · [Lean 4 자료](https://github.com/anthropics/formal-math/tree/main/lattices)

시간복잡도는 입력이 커질 때 필요한 계산량이 얼마나 빠르게 늘어나는지를 나타냅니다. CIRG가 설명한 개선은 모듈 랭크 <var>k</var>(성분 수)를 고정하고 2의 거듭제곱 차수의 원분환에서 다항식 성분 차수 <var>n</var>을 키울 때의 결과입니다. 입력 길이에 따른 다항식 인자를 제외하면 실행 시간 상한은 <var>n</var><sup>O(log <var>n</var>)</sup>입니다. ML-KEM과 ML-DSA의 등급은 <var>n</var> = 256으로 고정한 채 모듈 랭크를 늘리는 방향으로 높아집니다. 배포 파라미터에서의 계산 요구는 따로 평가해야 합니다. 논문의 적용 범위는 특정 격자 문제이며, 모든 격자 문제나 RSA, AES의 안전성에 관한 결론을 내릴 근거는 제공하지 않습니다. [CIRG 초기 평가 및 주석](https://cirg.org/statements/1/)

## 배포 환경에서 볼 것

CIRG는 양자내성암호로의 전환을 계속하면서 필요할 때 개별 알고리즘을 교체할 수 있게 설계하라고 권고합니다. 실무에서는 TLS 라이브러리, 인증서, 키 관리 시스템이 쓰는 알고리즘과 파라미터를 목록으로 정리해 두면 교체 범위를 파악하기 쉽습니다. 12월 1일 Cloudflare도 배포된 시스템의 보안에 영향이 없다는 평가를 공개했습니다. 후속 연구에서 지켜볼 점은 실제로 배포된 파라미터의 공격 비용이 낮아지는지입니다. [CIRG 권고](https://cirg.org/statements/1/) · [Cloudflare 후속 평가](https://blog.cloudflare.com/pq-is-still-safe/)

2026년 12월 1일 기준 공개 자료를 검토했습니다.
