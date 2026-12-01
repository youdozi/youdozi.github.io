---
{
  "title": "Did AI break lattice-based cryptography? What Anthropic’s papers changed",
  "description": "A quantum algorithm improves the theoretical scaling for some lattice problems. What does it mean for ML-KEM and ML-DSA?",
  "language": "en",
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
  "reviewScope": "Cross-checked the release commit, paper, CIRG assessment, NIST standards and Cloudflare response. Ran the two-dimensional Python example.",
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

Anthropic found that the quantum computation needed for certain lattice problems grows more slowly with input size than previously known. According to an initial assessment by the Cryptography Incident Review Group (CIRG), applying the algorithm to today’s ML-KEM and ML-DSA parameters would still take far more computation than the best previously known attacks. [CIRG assessment](https://cirg.org/statements/1/)

At 20:54 UTC on November 30, 2026 (5:54 a.m. on December 1 in Korea), Anthropic published four papers and a Lean 4 formalization. The company says an unreleased internal Claude research model discovered the results and AI models wrote the formalization. The first paper gives quasi-polynomial-time quantum algorithms for certain hard lattice problems and for Ring-LWE and Module-LWE under specific conditions. [Release commit](https://github.com/anthropics/formal-math/commit/44431b0b294e191241f480adc840c811fda1f44e) · [Research materials](https://github.com/anthropics/formal-math/tree/main/lattices) · [First paper](https://github.com/anthropics/formal-math/blob/main/lattices/papers/01-quasi-polynomial-quantum-algorithms.pdf)

## Lattices and small errors

A lattice is the set of points you get by multiplying independent arrows (basis vectors) by integers and adding them. More than one basis can generate the same lattice. On the left, move right twice and up once. On the right, move diagonally up and right once, then right once. Both paths reach (2, 1).

![Two views of the same lattice. Two rightward steps and one upward step on the left reach the same red point as one diagonal step up and right followed by one rightward step on the right.](/assets/img/architecture/lattice-two-bases.svg)

In Python 3, use the two bases and their respective integer multipliers to compute the coordinates in the figure.

```python
def lattice_point(u, v, a, b):
    return (a * u[0] + b * v[0], a * u[1] + b * v[1])


print(lattice_point((1, 0), (0, 1), 2, 1))
print(lattice_point((1, 1), (1, 0), 1, 1))
```

Running this in Python 3.13 prints `(2, 1)` on both lines. On a plane, you can mark a target and look for the nearest lattice point by eye. In the general high-dimensional closest vector problem, distances to the target depend on many directions. The figure illustrates how to generate a lattice point.

In Learning With Errors (LWE), you observe the outputs of equations involving a secret, with a small error added to each output. The assumption is that recovering the secret from those observations is hard. Module-LWE uses the algebraic structure of polynomials and modules in these relationships. This structure makes computation and representation more efficient and gives cryptanalysts regularities to study.

## What the two NIST standards do

| Standard | Role |
| --- | --- |
| ML-KEM · [FIPS 203](https://csrc.nist.gov/pubs/fips/203/final) | Lets two parties establish a shared secret. A symmetric cipher uses that secret to encrypt the data. |
| ML-DSA · [FIPS 204](https://csrc.nist.gov/pubs/fips/204/final) | Generates and verifies digital signatures. The public key lets a verifier check that the signature corresponds to the signing key and that the message is intact. A separate trust system, such as certificates, binds the public key to a person or organization. |

## What changed in the first paper

One of the first paper’s main tools is discrete Gaussian sampling on the dual lattice, a lattice paired with the original. A bell-shaped weighting makes points farther from the center less likely to be selected. Claude’s role was to discover the mathematical results. The paper analyzes the quantum algorithms in a computational model. The public Lean material helps readers check the stated theorems and proofs. This article reviews the public sources. We did not rerun the Lean checks or test standard key recovery on quantum hardware. [First paper](https://github.com/anthropics/formal-math/blob/main/lattices/papers/01-quasi-polynomial-quantum-algorithms.pdf) · [Lean 4 materials](https://github.com/anthropics/formal-math/tree/main/lattices)

Time complexity describes how quickly the amount of computation grows as an input gets larger. CIRG’s note describes the improvement when the module rank <var>k</var> (the number of components) stays fixed and the degree <var>n</var> of each polynomial component grows over power-of-two cyclotomic rings. Omitting factors polynomial in the input length, the time bound is <var>n</var><sup>O(log <var>n</var>)</sup>. Higher security levels in ML-KEM and ML-DSA keep <var>n</var> = 256 and increase the module rank. The computation needed at deployed parameter values requires its own assessment. The paper addresses specific lattice problems and gives no basis for conclusions about all lattices, RSA or AES. [CIRG assessment and notes](https://cirg.org/statements/1/)

## What to watch in deployed systems

CIRG recommends continuing the transition to post-quantum cryptography and designing systems so individual algorithms can be replaced when needed. An inventory of the algorithms and parameters used by TLS libraries, certificates and key management systems helps teams identify what a replacement would affect. On December 1, Cloudflare also published its assessment that the results do not affect the security of deployed systems. The question for follow-up research is whether it can lower attack costs at actually deployed parameters. [CIRG recommendations](https://cirg.org/statements/1/) · [Cloudflare response](https://blog.cloudflare.com/pq-is-still-safe/)

Public sources reviewed as of December 1, 2026.
