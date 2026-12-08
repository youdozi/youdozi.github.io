---
{
  "title": "Can you trust AI-written Rust? Formal verification with Google Anneal",
  "description": "How Google Anneal ties Rust code to Lean 4 proofs, why specifications need review, and what the alpha supports.",
  "language": "en",
  "translationKey": "2026-12-09-google-anneal-formal-verification",
  "routeSlug": "2026-12-09-google-anneal-formal-verification",
  "kind": "post",
  "publishedAt": "2026-12-09T08:31:28+09:00",
  "categories": [
    "rust"
  ],
  "tags": [
    "rust",
    "anneal",
    "formal-verification",
    "lean",
    "ai"
  ],
  "reviewedAt": "2026-12-09",
  "reviewStatus": "source-audited",
  "reviewScope": "The README, alpha guide, verification architecture, principles, and threat model were checked against commit 874f2bb of Google’s official repository. The zero() results are from the official guide. The example was not run separately.",
  "reviewSources": [
    "https://github.com/google/anneal/tree/874f2bbef8c60b04f6475f862fef9338689ced97",
    "https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/docs/alpha.md#try-a-proof",
    "https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/docs/how-anneal-earns-trust.md",
    "https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/THREAT_MODEL.md",
    "https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/PRINCIPLES.md",
    "https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/docs/alpha.md",
    "https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/docs/alpha.md#stage-0--mir-profile-v1-supported-vs-refused"
  ]
}
---

Suppose you ask an AI to write a function that takes two numbers and returns the larger one. Every input in your tests passes. What else would it take to show that the function meets the requirement for every possible input?

Google’s open-source alpha **Anneal** lets you ask that question about Rust code. It uses Lean 4 to check whether the function under verification avoids undefined behavior and satisfies conditions the developer specifies. AI can help construct the proof, and the Lean kernel checks that the proof holds. [Official Google Anneal repository](https://github.com/google/anneal/tree/874f2bbef8c60b04f6475f862fef9338689ced97)

## What happens if the function changes but the proof stays the same?

The official guide includes an example that proves `zero()` returns `0`. Here is the Rust function supplied with the example.

```rust
pub fn zero() -> u64 {
    0
}
```

The official guide uses pinned tools on x86-64 Linux to verify the example, then asks you to change the return value to `1` and check the same specification and proof again. According to the guide, the original passes function-level verification and the modified version reports `[FAIL]` (exit code `1`). The statement being proved includes the behavior captured from the actual source. [Example in the official alpha guide](https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/docs/alpha.md#try-a-proof)

![Anneal captures MIR from the Rust source for zero() and checks the same specification and proof in Lean 4. Returning 0 passes. Changing the return value to 1 fails.](/assets/img/architecture/google-anneal-verification-en.svg)

Anneal captures **MIR**, the Rust compiler’s mid-level intermediate representation, and translates it into a form Lean can work with. It checks the proof against the specification using the branches and operations as interpreted by the compiler. The kernel accepts the proof only if it establishes that statement. A plausible explanation or a passing result reported by the AI itself cannot make verification pass. [How Anneal verifies code](https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/docs/how-anneal-earns-trust.md)

## A passing proof still leaves the specification for people to review

Return to the function that should find the maximum. If the specification only says **“the result is one of the two inputs,”** a function that always returns its first input satisfies it. The intended behavior also requires **“the result is greater than or equal to each input.”** If you ask AI to write both the implementation and the specification, review whether the proof passes and whether the specification captures the original requirement. [Weak specifications in Anneal’s threat model](https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/THREAT_MODEL.md)

The proof also depends on assumptions about the verifier. The MIR capture code must be correct, and the Rust behavior model used in Lean must fit the code being verified. Anneal records components whose correctness it relies on and its assumptions in a **trusted computing base (TCB)** audit log. When reading a result, you can check which functions and build settings it covered and what assumptions it relied on. According to the docs, automated reporting of everything requiring human review is still in development. [Anneal’s verification principles](https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/PRINCIPLES.md) · [Alpha guide](https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/docs/alpha.md)

## Start with a small function

As checked on December 9, 2026, the default alpha profile verifies a subset of **pointer-free scalar Rust on x86-64 Linux**. Small functions working with integers or booleans are a starting point. An experimental profile covers some uses of borrowed slices and raw pointers. Verification rejects unsupported constructs. The project has yet to complete an independent security audit of its trusted computing base, and advises against using alpha results as a production safety guarantee. [What the alpha supports](https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/docs/alpha.md#stage-0--mir-profile-v1-supported-vs-refused)

If you already run tests and static analysis in CI, try Anneal on a function whose **must-hold condition fits in one sentence**. Write that condition into the specification and check whether the proof still passes when the implementation changes. That gives you something concrete to say in review about what was checked in the AI’s changes. [Related reading · Improving the quality of AI-written Java code](https://youdozi.github.io/ko/posts/2026-12-04-ai-java-code-quality/)

*Scope · The README, alpha guide, verification architecture, principles, and threat model were checked against commit `874f2bb` of Google’s official repository. The `zero()` results are from the official guide. The example was not run separately.*
