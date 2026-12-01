---
{
  "kind": "post",
  "publishedAt": "2026-12-01T21:09:23+09:00",
  "language": "ja",
  "translationKey": "2026-12-01-spring-boot-docker-deploy",
  "routeSlug": "2026-12-01-spring-boot-docker-deploy",
  "title": "Docker で Spring Boot をデプロイする — JAR ビルドからイメージのロールバックまで",
  "description": "既存の Spring Boot アプリを Maven でビルドし、イメージのダイジェストを指定して Linux ホスト 1 台にデプロイし、必要に応じて戻します。",
  "categories": [
    "springboot"
  ],
  "tags": [
    "docker",
    "docker-compose",
    "maven",
    "deployment",
    "rollback"
  ],
  "reviewedAt": "2026-12-01",
  "reviewStatus": "source-audited",
  "reviewScope": "Spring Boot、Docker、GitHub の公式ドキュメントを参照しました。macOS ARM64 で Maven のパッケージング、実行可能 JAR と 2 つの HTTP 応答、Compose のイメージとポートの解決を確認しました。",
  "reviewSources": [
    "https://docs.spring.io/spring-boot/3.5/maven-plugin/packaging.html",
    "https://docs.spring.io/spring-boot/3.5/reference/actuator/endpoints.html",
    "https://docs.docker.com/build/building/multi-stage/",
    "https://docs.docker.com/reference/cli/docker/buildx/build/",
    "https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-container-registry",
    "https://docs.docker.com/dhi/core-concepts/digests/",
    "https://docs.docker.com/compose/how-tos/environment-variables/variable-interpolation/",
    "https://docs.docker.com/reference/cli/docker/compose/up/",
    "https://docs.docker.com/engine/network/port-publishing/"
  ]
}
---

Spring Boot アプリを Docker でデプロイする場合は、ビルドホストがプッシュしたイメージのダイジェストを記録し、サーバーでもそのダイジェストを指定します。応答の確認に失敗した場合は、同じ Compose プロジェクトに直前の正常なダイジェストを適用して以前のイメージに戻せます。この記事は Java 21 と Spring Boot 3.5.16 を使う既存の Maven アプリと、Docker Engine と Compose が入った Linux ホスト 1 台を前提とします。

![Maven でソースを検証し、実行可能 JAR を生成します。イメージをビルドしてレジストリにプッシュし、記録したダイジェストで Compose を実行します。ヘルスチェックとアプリのルートを確認し、失敗したら直前の正常なダイジェストに戻して再確認します。](/assets/img/architecture/spring-boot-docker-deploy-ja.svg)

新旧どちらのイメージでも、Compose の操作と応答の確認は同じです。

## Maven で実行可能 JAR を作る

