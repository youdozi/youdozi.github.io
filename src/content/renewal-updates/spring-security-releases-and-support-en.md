---
updatedAt: "2026-12-13T07:53:09Z"
description: "Inspect the Spring Security version Gradle selects, then check the advisory, support channel, and release status."
---

Start a Spring Security update decision with the module version selected by the deployment build. In the example, the same starter under Boot 3.5.13 and 3.5.14 resolves to Spring Security Web 6.5.9 and 6.5.10, respectively. Then check the advisory's conditions and fixed versions against the support channel your team can use.

The [April 22 digest in Korean](/ko/digest/2026-04-22/#6-spring-security-202604-releases---contains-cve-fixes) covers the April 21 Spring announcement of 6.5.10, 7.0.5, and 7.1.0-RC1, along with the individual advisories. The example checks how a Boot configuration change affects runtime selection on the 6.5 line. [April release announcement](https://spring.io/blog/2026/04/21/spring-security-releases) · [Boot 3.5.14 release](https://spring.io/blog/2026/04/23/spring-boot-3-5-14-available-now/)

## From the declaration to the runtime version

<figure><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 122" width="280" height="122" role="img" aria-label="Two Boot configurations → Resolve runtime version → Check advisory, channel, GA/RC." style="max-width:100%;height:auto;color:inherit"><title>Two Boot configurations → Resolve runtime version → Check advisory, channel, GA/RC.</title><rect x="1" y="1" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="22" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Two Boot configurations</text><path d="M140 33v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="45" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="66" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Resolve runtime version</text><path d="M140 77v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="89" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="110" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Check advisory, channel, GA/RC</text></svg></figure>

Create these two files in an empty directory. The BOM provides dependency version constraints, and the starter brings in the Spring Security modules transitively. The example ran on JDK 21.0.1 and Gradle 9.9.4.

`settings.gradle`

```groovy
rootProject.name = 'security-version-check'
```

`build.gradle`

```groovy
plugins { id 'java' }

repositories { mavenCentral() }

def bootVersion = providers.gradleProperty('bootVersion').get()
dependencies {
    implementation platform("org.springframework.boot:spring-boot-dependencies:${bootVersion}")
    implementation 'org.springframework.boot:spring-boot-starter-security'
}
```

Run the commands in that directory. If Gradle's cache is empty, run once without `--offline` to fetch dependency metadata from Maven Central, then repeat offline. The `dependencyInsight` report shows the module version, selection reason, and paths that requested it. [Gradle dependency reports](https://docs.gradle.org/current/userguide/viewing_debugging_dependencies.html)

```sh
for boot in 3.5.13 3.5.14; do
  gradle --offline -q -PbootVersion="$boot" dependencyInsight \
    --configuration runtimeClasspath \
    --dependency org.springframework.security:spring-security-web
done
```

These are the selected-version lines from the two offline runs.

```text
org.springframework.security:spring-security-web:6.5.9 (by constraint)
org.springframework.security:spring-security-web:6.5.10 (by constraint)
```

## Check the advisory and support channel

The April 20 advisory for CVE-2026-22746 lists 6.5.0–6.5.9 as affected and 6.5.10 as the public fix. The version resolved in the Boot 3.5.13 example therefore falls in that range. To determine applicability to a service, also check the authentication conditions in the advisory and the modules in the deployed JAR or image. The example verifies dependency resolution. [CVE-2026-22746 advisory](https://spring.io/security/cve-2026-22746/)

The same advisory lists 6.4.16 as an Enterprise-only fix. The April announcement says open-source support ended for 5.7.x, 5.8.x, 6.3.x, and 6.4.x, so check your contract and repository access for those lines. If you can only use the public channel, plan a move to a currently supported line. April's 7.1.0-RC1 was a release candidate, with 7.1.0 generally available in the June 9 announcement. For a production update, consult the current support table and the fixed versions in the latest applicable advisories. [June release announcement](https://spring.io/blog/2026/06/09/spring-security-releases-2026-06/) · [Spring Security support table](https://spring.io/projects/spring-security#support)
