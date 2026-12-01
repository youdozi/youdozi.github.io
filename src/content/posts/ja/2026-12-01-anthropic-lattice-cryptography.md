---
{
  "title": "AIは格子暗号を破ったのか？ Anthropicの論文が変えたこと",
  "description": "一部の格子問題で量子計算量の理論的な伸び方が改善しました。ML-KEMとML-DSAへの意味を解説します。",
  "language": "ja",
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
  "reviewScope": "公開コミット、論文、CIRGの評価、NIST標準、Cloudflareの見解を照合しました。平面上のPython例を実行しました。",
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

Anthropicは、一部の格子問題で、入力が大きくなったときに必要な量子計算量が従来知られていたより緩やかに増えることを理論的に示しました。暗号解析の成果を評価する研究者グループCIRGの初期評価によると、このアルゴリズムを現在のML-KEMとML-DSAのパラメータに適用すると、既知の最良の攻撃よりはるかに多くの計算が必要です。 [CIRGの初期評価](https://cirg.org/statements/1/)

Anthropicは2026年11月30日20:54 UTC（韓国時間12月1日午前5時54分）に、4本の論文とLean 4による形式化を公開しました。同社によると、未公開の社内研究用Claudeモデルが結果を発見し、AIモデルが形式化を作成しました。第1論文では、一部の難しい格子問題と、特定の条件を満たすRing-LWEおよびModule-LWEに対する準多項式時間の量子アルゴリズムを示しています。 [公開コミット](https://github.com/anthropics/formal-math/commit/44431b0b294e191241f480adc840c811fda1f44e) · [研究資料](https://github.com/anthropics/formal-math/tree/main/lattices) · [第1論文](https://github.com/anthropics/formal-math/blob/main/lattices/papers/01-quasi-polynomial-quantum-algorithms.pdf)

## 格子と小さな誤差

格子は、線形独立な矢印（基底ベクトル）をそれぞれ整数倍して足し合わせたときに得られる点の集合です。同じ格子を生成する基底は複数あります。図の左では右に2回、上に1回進みます。右では右上に斜めに1回進み、次に右に1回進みます。どちらも (2, 1) に着きます。

![同じ格子を表した左右の図。左は右に2回と上に1回、右は右上に斜めに1回と右に1回進み、同じ赤い点に着きます。](/assets/img/architecture/lattice-two-bases.svg)

Python 3で2組の基底とそれぞれの整数倍の係数を与えると、図の座標を計算できます。

```python
def lattice_point(u, v, a, b):
    return (a * u[0] + b * v[0], a * u[1] + b * v[1])


print(lattice_point((1, 0), (0, 1), 2, 1))
print(lattice_point((1, 1), (1, 0), 1, 1))
```

Python 3.13で実行すると、2行とも `(2, 1)` と表示されます。平面なら、目標となる点を置き、最も近い格子点を目で探せます。一般の高次元の最近ベクトル問題では、さまざまな方向にある点について目標までの距離を考える必要があります。図は格子点の作り方を示しています。

LWE（Learning With Errors）では、秘密値を含む式の結果に小さな誤差を加えた値が観測できます。観測値から秘密値を求めることは難しい、という仮定を使います。Module-LWEは、この関係に多項式と加群の代数構造を使います。この構造は計算や表現を効率化し、暗号解析で調べられる規則性も生みます。

## 2つのNIST標準の役割

| 標準 | 役割 |
| --- | --- |
| ML-KEM · [FIPS 203](https://csrc.nist.gov/pubs/fips/203/final) | 通信する双方が共有秘密を確立します。データの暗号化は、その秘密を使う共通鍵暗号が担います。 |
| ML-DSA · [FIPS 204](https://csrc.nist.gov/pubs/fips/204/final) | デジタル署名を生成・検証します。検証者は公開鍵を使い、対応する署名鍵による署名か、メッセージに改変がないかを確認します。公開鍵と個人や組織の身元を結び付けるのは、証明書などの別の信頼の仕組みです。 |

## 第1論文で何が変わったか

第1論文の主な道具の一つは、元の格子と対になる双対格子上での離散ガウスサンプリングです。鐘形の分布に沿って格子点に重みを付けると、中心から遠い点ほど選ばれにくくなります。Claudeが担ったのは数学的な結果の発見です。論文は計算モデル上で量子アルゴリズムを解析しています。公開されたLean資料は、定理の記述や証明の確認に役立ちます。この記事では公開資料を照合しました。Leanの検査の再実行や、量子実機での標準の鍵の復元実験は行っていません。 [第1論文](https://github.com/anthropics/formal-math/blob/main/lattices/papers/01-quasi-polynomial-quantum-algorithms.pdf) · [Lean 4資料](https://github.com/anthropics/formal-math/tree/main/lattices)

時間計算量は、入力が大きくなると必要な計算量がどれほど速く増えるかを表します。CIRGの注記が説明する改善は、加群のランク <var>k</var>（成分数）を固定し、次数が2の累乗である円分環で多項式成分の次数 <var>n</var> を増やす場合のものです。入力長に関する多項式因子を省くと、実行時間の上界は <var>n</var><sup>O(log <var>n</var>)</sup> です。ML-KEMとML-DSAでは <var>n</var> = 256を保ち、加群のランクを増やしてセキュリティレベルを上げます。実際に配備するパラメータで必要な計算量は、別途評価する必要があります。論文の対象は特定の格子問題であり、すべての格子やRSA、AESについて結論を出す根拠にはなりません。 [CIRGの初期評価と注記](https://cirg.org/statements/1/)

## 運用で確認しておくこと

CIRGは、耐量子暗号への移行を継続し、必要に応じて個々のアルゴリズムを交換できる設計を推奨しています。TLSライブラリ、証明書、鍵管理システムが使うアルゴリズムやパラメータを一覧にしておくと、交換の影響範囲を把握しやすくなります。12月1日にはCloudflareも、今回の結果が配備済みのシステムの安全性に影響しないという評価を公表しました。今後の研究では、実際に使われているパラメータで攻撃コストが下がるかが注目点です。 [CIRGの推奨事項](https://cirg.org/statements/1/) · [Cloudflareの見解](https://blog.cloudflare.com/pq-is-still-safe/)

2026年12月1日時点の公開資料を確認しました。
