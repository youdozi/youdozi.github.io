---
updatedAt: "2026-12-13T09:47:43Z"
description: "After upgrading to Kubernetes 1.36, check webhook replacement and pod user namespaces separately."
---

After upgrading to Kubernetes 1.36, check webhook replacement and pod user namespaces separately. The April 22, 2026 release marks both features Stable. API-based mutation needs a policy, its matching binding and a request in scope. A pod using user namespaces requests `spec.hostUsers: false` and needs to land on a supporting Linux node. Check kernel, runtime and filesystem support on the actual node pool. [April 22 release](https://kubernetes.io/blog/2026/04/22/kubernetes-v1-36-release/) · [Mutation policy documentation](https://kubernetes.io/docs/reference/access-authn-authz/mutating-admission-policy/) · [Pod configuration](https://kubernetes.io/docs/tasks/configure-pod-container/user-namespaces/) · [Node support requirements](https://kubernetes.io/docs/concepts/workloads/pods/user-namespaces/)

[Original daily digest item (in Korean)](/ko/digest/2026-05-15/#1-kubernetes-v136-security-defaults-tighten-as-ai-workload-support-matures)

## Readiness for each change

| Feature | Status in 1.36 | Evidence from the cluster |
| --- | --- | --- |
| Mutating admission policy | Stable | Policy, binding, request scope and patch comparison with the existing webhook |
| Pod user namespaces | Stable | `spec.hostUsers: false` and kernel, runtime and filesystem support on the scheduled node |

<figure><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 122" width="280" height="122" role="img" aria-label="Sample pod and records → Check binding, request and node → Candidate and reasons to hold" style="max-width:100%;height:auto;color:inherit"><title>Sample pod and records → Check binding, request and node → Candidate and reasons to hold</title><rect x="1" y="1" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="22" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Sample pod and records</text><path d="M140 33v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="45" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="66" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Check binding, request and node</text><path d="M140 77v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="89" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="110" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Candidate and reasons to hold</text></svg><figcaption>Check the evidence for webhook migration and a pod trial independently.</figcaption></figure>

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

Save the sample as `kubernetes-1-36-admission-and-user-namespaces.py` and run `python3 kubernetes-1-36-admission-and-user-namespaces.py`. This is the output from Python 3.13.

~~~text
payments: compare outputs, check pod or node
batch: keep webhook, pod trial
worker: compare outputs, check pod or node
~~~

Keep the existing webhook while the binding and request scope are unresolved. Even with a binding, compare the CEL patch with what the webhook produces. For user namespaces, confirm that the pod actually lands on a supporting pool. The sample exercises a readiness decision. It does not run the API server, evaluate CEL or start a pod.
