---
{
  "language": "ja",
  "translationKey": "2026-12-24-keycloak-offline-token-expiry",
  "routeSlug": "2026-12-24-keycloak-offline-token-expiry",
  "title": "期限なしのはずのトークンが拒否される：Keycloak refresh_expires_in: 0 の落とし穴",
  "description": "Keycloak 26.7.5 の offline token は、refresh_expires_in: 0 でもアイドル制限を過ぎると invalid_grant で拒否されます。26.8.4 と実際に比較し、最初のトークンを使い続けるバッチが止まる条件と、アップグレード前の確認項目をまとめます。",
  "categories": [
    "security"
  ],
  "tags": [
    "keycloak",
    "oauth2",
    "offline-token",
    "java"
  ],
  "kind": "post",
  "publishedAt": "2026-12-24T06:37:51+09:00",
  "reviewedAt": "2026-12-24",
  "reviewStatus": "source-audited",
  "reviewScope": "macOS 27.2.1（Apple M2）、Java 21.0.1 で、Keycloak 26.7.5 と 26.8.4 をそれぞれサーバー 1 台、開発モード、H2 データベースで実行しました。Spring Security 7.2.1 は応答コンバーターだけを実行しました。本番用データベースと複数台構成は試していません。",
  "reviewSources": [
    "https://github.com/keycloak/keycloak/blob/26.8.4/docs/documentation/upgrading/topics/changes/changes-26_8_0.adoc",
    "https://github.com/keycloak/keycloak/issues/48063",
    "https://github.com/keycloak/keycloak/blob/26.7.5/services/src/main/java/org/keycloak/protocol/oidc/refresh/DefaultRefreshTokenProvider.java",
    "https://github.com/keycloak/keycloak/blob/26.8.4/services/src/main/java/org/keycloak/protocol/oidc/refresh/DefaultRefreshTokenProvider.java",
    "https://github.com/keycloak/keycloak/blob/26.8.4/services/src/main/java/org/keycloak/protocol/oidc/TokenManager.java",
    "https://github.com/keycloak/keycloak/blob/26.8.4/services/src/main/java/org/keycloak/services/managers/AuthenticationManager.java",
    "https://github.com/keycloak/keycloak/blob/26.8.4/model/infinispan/src/main/java/org/keycloak/models/sessions/infinispan/util/SessionTimeouts.java",
    "https://github.com/keycloak/keycloak/blob/26.8.4/docs/documentation/server_admin/topics/sessions/timeouts.adoc",
    "https://github.com/keycloak/keycloak/blob/26.8.4/docs/documentation/server_admin/topics/sessions/offline.adoc",
    "https://github.com/spring-projects/spring-security/blob/7.2.1/oauth2/oauth2-core/src/main/java/org/springframework/security/oauth2/core/endpoint/DefaultMapOAuth2AccessTokenResponseConverter.java",
    "https://github.com/spring-projects/spring-security/blob/7.2.1/oauth2/oauth2-client/src/main/java/org/springframework/security/oauth2/client/RefreshTokenOAuth2AuthorizedClientProvider.java"
  ]
}
---

Keycloak が offline token を発行し、`refresh_expires_in: 0` と返しました。トークンの中にも、有効期限を示す `exp` がありません。そこで無期限のトークンとして保管していたところ、次に使ったときに `invalid_grant` で拒否されました。

26.7.5 では、この `0` は無期限という意味ではありません。サーバーは応答で知らせていないだけで、一定時間使われないセッションを終了させる Offline Session Idle（既定値 30 日）をそのまま適用しています。26.8 からは、この制限が `refresh_expires_in` と `exp` に表示されます。

変わったのは表示だけではありません。**最初に受け取ったトークンだけを使い続けるバッチは、26.8 で新しく発行したトークンから止まる可能性があります。** この記事では 26.7.5 と 26.8.4 を同じ設定で比較し、アップグレード前に確認する項目をまとめます。

結果はすべて 2026 年 12 月 24 日に、macOS 27.2.1（Apple M2）、Java 21.0.1 とサーバー 1 台で実行して得たものです。ドキュメントやソースで確認しただけの内容は、そのつど明記します。

## offline token と 2 つの制限

