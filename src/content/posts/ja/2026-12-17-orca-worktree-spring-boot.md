---
{
  "title": "Orca Worktree 実践：Spring Boot の機能追加とバグ修正を並行する",
  "description": "同じ main から機能用と修正用の worktree を作り、初期化スクリプト、ポート競合、個別テスト、PR の順序、安全な片付けを試します。",
  "language": "ja",
  "translationKey": "2026-12-17-orca-worktree-spring-boot",
  "routeSlug": "2026-12-17-orca-worktree-spring-boot",
  "kind": "post",
  "publishedAt": "2026-12-17T05:39:08+09:00",
  "categories": [
    "util"
  ],
  "tags": [
    "orca",
    "git-worktree",
    "spring-boot",
    "testing"
  ],
  "reviewedAt": "2026-12-17",
  "reviewStatus": "source-audited",
  "reviewScope": "macOS の Orca CLI 1.4.311 で一時 worktree の作成、親子関係、初期化、削除を確認しました。JDK 21 と Maven 3.9.11 でテスト、ポート競合、ローカル squash、バックアップ復元を検証しました。",
  "reviewSources": [
    "https://orca.dev/docs/model/worktrees",
    "https://orca.dev/docs/model/orca-yaml",
    "https://orca.dev/docs/cli/reference",
    "https://docs.spring.io/spring-boot/3.5/how-to/webserver.html",
    "https://git-scm.com/docs/git-worktree"
  ]
}
---

Spring Boot の機能追加とバグ修正を並行するには、**同じ `main` から二つの worktree を作り、アプリを別々のポートで動かします。** Orca でワークスペースを親子にまとめても、Git の起点は作業ごとに選べます。この演習では `/status` を追加する一方で送料の境界値を修正し、HTTP のレスポンスからそれぞれのプロセスで動く変更を確認します。

![同じ main のコミットからステータス API と送料修正の worktree を作る。同じポートでは二つ目のアプリが起動に失敗する。別ポートで両方を確認し、送料修正、ステータス API の順に取り込んで片付ける。](/assets/img/architecture/orca-worktree-spring-boot-ja.svg)

図では、基準コミットから作業を分けて、取り込んだコードをテストするまでの流れを示しています。worktree の作成、初期化、親子の関連付け、削除は macOS の Orca CLI 1.4.311 で確認しました。アプリの実行と squash による取り込みは使い捨てのローカル Git リポジトリで検証しました。例題用のリモート PR、コーディングエージェント、コンテナ、共有 DB は使用していません。最初のワークスペースの開き方は [Orca 入門](/ja/posts/2026-11-12-orca-worktree-guide/)、ツールの選び方は [T3 Code・Orca・Herdr の比較](/ja/posts/2026-11-16-t3code-orca-herdr/)を参照してください。

## 基準ブランチと初期化ファイルを用意する

JDK 21、Maven 3.9.11、Git、Orca CLI、`jq`、`curl` を使える POSIX シェルを用意します。Maven の初回ビルドで依存関係をダウンロードします。下のコマンドで作る新しいディレクトリ内で演習してください。

```sh
lab=$(mktemp -d)
repo="$lab/spring-worktree-lab"
mkdir -p "$repo/src/main/java/example" "$repo/src/test/java/example" "$repo/scripts"
git -C "$repo" init -b main
cd "$repo"
```

`pom.xml` で Spring Boot 3.5.8 を指定します。

```xml
<project xmlns="http://maven.apache.org/POM/4.0.0">
  <modelVersion>4.0.0</modelVersion>
  <parent>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-parent</artifactId>
    <version>3.5.8</version>
  </parent>
  <groupId>example</groupId>
  <artifactId>worktree-lab</artifactId>
  <version>0.0.1</version>
  <properties><java.version>21</java.version></properties>
  <dependencies>
    <dependency>
      <groupId>org.springframework.boot</groupId>
      <artifactId>spring-boot-starter-web</artifactId>
    </dependency>
    <dependency>
      <groupId>org.springframework.boot</groupId>
      <artifactId>spring-boot-starter-test</artifactId>
      <scope>test</scope>
    </dependency>
  </dependencies>
  <build><plugins><plugin>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-maven-plugin</artifactId>
  </plugin></plugins></build>
</project>
```

`src/main/java/example/Lab.java` の `/fee` は合計が 50 を**超えた**ときだけ 0 を返します。要件は合計 50 以上で送料無料です。

```java
package example;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@SpringBootApplication
@RestController
public class Lab {
    public static void main(String[] args) {
        SpringApplication.run(Lab.class, args);
    }

    @GetMapping("/fee")
    public int fee(@RequestParam int total) {
        return total > 50 ? 0 : 5;
    }
}
```

まず `src/test/java/example/FeeTest.java` に 49 だけを確認するテストを用意します。

```java
package example;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;

class FeeTest {
    @Test
    void belowThresholdCostsFive() {
        assertEquals(5, new Lab().fee(49));
    }
}
```

リポジトリ直下の `.gitignore` に worktree ごとの設定とビルド出力を追加します。

