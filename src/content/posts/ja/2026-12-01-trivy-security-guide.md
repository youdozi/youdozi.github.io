---
{
  "title": "Trivy の使い方 — Dockerfile のチェックからコンテナイメージのスキャンと SBOM 生成まで",
  "description": "Trivy で Dockerfile の設定とコンテナイメージの脆弱性を調べ、CycloneDX 形式の SBOM を生成します。対象に合うスキャナーの選び方と、HIGH・CRITICAL の検出結果を CI でデプロイの判断に使う例も紹介します。",
  "language": "ja",
  "translationKey": "2026-12-01-trivy-security-guide",
  "routeSlug": "2026-12-01-trivy-security-guide",
  "kind": "post",
  "publishedAt": "2026-12-01T17:42:50+09:00",
  "categories": [
    "security"
  ],
  "tags": [
    "trivy",
    "docker",
    "sbom",
    "ci-cd"
  ],
  "reviewedAt": "2026-12-01",
  "reviewStatus": "source-audited",
  "reviewScope": "公式ドキュメントを照合し、macOS ARM64 でサンプル Dockerfile のチェック、公開 Alpine イメージのスキャン、SBOM の生成を実行しました。CI の例はシェル構文を確認しました。",
  "reviewSources": [
    "https://trivy.dev/docs/latest/getting-started/installation/",
    "https://trivy.dev/docs/latest/guide/target/filesystem/",
    "https://trivy.dev/docs/latest/guide/target/container_image/",
    "https://trivy.dev/docs/latest/guide/configuration/others/",
    "https://trivy.dev/docs/latest/guide/supply-chain/sbom/",
    "https://trivy.dev/docs/latest/references/configuration/cli/trivy_image/",
    "https://trivy.dev/docs/latest/guide/scanner/vulnerability/",
    "https://github.com/aquasecurity/trivy/releases/tag/v0.76.2"
  ]
}
---

プルリクエスト（PR）ではソースと設定をスキャンし、デプロイ前には実際に配布する最終イメージをスキャンします。Dockerfile を修正した後も、ビルド済みイメージに含まれるパッケージはイメージ自体で確認します。同じイメージからソフトウェア部品表（SBOM）も生成できます。

![PR のソースと設定を調べ、JSON レポートに保存します。最終イメージの脆弱性と SBOM をそれぞれ記録し、CI の例では HIGH・CRITICAL の検出結果をデプロイの判断に使います。](/assets/img/architecture/trivy-security-guide-ja.svg)

## 対象に合わせてスキャナーを選ぶ

| `--scanners` | 検査対象 | 結果への対処 |
| --- | --- | --- |
| `vuln` | OS・アプリの依存関係にある既知の脆弱性 | インストール済みバージョン、修正バージョン、依存関係の取り込み経路を確認します。 |
| `misconfig` | Dockerfile・Kubernetes・Terraform の設定 | 問題がある宣言ファイルを修正します。 |
| `secret` | キーやトークンの可能性がある値 | 実際の認証情報であれば無効化・再発行し、どこまで露出したかを確認します。 |
| `license` | パッケージとファイルのライセンス | チームのライセンスポリシーと照合します。 |