既存の `pom.xml` に `spring-boot-starter-web`、`spring-boot-starter-actuator`、`spring-boot-maven-plugin` を宣言し、`<build>` 内に `<finalName>app</finalName>` を設定します。`spring-boot-starter-parent` にはプラグインの `repackage` の実行が設定済みです。別の親 POM を使う場合は、プラグインの `<executions>` に `repackage` ゴールを明示的に追加してください。プロジェクトルートで `mvn -B verify` を実行すると、設定済みの検査とパッケージングを経て実行可能な `target/app.jar` が生成されます。[Spring Boot Maven Plugin](https://docs.spring.io/spring-boot/3.5/maven-plugin/packaging.html)

以下は `src/main/java/example/deploy/DeployDemoApplication.java` に置ける最小の例です。既存アプリでは現在の起動クラスと代表的なルートを使います。この例の `GET /` は `spring-deploy-demo` を返し、Actuator のデフォルト設定で `/actuator/health` が利用できます。[Spring Boot Actuator](https://docs.spring.io/spring-boot/3.5/reference/actuator/endpoints.html)

```java
package example.deploy;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@SpringBootApplication
@RestController
public class DeployDemoApplication {
    public static void main(String[] args) {
        SpringApplication.run(DeployDemoApplication.class, args);
    }

    @GetMapping("/")
    public String home() {
        return "spring-deploy-demo";
    }
}
```

## Dockerfile でビルド環境と実行環境を分ける

次の `.dockerignore` をプロジェクトルートに置き、ビルド生成物と Git のメタデータをビルドコンテキストから除外します。

```text
target/
.git/
build-metadata.json
release-*.env
```

同じ場所に `Dockerfile` を置きます。最初のステージで Maven が JAR を作成し、実行ステージへはその JAR だけをコピーします。アプリの UID と GID は `10001` です。運用時にファイルへ書き込むアプリには、必要なディレクトリやボリュームでこの UID と GID に書き込み権限を与えます。[Docker · Multi-stage builds](https://docs.docker.com/build/building/multi-stage/)

```dockerfile
FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /src
COPY pom.xml .
COPY src ./src
RUN mvn -B verify

FROM eclipse-temurin:21-jre-jammy
WORKDIR /app
COPY --from=build /src/target/app.jar /app/app.jar
USER 10001:10001
ENTRYPOINT ["java", "-jar", "/app/app.jar"]
```

## レジストリにプッシュしてダイジェストを記録する

Buildx と `jq` のある CI またはビルドホストで実行します。`ghcr.io/example/spring-app` を実際のレジストリのパスに置き換え、書き込み権限のある認証情報でプッシュします。この例の Linux ホストは x86-64 なので `linux/amd64` を指定します。ARM64 の場合は `linux/arm64` を指定します。プッシュまたはダイジェストの取得に失敗すると、その時点でコマンドブロックが終了します。[Docker · buildx build](https://docs.docker.com/reference/cli/docker/buildx/build/) · [GitHub Container Registry](https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-container-registry)

```bash
(
  set -e
  IMAGE_REPO=ghcr.io/example/spring-app
  VERSION=1.0.0

  docker buildx build \
    --platform linux/amd64 \
    --tag "$IMAGE_REPO:$VERSION" \
    --metadata-file build-metadata.json \
    --push .

  DIGEST=$(jq -er '."containerimage.digest"' build-metadata.json)
  printf 'APP_IMAGE=%s@%s\n' "$IMAGE_REPO" "$DIGEST" > "release-$VERSION.env"
)
```

タグ `1.0.0` はリリースを探すときに使います。デプロイには `release-1.0.0.env` に書き込まれた `APP_IMAGE=registry-path@sha256:…` を使います。直前の正常なリリースファイルを保管し、対応するイメージを引き続きプルできるようにレジストリに残してください。 [Docker · Image digests](https://docs.docker.com/dhi/core-concepts/digests/)

## Linux ホストにデプロイして応答を確認する

サーバーの同じデプロイディレクトリに `compose.yaml` とリリースファイルを置きます。非公開のイメージには、サーバーでレジストリの読み取り専用の認証情報を使います。書き込み用の認証情報はビルド側に置き、アプリのシークレットはサーバーのシークレット管理を通じて渡します。

```yaml
services:
  app:
    image: "${APP_IMAGE:?Set APP_IMAGE to the release digest}"
    ports:
      - "127.0.0.1:8080:8080"
    restart: unless-stopped
```

同じディレクトリと Compose プロジェクトでコマンドを実行します。`unset APP_IMAGE` で、シェルの変数がリリースファイルの値を上書きするのを防ぎます。`config --images` の出力が予定したダイジェストであることを確かめ、同じリリースファイルでイメージをプルしてサービスを入れ替えます。1 行ずつ実行する場合は、失敗した段階で止めます。[Docker Compose · Variable interpolation](https://docs.docker.com/compose/how-tos/environment-variables/variable-interpolation/) · [Docker Compose · up](https://docs.docker.com/reference/cli/docker/compose/up/)

```bash
(
  set -e
  unset APP_IMAGE
  docker compose --env-file release-1.0.0.env config --images
)
```

```bash
(
  set -e
  unset APP_IMAGE
  docker compose --env-file release-1.0.0.env pull app
  docker compose --env-file release-1.0.0.env up -d --no-build app
)
```

起動を待つ間はヘルスリクエストを再試行します。応答が順に `{"status":"UP"}` と `spring-deploy-demo` であることを確認してください。起動や応答が想定どおりでない場合は、`docker compose --env-file release-1.0.0.env logs --tail=100 app` で起動ログを確認します。

```bash
(
  set -e
  curl -fsS --retry 12 --retry-delay 2 --retry-max-time 30 --retry-connrefused \
    --max-time 5 http://127.0.0.1:8080/actuator/health
  printf '\n'
  curl -fsS --max-time 5 http://127.0.0.1:8080/
  printf '\n'
)
```

ポートの公開先はホストの `127.0.0.1:8080` です。Docker Engine 28.0.0 より前では、同一のレイヤー 2 ネットワーク上のホストも localhost に公開したポートに接続できます。サービスを外部に公開する場合は、リバースプロキシを経由する代表的な外部 URL の応答も確認します。[Docker · Port publishing](https://docs.docker.com/engine/network/port-publishing/)

## 直前の正常なダイジェストに戻す

直前の正常なリリースが `release-0.9.0.env` なら、同じディレクトリとプロジェクトで以下を実行します。起動後に 2 つの応答を再確認し、外部公開している場合はプロキシ経由でも確認します。単一ホストでコンテナを入れ替える間、サービスが一時的に停止することがあります。

```bash
(
  set -e
  unset APP_IMAGE
  docker compose --env-file release-0.9.0.env config --images
)
```

```bash
(
  set -e
  unset APP_IMAGE
  docker compose --env-file release-0.9.0.env pull app
  docker compose --env-file release-0.9.0.env up -d --no-build app
)
```

イメージを戻した後も、データベースのスキーマとデータは現在の状態のままです。デプロイ前に、移行済みのデータベースで旧版のアプリが読み書きできることを確認します。データの復旧が必要なら、データベースの復旧手順を別途実行します。[Spring Boot と PostgreSQL のロールバック実習](/ja/posts/2026-11-29-spring-postgres-rollback/)

## 実際に確認した範囲

12 月 1 日（韓国標準時）、macOS ARM64 上で Zulu Java 21.0.1、Maven 3.9.5、Spring Boot 3.5.16 を使用し、`mvn -q -B verify` が成功しました。例にはアプリのテストは含まれていません。実行可能な `target/app.jar` をローカル JVM で起動し、ヘルスの `{"status":"UP"}` と `GET /` の `spring-deploy-demo` を確認しました。Compose 2.20.2-desktop.1 の `config` でサンプルのダイジェストとポートマッピングも確認しました。Docker CLI 24.0.5 はエンジンに接続できなかったため、イメージのビルドと実行、レジストリへのプッシュ、リモートでのデプロイとロールバックは手順のみを掲載しています。
