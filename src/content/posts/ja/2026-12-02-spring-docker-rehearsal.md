---
{
  "kind": "post",
  "publishedAt": "2026-12-02T06:42:19+09:00",
  "language": "ja",
  "translationKey": "2026-12-02-spring-docker-rehearsal",
  "routeSlug": "2026-12-02-spring-docker-rehearsal",
  "title": "Docker で Linux デプロイをリハーサルする — Spring Boot イメージの差し替えからロールバックまで",
  "description": "Docker Desktop でダイジェストを指定して Spring Boot イメージの差し替えと復元を練習し、別の Linux VM で systemd による起動を確認します。",
  "categories": [
    "springboot"
  ],
  "tags": [
    "docker",
    "docker-compose",
    "deployment",
    "rollback",
    "systemd"
  ],
  "reviewedAt": "2026-12-02",
  "reviewStatus": "source-audited",
  "reviewScope": "macOS ARM64 で Compose の設定と必須変数がない場合のエラーを確認しました。Docker Engine と systemd の作業は手順として示します。",
  "reviewSources": [
    "https://docs.docker.com/desktop/features/networking/",
    "https://docs.docker.com/build/building/multi-platform/",
    "https://docs.docker.com/engine/network/port-publishing/",
    "https://distribution.github.io/distribution/about/deploying/",
    "https://docs.docker.com/reference/cli/docker/image/pull/",
    "https://docs.docker.com/compose/how-tos/environment-variables/variable-interpolation/",
    "https://docs.docker.com/reference/cli/docker/compose/up/",
    "https://www.freedesktop.org/software/systemd/man/latest/systemd.service.html"
  ],
  "updatedAt": "2026-12-02T00:51:50Z"
}
---

Docker DesktopのLinux VMで、ローカルレジストリにプッシュした2つのSpring Bootイメージのダイジェストを使い、同じComposeプロジェクト内で入れ替えとロールバックを練習します。`0.9.0 → 1.0.0 → 0.9.0`の各段階でActuatorが`UP`を示し、アプリが正確なバージョンを返せば成功です。実際に確認したのはmacOS ARM64でのCompose設定です。再起動後の起動は別のLinux VMで、実際のTLSと外部サービスへの接続はステージングで確認します。Java 21、Maven、Actuator、マルチステージDockerfileは[前回の Spring Boot デプロイ例](/ja/posts/2026-12-01-spring-boot-docker-deploy/)で準備します。

![2 つのリリースイメージをビルドしてローカルレジストリにプッシュします。ダイジェストを保存し、Compose の pull と up を実行した後、ヘルスとバージョンを確認します。差し替え後は直前のダイジェストで繰り返します。](/assets/img/architecture/spring-docker-rehearsal-ja.svg)

図の最初の 3 ステップは、2 つのリリースそれぞれで実行します。差し替えに失敗したら、直前に正常だったダイジェストで同じ確認を繰り返します。成功した場合も最後に旧バージョンに戻し、復旧を練習します。

## 環境ごとに確認する項目

| 環境 | 確認する項目 |
| --- | --- |
| Docker Desktop 内の Linux VM | Linux イメージのビルド、ポート公開、ローカルレジストリへのプッシュとプル、Compose による差し替えと復元 |
| 別の Linux VM | 本番の CPU アーキテクチャ、systemd による起動、ファイルの所有権と権限、ファイアウォール、プロキシ |
| ステージング | 実際の TLS とドメイン、プライベートレジストリのアクセス権、外部サービスへの接続、マネージド DB |

