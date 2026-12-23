---
{
  "language": "zh-CN",
  "translationKey": "2026-12-24-keycloak-offline-token-expiry",
  "routeSlug": "2026-12-24-keycloak-offline-token-expiry",
  "title": "说好不过期的令牌却被拒绝：Keycloak refresh_expires_in: 0 的陷阱",
  "description": "在 Keycloak 26.7.5 中，offline token 即使显示 refresh_expires_in: 0，超过空闲限制后仍会被拒绝，并返回 invalid_grant。本文与 26.8.4 实测对比，说明一直使用第一个令牌的批处理何时会停止，并整理升级前的检查事项。",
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
  "reviewScope": "在 macOS 27.2.1（Apple M2）、Java 21.0.1 上，以单台服务器、开发模式和 H2 数据库分别运行 Keycloak 26.7.5 和 26.8.4。Spring Security 7.2.1 只运行了响应转换器。未测试生产数据库和多台服务器的部署。",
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

Keycloak 签发了一个 offline token，响应中写着 `refresh_expires_in: 0`，令牌里也没有表示过期时间的 `exp`。于是我们把它当作永不过期的令牌保存起来，下次使用时，服务器却返回 `invalid_grant`，拒绝了请求。

在 26.7.5 中，这个 `0` 并不表示永不过期。服务器只是没有在响应里说明，仍然会执行 Offline Session Idle（默认 30 天），让长时间未使用的会话失效。从 26.8 开始，`refresh_expires_in` 和 `exp` 会显示这个限制。

变化不只是显示方式。**一直只用第一个令牌的批处理任务，换成 26.8 新签发的令牌后可能会停止工作。** 本文用相同的配置比较 26.7.5 和 26.8.4，并整理升级前需要检查的事项。

本文结果均为 2026 年 12 月 24 日在 macOS 27.2.1（Apple M2）、Java 21.0.1 上用单台服务器实际运行所得。仅通过文档或源码确认的内容会另外注明。

## offline token 与两项限制

offline token 是通过 `scope=offline_access` 请求的 refresh token。用户退出登录后仍可使用，因此常见于夜间批处理和外部系统对接。realm 中有两项设置与它有关。

- **Offline Session Idle**：距离上次刷新超过这段时间没有使用，会话就会结束。每次刷新都会重新计时。
- **Offline Session Max Limited**：开启后，无论是否刷新，都会限制会话的最长寿命。默认关闭。

Max Limited 关闭时，26.7.5 [不会在 offline token 中写入 `exp`](https://github.com/keycloak/keycloak/blob/26.7.5/services/src/main/java/org/keycloak/protocol/oidc/refresh/DefaultRefreshTokenProvider.java#L55-L57)。响应中的 `refresh_expires_in` 由 `exp` 计算得出，所以一直是 `0`。从 26.8 开始，[offline token 始终带有 `exp`](https://github.com/keycloak/keycloak/blob/26.8.4/docs/documentation/upgrading/topics/changes/changes-26_8_0.adoc)。

![服务器收到刷新请求后，先检查令牌是否带有 exp 并且已经过期。如果已过期，就以 invalid_grant、Token is not active 拒绝。26.7.5 默认配置下没有 exp，因此会通过这一步。接着检查会话是否仍然存在，并且距离上次刷新没有超过 Offline Session Idle。如果不满足，就以 invalid_grant、Offline user session not found 拒绝。通过后签发新令牌，并重新计算会话的空闲时间。空闲限制为 30 秒且 Max Limited 关闭时，26.7.5 返回 refresh_expires_in 0 和没有 exp 的令牌，26.8.4 返回 refresh_expires_in 30，exp 为签发时间加 30 秒。](/assets/img/architecture/2026-12-24-keycloak-offline-token-expiry-zh-CN.svg)

图中只画出与过期有关的步骤，省略了令牌撤销、用户禁用、客户端不匹配等检查。关键在于两步检查的依据不同：`exp` 是**每个令牌各自固定的时间点**，空闲限制则是**随每次刷新向后推移的会话期限**。

## 准备实验环境

需要 Bash、`curl`、`jq` 和 JDK 21。两个版本合计下载约 350 MB，解压后约占 370 MB。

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

`start.sh` 会创建四个只有过期设置不同的 realm，然后启动服务器。`idle` 的空闲限制为 30 秒，`capped` 在此基础上增加 45 秒的最长寿命。`upgrade` 的空闲限制为 120 秒，`default` 保持默认值。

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

`lib.sh` 汇集了获取和刷新令牌的函数。它只输出过期信息，不输出令牌字符串。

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

**这套配置只能用于一次性的本地实验。** 它使用开发模式和 HTTP，密码和 client secret 也直接写在脚本里。服务器只在 `127.0.0.1` 上接收请求。用密码获取令牌只是为了让实验自动运行，并不是推荐做法。

## 比较两个版本

`lab.sh` 为每种情况创建单独的会话，并同时测试，大约需要 50 秒。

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

26.7.5 的结果如下。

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

下面是同一个脚本在 26.8.4 上的结果。如何切换服务器，见后面的升级一节。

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

### 响应写着 0，30 秒后照样拒绝

26.7.5 返回了 `refresh_expires_in=0`，令牌也没有 `exp`，但闲置 30 秒后仍然拒绝了它。26.8.4 拒绝的时间点相同，区别在于客户端可以提前知道这个时间。默认配置下，返回的不再是 `0`，而是 2592000 秒，即 30 天。也可能像上面的 2591999 那样少 1 秒，因为剩余时间是在生成响应时计算的。

两个版本都是签发后 29 秒刷新成功，30 秒失败。显示的过期时间与实际拒绝的时间点精确到秒都一致。不过，26.8.4 的错误描述在 30 秒时是 `Offline user session not found`，31 秒时是 `Token is not active`。同样是空闲过期，先被哪一步检查拦下，提示就会不同。

如果在限制内刷新，并换用响应中的新令牌，两个版本在 40 秒时都能成功。每次刷新都会延长空闲时间。

### 在 26.8 中，一直使用第一个令牌会停止工作

两行 `first token` 是最重要的差异。20 秒时刷新成功，但没有保存新令牌，40 秒时又用了第一个令牌。

- 26.7.5：成功。令牌没有 `exp`，会话也因 20 秒时的刷新而延长。
- 26.8.4：以 `Token is not active` 拒绝。会话虽然还有效，但第一个令牌的 `exp` 固定在 30 秒。

有些批处理任务只把 offline token 写入配置文件或密钥存储一次，并丢弃刷新响应中的 `refresh_token`，它们就属于这种情况。把 30 秒的实测结果套用到默认值，即使任务每天都正常运行，也会**在令牌签发 30 天后停止工作。** 需要改为每次刷新成功后都保存新的 `refresh_token`。重复使用同一令牌的行为，是在 Revoke Refresh Token 关闭的默认配置下测试的。

### 开启 Max Limited 后，两个版本的结果相同

在最长寿命为 45 秒的 realm 中，两个版本都依次返回 `30`、`25`、`5`，并在 46 秒时拒绝。在这种设置下，26.7.5 也会写入 `exp`。数字逐渐变小，是因为最长寿命快到了。这时刷新也无法延长，必须让用户重新登录。

## 文档所说的 2 分钟宽限没有出现

[Keycloak 文档](https://github.com/keycloak/keycloak/blob/26.8.4/docs/documentation/server_admin/topics/sessions/timeouts.adoc)提到，关闭 persistent user sessions 功能时，空闲限制会额外增加 2 分钟的宽限。两个版本都默认开启该功能，所以上面的实验不属于这种情况。

我用 `--features-disabled=persistent-user-sessions` 关闭该功能，再次测试 30 秒的空闲限制，仍然没有宽限。26.7.5 在 31 秒时拒绝，26.8.4 在 29 秒时成功、30 秒时拒绝。从源码看，[会话检查代码](https://github.com/keycloak/keycloak/blob/26.8.4/services/src/main/java/org/keycloak/services/managers/AuthenticationManager.java#L231-L232)确实留有 120 秒的宽限。但[会话在缓存中的保留时间](https://github.com/keycloak/keycloak/blob/26.8.4/model/infinispan/src/main/java/org/keycloak/models/sessions/infinispan/util/SessionTimeouts.java)在计算时没有加上宽限，因此会话很可能在检查之前就已经消失了。

这里只测试了单台服务器，多台服务器的部署可能不同。无论哪种情况，**都不要指望这 2 分钟宽限而推迟刷新。**

## 升级后使用 26.7.5 的令牌

`upgrade.sh` 先从 26.7.5 获取两个令牌，再停止服务器，然后用数据目录的副本启动 26.8.4。请在 26.7.5 运行时执行。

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

- 旧令牌在升级后仍可使用。从第一次刷新开始，新响应就会显示过期时间。
- 旧令牌仍然没有 `exp`，但闲置 121 秒的 B 被拒绝了。旧令牌同样不是永不过期。
- A 在超过 121 秒后再次使用，仍然成功。因为升级后的那次刷新延长了会话，而令牌本身没有 `exp`。

最后一项结果可能让问题推迟暴露。即使批处理任务不保存新令牌，升级后也能靠旧令牌继续运行。等以后从 26.8 重新获取令牌，从签发时算起超过空闲限制后，它就会停止工作。

本次测试使用开发用的 H2 数据库，没有测试生产数据库或多台服务器的升级。前面 26.8.4 的比较结果，是在这台服务器上接着运行 `./lab.sh` 得到的；用空数据启动的 26.8.4 结果也相同。

## 客户端应该如何处理 0

如果对接的是 26.7 或更早版本的服务器，仍会收到 `0`。下面比较三种解读方式。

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

- **当作永不过期**，就不会安排刷新，最终超过空闲限制。
- **当作已经过期**，就会丢掉可用的令牌，每次都要重新登录。
- **当作没有说明过期时间的正常响应**，就可以根据向服务器运维人员确认的 Offline Session Idle 安排刷新。

示例在限制时间过半时刷新。一半是本文选用的值，请根据批处理间隔和故障恢复时间调整。如果批处理间隔比空闲限制更长，就需要另外安排一个只负责刷新的任务。

### Spring Security 不会把这个值当作过期时间

我把 `refresh_expires_in` 分别设为 `0` 和 `30`，传给 Spring Security 7.2.1 的默认响应转换器。两种情况下，refresh token 的 `getExpiresAt()` 都是 `null`，这个值只保留在 `additionalParameters` 中。

从源码看，[默认的刷新处理](https://github.com/spring-projects/spring-security/blob/7.2.1/oauth2/oauth2-client/src/main/java/org/springframework/security/oauth2/client/RefreshTokenOAuth2AuthorizedClientProvider.java)只有在应用请求令牌，并且 access token 已过期或即将过期时才会刷新。也就是说，升级到 26.8 后，它也不会在空闲限制到来前自动刷新。长时间闲置的对接需要自行安排刷新。这部分没有连接 Keycloak 实际运行。

## invalid_grant 不一定都是空闲过期

实验中，已撤销的令牌和格式损坏的令牌同样返回 `invalid_grant`。其中，已撤销令牌的描述是 `Offline user session not found`，与空闲过期完全相同。源码中，用户被禁用、offline 访问权限被收回，以及开启 Revoke Refresh Token 后重复使用令牌，也都会按 `invalid_grant` 处理。

因此，不要根据 `error_description` 判断原因，只把它记入日志。可以按下面的方式分别处理。

- `invalid_grant`：其他进程可能已经保存了新令牌，所以先重新读取一次存储。如果仍然失败，就不要反复重试，应让用户重新登录。
- 网络错误、429、5xx：不要删除令牌，间隔一段时间再重试。
- `invalid_client`：检查客户端认证配置，而不是令牌。

排查原因时，请结合 Keycloak 服务器日志中的 `REFRESH_TOKEN_ERROR` 事件和会话状态一起查看。事件中记录的不是 `invalid_grant`，而是 `error="invalid_token"`，具体原因在 `reason` 中。

## 升级前的检查事项

1. 找出代码中读取 `refresh_expires_in` 和 refresh token 的 `exp` 的位置，检查是否有把 `0` 当作永不过期的分支。
2. 确认每次刷新成功后，是否都保存了响应中的新 `refresh_token`。如果没有，请在升级前修正。
3. 用最长的运行间隔与 Offline Session Idle 比较，并把节假日或故障导致的停运时间算进去。如果 realm 或客户端单独设置了 Client Offline Session Idle，则以较短的限制为准。这项设置仅通过文档和源码确认。
4. 如果关闭了 persistent user sessions，请计划重新开启。26.8.4 在启动日志中警告，从 26.8 起，关闭该功能的做法已被弃用（deprecated）。
5. 在测试 realm 中缩短空闲限制，然后用 **26.8 新签发的令牌**刷新两次以上，并让整个过程超过限制时间。如果只用旧令牌测试，就看不到第 2 项的问题。

一味延长空闲限制并不是解决办法，因为令牌一旦泄露，可被使用的时间也会随之变长。

实验结束后，停止服务器并删除实验文件夹。

```sh
./stop.sh
```
