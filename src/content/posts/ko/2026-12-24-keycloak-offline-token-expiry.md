---
{
  "language": "ko",
  "translationKey": "2026-12-24-keycloak-offline-token-expiry",
  "routeSlug": "2026-12-24-keycloak-offline-token-expiry",
  "title": "만료가 없다던 토큰이 거부된다: Keycloak refresh_expires_in: 0의 함정",
  "description": "Keycloak 26.7.5의 offline token은 refresh_expires_in: 0이어도 유휴 제한을 넘기면 invalid_grant로 거부됩니다. 26.8.4와 비교 실습하고, 처음 받은 토큰만 계속 쓰는 배치가 멈추는 조건과 업그레이드 전 확인 항목을 정리합니다.",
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
  "reviewScope": "macOS 27.2.1(Apple M2), Java 21.0.1에서 Keycloak 26.7.5와 26.8.4를 서버 한 대, 개발 모드, H2 데이터베이스로 실행했습니다. Spring Security 7.2.1은 응답 변환기만 실행했습니다. 운영 데이터베이스와 여러 대로 구성한 서버는 시험하지 않았습니다.",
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

Keycloak이 offline token을 발급하면서 `refresh_expires_in: 0`이라고 답했습니다. 토큰 안에도 만료 시각인 `exp`가 없습니다. 그래서 무기한 토큰으로 여기고 보관했는데, 다음에 쓰려고 하니 `invalid_grant`로 거부됐습니다.

26.7.5에서 이 `0`은 무기한이라는 뜻이 아닙니다. 서버가 응답으로 알려주지 않을 뿐, 일정 시간 쓰지 않은 세션을 끊는 Offline Session Idle(기본값 30일)을 그대로 적용합니다. 26.8부터는 이 제한이 `refresh_expires_in`과 `exp`에 표시됩니다.

표시만 바뀐 것은 아닙니다. **처음 받은 토큰만 계속 쓰던 배치는 26.8에서 새로 발급받은 토큰부터 멈출 수 있습니다.** 이 글에서는 26.7.5와 26.8.4를 같은 설정으로 비교하고, 업그레이드 전에 확인할 항목을 정리합니다.

결과는 2026년 12월 24일 macOS 27.2.1(Apple M2), Java 21.0.1에서 서버 한 대로 직접 실행한 것입니다. 문서나 소스로만 확인한 내용은 따로 밝혔습니다.

## offline token과 두 가지 제한

offline token은 `scope=offline_access`로 요청하는 refresh token입니다. 사용자가 로그아웃한 뒤에도 쓸 수 있어 야간 배치나 외부 연동에 자주 쓰입니다. realm에는 이 토큰과 관련된 설정이 두 가지 있습니다.

- **Offline Session Idle**: 마지막 갱신 뒤 이 시간 동안 쓰지 않으면 세션이 끝납니다. 갱신할 때마다 다시 셉니다.
- **Offline Session Max Limited**: 켜면 갱신 여부와 관계없이 세션의 최대 수명을 제한합니다. 기본값은 꺼짐입니다.

26.7.5는 Max Limited가 꺼져 있으면 [offline token에 `exp`를 넣지 않습니다](https://github.com/keycloak/keycloak/blob/26.7.5/services/src/main/java/org/keycloak/protocol/oidc/refresh/DefaultRefreshTokenProvider.java#L55-L57). 응답의 `refresh_expires_in`은 `exp`로 계산하므로 `0`으로 남습니다. 26.8은 [항상 `exp`를 넣도록 바뀌었습니다](https://github.com/keycloak/keycloak/blob/26.8.4/docs/documentation/upgrading/topics/changes/changes-26_8_0.adoc).

![서버는 갱신 요청을 받으면 먼저 토큰에 exp가 있고 그 시각이 지났는지 본다. 지났으면 invalid_grant, Token is not active로 거부한다. 26.7.5 기본 설정은 exp가 없어 이 단계를 통과한다. 다음으로 세션이 남아 있고 마지막 갱신부터 Offline Session Idle 안인지 본다. 아니면 invalid_grant, Offline user session not found로 거부한다. 통과하면 새 토큰을 발급하고 세션의 유휴 시간을 다시 센다. 유휴 제한이 30초이고 Max Limited가 꺼져 있을 때 26.7.5는 refresh_expires_in 0과 exp 없는 토큰을, 26.8.4는 refresh_expires_in 30과 발급 시각에 30초를 더한 exp를 돌려준다.](/assets/img/architecture/2026-12-24-keycloak-offline-token-expiry-ko.svg)

그림은 만료와 관련된 단계만 보여줍니다. 토큰 폐기, 사용자 비활성화, 클라이언트 불일치 같은 검사는 생략했습니다. 두 단계의 기준이 다르다는 점이 중요합니다. `exp`는 **토큰마다 고정된 시각**이고, 유휴 제한은 **갱신할 때마다 밀리는 세션의 시각**입니다.

## 실습 준비

Bash, `curl`, `jq`와 JDK 21이 필요합니다. 두 버전을 합쳐 약 350MB를 내려받고, 압축을 풀면 약 370MB를 차지합니다.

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

`start.sh`는 만료 설정만 다른 realm 네 개를 만들고 서버를 켭니다. `idle`은 유휴 제한 30초, `capped`는 여기에 최대 수명 45초를 더한 것입니다. `upgrade`는 유휴 제한이 120초이고, `default`는 기본값입니다.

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

`lib.sh`에는 토큰을 받고 갱신하는 함수를 모았습니다. 만료 정보만 출력하고 토큰 문자열은 출력하지 않습니다.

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

**이 구성은 일회용 로컬 실습에만 쓰세요.** 개발 모드에 HTTP를 쓰고, 비밀번호와 client secret이 스크립트에 적혀 있습니다. 서버는 `127.0.0.1`에서만 요청을 받습니다. 비밀번호로 토큰을 받는 방식도 실습을 자동화하려고 고른 것이지 권장하는 방식이 아닙니다.

## 두 버전 비교하기

`lab.sh`는 상황마다 세션을 따로 만들어 동시에 시험합니다. 약 50초가 걸립니다.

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

26.7.5의 결과입니다.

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

같은 스크립트를 26.8.4에서 실행한 결과입니다. 서버를 바꾸는 방법은 뒤의 업그레이드 절에서 다룹니다.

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

### 0이라고 답해도 30초 뒤에는 거부한다

26.7.5는 `refresh_expires_in=0`에 `exp`도 없는 토큰을 줬지만, 30초 동안 쓰지 않자 거부했습니다. 26.8.4도 거부하는 시점은 같습니다. 달라진 것은 클라이언트가 그 시점을 미리 알 수 있다는 점입니다. 기본 설정에서는 `0` 대신 30일에 해당하는 2592000초가 나옵니다. 위 출력의 2591999처럼 1초 작게 나올 수도 있는데, 응답을 만드는 시각을 기준으로 남은 시간을 계산하기 때문입니다.

두 버전 모두 발급 29초 뒤에는 성공하고 30초 뒤에는 실패했습니다. 표시된 만료와 실제 거부 시점이 초 단위로 맞습니다. 다만 26.8.4의 오류 설명은 30초에 `Offline user session not found`, 31초에 `Token is not active`로 달랐습니다. 같은 유휴 만료여도 어느 검사에서 먼저 걸리는지에 따라 문구가 바뀝니다.

제한 안에서 갱신하고 응답의 새 토큰으로 바꿔 쓰면 두 버전 모두 40초에도 성공했습니다. 유휴 시간은 갱신할 때마다 연장됩니다.

### 26.8에서 처음 받은 토큰만 계속 쓰면 멈춘다

`first token` 두 줄이 가장 중요한 차이입니다. 20초에 갱신에 성공했지만 새 토큰을 저장하지 않고, 40초에 처음 토큰을 다시 썼습니다.

- 26.7.5: 성공. 토큰에 `exp`가 없고 세션은 20초의 갱신으로 연장됐습니다.
- 26.8.4: `Token is not active`로 거부. 세션은 살아 있어도 처음 토큰의 `exp`는 30초에 고정돼 있습니다.

offline token을 설정 파일이나 비밀 저장소에 한 번 넣어 두고 갱신 응답의 `refresh_token`은 버리는 배치가 여기에 해당합니다. 30초 실습 결과를 기본값에 적용하면, 매일 정상으로 돌던 배치도 **토큰 발급 30일 뒤에 멈춥니다.** 갱신에 성공할 때마다 새 `refresh_token`을 저장하도록 고쳐야 합니다. 같은 토큰을 여러 번 쓰는 동작은 Revoke Refresh Token이 꺼진 기본 설정에서 시험했습니다.

### Max Limited를 켜면 두 버전의 결과가 같았다

최대 수명을 45초로 둔 realm에서는 두 버전 모두 `30`, `25`, `5`를 돌려주고 46초에 거부했습니다. 26.7.5도 이 설정에서는 `exp`를 넣습니다. 여기서 숫자가 줄어드는 것은 최대 수명이 가까워졌기 때문입니다. 이때는 갱신해도 연장되지 않으므로 사용자에게 다시 로그인을 받아야 합니다.

## 문서의 2분 여유는 나타나지 않았다

[Keycloak 문서](https://github.com/keycloak/keycloak/blob/26.8.4/docs/documentation/server_admin/topics/sessions/timeouts.adoc)에는 persistent user sessions 기능이 꺼져 있으면 유휴 제한에 2분의 여유를 더한다는 설명이 있습니다. 두 버전 모두 이 기능이 기본으로 켜져 있으므로 위 실습에는 해당하지 않습니다.

`--features-disabled=persistent-user-sessions`로 기능을 끄고 유휴 제한 30초를 다시 시험했지만, 이때도 여유는 없었습니다. 26.7.5는 31초에 거부했고, 26.8.4는 29초에 성공하고 30초에 거부했습니다. 소스를 보면 [세션 검사 코드](https://github.com/keycloak/keycloak/blob/26.8.4/services/src/main/java/org/keycloak/services/managers/AuthenticationManager.java#L231-L232)에는 120초의 여유가 있습니다. 그러나 [캐시에 세션을 보관하는 시간](https://github.com/keycloak/keycloak/blob/26.8.4/model/infinispan/src/main/java/org/keycloak/models/sessions/infinispan/util/SessionTimeouts.java)은 여유 없이 계산하므로, 검사하기 전에 세션이 먼저 사라진 것으로 보입니다.

서버 한 대에서만 시험했으므로 여러 대로 구성하면 다를 수 있습니다. 어느 쪽이든 **2분 여유를 믿고 갱신 시각을 늦추지 마세요.**

## 26.7.5의 토큰을 업그레이드한 뒤에 쓰면

`upgrade.sh`는 26.7.5에서 토큰 두 개를 받고 서버를 끈 다음, 데이터 폴더의 복사본으로 26.8.4를 켭니다. 26.7.5가 켜진 상태에서 실행합니다.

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

- 이전 토큰은 업그레이드 뒤에도 쓸 수 있었습니다. 첫 갱신부터 새 응답에 만료가 표시됩니다.
- 이전 토큰에는 여전히 `exp`가 없습니다. 하지만 121초 동안 쓰지 않은 B는 거부됐습니다. 이전 토큰도 무기한이 아닙니다.
- A는 121초가 지난 뒤에 다시 써도 성공했습니다. 업그레이드 직후의 갱신이 세션을 연장했고, 토큰 자체에는 `exp`가 없기 때문입니다.

마지막 결과 때문에 문제가 늦게 드러날 수 있습니다. 새 토큰을 저장하지 않는 배치도 업그레이드 직후에는 이전 토큰으로 계속 동작합니다. 나중에 26.8에서 토큰을 새로 발급받으면, 그때부터 유휴 제한만큼 지난 뒤에 멈춥니다.

이 시험에는 개발용 H2 데이터베이스를 썼습니다. 운영 데이터베이스나 여러 대로 구성한 서버의 업그레이드는 시험하지 않았습니다. 위의 26.8.4 비교 결과는 이 서버에서 `./lab.sh`를 이어서 실행해 얻었고, 빈 데이터로 시작한 26.8.4에서도 결과가 같았습니다.

## 클라이언트는 0을 어떻게 처리해야 할까

26.7 이하 서버를 상대한다면 `0`을 계속 받게 됩니다. 세 가지 해석을 비교합니다.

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

- **무기한으로 보면** 갱신을 예약하지 않다가 유휴 제한을 넘깁니다.
- **이미 만료됐다고 보면** 멀쩡한 토큰을 버리고 매번 다시 로그인하게 합니다.
- **만료를 알려주지 않은 정상 응답으로 보면** 서버 운영자에게 확인한 Offline Session Idle을 기준으로 갱신을 예약할 수 있습니다.

예제는 제한 시간의 절반이 지나면 갱신합니다. 절반은 이 글에서 고른 값이므로 배치 주기와 장애 복구 시간에 맞춰 조정하세요. 배치 주기가 유휴 제한보다 길면 그 사이에 갱신만 하는 작업이 따로 필요합니다.

### Spring Security는 이 값을 만료로 쓰지 않는다

Spring Security 7.2.1의 기본 응답 변환기에 `refresh_expires_in`을 `0`과 `30`으로 넣어 봤습니다. 두 경우 모두 refresh token의 `getExpiresAt()`은 `null`이었고, 값은 `additionalParameters`에만 남았습니다.

소스를 보면 [기본 갱신 처리](https://github.com/spring-projects/spring-security/blob/7.2.1/oauth2/oauth2-client/src/main/java/org/springframework/security/oauth2/client/RefreshTokenOAuth2AuthorizedClientProvider.java)는 애플리케이션이 토큰을 요청했을 때 access token이 만료됐거나 만료가 임박한 경우에만 갱신합니다. 26.8로 올려도 유휴 제한 전에 알아서 갱신해 주지는 않는다는 뜻입니다. 오래 쉬는 연동이라면 직접 예약해야 합니다. 이 부분은 Keycloak과 연결해 실행하지는 않았습니다.

## invalid_grant가 모두 유휴 만료는 아니다

실습에서 폐기한 토큰과 형식이 깨진 토큰도 `invalid_grant`였습니다. 특히 폐기한 토큰의 설명은 `Offline user session not found`로, 유휴 만료와 똑같습니다. 소스에는 사용자 비활성화, offline 접근 권한 회수, Revoke Refresh Token 사용 중의 재사용도 `invalid_grant`로 처리하는 코드가 있습니다.

따라서 `error_description`으로 원인을 판정하지 말고, 기록만 남기세요. 처리는 이렇게 나눌 수 있습니다.

- `invalid_grant`: 다른 프로세스가 새 토큰을 저장했을 수 있으니 저장소를 한 번 다시 읽습니다. 그래도 실패하면 반복하지 말고 다시 로그인을 받습니다.
- 네트워크 오류, 429, 5xx: 토큰을 지우지 말고 간격을 두고 다시 시도합니다.
- `invalid_client`: 토큰이 아니라 클라이언트 인증 설정을 확인합니다.

원인을 찾을 때는 Keycloak 서버 로그의 `REFRESH_TOKEN_ERROR` 이벤트와 세션 상태를 함께 봅니다. 이벤트에는 `invalid_grant`가 아니라 `error="invalid_token"`으로 남고, 자세한 이유는 `reason`에 있습니다.

## 업그레이드 전에 확인할 것

1. 코드에서 `refresh_expires_in`과 refresh token의 `exp`를 읽는 곳을 찾습니다. `0`이면 무기한으로 처리하는 분기가 있는지 봅니다.
2. 갱신에 성공할 때마다 응답의 새 `refresh_token`을 저장하는지 확인합니다. 저장하지 않는다면 업그레이드 전에 고칩니다.
3. 가장 긴 실행 간격을 Offline Session Idle과 비교합니다. 휴일이나 장애로 건너뛰는 기간도 포함합니다. realm이나 클라이언트에 Client Offline Session Idle을 따로 정했다면 더 짧은 쪽이 적용됩니다. 이 설정은 문서와 소스로만 확인했습니다.
4. persistent user sessions를 껐다면 다시 켤 계획을 세웁니다. 26.8.4는 이 기능을 끄는 설정이 26.8부터 사용 중단 예정(deprecated)이라는 경고를 시작 로그에 남겼습니다.
5. 테스트 realm의 유휴 제한을 짧게 줄이고, **26.8에서 새로 발급한 토큰으로** 제한 시간을 넘겨 두 번 이상 갱신해 봅니다. 이전 토큰으로만 시험하면 2번 문제가 보이지 않습니다.

유휴 제한을 무작정 늘리는 것은 해결책이 아닙니다. 유출된 토큰을 쓸 수 있는 기간도 함께 늘어납니다.

실습을 마쳤다면 서버를 끄고 실습 폴더를 지웁니다.

```sh
./stop.sh
```