Docker Desktop は Linux VM 内でエンジンを実行し、ホストの公開ポートへの通信を VM に転送します。ARM64 Mac でビルドできても、本番が x86-64 なら `linux/amd64` イメージと、そのアーキテクチャで起動できることを別途確認してください。[Docker Desktop のネットワーク](https://docs.docker.com/desktop/features/networking/) · [マルチプラットフォームビルド](https://docs.docker.com/build/building/multi-platform/)

## アプリの応答にリリースバージョンを返す

前回の記事の `DeployDemoApplication` にある `home()` を変更します。既存の `GetMapping` のインポートと Actuator の設定を使います。

```java
@GetMapping("/")
public String home() {
    return System.getenv("APP_RELEASE");
}
```

Dockerfile の実行ステージで、最後の `FROM` の後に 2 行を追加します。ビルド時に渡した値がコンテナの環境変数になります。

```dockerfile
ARG APP_RELEASE=dev
ENV APP_RELEASE=${APP_RELEASE}
```

## 2 つのバージョンをローカルレジストリにプッシュする

Bash、Docker CLI と Compose、`curl`、`jq` を用意します。プロジェクトのルートで各コマンドブロックを順に実行してください。現在の context がこの端末の Docker Desktop を指し、エンジンに接続できることと、ポート `5500` と `18080`、レジストリ名、Compose プロジェクト名が空いていることを確認します。この HTTP レジストリは個人のテスト用イメージに限って使います。

```bash
(
  set -e
  docker context show
  docker info --format '{{.OSType}}/{{.Architecture}}'
  docker run -d --name spring-rehearsal-registry \
    -p 127.0.0.1:5500:5000 registry:3
  curl -fsS --retry 10 --retry-delay 1 --retry-connrefused \
    --retry-max-time 15 --max-time 2 http://127.0.0.1:5500/v2/
)
```

Docker Engine 28.0.0 未満では、同じ L2 ネットワーク上のホストから localhost に公開したポートにアクセスできる場合があります。該当するバージョンでは、信頼できる隔離ネットワークで試します。実際のレジストリには TLS とアクセス制御を適用してください。[Docker のポート公開](https://docs.docker.com/engine/network/port-publishing/) · [CNCF Distribution レジストリのデプロイ](https://distribution.github.io/distribution/about/deploying/)

プッシュ出力から対象タグのダイジェストを取り出し、`sha256:` の後ろが小文字の16進数64桁かを確認します。ビルド、プッシュ、検査のいずれかに失敗するとブロックが終了します。リリースファイルの `APP_IMAGE` は `repo@sha256:…` 形式です。[ダイジェストを指定してイメージをプル](https://docs.docker.com/reference/cli/docker/image/pull/)

```bash
(
  set -euo pipefail
  repo=127.0.0.1:5500/spring-app

  for release in 0.9.0 1.0.0; do
    tag="$repo:$release"
    docker build --build-arg "APP_RELEASE=$release" -t "$tag" .
    push_output=$(docker push "$tag")
    printf '%s\n' "$push_output"

    digest=$(printf '%s\n' "$push_output" |
      awk -v tag="$release:" '$1 == tag && $2 == "digest:" {print $3}')
    if [[ ! $digest =~ ^sha256:[0-9a-f]{64}$ ]]; then
      printf 'Missing or invalid push digest for %s\n' "$tag" >&2
      exit 1
    fi
    printf 'APP_IMAGE=%s@%s\n' "$repo" "$digest" > "release-$release.env"
  done
)
```

## 同じ Compose プロジェクトで差し替えと復元を行う

プロジェクトのルートに `compose.yaml` を保存します。`APP_IMAGE` は必須で、アプリのポートはホストの `127.0.0.1:18080` に公開します。

```yaml
services:
  app:
    image: "${APP_IMAGE:?Set APP_IMAGE to the release digest}"
    ports:
      - "127.0.0.1:18080:8080"
```

次の Bash ブロックを同じディレクトリで実行します。継承した `APP_IMAGE` を解除して各 `--env-file` の値を使い、毎回 `config --images` で参照を表示します。`pull app` に成功してから `up` を実行します。ブロックが失敗したら、原因を確認してから次に進んでください。[Compose の変数の優先順位](https://docs.docker.com/compose/how-tos/environment-variables/variable-interpolation/) · [Compose up](https://docs.docker.com/reference/cli/docker/compose/up/)

起動後 30 秒間は確認を開始できます。HTTP リクエストは 1 回あたり最長 2 秒です。`/actuator/health` の `status` が `UP` であり、かつ `/` の本文がバージョン文字列に完全に一致することが合格条件です。`up` または応答チェックに失敗した場合はアプリのログを表示します。新バージョンが失敗すると旧バージョンへの復元を試み、ブロック全体は失敗で終了します。

```bash
(
  set -euo pipefail
  unset APP_IMAGE
  base=http://127.0.0.1:18080

  deploy() {
    local release=$1
    local -a compose=(docker compose -p spring-rehearsal
      --env-file "release-$release.env")
    local deadline

    "${compose[@]}" config --images || return 1
    "${compose[@]}" pull app || return 1
    if ! "${compose[@]}" up -d --no-build --pull never app; then
      "${compose[@]}" logs --tail=100 app
      return 1
    fi

    deadline=$((SECONDS + 30))
    while (( SECONDS < deadline )); do
      if curl -fs --max-time 2 "$base/actuator/health" |
          jq -e '.status == "UP"' >/dev/null &&
         curl -fs --max-time 2 "$base/" |
          jq -eRs --arg release "$release" '. == $release' >/dev/null; then
        printf '%s\n' "$release"
        return 0
      fi
      sleep 1
    done
    printf 'Health or release check failed for %s\n' "$release" >&2
    "${compose[@]}" logs --tail=100 app
    return 1
  }

  deploy 0.9.0
  if ! deploy 1.0.0; then
    deploy 0.9.0
    exit 1
  fi
  deploy 0.9.0
)
```

3 回とも成功した場合のバージョン応答は次の順序です。

```text
0.9.0
1.0.0
0.9.0
```

コンテナ 1 つを差し替える間は、一時的にサービスが途切れることがあります。イメージを戻しても DB のスキーマとデータは現在の状態に残ります。旧アプリが移行後のスキーマで読み書きできるかを別途確認してください。[Spring Boot と PostgreSQL のロールバック演習](/ja/posts/2026-11-29-spring-postgres-rollback/)

演習後は作成した Compose プロジェクト、レジストリコンテナ、その匿名ボリュームを片付けます。確認用のリリースファイルとイメージキャッシュは残ります。

```bash
(
  set -e
  unset APP_IMAGE
  docker compose -p spring-rehearsal --env-file release-0.9.0.env down
  docker rm -fv spring-rehearsal-registry
)
```

## 別の Linux VM で systemctl を使って起動を検証する

systemd を使う別の検証用 VM で、rootful Docker Engine の `docker.service` と Compose プラグインを使います。`/opt/spring-rehearsal` に同じ `compose.yaml` と、最後に確認したイメージ参照を記録した `release-current.env` を置きます。`127.0.0.1` は VM 自身を指します。イメージ参照のホスト名・ポート・リポジトリを VM からアクセス可能なレジストリに合わせてください。レジストリが配信する検証済みのダイジェストと VM のアーキテクチャに合うイメージを使います。プライベートイメージの場合はプルを実行する管理者に読み取り権限を用意します。

Docker の絶対パスを確認します。`/usr/bin/docker` と異なる場合は、次のコマンドとユニット内の 2 つの実行パスを変更してください。ファイルに保存したダイジェストを確認して rootful エンジンにイメージを事前にプルします。

```bash
(
  set -e
  command -v docker
  cd /opt/spring-rehearsal
  sudo /usr/bin/docker compose version
  sudo env -u APP_IMAGE /usr/bin/docker compose -p spring-rehearsal \
    --env-file release-current.env config --images
  sudo env -u APP_IMAGE /usr/bin/docker compose -p spring-rehearsal \
    --env-file release-current.env pull app
)
```

次の内容を `/etc/systemd/system/spring-rehearsal.service` に保存します。Docker サービスの起動後に、ローカルに確保したイメージを実行します。起動時にレジストリへの接続、認証、ダウンロードを待たないようにプルは省くため、指定したダイジェストのイメージがあらかじめこのエンジンに必要です。[systemd.service](https://www.freedesktop.org/software/systemd/man/latest/systemd.service.html)

```ini
[Unit]
Requires=docker.service
After=docker.service

[Service]
Type=oneshot
RemainAfterExit=yes
WorkingDirectory=/opt/spring-rehearsal
ExecStart=/usr/bin/docker compose -p spring-rehearsal --env-file release-current.env up -d --no-build --pull never app
ExecStop=/usr/bin/docker compose -p spring-rehearsal --env-file release-current.env stop app

[Install]
WantedBy=multi-user.target
```

ユニットを検証して登録します。下の状態・HTTP チェックを先に実行し、検証用 VM の再起動後に繰り返します。

```bash
(
  set -e
  sudo systemd-analyze verify /etc/systemd/system/spring-rehearsal.service
  sudo systemctl daemon-reload
  sudo systemctl enable --now spring-rehearsal.service
)
```

```bash
sudo systemctl reboot
```

再接続したら、今回のブートの状態とジャーナルを確認し、HTTP の検査を行います。例は `release-current.env` が検証済みの `0.9.0` イメージを指す場合です。`active (exited)` は起動コマンドが成功したことを示します。アプリの継続的な監視とヘルス判定は別途行います。

```bash
sudo systemctl status spring-rehearsal.service --no-pager
sudo journalctl -b -u spring-rehearsal.service --no-pager

(
  set -euo pipefail
  expected=0.9.0
  base=http://127.0.0.1:18080
  deadline=$((SECONDS + 30))
  while (( SECONDS < deadline )); do
    if curl -fs --max-time 2 "$base/actuator/health" |
        jq -e '.status == "UP"' >/dev/null &&
       curl -fs --max-time 2 "$base/" |
        jq -eRs --arg release "$expected" '. == $release' >/dev/null; then
      printf '%s\n' "$expected"
      exit 0
    fi
    sleep 1
  done
  exit 1
)
```

## 実際に確認した範囲

macOS ARM64 の Docker CLI 24.0.5 は `desktop-linux` エンジンに接続できませんでした。Compose v2.20.2-desktop.1 は設定の検査で 2 つのダミーダイジェストと `18080:8080` のポート割り当てを解決し、必須の `APP_IMAGE` 値が欠ける場合はエラーになりました。イメージのビルド、レジストリへのプッシュ、コンテナの差し替え・復元、systemd ユニット登録、VM の再起動は実行していません。