offline token は、`scope=offline_access` を付けて要求する refresh token です。ユーザーがログアウトした後も使えるため、夜間バッチや外部連携でよく使われます。realm には、このトークンに関わる設定が 2 つあります。

- **Offline Session Idle**: 最後の更新からこの時間使われないと、セッションが終了します。更新するたびに数え直します。
- **Offline Session Max Limited**: オンにすると、更新の有無にかかわらずセッションの最大寿命を制限します。既定値はオフです。

Max Limited がオフのとき、26.7.5 は [offline token に `exp` を入れません](https://github.com/keycloak/keycloak/blob/26.7.5/services/src/main/java/org/keycloak/protocol/oidc/refresh/DefaultRefreshTokenProvider.java#L55-L57)。応答の `refresh_expires_in` は `exp` から計算するので、`0` のままになります。26.8 では、[必ず `exp` を入れるように変わりました](https://github.com/keycloak/keycloak/blob/26.8.4/docs/documentation/upgrading/topics/changes/changes-26_8_0.adoc)。

![サーバーは更新要求を受けると、まずトークンに exp があり、その時刻を過ぎているかを確認する。過ぎていれば invalid_grant、Token is not active で拒否する。26.7.5 の既定値では exp がないため、この段階を通過する。次に、セッションが残っていて、最後の更新から Offline Session Idle 以内かを確認する。そうでなければ invalid_grant、Offline user session not found で拒否する。通過すると新しいトークンを発行し、セッションのアイドル時間を数え直す。アイドル制限が 30 秒で Max Limited がオフのとき、26.7.5 は refresh_expires_in 0 と exp のないトークンを返し、26.8.4 は refresh_expires_in 30 と、発行時刻に 30 秒を足した exp を返す。](/assets/img/architecture/2026-12-24-keycloak-offline-token-expiry-ja.svg)

図には期限に関わる段階だけを示しました。トークンの失効、ユーザーの無効化、クライアントの不一致などの検査は省いています。大切なのは、2 つの段階で基準が違うことです。`exp` は**トークンごとに固定された時刻**で、アイドル制限は**更新のたびに延びるセッション側の時刻**です。

## 検証環境の準備

Bash、`curl`、`jq`、JDK 21 が必要です。2 つのバージョンを合わせたダウンロードサイズは約 350 MB で、展開すると約 370 MB になります。

`get.sh`

```bash
#!/usr/bin/env bash
# Downloads both versions and checks them against the published SHA-1 files.
set -euo pipefail
for v in 26.7.5 26.8.4; do
  f=keycloak-$v.tar.gz
  url=https://github.com/keycloak/keycloak/releases/download/$v/$f
  curl -fsSLO "$url"
  curl -fsSLO "$url.sha1"
  [ "$(shasum -a 1 "$f" | cut -d' ' -f1)" = "$(tr -d ' \n' <"$f.sha1")" ]
  echo "checksum OK $v"
  tar xzf "$f"
  rm "$f"
done
```

`start.sh` は、期限の設定だけが異なる 4 つの realm を作り、サーバーを起動します。`idle` はアイドル制限が 30 秒、`capped` はそこに最大寿命 45 秒を加えたものです。`upgrade` はアイドル制限が 120 秒、`default` は既定値のままです。

```bash
#!/usr/bin/env bash
# Usage: ./start.sh <version> [extra Keycloak options]
# Imports four realms that differ only in their session settings.
set -euo pipefail
v=$1; shift
if curl -s -o /dev/null http://127.0.0.1:38080/; then
  echo "Port 38080 is in use. Run ./stop.sh first."
  exit 1
fi
mkdir -p "keycloak-$v/data/import"
realm() { # realm <name> <session settings>
  jq -n --arg name "$1" --argjson settings "$2" '{
    realm: $name, enabled: true, sslRequired: "none",
    clients: [{clientId: "batch", secret: "lab-secret", enabled: true,
               directAccessGrantsEnabled: true, standardFlowEnabled: false}],
    users: [{username: "alice", enabled: true, email: "alice@example.com", emailVerified: true,
             firstName: "Alice", lastName: "Lab", realmRoles: ["offline_access"],
             credentials: [{type: "password", value: "lab-password"}]}]
  } + $settings' >"keycloak-$v/data/import/$1-realm.json"
}
realm default '{}'
realm idle    '{"offlineSessionIdleTimeout": 30}'
realm capped  '{"offlineSessionIdleTimeout": 30, "offlineSessionMaxLifespanEnabled": true, "offlineSessionMaxLifespan": 45}'
realm upgrade '{"offlineSessionIdleTimeout": 120}'

export JAVA_OPTS_KC_HEAP="-Xms256m -Xmx768m"
nohup "keycloak-$v/bin/kc.sh" start-dev --import-realm --http-host=127.0.0.1 --http-port=38080 \
  --http-management-port=39000 "$@" >server.log 2>&1 &
echo $! >server.pid
until curl -fs http://127.0.0.1:38080/realms/upgrade >/dev/null; do
  kill -0 "$(cat server.pid)" || { tail -20 server.log; exit 1; }
  sleep 1
done
echo "Keycloak $v is ready"
```

`stop.sh`

```bash
#!/usr/bin/env bash
# Stops only the server that start.sh launched.
set -euo pipefail
pid=$(cat server.pid)
kill "$pid"
while kill -0 "$pid" 2>/dev/null; do sleep 0.2; done
rm server.pid
```

`lib.sh` には、トークンの取得と更新を行う関数をまとめました。出力するのは期限の情報だけで、トークンの文字列は表示しません。

```bash
# Shared helpers. Token strings stay in shell variables and are never printed.
KC=http://127.0.0.1:38080/realms
login() { # login <realm>: prints the JSON response
  curl -s "$KC/$1/protocol/openid-connect/token" -d grant_type=password -d client_id=batch \
    -d client_secret=lab-secret -d username=alice -d password=lab-password -d scope=offline_access
}
refresh() { # refresh <realm> <refresh token>
  curl -s "$KC/$1/protocol/openid-connect/token" -d grant_type=refresh_token -d client_id=batch \
    -d client_secret=lab-secret --data-urlencode "refresh_token=$2"
}
token() { jq -r '.refresh_token // empty' <<<"$1"; }
iat() { token "$1" | jq -R 'split(".")[1] | @base64d | fromjson | .iat'; }
show() { # show <response>: expiry information only, never the tokens
  jq -r 'if .error then "REJECTED \(.error): \(.error_description)"
         else (.refresh_token | split(".")[1] | @base64d | fromjson) as $t |
              "OK refresh_expires_in=\(.refresh_expires_in) typ=\($t.typ) exp-iat=\(if $t.exp then $t.exp - $t.iat else "none" end)"
         end' <<<"$1"
}
at() { while [ "$(date +%s)" -lt "$1" ]; do sleep 0.1; done; } # wait until a Unix time
```

**この構成は、使い捨てのローカル検証だけで使ってください。** 開発モードと HTTP を使い、パスワードと client secret をスクリプトに直接書いています。サーバーは `127.0.0.1` でのみリクエストを受け付けます。パスワードでトークンを取得する方式も、検証を自動化するために選んだもので、推奨するものではありません。

## 2 つのバージョンを比べる

`lab.sh` は、ケースごとに別のセッションを作って同時に試します。約 50 秒かかります。

```bash
#!/usr/bin/env bash
# Runs every case at the same time, one session per case, in about 50 seconds.
set -euo pipefail
. ./lib.sh
out=$(mktemp -d)

echo "[default realm, 30 days]  $(show "$(login default)")"
echo "[idle 30s, max off]       $(show "$(login idle)")"
echo "[idle 30s, max 45s]       $(show "$(login capped)")"

for age in 28 29 30 31; do # leave the token alone, then refresh once at this age
  { r=$(login idle); at $(($(iat "$r") + age))
    echo "first refresh at ${age}s: $(show "$(refresh idle "$(token "$r")")")"; } >"$out/1-$age" &
done
{ r=$(login idle); t0=$(iat "$r") # always use the token from the latest response
  for age in 20 40; do at $((t0 + age)); r=$(refresh idle "$(token "$r")"); echo "newest token at ${age}s: $(show "$r")"; done; } >"$out/2" &
{ r=$(login idle); t0=$(iat "$r"); first=$(token "$r") # keep using the first token
  for age in 20 40; do at $((t0 + age)); r=$(refresh idle "$first"); echo "first token at ${age}s: $(show "$r")"; done; } >"$out/3" &
{ r=$(login capped); t0=$(iat "$r")
  for age in 20 40 46; do at $((t0 + age)); r2=$(refresh capped "$(token "$r")"); echo "max 45s, at ${age}s: $(show "$r2")"; r=$r2; done; } >"$out/4" &
{ r=$(login idle) # invalid_grant without any timeout
  curl -s "$KC/idle/protocol/openid-connect/revoke" -d client_id=batch -d client_secret=lab-secret --data-urlencode "token=$(token "$r")"
  echo "revoked token: $(show "$(refresh idle "$(token "$r")")")"
  echo "broken token: $(show "$(refresh idle not-a-token)")"; } >"$out/5" &
wait
cat "$out"/*
rm -r "$out"
```

```sh
chmod +x *.sh
./get.sh
./start.sh 26.7.5
./lab.sh
```

26.7.5 の結果です。

```text
[default realm, 30 days]  OK refresh_expires_in=0 typ=Offline exp-iat=none
[idle 30s, max off]       OK refresh_expires_in=0 typ=Offline exp-iat=none
[idle 30s, max 45s]       OK refresh_expires_in=30 typ=Offline exp-iat=30
first refresh at 28s: OK refresh_expires_in=0 typ=Offline exp-iat=none
first refresh at 29s: OK refresh_expires_in=0 typ=Offline exp-iat=none
first refresh at 30s: REJECTED invalid_grant: Offline user session not found
first refresh at 31s: REJECTED invalid_grant: Offline user session not found
newest token at 20s: OK refresh_expires_in=0 typ=Offline exp-iat=none
newest token at 40s: OK refresh_expires_in=0 typ=Offline exp-iat=none
first token at 20s: OK refresh_expires_in=0 typ=Offline exp-iat=none
first token at 40s: OK refresh_expires_in=0 typ=Offline exp-iat=none
max 45s, at 20s: OK refresh_expires_in=25 typ=Offline exp-iat=25
max 45s, at 40s: OK refresh_expires_in=5 typ=Offline exp-iat=5
max 45s, at 46s: REJECTED invalid_grant: Token is not active
revoked token: REJECTED invalid_grant: Offline user session not found
broken token: REJECTED invalid_grant: Invalid refresh token
```

同じスクリプトを 26.8.4 で実行した結果です。サーバーの切り替え方は、後のアップグレードの節で説明します。

```text
[default realm, 30 days]  OK refresh_expires_in=2591999 typ=Offline exp-iat=2592000
[idle 30s, max off]       OK refresh_expires_in=30 typ=Offline exp-iat=30
[idle 30s, max 45s]       OK refresh_expires_in=30 typ=Offline exp-iat=30
first refresh at 28s: OK refresh_expires_in=30 typ=Offline exp-iat=30
first refresh at 29s: OK refresh_expires_in=30 typ=Offline exp-iat=30
first refresh at 30s: REJECTED invalid_grant: Offline user session not found
first refresh at 31s: REJECTED invalid_grant: Token is not active
newest token at 20s: OK refresh_expires_in=30 typ=Offline exp-iat=30
newest token at 40s: OK refresh_expires_in=30 typ=Offline exp-iat=30
first token at 20s: OK refresh_expires_in=30 typ=Offline exp-iat=30
first token at 40s: REJECTED invalid_grant: Token is not active
max 45s, at 20s: OK refresh_expires_in=25 typ=Offline exp-iat=25
max 45s, at 40s: OK refresh_expires_in=5 typ=Offline exp-iat=5
max 45s, at 46s: REJECTED invalid_grant: Token is not active
revoked token: REJECTED invalid_grant: Offline user session not found
broken token: REJECTED invalid_grant: Invalid refresh token
```

### 0 と返しても、30 秒後には拒否する

26.7.5 は `refresh_expires_in=0` で `exp` もないトークンを返しましたが、30 秒間使わないと拒否しました。26.8.4 も、拒否する時点は同じです。違いは、クライアントがその時点を事前に知ることができる点です。既定の設定では、`0` の代わりに 2592000 秒、つまり 30 日が返ります。上の出力の 2591999 のように 1 秒少なくなることもありますが、これは応答を作る時点で残り時間を計算するためです。

どちらのバージョンも、発行から 29 秒後は成功し、30 秒後は失敗しました。表示された期限と実際に拒否される時点は、秒単位で一致しています。ただし 26.8.4 のエラーの説明は、30 秒では `Offline user session not found`、31 秒では `Token is not active` と異なりました。同じアイドルによる期限切れでも、どちらの検査に先に引っかかるかで文言が変わります。

制限内に更新し、応答に含まれる新しいトークンに切り替えると、どちらのバージョンでも 40 秒の時点で成功しました。アイドル時間は、更新するたびに延びます。

### 26.8 では、最初のトークンだけを使い続けると止まる

`first token` の 2 行が、最も重要な違いです。20 秒で更新に成功しましたが、新しいトークンを保存せず、40 秒で最初のトークンをもう一度使いました。

- 26.7.5: 成功。トークンに `exp` がなく、セッションは 20 秒の更新で延びています。
- 26.8.4: `Token is not active` で拒否。セッションは生きていても、最初のトークンの `exp` は 30 秒に固定されています。

offline token を設定ファイルやシークレットストアに一度だけ入れ、更新応答の `refresh_token` を捨てているバッチが、これに当たります。30 秒の結果を既定値に当てはめると、毎日正常に動いていても、**トークンの発行から 30 日後に止まります。** 更新に成功するたびに、新しい `refresh_token` を保存するように直す必要があります。同じトークンを繰り返し使う動作は、Revoke Refresh Token がオフの既定設定で試しました。

### Max Limited をオンにすると、2 つのバージョンの結果は同じだった

最大寿命を 45 秒にした realm では、どちらのバージョンも `30`、`25`、`5` を返し、46 秒で拒否しました。この設定では 26.7.5 も `exp` を入れます。ここで数字が減っていくのは、最大寿命が近づいているためです。この場合は更新しても延びないので、ユーザーにもう一度ログインしてもらう必要があります。

## ドキュメントにある 2 分の猶予は現れなかった

[Keycloak のドキュメント](https://github.com/keycloak/keycloak/blob/26.8.4/docs/documentation/server_admin/topics/sessions/timeouts.adoc)には、persistent user sessions 機能がオフの場合、アイドル制限に 2 分の猶予を加えるという説明があります。どちらのバージョンもこの機能は既定でオンなので、上の検証には当てはまりません。

`--features-disabled=persistent-user-sessions` で機能をオフにし、アイドル制限 30 秒でもう一度試しましたが、このときも猶予はありませんでした。26.7.5 は 31 秒で拒否し、26.8.4 は 29 秒で成功して 30 秒で拒否しました。ソースを見ると、[セッションを検査するコード](https://github.com/keycloak/keycloak/blob/26.8.4/services/src/main/java/org/keycloak/services/managers/AuthenticationManager.java#L231-L232)には 120 秒の猶予があります。しかし、[セッションをキャッシュに保持する時間](https://github.com/keycloak/keycloak/blob/26.8.4/model/infinispan/src/main/java/org/keycloak/models/sessions/infinispan/util/SessionTimeouts.java)は猶予なしで計算されるため、検査の前にセッションが消えていたと考えられます。

試したのはサーバー 1 台だけなので、複数台の構成では異なる可能性があります。いずれにしても、**2 分の猶予を当てにして更新を遅らせないでください。**

## 26.7.5 のトークンをアップグレード後に使うと

`upgrade.sh` は、26.7.5 でトークンを 2 つ取得してサーバーを止め、データフォルダーのコピーで 26.8.4 を起動します。26.7.5 が起動している状態で実行します。

```bash
#!/usr/bin/env bash
# Issues two tokens on 26.7.5, then uses them on 26.8.4 with a copy of the same data.
set -euo pipefail
. ./lib.sh
a=$(login upgrade); b=$(login upgrade)
echo "issued by 26.7.5: $(show "$a")"
./stop.sh
cp -R keycloak-26.7.5/data keycloak-26.8.4/
./start.sh 26.8.4
echo "A right after the upgrade: $(show "$(refresh upgrade "$(token "$a")")")"
at $(($(iat "$b") + 121))
echo "B, unused for 121s: $(show "$(refresh upgrade "$(token "$b")")")"
echo "A again, 121s after issue: $(show "$(refresh upgrade "$(token "$a")")")"
```

```sh
chmod +x upgrade.sh
./upgrade.sh
./lab.sh # prints the 26.8.4 results shown above
```

```text
issued by 26.7.5: OK refresh_expires_in=0 typ=Offline exp-iat=none
Keycloak 26.8.4 is ready
A right after the upgrade: OK refresh_expires_in=120 typ=Offline exp-iat=120
B, unused for 121s: REJECTED invalid_grant: Offline user session not found
A again, 121s after issue: OK refresh_expires_in=120 typ=Offline exp-iat=120
```

- 以前のトークンは、アップグレード後も使えました。最初の更新から、新しい応答に期限が表示されます。
- 以前のトークンには、アップグレード後も `exp` がありません。それでも、121 秒間使わなかった B は拒否されました。以前のトークンも無期限ではありません。
- A は、121 秒が過ぎた後にもう一度使っても成功しました。アップグレード直後の更新がセッションを延ばし、トークン自体には `exp` がないためです。

最後の結果のせいで、問題が遅れて表面化することがあります。新しいトークンを保存しないバッチも、アップグレード直後は以前のトークンで動き続けます。その後 26.8 でトークンを新しく発行すると、発行からアイドル制限の時間が過ぎた時点で止まります。

この検証では、開発用の H2 データベースを使いました。本番用データベースや、複数台構成のサーバーのアップグレードは試していません。上の 26.8.4 の比較結果は、このサーバーで続けて `./lab.sh` を実行して得たものです。空のデータで起動した 26.8.4 でも、結果は同じでした。

## クライアントは 0 をどう扱うべきか

26.7 以前のサーバーが相手なら、これからも `0` を受け取ります。3 つの解釈を比べます。

`RefreshPlan.java`

```java
// Usage: java RefreshPlan.java
// Compares three readings of refresh_expires_in. A null value means the field is missing.
public class RefreshPlan {
    static String zeroIsForever(Long expiresIn) {
        return expiresIn == null || expiresIn == 0 ? "no refresh planned" : "refresh after " + expiresIn / 2 + "s";
    }

    static String zeroIsExpired(Long expiresIn) {
        return expiresIn == null || expiresIn <= 0 ? "log in again now" : "refresh after " + expiresIn / 2 + "s";
    }

    // Zero is a valid response that carries no deadline, so fall back to the idle limit
    // the operator configured on the server. Keep half of the time as a safety margin.
    static String zeroIsUnknown(Long expiresIn, long serverIdleSeconds) {
        long limit = expiresIn == null || expiresIn <= 0 ? serverIdleSeconds : Math.min(expiresIn, serverIdleSeconds);
        return "refresh after " + limit / 2 + "s";
    }

    static String afterFailure(int status, String error) {
        if (status == 400 && "invalid_grant".equals(error)) {
            return "reload the stored token once, then ask for a new login";
        }
        if (status == 429 || status >= 500) {
            return "keep the token and retry later";
        }
        return "keep the token and check the client settings";
    }

    public static void main(String[] args) {
        long serverIdleSeconds = 30; // Offline Session Idle of the "idle" realm
        for (Long expiresIn : new Long[] {0L, 30L, null}) {
            System.out.println("refresh_expires_in=" + expiresIn);
            System.out.println("  zero is forever: " + zeroIsForever(expiresIn));
            System.out.println("  zero is expired: " + zeroIsExpired(expiresIn));
            System.out.println("  zero is unknown: " + zeroIsUnknown(expiresIn, serverIdleSeconds));
        }
        System.out.println("400 invalid_grant  -> " + afterFailure(400, "invalid_grant"));
        System.out.println("503                -> " + afterFailure(503, null));
        System.out.println("401 invalid_client -> " + afterFailure(401, "invalid_client"));
    }
}
```

```sh
java RefreshPlan.java
```

```text
refresh_expires_in=0
  zero is forever: no refresh planned
  zero is expired: log in again now
  zero is unknown: refresh after 15s
refresh_expires_in=30
  zero is forever: refresh after 15s
  zero is expired: refresh after 15s
  zero is unknown: refresh after 15s
refresh_expires_in=null
  zero is forever: no refresh planned
  zero is expired: log in again now
  zero is unknown: refresh after 15s
400 invalid_grant  -> reload the stored token once, then ask for a new login
503                -> keep the token and retry later
401 invalid_client -> keep the token and check the client settings
```

- **無期限と見なすと**、更新を予約しないままアイドル制限を超えます。
- **すでに期限切れと見なすと**、使えるトークンを捨て、毎回ログインし直すことになります。
- **期限を知らせていない正常な応答と見なすと**、サーバーの運用者に確認した Offline Session Idle を基準に更新を予約できます。

例では、制限時間の半分が過ぎたら更新します。半分はこの記事で選んだ値なので、バッチの間隔や障害からの復旧時間に合わせて調整してください。バッチの間隔がアイドル制限より長い場合は、その間に更新だけを行う処理が別に必要です。

### Spring Security はこの値を期限として使わない

Spring Security 7.2.1 の既定の応答コンバーターに、`refresh_expires_in` を `0` と `30` にして渡してみました。どちらの場合も refresh token の `getExpiresAt()` は `null` で、値は `additionalParameters` にだけ残りました。

ソースを見ると、[既定の更新処理](https://github.com/spring-projects/spring-security/blob/7.2.1/oauth2/oauth2-client/src/main/java/org/springframework/security/oauth2/client/RefreshTokenOAuth2AuthorizedClientProvider.java)は、アプリケーションがトークンを要求した時点で access token が期限切れか、期限が迫っている場合にだけ更新します。つまり、26.8 に上げても、アイドル制限の前に自動で更新してくれるわけではありません。長く動かない連携では、自分で更新を予約する必要があります。この部分は、Keycloak に接続して実行してはいません。

## invalid_grant がすべてアイドルによる期限切れとは限らない

検証では、失効させたトークンも形式が壊れたトークンも `invalid_grant` になりました。特に失効させたトークンの説明は `Offline user session not found` で、アイドルによる期限切れとまったく同じです。ソースには、ユーザーの無効化、offline アクセス権限の取り消し、Revoke Refresh Token がオンのときの再使用も `invalid_grant` として扱うコードがあります。

そのため、`error_description` で原因を判定せず、ログに残すだけにしてください。処理は次のように分けられます。

- `invalid_grant`: 別のプロセスが新しいトークンを保存した可能性があるので、保存先を一度だけ読み直します。それでも失敗したら、繰り返さずにログインし直してもらいます。
- ネットワークエラー、429、5xx: トークンを消さず、間隔を空けて再試行します。
- `invalid_client`: トークンではなく、クライアント認証の設定を確認します。

原因を調べるときは、Keycloak のサーバーログにある `REFRESH_TOKEN_ERROR` イベントとセッションの状態を合わせて見ます。イベントには `invalid_grant` ではなく `error="invalid_token"` と記録され、詳しい理由は `reason` にあります。

## アップグレード前に確認すること

1. コードの中で、`refresh_expires_in` と refresh token の `exp` を読む箇所を探します。`0` を無期限として扱う分岐がないか確認します。
2. 更新に成功するたびに、応答の新しい `refresh_token` を保存しているか確認します。保存していなければ、アップグレード前に直します。
3. 最も長い実行間隔を Offline Session Idle と比べます。休日や障害で実行しない期間も含めます。realm やクライアントに Client Offline Session Idle を個別に設定している場合は、短いほうが適用されます。この設定は、ドキュメントとソースで確認しただけです。
4. persistent user sessions をオフにしている場合は、オンに戻す計画を立てます。26.8.4 は起動ログに、この機能をオフにする設定は 26.8 から非推奨（deprecated）だという警告を出しました。
5. テスト用 realm のアイドル制限を短くし、**26.8 で新しく発行したトークンを使って**、制限時間をまたいで 2 回以上更新します。以前のトークンだけで試すと、2 番の問題は見つかりません。

アイドル制限をむやみに延ばすのは、解決策になりません。漏えいしたトークンを使える期間も延びてしまいます。

検証が終わったら、サーバーを止めて検証用フォルダーを削除します。

```sh
./stop.sh
```
