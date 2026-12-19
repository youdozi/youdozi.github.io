---
{
  "title": "Trivy で Docker イメージの CycloneDX SBOM を生成し、パッケージを比較する",
  "description": "2 つのローカル Docker イメージから Trivy で CycloneDX SBOM を生成し、追加・削除されたパッケージのバージョンを jq で確認します。",
  "language": "ja",
  "translationKey": "2026-12-20-trivy-docker-image-sbom-diff",
  "routeSlug": "2026-12-20-trivy-docker-image-sbom-diff",
  "kind": "post",
  "publishedAt": "2026-12-20T01:00:00+09:00",
  "categories": [
    "security"
  ],
  "tags": [
    "trivy",
    "docker",
    "sbom",
    "cyclonedx"
  ],
  "reviewedAt": "2026-12-20",
  "reviewStatus": "source-audited",
  "reviewScope": "公式文書と照合し、macOS ARM64、Docker Engine 24.0.5、Trivy 0.76.2、jq 1.7 でイメージのインポート、SBOM 生成、名前とバージョンの比較を実行。",
  "reviewSources": [
    "https://trivy.dev/docs/v0.76/guide/supply-chain/sbom/",
    "https://trivy.dev/docs/v0.76/guide/references/configuration/cli/trivy_image/",
    "https://github.com/aquasecurity/trivy/releases/tag/v0.76.2",
    "https://docs.docker.com/reference/cli/docker/image/import/"
  ]
}
---

Trivy 0.76.2 では、`trivy image --format cyclonedx` で Docker イメージのソフトウェア部品表（SBOM）を生成できます。イメージごとに JSON を出力し、パッケージ名とバージョンを比べると、同じパッケージのバージョン変更を旧バージョンの削除と新バージョンの追加として確認できます。CI の各段階でどのスキャンを使うかは、[以前の Trivy ガイド](/ja/posts/2026-12-01-trivy-security-guide/)で扱っています。

![ローカルの Docker イメージごとに CycloneDX JSON を生成し、パッケージ名とバージョンの組を比較する。古い一覧にだけあれば削除、新しい一覧にだけあれば追加と表示する。](/assets/img/architecture/2026-12-20-trivy-docker-image-sbom-diff-ja.svg)

## ローカルイメージを 2 つ作る

Docker エンジンを起動し、`trivy` と `jq` をインストールします。macOS ARM64 で Docker Engine 24.0.5、Trivy 0.76.2、jq 1.7 を使用し、Trivy のアーカイブの SHA-256 を公式のチェックサムと照合しました。以下のコマンドは同じシェルと作業ディレクトリで順番に実行します。[Trivy 0.76.2 リリース](https://github.com/aquasecurity/trivy/releases/tag/v0.76.2)

```sh
lab=$(mktemp -d "${TMPDIR:-/tmp}/trivy-sbom.XXXXXXXX")
cd "$lab"
docker version --format '{{.Server.Version}}'
trivy --version
jq --version
```

`sbom-demo` という小さな JavaScript パッケージを作り、`node_modules` 以下に置きます。ファイルをまとめた tar アーカイブを `docker image import` でローカルイメージにします。2 つのバージョンで変わる入力ファイル内の値は、`package.json` の `version` だけです。部品表の確認用なので、ベースイメージやランタイムは含みません。[Docker イメージのインポート](https://docs.docker.com/reference/cli/docker/image/import/)

```sh
(
set -eu
image="trivy-sbom-demo:$(basename "$PWD")"
if docker image inspect "$image-v1" >/dev/null 2>&1 ||
   docker image inspect "$image-v2" >/dev/null 2>&1; then
  printf '%s\n' 'Choose a new practice directory.' >&2
  exit 1
fi
pkg=app/node_modules/sbom-demo
mkdir -p "rootfs/$pkg"
printf '%s\n' 'module.exports = "sbom-demo";' > "rootfs/$pkg/index.js"

for v in 1 2; do
  printf '{"name":"sbom-demo","version":"%s.0.0","main":"index.js"}\n' "$v" \
    > "rootfs/$pkg/package.json"
  COPYFILE_DISABLE=1 tar -C rootfs -cf "demo-v$v.tar" app
  docker image import "demo-v$v.tar" "$image-v$v"
done
)
```

## CycloneDX SBOM を 2 つ生成する

`--image-src docker` を指定すると、イメージを Docker エンジンからだけ探します。Trivy 0.76.2 の `--format cyclonedx` はデフォルトでコンポーネントの一覧を生成します。この実習ではセキュリティスキャナーを無効のままにし、メモリキャッシュを使います。`--offline-scan` は依存関係の特定に使う API リクエストを省きます。[Trivy の SBOM ドキュメント](https://trivy.dev/docs/v0.76/guide/supply-chain/sbom/) · [イメージコマンドのリファレンス](https://trivy.dev/docs/v0.76/guide/references/configuration/cli/trivy_image/)

```sh
(
set -eu
image="trivy-sbom-demo:$(basename "$PWD")"
for v in 1 2; do
  trivy --cache-dir .trivy-cache image --image-src docker \
    --cache-backend memory --offline-scan --skip-version-check \
    --format cyclonedx --output "sbom-v$v.cdx.json" "$image-v$v"
done
)
```

## パッケージ名とバージョンを比較する

最初のコマンドは、それぞれの SBOM の形式とコンポーネント名・バージョンを表示します。次のコマンドは `.components` から PURL が `pkg:npm/` で始まる項目を選び、重複のない `[名前, バージョン]` の組を作ります。古い一覧にだけある組を `removed`、新しい一覧にだけある組を `added` と表示します。

```sh
jq -er '
  .bomFormat + " " + .specVersion + " | " +
  (.components | map(.name + " " + .version) | join(", "))
' sbom-v1.cdx.json sbom-v2.cdx.json
jq -rs '
  def pairs:
    [.components[] | select(.purl | strings | startswith("pkg:npm/"))
     | [.name, .version]] | unique;
  (.[0] | pairs) as $old | (.[1] | pairs) as $new
  | (($old - $new)[] | ["removed", .[]]),
    (($new - $old)[] | ["added", .[]])
  | join("  ")
' sbom-v1.cdx.json sbom-v2.cdx.json
```

キャプチャでは、上の 2 つのコマンドを `compare.sh` に保存して実行しました。端末には同じパッケージ名と 2 つのバージョンが表示されました。

```text
CycloneDX 1.7 | sbom-demo 1.0.0
CycloneDX 1.7 | sbom-demo 2.0.0
removed  sbom-demo  1.0.0
added  sbom-demo  2.0.0
```

![Trivy 0.76.2 の端末出力。CycloneDX 1.7 の比較で sbom-demo 1.0.0 が削除、2.0.0 が追加と表示されている。](/assets/img/architecture/2026-12-20-trivy-docker-image-sbom-diff-terminal.png)

`removed` と `added` は、2 つの SBOM を比較したときの組の差分です。ここでは、同じパッケージのバージョン変更を示します。両方の SBOM で `vulnerabilities` は空配列でした。この実習から脆弱性の有無は判断できません。比較の対象は npm のパッケージで、依存関係は含めていません。名前空間やディストリビューションをまたぐ場合は、PURL のエコシステム、名前空間、該当する修飾子を使って同名のパッケージを区別します。

SBOM を残す場合は JSON ファイルをコピーしてから、同じ作業ディレクトリで作成した 2 つのイメージを削除できます。

```sh
image="trivy-sbom-demo:$(basename "$PWD")"
docker image rm "$image-v1" "$image-v2"
```