```text
target/
.local/
```

`orca.yaml` で、新しい worktree 内の初期化スクリプトを実行します。

```yaml
scripts:
  setup: |
    sh scripts/init-worktree.sh
```

`scripts/init-worktree.sh` は設定ファイルがない場合だけ、ループバックアドレスと `server.port=0` を書き込みます。設定ファイルは worktree ごとに作られ、Git の追跡対象から外れます。ポート 0 は起動時に空きポートの割り当てを OS に任せる設定です。 [Orca の初期化設定](https://orca.dev/docs/model/orca-yaml) · [Spring Boot のサーバーポート](https://docs.spring.io/spring-boot/3.5/how-to/webserver.html)

```sh
#!/bin/sh
set -eu
root=$(git rev-parse --show-toplevel)
cd "$root"
mkdir -p .local
if [ ! -f .local/application.properties ]; then
    printf 'server.address=127.0.0.1\nserver.port=0\n' > .local/application.properties
fi
printf '%s\n' "$root/.local/application.properties"
```

## 子ワークスペースも同じ main から作る

先にファイルをコミットすると、二つの worktree で同じ設定を読み込めます。一時リポジトリに Git の作成者設定がなければ、コミット前に `git config user.name` と `git config user.email` をそのリポジトリに設定します。

```sh
git add .
git commit -m "Seed the Spring Boot lab"
orca repo add --path "$(pwd -P)" --kind git --json
repo_selector="path:$(pwd -P)"
orca worktree create --repo "$repo_selector" --name lab-status \
  --base-branch main --no-parent --setup run --json
orca worktree create --repo "$repo_selector" --name lab-fee \
  --base-branch main --parent-worktree name:lab-status --setup run --json
git worktree list --porcelain
```

`--parent-worktree` は Orca のサイドバー上の位置を指定し、`--base-branch` は Git の起点を指定します。互いに独立した作業なので、両方とも `main` を使います。機能が修正コミットに依存する場合は、その修正ブランチから始めます。修正 PR を先に取り込み、その後で機能 PR のベースと差分を確認します。 [Orca の worktree](https://orca.dev/docs/model/worktrees) · [CLI リファレンス](https://orca.dev/docs/cli/reference)

```sh
status_tree=$(orca worktree show --worktree name:lab-status --json | jq -er '.result.worktree.path')
fee_tree=$(orca worktree show --worktree name:lab-fee --json | jq -er '.result.worktree.path')
status_branch=$(git -C "$status_tree" branch --show-current)
fee_branch=$(git -C "$fee_tree" branch --show-current)
test "$(git -C "$status_tree" rev-parse HEAD)" = "$(git rev-parse main)"
test "$(git -C "$fee_tree" rev-parse HEAD)" = "$(git rev-parse main)"
(
  set -e
  for tree in "$status_tree" "$fee_tree"; do
    test -f "$tree/.local/application.properties"
    git -C "$tree" check-ignore .local/application.properties
  done
)
```

演習では両方の HEAD が同じ最初のコミットを指し、Orca に親子関係も記録されました。設定ファイルが見当たらない場合は、**Setup** ターミナルの処理が完了したか、選んだ基準に `orca.yaml` とスクリプトがあるかを確認します。作成できない場合は、まず Git が記録しているパスとブランチを確認します。

```sh
git worktree list --porcelain
git show-ref --verify refs/heads/main
git -C "$fee_tree" status --short
```

元の worktree がある状態で `lab-fee` を再度チェックアウトすると、Git が `already checked out` を返しました。一覧にある worktree を開くか、別のブランチを使います。パスが消えていたら、移動した可能性と保存すべき変更が残っていないかを先に確認してください。 [Git worktree のドキュメント](https://git-scm.com/docs/git-worktree)

## 機能のテストとバグの再現を分ける

機能側に `src/main/java/example/StatusController.java` を追加します。

```java
package example;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
class StatusController {
    @GetMapping("/status")
    String status() {
        return "ready";
    }
}
```

`src/test/java/example/StatusTest.java` では MockMvc でステータスコードとレスポンス本文を検証します。

```java
package example;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.servlet.MockMvc;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
class StatusTest {
    @Autowired MockMvc mvc;

    @Test
    void statusIsReady() throws Exception {
        mvc.perform(get("/status"))
            .andExpect(status().isOk())
            .andExpect(content().string("ready"));
    }
}
```

```sh
(cd "$status_tree" && mvn package)
```

修正側では `src/test/java/example/FeeTest.java` を以下で置き換え、境界値のバグを再現します。

```java
package example;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;

class FeeTest {
    @Test
    void thresholdIsFree() {
        assertEquals(0, new Lab().fee(50));
    }

    @Test
    void belowThresholdCostsFive() {
        assertEquals(5, new Lab().fee(49));
    }
}
```

```sh
(cd "$fee_tree" && mvn test)
```

実行したテストは `expected: <0> but was: <5>` で失敗しました。修正側の `Lab.java` にある戻り値の式を変更し、ビルドし直します。

```java
return total >= 50 ? 0 : 5;
```

```sh
(cd "$fee_tree" && mvn package)
```

両ブランチでそれぞれ 2 件のテストが通りました。機能側はステータス API と 49、修正側は 49 と 50 を確認しました。

## 同じポートで起動に失敗させてから分ける

一つ目のターミナルで機能側のアプリを起動します。別のターミナルでは先ほど取得した worktree のパスを変数に設定し直すか、直接入力します。

```sh
cd "$status_tree"
java -jar target/worktree-lab-0.0.1.jar \
  --spring.config.additional-location=file:./.local/application.properties
```

Tomcat の起動ログで実際のポートを確認します。一つ目のアプリを起動したまま、二つ目のターミナルで同じポートを入力し、修正側を起動します。

```sh
cd "$fee_tree"
printf 'Status worktree port: '
read -r status_port
java -jar target/worktree-lab-0.0.1.jar \
  --spring.config.additional-location=file:./.local/application.properties \
  --server.port="$status_port"
```

ログには `Port 50732 was already in use` が記録されました。修正側でポートを上書きするオプションを外し、もう一度起動すると、OS が別のポートを割り当てます。

```sh
java -jar target/worktree-lab-0.0.1.jar \
  --spring.config.additional-location=file:./.local/application.properties
```

別のシェルで各ログに出た二つのポートを入力します。演習では 50732 と 50738 でした。番号は実行ごとに変わることがあります。

```sh
printf 'Status and fee ports, separated by a space: '
read -r status_port fee_port
curl -fsS "http://127.0.0.1:$status_port/status"
curl -fsS "http://127.0.0.1:$status_port/fee?total=50"
curl -fsS "http://127.0.0.1:$fee_port/fee?total=50"
curl -sS -o /dev/null -w '%{http_code}\n' "http://127.0.0.1:$fee_port/status"
```

レスポンスは順に `ready`、`5`、`0`、`404` でした。別々のコードが同時に動いていることを確認したら、それぞれ起動したターミナルで Ctrl+C を押します。後から DB やキューを使う場合は、DB 名やキュー名も作業ごとに指定します。

## 修正 PR から確認し、取り込み後に片付ける

両 PR の対象は `main` です。まず送料修正の 2 ファイルと境界値テストを確認し、その後で機能 PR にコントローラーとテストだけが含まれているかを確認します。`main...branch` の差分は共通祖先以降のブランチ側の変更を表示します。

```sh
cd "$repo"
for tree in "$fee_tree" "$status_tree"; do
  git -C "$tree" status --short
  git -C "$tree" add src
  git -C "$tree" diff --cached --check
  git -C "$tree" diff --cached
  git -C "$tree" commit -m "$(git -C "$tree" branch --show-current)"
  branch=$(git -C "$tree" branch --show-current)
  git log --oneline "main..$branch"
  git diff "main...$branch"
done
```

演習では、PR の順序をローカルの squash マージで再現しました。送料修正の直後、修正ブランチと `main` のファイルは一致しましたが、`git merge-base --is-ancestor` で元のコミットが `main` の祖先に含まれないことを確認しました。機能も取り込んだ後、`main` で 3 件のテストが通りました。ホスティング上のリポジトリでは、先に一つ目をマージし、更新された `main` を基準に二つ目の PR の差分と必須チェックを確認します。

```sh
git merge --squash "$fee_branch"
git commit -m "Squash fee fix"
git diff --exit-code main "$fee_branch"
git merge --squash "$status_branch"
git commit -m "Squash status feature"
mvn test
```

片付ける前に、各 worktree の追跡対象、未追跡ファイル、無視ファイルを確認します。下のパス指定付きの差分では、この例で取り込んだファイルが元の変更と一致するかを確認できます。複数の PR が同じファイルを変更した場合は、マージの記録と現在の動作も確認します。

```sh
for tree in "$fee_tree" "$status_tree"; do
  git -C "$tree" status --short --ignored
done
git log --oneline -3 main
git diff main "$fee_branch" -- src/main/java/example/Lab.java src/test/java/example/FeeTest.java
git diff main "$status_branch" -- src/main/java/example/StatusController.java src/test/java/example/StatusTest.java
```

必要なファイルやコミットは先に保存します。ブランチで保存できるのはコミット済みの内容だけなので、未コミットのファイルや必要な無視ファイルは別にコピーします。演習ではバックアップブランチから元の修正コミットを別の worktree に復元しました。

```sh
git branch backup/lab-fee "$fee_branch"
git worktree add "$lab/recovered-fee" backup/lab-fee
git -C "$lab/recovered-fee" log -1 --oneline
git worktree remove "$lab/recovered-fee"
```

両 worktree で保存すべき内容を確認したら、子から削除します。実際に使った CLI では、二つのディレクトリが削除されて元のブランチが残りました。各コマンドの `branchDeleted` と `git worktree list` を確認します。squash 後に `git branch -d` が失敗したら、PR のマージ状態と残しておくコミットを確認してください。

```sh
orca worktree rm --worktree "path:$fee_tree" --json
orca worktree rm --worktree "path:$status_tree" --json
git worktree list
```