既定で有効なスキャナーは検査対象によって異なります。例えば、既定の出力形式では `fs` と `image` で `vuln` と `secret` が有効です。範囲を明示するには `--scanners` を指定します。ファイルシステムのスキャンでは、対応するロックファイルなどから依存関係を特定します。 [ファイルシステムのスキャン](https://trivy.dev/docs/latest/guide/target/filesystem/) · [スキャナーの選択](https://trivy.dev/docs/latest/guide/configuration/others/) · [脆弱性のスキャン](https://trivy.dev/docs/latest/guide/scanner/vulnerability/)

## 1. Dockerfile の設定をチェックする

Trivy をインストールし、空の作業ディレクトリで始めます。次のコマンドはサンプルの Dockerfile を静的にチェックするため、Docker エンジンは不要です。2026-12-01 に公式リリースの配布ファイルの SHA-256 が一致することを確認し、macOS ARM64 で Trivy 0.76.2 を実行しました。 [インストールガイド](https://trivy.dev/docs/latest/getting-started/installation/) · [Trivy 0.76.2 リリース](https://github.com/aquasecurity/trivy/releases/tag/v0.76.2)

```sh
mkdir -p trivy-demo
printf '%s\n' 'FROM alpine:3.22' 'USER root' > trivy-demo/Dockerfile
trivy fs --scanners misconfig trivy-demo
```

`USER root` には `DS-0002`（`HIGH`）、`HEALTHCHECK` の欠落には `DS-0026`（`LOW`）が報告されました。`HIGH,CRITICAL` に絞り、その重大度で検出があれば終了コードが `1` になるよう指定します。

```sh
trivy fs --scanners misconfig --severity HIGH,CRITICAL --exit-code 1 trivy-demo
echo $?

printf '%s\n' 'FROM alpine:3.22' 'USER 65532:65532' > trivy-demo/Dockerfile
trivy fs --scanners misconfig --severity HIGH,CRITICAL --exit-code 1 trivy-demo
echo $?
trivy fs --scanners misconfig trivy-demo
```

最初の `echo $?` は `1`、`USER 65532:65532` に変更した後は `0` でした。最後の全件レポートには `LOW` が残ります。実際のアプリでは、このユーザーが必要なファイルにアクセスできることと、アプリが起動することを確認してください。

## 2. 最終イメージをスキャンして SBOM を生成する

公開イメージ `alpine:3.22` をレジストリから取得して `linux/arm64` をスキャンします。最初のコマンドは脆弱性レポートを、次のコマンドは CycloneDX SBOM を保存します。

```sh
trivy image --image-src remote --platform linux/arm64 --scanners vuln \
  --format json --output alpine-vuln.json alpine:3.22

trivy image --image-src remote --platform linux/arm64 \
  --format cyclonedx --output alpine.cdx.json alpine:3.22
```

2026-12-01 の実行では Alpine 3.22.8、脆弱性レポートの項目 15 件、CycloneDX のコンポーネント 17 個を確認しました。15 件はレポート上の項目数で、重複を除いた CVE の数は別途数えます。観測したイメージのダイジェストは `alpine@sha256:49340b346798875b5592e5d420241f2f9cfba5f47e62ebb1446a1b34734e898f` です。タグや脆弱性 DB が変わると結果も変わることがあります。

既定の CycloneDX 出力にはコンポーネントの一覧が入ります。脆弱性も含めるには `--scanners vuln` を明示します。デプロイ前には実際に配布するイメージのダイジェストを使い、マルチアーキテクチャのイメージは配布先のアーキテクチャに合わせてスキャンします。 [コンテナイメージ](https://trivy.dev/docs/latest/guide/target/container_image/) · [CycloneDX SBOM](https://trivy.dev/docs/latest/guide/supply-chain/sbom/) · [image コマンドのオプション](https://trivy.dev/docs/latest/references/configuration/cli/trivy_image/)

## 3. CI でレポートとデプロイ基準を使う

CI への適用例です。PR ではチェックアウトしたディレクトリで JSON レポートを作り、デプロイ前に `IMAGE` へ実際に配布するイメージの URL またはダイジェスト参照を設定します。上記の Dockerfile・イメージ・SBOM のコマンドは直接実行しました。以下の例は CI への導入・実行をしていません。

```sh
trivy fs --scanners vuln,misconfig,secret --format json --output trivy-fs.json .
trivy image --scanners vuln --severity HIGH,CRITICAL --exit-code 1 "$IMAGE"
```

JSON レポートを閲覧できる人を制限し、CI ログでは DB のダウンロードやレジストリへのアクセスのエラーをスキャナーの検出結果と区別します。Trivy のバージョン、スキャン時刻、イメージのダイジェスト、オプションを記録します。

`--ignore-unfixed` は修正バージョンがない脆弱性を表示結果から除外します。このオプションを使う場合は、フィルターなしの全件レポートを別途保管し、残った項目の担当者と再確認の時期を決めます。 [終了コードの設定](https://trivy.dev/docs/latest/guide/configuration/others/) · [image コマンドのオプション](https://trivy.dev/docs/latest/references/configuration/cli/trivy_image/) .
