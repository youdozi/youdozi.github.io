---
{
  "language": "en",
  "translationKey": "2026-12-24-keycloak-offline-token-expiry",
  "routeSlug": "2026-12-24-keycloak-offline-token-expiry",
  "title": "The token with no expiry gets rejected: the Keycloak refresh_expires_in: 0 trap",
  "description": "In Keycloak 26.7.5, an offline token with refresh_expires_in: 0 is still rejected with invalid_grant after the idle limit. Compare it with 26.8.4, see when jobs that reuse the first token stop, and get a pre-upgrade checklist.",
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
  "reviewScope": "Run on macOS 27.2.1 (Apple M2) and Java 21.0.1 with Keycloak 26.7.5 and 26.8.4, each as a single server in development mode with the H2 database. For Spring Security 7.2.1, only the response converter was run. Production databases and multiple servers were not tested.",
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

Keycloak issued an offline token with `refresh_expires_in: 0`. The token had no `exp`, the claim that holds its expiry time. So the client stored it as a token that never expires, and the next time it was used, the server rejected it with `invalid_grant`.

In 26.7.5, that `0` does not mean "never expires". The server just does not report the limit. It still enforces Offline Session Idle (30 days by default), which ends a session that has not been used for that long. Since 26.8, `refresh_expires_in` and `exp` show this limit.

More than the display changed. **A batch job that keeps using the first token it received can stop working once that token is issued by 26.8.** This post compares 26.7.5 and 26.8.4 with the same settings and lists what to check before you upgrade.

I ran everything here on December 24, 2026, on macOS 27.2.1 (Apple M2) with Java 21.0.1 and a single server. Anything I only read in documentation or source code is marked as such.

## Offline tokens and their two limits

An offline token is a refresh token requested with `scope=offline_access`. It still works after the user logs out, so it is common in nightly jobs and integrations. Two realm settings matter here.

- **Offline Session Idle**: the session ends if it goes this long without a refresh. Every refresh starts the count again.
- **Offline Session Max Limited**: when on, it caps the total life of the session no matter how often you refresh. It is off by default.

With Max Limited off, 26.7.5 [leaves `exp` out of offline tokens](https://github.com/keycloak/keycloak/blob/26.7.5/services/src/main/java/org/keycloak/protocol/oidc/refresh/DefaultRefreshTokenProvider.java#L55-L57). `refresh_expires_in` is calculated from `exp`, so it stays at `0`. Since 26.8, [offline tokens always include `exp`](https://github.com/keycloak/keycloak/blob/26.8.4/docs/documentation/upgrading/topics/changes/changes-26_8_0.adoc).

![When the server receives a refresh request, it first checks whether the token has an exp that has passed. If so, it rejects the request with invalid_grant, Token is not active. With 26.7.5 defaults there is no exp, so the token passes this step. Next, the server checks that the session exists and is within Offline Session Idle since the last refresh. If not, it rejects the request with invalid_grant, Offline user session not found. Otherwise it issues a new token and starts the session idle time over. With a 30-second idle limit and Max Limited off, 26.7.5 returns refresh_expires_in 0 and a token without exp, while 26.8.4 returns refresh_expires_in 30 and an exp 30 seconds after issue.](/assets/img/architecture/2026-12-24-keycloak-offline-token-expiry-en.svg)

The diagram shows only the steps related to expiry. It leaves out checks such as token revocation, disabled users, and client mismatches. The two checks use different clocks, and that matters: `exp` is **a fixed time in each token**, while the idle limit is **a session deadline that moves with every refresh**.

## Set up the lab

You need Bash, `curl`, `jq`, and JDK 21. The two versions are about 350 MB to download and about 370 MB unpacked.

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

`start.sh` creates four realms that differ only in their expiry settings, then starts the server. `idle` has a 30-second idle limit, and `capped` adds a 45-second maximum. `upgrade` has a 120-second idle limit, and `default` keeps the defaults.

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

`lib.sh` holds the functions that get and refresh tokens. They print expiry information only, never the token strings.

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

**Use this setup only for a throwaway local lab.** It runs in development mode over HTTP, and the password and client secret are in the scripts. The server accepts requests only on `127.0.0.1`. Getting tokens with a password is there to automate the lab, not as a recommendation.

## Compare the two versions

`lab.sh` creates a separate session for each case and runs them all at the same time. It takes about 50 seconds.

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

Here is the result on 26.7.5.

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

And here is the same script on 26.8.4. The upgrade section below shows how to switch servers.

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

### It says 0, then rejects the token after 30 seconds

26.7.5 returned `refresh_expires_in=0` and a token without `exp`, yet rejected that token after 30 unused seconds. 26.8.4 rejects it at the same point. The difference is that the client can now see the deadline coming. With default settings, you get 2592000 seconds, or 30 days, instead of `0`. It can be one second lower, like the 2591999 above, because the remaining time is calculated when the response is built.

On both versions, a refresh worked 29 seconds after issue and failed at 30 seconds. The reported expiry matches the actual rejection to the second. The error descriptions on 26.8.4 did differ, though: `Offline user session not found` at 30 seconds and `Token is not active` at 31. The same idle expiry gets a different message depending on which check catches it first.

When the client refreshed within the limit and switched to the new token in the response, both versions still accepted it at 40 seconds. Every refresh extends the idle time.

### On 26.8, reusing only the first token stops working

The two `first token` lines show the most important difference. The refresh at 20 seconds succeeded, but the client did not save the new token and used the first one again at 40 seconds.

- 26.7.5: success. The token has no `exp`, and the refresh at 20 seconds extended the session.
- 26.8.4: rejected with `Token is not active`. The session is alive, but the first token's `exp` is fixed at 30 seconds.

This affects batch jobs that put an offline token in a config file or secret store once and discard the `refresh_token` in each refresh response. Apply the 30-second result to the default setting, and a job that runs fine every day **stops 30 days after the token was issued.** Change it to save the new `refresh_token` after every successful refresh. I tested reuse of the same token with the default setting, where Revoke Refresh Token is off.

### With Max Limited on, both versions gave the same results

In the realm with a 45-second maximum, both versions returned `30`, `25`, and `5`, then rejected the token at 46 seconds. With this setting, 26.7.5 includes `exp` too. The number shrinks here because the maximum is getting closer. Refreshing cannot extend it, so the user has to log in again.

## The documented two extra minutes did not appear

The [Keycloak documentation](https://github.com/keycloak/keycloak/blob/26.8.4/docs/documentation/server_admin/topics/sessions/timeouts.adoc) says that two extra minutes are added to idle timeouts when the persistent user sessions feature is off. Both versions turn it on by default, so this does not apply to the lab above.

I turned it off with `--features-disabled=persistent-user-sessions` and tested the 30-second idle limit again. There was still no extra time. 26.7.5 rejected the token at 31 seconds, and 26.8.4 accepted it at 29 seconds and rejected it at 30. In the source, the [session check](https://github.com/keycloak/keycloak/blob/26.8.4/services/src/main/java/org/keycloak/services/managers/AuthenticationManager.java#L231-L232) does allow 120 extra seconds. But [the time a session is kept in the cache](https://github.com/keycloak/keycloak/blob/26.8.4/model/infinispan/src/main/java/org/keycloak/models/sessions/infinispan/util/SessionTimeouts.java) is calculated without them, so the session appears to be gone before the check runs.

I tested only a single server, so multiple servers may behave differently. Either way, **do not delay a refresh because you expect two extra minutes.**

## Using a 26.7.5 token after the upgrade

`upgrade.sh` gets two tokens from 26.7.5, stops it, and starts 26.8.4 with a copy of its data folder. Run it while 26.7.5 is up.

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

- The old token still worked after the upgrade. From the first refresh on, the response shows an expiry.
- The old token still has no `exp`, but B was rejected after 121 unused seconds. Old tokens do not last forever either.
- A worked again even after 121 seconds. The refresh right after the upgrade extended the session, and the token itself has no `exp`.

That last result can hide the problem for a while. A job that never saves new tokens keeps working on its old token after the upgrade. Once it gets a fresh token from 26.8, it stops when the idle limit has passed since that token was issued.

This test used the H2 development database. I did not test an upgrade on a production database or with multiple servers. The 26.8.4 comparison above came from running `./lab.sh` next on this same server, and a 26.8.4 server started with empty data gave the same results.

## How should a client handle 0?

If you talk to a server on 26.7 or earlier, you will keep seeing `0`. Here are three ways to read it.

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

- **Read as "never expires"**, no refresh is scheduled and the idle limit passes.
- **Read as "already expired"**, a working token is thrown away and the user has to log in every time.
- **Read as a normal response that does not state an expiry**, the client can schedule refreshes from the Offline Session Idle value confirmed with the server's operator.

The example refreshes when half of the limit has passed. Half is my choice for this post, so adjust it to your job interval and recovery time. If the job runs less often than the idle limit allows, you need a separate task that only refreshes the token in between.

### Spring Security does not use this value as an expiry

I passed `refresh_expires_in` values of `0` and `30` to the default response converter in Spring Security 7.2.1. In both cases, `getExpiresAt()` on the refresh token was `null`, and the value appeared only in `additionalParameters`.

According to the source, the [default refresh handling](https://github.com/spring-projects/spring-security/blob/7.2.1/oauth2/oauth2-client/src/main/java/org/springframework/security/oauth2/client/RefreshTokenOAuth2AuthorizedClientProvider.java) refreshes only when the application asks for a token and the access token has expired or is about to. Moving to 26.8 does not make it refresh on its own before the idle limit. An integration that sits idle for long periods has to schedule that itself. I did not run this part against Keycloak.

## Not every invalid_grant is an idle timeout

In the lab, a revoked token and a malformed token also returned `invalid_grant`. The revoked token even had the same description as the idle timeout, `Offline user session not found`. The source also returns `invalid_grant` for a disabled user, for offline access that has been withdrawn, and for reuse while Revoke Refresh Token is on.

So do not use `error_description` to decide the cause. Just log it. You can split the handling like this.

- `invalid_grant`: another process may have saved a newer token, so read the store once more. If it still fails, stop retrying and ask for a new login.
- Network errors, 429, and 5xx: keep the token and retry with a delay.
- `invalid_client`: check the client authentication settings, not the token.

To find the cause, look at `REFRESH_TOKEN_ERROR` events in the Keycloak server log together with the session state. The event shows `error="invalid_token"` rather than `invalid_grant`, with the detail in `reason`.

## What to check before you upgrade

1. Find the code that reads `refresh_expires_in` or the refresh token's `exp`. Look for branches that treat `0` as "never expires".
2. Check that the new `refresh_token` is saved after every successful refresh. If it is not, fix that before you upgrade.
3. Compare your longest gap between runs with Offline Session Idle. Include runs skipped for holidays or outages. If Client Offline Session Idle is set for the realm or the client, the shorter limit applies. I confirmed that setting only in the documentation and source.
4. If you turned off persistent user sessions, plan to turn it back on. 26.8.4 logged a startup warning that disabling this feature is deprecated since 26.8.
5. Shorten the idle limit in a test realm, then refresh **a token newly issued by 26.8** at least twice, past the limit. If you test only with old tokens, you will not see the problem in item 2.

Simply raising the idle limit is not a fix. It also gives a leaked token more time to be used.

When you finish the lab, stop the server and delete the lab folder.

```sh
./stop.sh
```
