---
updatedAt: "2026-12-13T09:47:43Z"
description: "Kubernetes 1.36으로 올린 뒤에도 변형 웹훅을 걷어낼 조건과 파드에 사용자 네임스페이스를 쓸 조건은 따로 확인해야 합니다."
---

Kubernetes 1.36으로 올린 뒤에도 변형 웹훅을 걷어낼 조건과 파드에 사용자 네임스페이스를 쓸 조건은 따로 확인해야 합니다. 2026년 4월 22일 릴리스는 두 기능을 Stable로 기록합니다. API 변형 정책은 정책과 대응하는 바인딩, 요청에 맞는 범위가 필요합니다. 사용자 네임스페이스를 쓰는 파드는 `spec.hostUsers: false`를 요청하고 지원하는 Linux 노드에 배치돼야 합니다. 실제 노드에서는 커널·런타임·파일시스템 지원을 대조하세요. [4월 22일 1.36 릴리스](https://kubernetes.io/blog/2026/04/22/kubernetes-v1-36-release/) · [변형 정책 문서](https://kubernetes.io/docs/reference/access-authn-authz/mutating-admission-policy/) · [파드 설정 문서](https://kubernetes.io/docs/tasks/configure-pod-container/user-namespaces/) · [노드 지원 조건](https://kubernetes.io/docs/concepts/workloads/pods/user-namespaces/)

[날짜판 해당 항목](/ko/digest/2026-05-15/#1-kubernetes-v136-security-defaults-tighten-as-ai-workload-support-matures)

## 두 기능의 전환 조건

| 기능 | 1.36에서 확인된 상태 | 클러스터에서 확보할 근거 |
| --- | --- | --- |
| 변형 승인 정책 | Stable | 정책과 바인딩, 요청 일치 조건, 기존 웹훅과 패치 결과 비교 |
| 파드 사용자 네임스페이스 | Stable | `spec.hostUsers: false`, 배치될 노드의 커널·런타임·파일시스템 지원 |

<figure><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 122" width="280" height="122" role="img" aria-label="가상 파드와 운영 기록 → 바인딩·요청 및 노드 조건 대조 → 전환 후보와 보류 사유" style="max-width:100%;height:auto;color:inherit"><title>가상 파드와 운영 기록 → 바인딩·요청 및 노드 조건 대조 → 전환 후보와 보류 사유</title><rect x="1" y="1" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="22" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">가상 파드와 운영 기록</text><path d="M140 33v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="45" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="66" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">바인딩·요청 및 노드 조건 대조</text><path d="M140 77v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="89" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="110" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">전환 후보와 보류 사유</text></svg><figcaption>웹훅 전환 검토와 파드 실험에 필요한 기록을 각각 확인합니다.</figcaption></figure>

~~~python
cases = [
    ("payments", True, True, False, True),
    ("batch", False, True, True, True),
    ("worker", True, True, True, False),
]

for name, binding, matches, host_users_false, node_support in cases:
    mutation = "compare outputs" if binding and matches else "keep webhook"
    namespace = "pod trial" if host_users_false and node_support else "check pod or node"
    print(f"{name}: {mutation}, {namespace}")
~~~

표본을 `kubernetes-1-36-admission-and-user-namespaces.py`로 저장하고 `python3 kubernetes-1-36-admission-and-user-namespaces.py`로 실행합니다. Python 3.13에서 실행한 결과입니다.

~~~text
payments: compare outputs, check pod or node
batch: keep webhook, pod trial
worker: compare outputs, check pod or node
~~~

바인딩이 없으면 기존 웹훅을 유지하고 정책을 적용할 요청 범위부터 확정합니다. 바인딩이 있어도 CEL로 표현한 패치와 웹훅 결과가 같은지 확인해야 합니다. 사용자 네임스페이스는 지원 노드 풀이 있어도 해당 파드가 그곳에 배치될지 확인해야 합니다. 이 표본은 이행 전 분기만 나타냅니다. API 서버, CEL 평가나 파드 시작은 실행하지 않았습니다.
