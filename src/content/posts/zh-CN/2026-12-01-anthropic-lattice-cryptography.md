---
{
  "title": "AI 攻破格密码了吗？Anthropic 的论文改变了什么",
  "description": "一种量子算法改善了部分格问题的理论增长率。这对 ML-KEM 和 ML-DSA 意味着什么？",
  "language": "zh-CN",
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
  "reviewScope": "对照了公开提交、论文、CIRG 评估、NIST 标准及 Cloudflare 的后续回应，并运行了二维 Python 示例。",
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

Anthropic 发现，某些格问题所需的量子计算量随输入规模增长的速度，比此前已知方法更慢。密码分析事件审查组（CIRG）的初步评估指出，把该算法用于现行 ML-KEM 和 ML-DSA 的参数时，所需计算量仍远高于此前已知的最佳攻击。 [CIRG 初步评估](https://cirg.org/statements/1/)

2026 年 11 月 30 日 20:54 UTC（韩国时间 12 月 1 日 05:54），Anthropic 公开了四篇论文和一套 Lean 4 形式化材料。公司称，结果由一款尚未公开的内部 Claude 研究模型发现，形式化材料由 AI 模型编写。第一篇论文给出了求解部分格难题以及满足特定条件的 Ring-LWE 和 Module-LWE 的准多项式时间量子算法。 [公开提交](https://github.com/anthropics/formal-math/commit/44431b0b294e191241f480adc840c811fda1f44e) · [研究资料](https://github.com/anthropics/formal-math/tree/main/lattices) · [第一篇论文](https://github.com/anthropics/formal-math/blob/main/lattices/papers/01-quasi-polynomial-quantum-algorithms.pdf)

## 格与小误差

把线性无关的箭头（基向量）分别乘以整数再相加，所有可能的结果组成一个格。同一个格可以有多组基。图左向右走两步，再向上走一步。图右先向右上方走一步，再向右走一步。两条路线都到达 (2, 1)。

![同一个格的两幅图。左图向右两步再向上一步，右图向右上方一步再向右一步，均到达同一个红点。](/assets/img/architecture/lattice-two-bases.svg)

在 Python 3 中，输入两组基及各自的整数倍数，就能算出图中的坐标。

```python
def lattice_point(u, v, a, b):
    return (a * u[0] + b * v[0], a * u[1] + b * v[1])


print(lattice_point((1, 0), (0, 1), 2, 1))
print(lattice_point((1, 1), (1, 0), 1, 1))
```

在 Python 3.13 中运行时，两行都输出 `(2, 1)`。在平面上，可以标出目标点，用肉眼找出离它最近的格点。在一般的高维最近向量问题中，要在许多方向上考虑点到目标的距离。图中展示的是如何生成一个格点。

LWE（带误差学习）给出的是含有秘密值的方程结果，每个结果都加上了小误差。它所依据的假设是，从这些观测中恢复秘密值很困难。Module-LWE 在这些关系中使用多项式和模的代数结构。这种结构使计算和表示更高效，也给密码分析提供了可以研究的规律。

## 两项 NIST 标准的用途

| 标准 | 用途 |
| --- | --- |
| ML-KEM · [FIPS 203](https://csrc.nist.gov/pubs/fips/203/final) | 让通信双方建立共享秘密。数据由使用该秘密的对称密码加密。 |
| ML-DSA · [FIPS 204](https://csrc.nist.gov/pubs/fips/204/final) | 生成和验证数字签名。验证者用公钥确认签名与对应的签名密钥匹配，并检查消息的完整性。证书等独立信任体系负责把公钥与个人或组织的身份关联起来。 |

## 第一篇论文改变了什么

第一篇论文的主要工具之一，是在与原格配对的对偶格上进行离散高斯采样。按照钟形曲线给格点赋予权重，离中心越远的点被选中的概率越低。Claude 的工作是发现数学结果。论文在计算模型中分析量子算法。公开的 Lean 材料便于读者核查形式化陈述的定理和证明。本文核对了公开资料，未重新运行 Lean 检查，也未在量子设备上测试标准密钥恢复。 [第一篇论文](https://github.com/anthropics/formal-math/blob/main/lattices/papers/01-quasi-polynomial-quantum-algorithms.pdf) · [Lean 4 材料](https://github.com/anthropics/formal-math/tree/main/lattices)

时间复杂度描述输入变大时，所需计算量增长得有多快。CIRG 注释所说的改进，适用于模的秩 <var>k</var>（分量数）固定、在次数为 2 的幂的分圆环上，多项式分量次数 <var>n</var> 增大的情形。略去关于输入长度的多项式因子，运行时间的上界为 <var>n</var><sup>O(log <var>n</var>)</sup>。ML-KEM 与 ML-DSA 的更高安全等级把 <var>n</var> 固定为 256，并增加模的秩。实际部署参数需要的计算量应单独评估。论文只涉及特定的格问题，无法据此对所有格、RSA 或 AES 的安全性下结论。 [CIRG 评估及注释](https://cirg.org/statements/1/)

## 部署环境中值得关注什么

CIRG 建议继续向后量子密码迁移，并设计能在必要时替换单个算法的系统。列出 TLS 库、证书和密钥管理系统所用的算法及参数，有助于团队了解替换会影响哪些部分。12 月 1 日，Cloudflare 也发布评估，认为这些结果不影响已部署系统的安全性。后续值得关注的是，新研究能否降低针对实际部署参数的攻击成本。 [CIRG 建议](https://cirg.org/statements/1/) · [Cloudflare 回应](https://blog.cloudflare.com/pq-is-still-safe/)

公开资料核对截至 2026 年 12 月 1 日。
