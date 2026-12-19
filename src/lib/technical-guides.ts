import type { Entry, Language } from './content';
import {nativeLanguages,translationLanguages} from './locales.ts';
import {guideLocales,hasLocalizedGuide,localizedGuidesUpdatedAt} from './guide-locales.ts';
import {toolGuideLocales,toolGuidesUpdatedAt} from './tool-guide-locales.ts';
import {remainingGuideLocales,remainingGuideLocalesUpdatedAt} from './remaining-guide-locales.ts';
import type { CategoryGuide } from './category-guide';
import { algorithmGuide } from './algorithm-guide.ts';
import { springGuide } from './spring-guide.ts';

export const guideTerms = ['coding-test', 'jdk', 'springboot', 'postgresql', 'linux', 'util', 'automation', 'jenkins', 'jekyll', 'security', 'tips'] as const;
const updatedAt = new Date('2026-10-30T10:10:46.396668+00:00');
const pathUpdatedAt: Record<string,number> = {jdk:Date.parse('2026-12-15T05:42:00Z'),util:Date.parse('2026-11-03T05:43:22.606306+00:00'),postgresql:Date.parse('2026-12-01T03:03:00Z')};
const postgresQueueKeys = ['2026-11-26-postgres-skip-locked-queue','2026-11-27-postgres-queue-partial-index'] as const;
const nativeGuideIndexCopy = {
  hi: { label:'मार्गदर्शिकाएँ',title:'तकनीकी मार्गदर्शिकाएँ',description:'व्यावहारिक उदाहरणों के साथ विकास और रखरखाव से जुड़े लेख पढ़ें।',intro:'जिस समस्या को हल करना चाहते हैं, उससे जुड़ी मार्गदर्शिका चुनें। उदाहरण आज़माने से पहले लेख में दिया गया परिवेश और जाँच की सीमा देखें।',home:'मुखपृष्ठ',open:'मार्गदर्शिका पढ़ें' },
  en: { label: 'Guides', title: 'Technical Learning Guides',
    description: 'Choose a reading path through Java exercises, Spring Boot, PostgreSQL, shell automation, JDK features, development tools, reviewed publishing, Jenkins recovery, legacy Ruby diagnostics and runtime security, with code and scoped checks.',
    intro: 'Choose the problem you want to solve. Each path connects available articles with code and recorded checks. Read each article’s environment and limits before reusing an example.',
    home: 'Home', open: 'Explore the guide' },
  ko: { label: '학습 안내', title: '기술 학습 안내',
    description: 'Java 문제 풀이·Spring Boot·PostgreSQL·셸 자동화·JDK·개발 도구·검토 후 게시·Jenkins 복구·과거 Ruby 환경 진단·런타임 보안을 읽는 순서로 연결합니다. 코드와 검증 범위를 확인하며 학습하세요.',
    intro: '해결하려는 문제에서 시작하세요. 각 안내는 코드와 확인 범위가 있는 실제 글을 연결합니다. 예제를 적용하기 전에 해당 글의 실행 환경과 한계를 확인하세요.',
    home: '홈', open: '안내 읽기' },
};
export const guideIndexCopy = {...nativeGuideIndexCopy,...Object.fromEntries(Object.entries(guideLocales).map(([lang,copy])=>[lang,copy.index]))} as Record<Language,typeof nativeGuideIndexCopy.en>;
const common = {
  hi: { extra:'अन्य लेख',home:'मुखपृष्ठ',categories:'श्रेणियाँ' },
  en: { extra: 'More articles', home: 'Home', categories: 'Categories' },
  ko: { extra: '다른 글', home: '홈', categories: '카테고리' },
};
export const crossCategoryKeys: Partial<Record<string, readonly string[]>> = {
  postgresql: [...postgresQueueKeys,'2026-11-29-spring-postgres-rollback'],
  jekyll: ['2026-04-07-ruby-rbenv-jekyll-build-troubleshooting'],
  jdk: ['2026-11-03-jdk-gc-evolution','2026-11-01-webflux-coroutines-mvc-virtual-threads','2026-10-31-failure-fallback','2026-11-02-grafana-lgtm-log-trace'],
  util: ['2026-11-02-grafana-lgtm-log-trace'],
  security: ['2026-12-15-context-mode-build-logs'],
};
const paths = {
  postgresql: {
    en: {label:'PostgreSQL guides',title:'PostgreSQL Practice: Job Queues and Partial Indexes',eyebrow:'PostgreSQL',
      description:'Claim two jobs from separate sessions, then compare the reads with and without a partial index.',
      intro:'Start with two rows and two sessions to see what happens to each claim after commit or rollback. Then use PGlite to check when a partial index removes the sort from a pending-job query.',
      extra:'Spring Boot deployment practice',
      groups:[
        {id:'claim',title:'Start with two workers',description:'Follow the locks and status changes for two jobs.',keys:[postgresQueueKeys[0]]},
        {id:'plan',title:'Compare query plans',description:'Check the scan and sort when the query reads the oldest pending rows.',keys:[postgresQueueKeys[1]]},
      ]},
    ko: {label:'PostgreSQL 학습 안내',title:'PostgreSQL 실습: 작업 큐와 부분 인덱스',eyebrow:'PostgreSQL',
      description:'두 세션에서 작업을 선점한 뒤 부분 인덱스 생성 전후의 조회 계획을 비교합니다.',
      intro:'두 행과 두 세션으로 시작해 커밋과 롤백 뒤의 작업 상태를 확인합니다. 이어서 PGlite에서 부분 인덱스를 만들고 대기 작업 조회에서 정렬 단계가 사라지는 조건을 살펴봅니다.',
      extra:'Spring Boot 배포 실습',
      groups:[
        {id:'claim',title:'두 워커로 시작하기',description:'작업 두 건의 행 잠금과 상태 변화를 따라갑니다.',keys:[postgresQueueKeys[0]]},
        {id:'plan',title:'조회 계획 비교하기',description:'오래된 대기 행을 읽을 때의 스캔과 정렬을 확인합니다.',keys:[postgresQueueKeys[1]]},
      ]},
  },
  security: {
    en: {label:'Security guides',title:'Security Guides: Runtime Patches, JVM Trust and AI Agent Permissions',eyebrow:'Runtime and agent security',
      description:'Check runtime upgrade evidence and JVM certificate trust, then constrain AI agent permissions and publication approvals.',
      intro:'Follow product advisories and the runtime actually serving the workload, then define the authority of automated agents. Local examples collect runtime evidence or exercise authorization decisions; they do not certify patch status or implement a production security boundary.',
      groups:[
        {id:'php',title:'PHP engine and web workers',description:'Separate the PHP engine fixes, vendor backports, session follow-up and Windows package rebuild.',keys:['2026-10-30-php2shell-runtime-patching']},
        {id:'node',title:'Brotli paths and Node.js rollout',description:'Trace untrusted decompression and connect runtime fix evidence to every worker and replica.',keys:['2026-10-30-node2shell-brotli-runtime-patching']},
        {id:'gitlab',title:'GitLab server upgrade',description:'Compare the RCE release threshold and follow upgrade stops before verifying adoption.',keys:['2026-10-30-gitlab2shell-cve-2026-110264']},
        {id:'kernel',title:'Running host kernel',description:'Separate local privilege escalation from web entry and collect kernel/package evidence without declaring patch completion.',keys:['2026-10-31-fragnesia-cve-2026-46300']},
        {id:'trust',title:'JVM certificate trust',description:'Distinguish supplier distrust guidance from the CA inventory of a newly started JVM.',keys:['2026-10-30-jdk-emudhra-truststore']},
        {id:'agent',title:'AI agent permissions',description:'Test approval scope, expiration and replay rejection, then use bounded excerpts to investigate a build failure.',keys:['2026-11-01-ai-agent-permission-boundaries','2026-12-15-context-mode-build-logs']},
        {id:'attack-defense',title:'AI-assisted attack defense',description:'Connect phishing, vulnerability and agent defenses with synthetic log correlation and incident response.',keys:['2026-11-02-ai-assisted-attack-defense']},
      ]},
    ko: {label:'보안 학습 안내',title:'보안 학습 안내: 런타임 패치·JVM 신뢰·AI 에이전트 권한',eyebrow:'런타임·에이전트 보안',
      description:'런타임 업그레이드 증거와 JVM 인증서 신뢰를 확인하고 AI 에이전트의 권한·게시 승인 범위를 제한합니다.',
      intro:'제품별 공지와 실제 작업을 처리하는 런타임을 확인한 뒤 자동화 에이전트의 권한 경계를 살펴봅니다. 로컬 예제는 런타임 증거를 수집하거나 권한 판정을 실행하며, 패치 상태를 인증하거나 운영 보안 경계를 구현하지 않습니다.',
      groups:[
        {id:'php',title:'PHP 엔진과 웹 워커',description:'PHP 엔진 수정·공급자 백포트·세션 후속 공지·Windows 패키지 재빌드를 구분합니다.',keys:['2026-10-30-php2shell-runtime-patching']},
        {id:'node',title:'Brotli 경로와 Node.js 반영',description:'신뢰할 수 없는 압축 해제 경로를 추적하고 모든 워커·복제본을 수정 런타임 증거와 연결합니다.',keys:['2026-10-30-node2shell-brotli-runtime-patching']},
        {id:'gitlab',title:'GitLab 서버 업그레이드',description:'RCE 수정 기준을 비교하고 필수 경유 지점을 거쳐 실행 반영을 확인합니다.',keys:['2026-10-30-gitlab2shell-cve-2026-110264']},
        {id:'kernel',title:'실행 중인 호스트 커널',description:'웹 침입과 로컬 권한 상승을 구분하고 패치 완료 판정 없이 커널·패키지 증거를 수집합니다.',keys:['2026-10-31-fragnesia-cve-2026-46300']},
        {id:'trust',title:'JVM 인증서 신뢰',description:'공급자 신뢰 해제 안내와 새 JVM에서 수집한 CA 목록을 구분합니다.',keys:['2026-10-30-jdk-emudhra-truststore']},
        {id:'agent',title:'AI 에이전트 권한',description:'승인 범위·만료·재사용 차단을 검사한 뒤 필요한 로그만 읽어 빌드 실패를 조사합니다.',keys:['2026-11-01-ai-agent-permission-boundaries','2026-12-15-context-mode-build-logs']},
        {id:'attack-defense',title:'AI를 활용한 공격에 대비',description:'피싱·취약점·에이전트 방어를 합성 로그 연결과 사고 대응으로 이어갑니다.',keys:['2026-11-02-ai-assisted-attack-defense']},
      ]},
  },
  jekyll: {
    en: {label:'Ruby and Jekyll environment guides',title:'Ruby and Jekyll Guides: Bundle Context and Native Compiler Checks',eyebrow:'Legacy Ruby diagnostics',
      description:'Identify the selected Ruby and Bundler context, render an isolated legacy Jekyll fixture and separate native compiler checks from gem installation.',
      intro:'Start with the Ruby executable and declared bundle, then isolate compiler failures. These examples reproduce an unsupported Ruby 3.2.2 environment. A two-page render or standalone C++ probe does not verify a full site or a native gem rebuild.',
      groups:[
        {id:'bundle',title:'Check the runtime and bundle',description:'Identify the selected executable and render two pages with the declared legacy bundle.',keys:['2023-09-04-jekyll-install']},
        {id:'compiler',title:'Isolate compiler failures',description:'Separate Ruby build configuration from the compiler and SDK inputs used by a temporary C++ program.',keys:['2026-04-07-ruby-rbenv-jekyll-build-troubleshooting']},
      ]},
    ko: {label:'Ruby·Jekyll 환경 학습 안내',title:'Ruby·Jekyll 학습 안내: 번들 환경과 네이티브 컴파일러 확인',eyebrow:'과거 Ruby 환경 진단',
      description:'선택된 Ruby와 Bundler 환경을 확인하고 격리된 과거 Jekyll 예제를 렌더링합니다. 네이티브 컴파일러 검사와 gem 설치를 구분합니다.',
      intro:'Ruby 실행기와 선언한 번들부터 확인한 뒤 컴파일러 실패를 분리합니다. 지원이 종료된 Ruby 3.2.2 환경을 재현하는 예제입니다. 두 페이지 렌더링이나 독립 C++ 검사만으로 전체 사이트 빌드나 네이티브 gem 재빌드를 검증할 수는 없습니다.',
      groups:[
        {id:'bundle',title:'실행기와 번들 확인',description:'선택된 실행기를 확인하고 선언한 과거 번들로 두 페이지를 렌더링합니다.',keys:['2023-09-04-jekyll-install']},
        {id:'compiler',title:'컴파일러 실패 분리',description:'Ruby 빌드 설정과 임시 C++ 프로그램에 사용하는 컴파일러·SDK 입력을 구분합니다.',keys:['2026-04-07-ruby-rbenv-jekyll-build-troubleshooting']},
      ]},
  },
  automation: {
    en: {label:'Publishing workflow guides',title:'Publishing Workflow Guides: Draft Review, CI and Deployment',eyebrow:'Reviewed publishing',
      description:'Follow the move from automatic publication to draft PR review, then distinguish passing checks from an authorized production deployment.',
      intro:'Prepare a candidate as a draft, inspect the changes, and publish after approval. These articles trace this repository’s workflow and executable fixtures; a passing PR check alone does not prove a production deployment or content accuracy.',
      groups:[
        {id:'drafts',title:'Prepare a reviewable draft',description:'Follow candidate preparation and the review boundary before publication.',keys:['2026-04-07-jekyll-github-actions-content-pipeline']},
        {id:'deployment',title:'Separate checks from deployment',description:'Trace reusable checks, event conditions and production deployment evidence.',keys:['2026-04-07-jekyll-quality-gates-proof-html-bundler-audit']},
      ]},
    ko: {label:'게시 절차 학습 안내',title:'게시 절차 학습 안내: 초안 검토·CI·배포',eyebrow:'검토 후 게시',
      description:'자동 게시에서 Draft PR 검토로 전환한 흐름을 확인하고, 검사 통과와 승인된 운영 배포를 구분합니다.',
      intro:'후보를 초안으로 준비하고 변경 내용을 검토한 뒤 승인 후 게시합니다. 이 저장소의 워크플로와 실행 가능한 모의 예제를 따라갑니다. PR 검사 통과만으로 운영 배포나 본문 정확성이 입증되지는 않습니다.',
      groups:[
        {id:'drafts',title:'검토할 초안 준비',description:'후보 준비부터 게시 전 검토 경계까지 확인합니다.',keys:['2026-04-07-jekyll-github-actions-content-pipeline']},
        {id:'deployment',title:'검사와 배포 구분',description:'재사용 검사·이벤트 조건·운영 배포 근거를 이어 확인합니다.',keys:['2026-04-07-jekyll-quality-gates-proof-html-bundler-audit']},
      ]},
  },
  jenkins: {
    en: {label:'Jenkins recovery guides',title:'Jenkins Docker Guides: Startup, Persistence and Backup Restore',eyebrow:'Jenkins in Docker',
      description:'Start a disposable Jenkins controller, verify container recreation, then restore a stopped controller’s home into a new Docker volume.',
      intro:'Begin with startup and persistent storage before attempting a backup restore. The examples use disposable controllers and compare HTTP readiness, a marker and the initial password. They do not prove production workload recovery or credential decryption.',
      groups:[
        {id:'persistence',title:'Verify startup and persistence',description:'Check readiness and preserved state after recreating a container.',keys:['2023-09-28-jenkins-docker-install']},
        {id:'restore',title:'Restore into a new volume',description:'Stop the source controller, separate master.key from the archive and verify restored state.',keys:['2026-10-27-jenkins-home-backup-restore']},
      ]},
    ko: {label:'Jenkins 복구 학습 안내',title:'Jenkins Docker 학습 안내: 시작·영속성·백업 복구',eyebrow:'Docker의 Jenkins',
      description:'일회용 Jenkins 컨트롤러를 시작하고 컨테이너 재생성 후 상태를 확인합니다. 정지한 컨트롤러의 홈을 새 Docker 볼륨에 복구합니다.',
      intro:'시작과 영속 저장소부터 확인한 뒤 백업 복구로 넘어갑니다. 일회용 컨트롤러에서 HTTP 준비 상태·표식·초기 암호를 비교합니다. 운영 작업 복구나 자격 증명 복호화를 입증하는 예제는 아닙니다.',
      groups:[
        {id:'persistence',title:'시작과 영속성 확인',description:'준비 상태와 컨테이너 재생성 후 보존된 상태를 확인합니다.',keys:['2023-09-28-jenkins-docker-install']},
        {id:'restore',title:'새 볼륨에 복구',description:'원본 컨트롤러를 정지하고 master.key를 아카이브와 분리한 뒤 복구 상태를 확인합니다.',keys:['2026-10-27-jenkins-home-backup-restore']},
      ]},
  },
  linux: {
    en: {label:'Shell automation guides', title:'Shell Automation Guides: Interpreters, YAML and Release Assets', eyebrow:'Shell automation',
      description:'Choose sh or Bash, validate YAML and numeric versions, then select GitHub release assets with explicit input contracts and local tests.',
      intro:'Check the interpreter first, then validate inputs before selecting or executing a command. The numeric-version example does not implement all SemVer rules, and release metadata does not verify downloaded bytes.',
      groups:[
        {id:'interpreter',title:'Choose an interpreter',description:'Keep POSIX syntax and Bash invocation consistent.',keys:['2023-09-20-linux-shellscript-function-error']},
        {id:'inputs',title:'Validate structured input',description:'Parse YAML without eval and compare dotted numeric versions under explicit bounds.',keys:['2021-07-27-parse-yaml','2023-11-17-linux-shellscript-version-compare']},
        {id:'releases',title:'Select release assets',description:'Select the intended release asset, then compare the downloaded bytes with a trusted checksum.',keys:['2023-09-23-linux-shellscript-github-latest','2026-10-30-verify-sha256-download']},
      ]},
    ko: {label:'셸 자동화 학습 안내',title:'셸 자동화 학습 안내: 실행기·YAML·릴리스 자산',eyebrow:'셸 자동화',
      description:'sh·Bash 선택부터 YAML·숫자 버전 검증과 GitHub 릴리스 자산 선택까지 입력 조건과 로컬 예제로 이어 확인합니다.',
      intro:'실행기를 먼저 확인하고 명령을 선택하거나 실행하기 전에 입력을 검증합니다. 숫자 버전 예제는 전체 SemVer 규칙을 구현하지 않으며, 릴리스 메타데이터만으로 다운로드한 바이트를 검증할 수는 없습니다.',
      groups:[
        {id:'interpreter',title:'실행기 선택',description:'POSIX 문법과 Bash 실행 방식을 일치시킵니다.',keys:['2023-09-20-linux-shellscript-function-error']},
        {id:'inputs',title:'구조화된 입력 검증',description:'eval 없이 YAML을 읽고 명시한 범위에서 점으로 나눈 숫자 버전을 비교합니다.',keys:['2021-07-27-parse-yaml','2023-11-17-linux-shellscript-version-compare']},
        {id:'releases',title:'릴리스 자산 선택',description:'의도한 릴리스 자산을 고른 뒤 다운로드한 바이트를 신뢰하는 체크섬과 비교합니다.',keys:['2023-09-23-linux-shellscript-github-latest','2026-10-30-verify-sha256-download']},
      ]},
  },
  jdk: {
    hi: {label:'Java रनटाइम',title:'Java रनटाइम की मार्गदर्शिका',eyebrow:'JDK',
      description:'वर्चुअल थ्रेड के साथ अनुरोधों की प्रतीक्षा और डेटाबेस की सीमा समझें। JDK संस्करणों में उपलब्ध गार्बेज कलेक्टरों की तुलना करें।',
      intro:'पहले अनुरोध का निष्पादन पथ देखें, फिर GC लॉग पढ़ें। तुलना करते समय हर उदाहरण में दर्ज JDK संस्करण और लोड की शर्तें ध्यान में रखें।',
      groups:[
        {id:'virtual',title:'अनुरोध और डेटाबेस की प्रतीक्षा',description:'MVC में वर्चुअल थ्रेड का निष्पादन जाँचें और डेटाबेस तक पहुँचने वाले अनुरोधों की संख्या सीमित करें।',keys:['2026-10-31-virtual-threads-jdk21-jdk25','2026-11-01-webflux-coroutines-mvc-virtual-threads','2026-11-03-virtual-threads-db-semaphore','2026-10-31-failure-fallback']},
        {id:'capacity',title:'API की क्षमता का हिसाब',description:'10k RPS का लक्ष्य तय करें और प्रवेश नियंत्रण की जाँच को लोड टेस्ट से अलग रखें।',keys:['2026-10-31-jdk-10k-rps-architecture']},
        {id:'trust',title:'JVM में प्रमाणपत्रों की जाँच',description:'ट्रस्ट स्टोर की सूची पढ़ें और अपने JDK वितरक की सलाह से मिलान करें।',keys:['2026-10-30-jdk-emudhra-truststore']},
        {id:'scoped',title:'अनुरोध के संदर्भ का दायरा',description:'JDK 25 में ScopedValue की बाइंडिंग जाँचें और देखें कि अलग थ्रेड में संदर्भ कब पहुँचता है।',keys:['2026-10-31-jdk25-scopedvalue']},
        {id:'valhalla',title:'वैल्यू ऑब्जेक्ट की पहचान और समानता',description:'JDK 28 EA पर साधारण रिकॉर्ड और वैल्यू रिकॉर्ड की तुलना करें।',keys:['2026-10-31-project-valhalla-value-objects']},
        {id:'gc',title:'गार्बेज कलेक्टर की तुलना',description:'JDK के अनुसार कलेक्टर चुनें और एक ही आवंटन प्रोग्राम से बने GC लॉग पढ़ें।',keys:['2026-11-03-jdk-gc-evolution']},
      ]},
    en: {label:'JDK feature guides',title:'Java Runtime Guides: Virtual Threads, MVC, Database Limits and Recovery',eyebrow:'JDK',
      description:'Follow virtual threads, MVC migration, DB admission, fallback and LGTM tracing, then inspect request context, GC and runtime compatibility.',
      intro:'Separate language/API status from the runtime you actually install. These articles include historical release events and preview material; use each recorded version and do not infer current support from an old release note.',
      groups:[
        {id:'features',title:'Distinguish feature status',description:'Start with final APIs and the boundaries of preview features.',keys:['2023-09-20-jdk-21-release']},
        {id:'binaries',title:'Inspect runtime binaries',description:'Keep the historical Temurin delay separate from platform and binary-metadata checks.',keys:['2023-10-10-temurin-jdk21-delay']},
        {id:'virtual',title:'From virtual threads to operating an MVC service',description:'Compare JDK 21–25 behavior, evaluate the Kotlin/WebFlux to Java/MVC transition, bound DB admission, then connect failure policy with LGTM diagnosis.',keys:['2026-10-31-virtual-threads-jdk21-jdk25','2026-11-01-webflux-coroutines-mvc-virtual-threads','2026-11-03-virtual-threads-db-semaphore','2026-10-31-failure-fallback','2026-11-02-grafana-lgtm-log-trace']},
        {id:'scoped',title:'Bound request context',description:'Use finalized JDK 25 ScopedValue and distinguish binding restoration from asynchronous inheritance.',keys:['2026-10-31-jdk25-scopedvalue']},
        {id:'gc',title:'Compare garbage collectors',description:'Compare collector availability across JDK versions and inspect allocation and GC logging examples.',keys:['2026-11-03-jdk-gc-evolution']},
        {id:'capacity',title:'Plan API capacity',description:'Define a 10k RPS boundary, calculate illustrative budgets and separate admission checks from load-test evidence.',keys:['2026-10-31-jdk-10k-rps-architecture']},
        {id:'preview',title:'Read preview history',description:'Understand String Templates and the standard formatting alternative shown in the article.',keys:['2023-09-23-jdk-21-string-templates']},
        {id:'trust',title:'Check certificate trust',description:'Identify the JVM and supplier guidance before interpreting trust-store inventory.',keys:['2026-10-30-jdk-emudhra-truststore']},
        {id:'valhalla',title:'Try value-object semantics',description:'Compare records and value objects on JDK 28 EA without inferring a guaranteed memory layout.',keys:['2026-10-31-project-valhalla-value-objects']},
      ]},
    ko: {label:'JDK 기능 학습 안내',title:'Java 실행 환경 학습 안내: 가상 스레드·MVC·DB 제어·장애 대응',eyebrow:'JDK',
      description:'가상 스레드에서 MVC 전환·DB 입장 제어·fallback·LGTM 추적까지 연결하고 요청 컨텍스트·GC·실행기 호환성을 확인합니다.',
      intro:'언어·API의 상태와 실제 설치할 실행기를 구분합니다. 과거 릴리스와 Preview 자료를 포함하므로 기록한 버전을 따르고 오래된 릴리스 글만으로 현재 지원 상태를 판단하지 않습니다.',
      groups:[
        {id:'features',title:'기능의 상태 구분',description:'정식 API와 Preview 기능의 적용 범위부터 확인합니다.',keys:['2023-09-20-jdk-21-release']},
        {id:'binaries',title:'실행기 바이너리 확인',description:'과거 Temurin 출시 지연과 플랫폼·바이너리 메타데이터 검사를 구분합니다.',keys:['2023-10-10-temurin-jdk21-delay']},
        {id:'virtual',title:'가상 스레드에서 MVC 서비스 운영까지',description:'JDK 21·25 동작과 Kotlin·WebFlux에서 Java·MVC로의 전환을 살펴보고, DB 입장 제어·장애 정책·LGTM 진단으로 이어갑니다.',keys:['2026-10-31-virtual-threads-jdk21-jdk25','2026-11-01-webflux-coroutines-mvc-virtual-threads','2026-11-03-virtual-threads-db-semaphore','2026-10-31-failure-fallback','2026-11-02-grafana-lgtm-log-trace']},
        {id:'scoped',title:'요청 컨텍스트의 범위',description:'JDK 25 정식 ScopedValue를 실행하고 바인딩 복원과 비동기 상속의 경계를 구분합니다.',keys:['2026-10-31-jdk25-scopedvalue']},
        {id:'gc',title:'가비지 컬렉터 비교',description:'JDK 버전별 컬렉터 지원을 비교하고 할당·GC 로그 예제를 확인합니다.',keys:['2026-11-03-jdk-gc-evolution']},
        {id:'capacity',title:'API 용량 계획',description:'10k RPS의 경계를 정하고 예시 예산을 계산하며 입장 제어 검사와 부하 검증을 구분합니다.',keys:['2026-10-31-jdk-10k-rps-architecture']},
        {id:'preview',title:'Preview 이력 확인',description:'String Templates 이력과 본문이 제공하는 표준 포맷팅 대안을 살펴봅니다.',keys:['2023-09-23-jdk-21-string-templates']},
        {id:'trust',title:'인증서 신뢰 확인',description:'JVM과 공급자 공지를 식별한 뒤 신뢰 저장소 목록을 해석합니다.',keys:['2026-10-30-jdk-emudhra-truststore']},
        {id:'valhalla',title:'값 객체의 의미 실험',description:'JDK 28 EA에서 일반·값 레코드를 비교하고 특정 메모리 배치를 보장으로 해석하지 않습니다.',keys:['2026-10-31-project-valhalla-value-objects']},
      ]},
  },
  util: {
    hi: {label:'डेवलपमेंट टूल',title:'डेवलपमेंट टूल की मार्गदर्शिका',eyebrow:'डेवलपमेंट टूल',
      description:'Grafana में लॉग और ट्रेस के बीच जाएँ और संबंधित अनुरोध का पता लगाएँ।',
      intro:'स्थानीय उदाहरण से जाँचें कि किसी लॉग से सही ट्रेस कैसे खोलें और स्पैन से उसी अनुरोध के लॉग पर कैसे लौटें।',
      groups:[
        {id:'observability',title:'लॉग और ट्रेस जोड़ें',description:'Loki और Tempo में एक ही trace_id खोजें और जाँचें कि दोनों स्टोर को डेटा मिला है।',keys:crossCategoryKeys.util!},
      ]},
    en: {label:'Development tool guides',title:'Development Tool Guides: HTTP Checks, Code Search and Diagrams',eyebrow:'Development tools',
      description:'Probe local HTTP responses, narrow a code search and keep editable draw.io sources with shared diagrams through small practical examples.',
      intro:'Use a small example to check a response, locate an implementation or preserve an editable diagram. Local fixtures and file-structure checks have narrower scope than a live service or a full editor round trip.',
      groups:[
        {id:'responses',title:'Check a response',description:'Use a local Python server to distinguish HTTP response cases.',keys:['2021-07-20-http-status-test']},
        {id:'search',title:'Find the implementation',description:'Narrow repository/path searches and verify a known checkout with Git.',keys:['2021-08-06-search-github']},
        {id:'observability',title:'Connect logs and traces',description:'Follow trace_id from Loki to Tempo and distinguish configuration checks from live ingestion.',keys:['2026-11-02-grafana-lgtm-log-trace']},
        {id:'diagrams',title:'Keep diagrams editable',description:'Store draw.io source and inspect the XML relationships separately from a shared image.',keys:['2021-07-23-app-diagrams.net']},
      ]},
    ko: {label:'개발 도구 학습 안내',title:'개발 도구 학습 안내: HTTP·코드 검색·로컬 LLM·다이어그램',eyebrow:'개발 도구',
      description:'작은 예제로 HTTP 응답·코드 검색·로컬 LLM 메모 요약을 확인하고, 공유 이미지와 함께 편집 가능한 draw.io 원본을 관리합니다.',
      intro:'응답을 확인하고 구현을 찾거나 편집 가능한 다이어그램을 남기는 작은 예제에서 시작합니다. 로컬 모의 응답과 파일 구조 검사는 실제 서비스나 편집기 왕복 검사보다 범위가 좁습니다.',
      groups:[
        {id:'responses',title:'응답 확인',description:'로컬 Python 서버에서 HTTP 응답 사례를 구분합니다.',keys:['2021-07-20-http-status-test']},
        {id:'search',title:'구현 찾기',description:'저장소·경로로 검색을 좁히고 알고 있는 체크아웃을 Git으로 확인합니다.',keys:['2021-08-06-search-github']},
        {id:'observability',title:'로그와 트레이스 연결',description:'Loki에서 Tempo로 trace_id를 따라가며 설정 검사와 실제 수집을 구분합니다.',keys:['2026-11-02-grafana-lgtm-log-trace']},
        {id:'local-ai',title:'집에서 로컬 LLM 활용',description:'Ollama 설치와 로컬 전용 설정을 확인하고 Python으로 개인 메모를 요약합니다. 모의 HTTP 검사와 실제 모델 추론을 구분합니다.',keys:['2026-11-05-local-llm-at-home']},
        {id:'diagrams',title:'편집 가능한 그림 보관',description:'draw.io 원본을 보관하고 공유 이미지와 별도로 XML 관계를 확인합니다.',keys:['2021-07-23-app-diagrams.net']},
      ]},
  },
};
const tipsCopy: Record<Language, {label:string; description:string}> = {
  ko:{label:'팁',description:'개발과 일상 작업에 활용할 수 있는 실용적인 방법을 살펴봅니다.'},
  en:{label:'Tips',description:'Practical techniques for development and everyday work.'},
  'zh-CN':{label:'技巧',description:'探索开发和日常工作中的实用方法。'},
  ja:{label:'ヒント',description:'開発や日常の作業に役立つ実践的な方法を紹介します。'},
  de:{label:'Tipps',description:'Praktische Methoden für Entwicklung und alltägliche Arbeit.'},
  fr:{label:'Astuces',description:'Des méthodes pratiques pour le développement et le travail quotidien.'},
  ru:{label:'Советы',description:'Практические приёмы для разработки и повседневной работы.'},
  hi:{label:'सुझाव',description:'विकास और रोज़मर्रा के काम के लिए व्यावहारिक तरीके।'},
  es:{label:'Consejos',description:'Técnicas prácticas para el desarrollo y el trabajo cotidiano.'},
};
export function categoryGuide(term:string,lang:Language,all:Entry[]):CategoryGuide|undefined {
  if(term==='tips') {
    const ordered=all.filter(e=>e.language===lang&&e.kind==='post'&&e.categories.includes(term)&&e.reviewStatus!=='example'&&e.publishedAt.getTime()<=Date.now());
    if(!ordered.length)return undefined;
    const copy=tipsCopy[lang], localized=hasLocalizedGuide(lang)?guideLocales[lang].common:common[lang as keyof typeof common];
    return {...copy,...localized,title:copy.label,eyebrow:copy.label,intro:copy.description,lang,url:`/${lang}/categories/tips/`,listAnchor:'articles',sections:[],extras:ordered,ordered,updatedAt:new Date(Math.max(...ordered.map(e=>(e.updatedAt||e.publishedAt).getTime())))};
  }

  if(term==='springboot')return springGuide(lang,all);
  if(term==='postgresql'&&lang!=='en'&&lang!=='ko')return undefined;
  if(lang==='hi'&&term!=='util'&&term!=='jdk')return undefined;
  if(term==='security'&&lang!=='en'&&lang!=='ko')return undefined;
  if(term==='coding-test')return algorithmGuide(lang,all);
  if(!Object.hasOwn(paths,term))return undefined;
  const native=paths[term as keyof typeof paths];
  const localized=hasLocalizedGuide(lang)?guideLocales[lang]:undefined;
  const translated=hasLocalizedGuide(lang)?(term==='linux'?guideLocales[lang].linux:term==='util'?toolGuideLocales[lang]:remainingGuideLocales[lang][term as keyof typeof remainingGuideLocales[typeof lang]]):undefined;
  const groupCopy=translated?.groups as Record<string,{title:string;description:string}>|undefined;
  const definition=translated?{...translated,groups:native.en.groups.map(group=>({...group,...groupCopy![group.id]}))}:lang==='hi'&&'hi' in native?native.hi:native[lang as 'en'|'ko'];
  const copyUpdatedAt=term==='util'?toolGuidesUpdatedAt:term==='linux'?localizedGuidesUpdatedAt:remainingGuideLocalesUpdatedAt;
  const items=all.filter(e=>e.language===lang&&e.kind==='post'&&(e.categories.includes(term)||crossCategoryKeys[term]?.includes(e.translationKey))&&e.reviewStatus!=='example'&&e.publishedAt.getTime()<=Date.now());
  if(!items.length)return undefined;
  const byKey=new Map(items.map(e=>[e.translationKey,e]));let position=1;
  if(term==='postgresql'&&!byKey.has(postgresQueueKeys[0]))return undefined;
  const sections=definition.groups.map(group=>{
    const entries=group.keys.flatMap(key=>byKey.has(key)?[byKey.get(key)!]:[]);const start=position;position+=entries.length;
    return {id:group.id,title:group.title,description:group.description,entries,start};
  }).filter(group=>group.entries.length>0);
  const selected=new Set(sections.flatMap(s=>s.entries.map(e=>e.translationKey)));
  const extras=items.filter(e=>!selected.has(e.translationKey));const ordered=[...sections.flatMap(s=>s.entries),...extras];
  const commonCopy=localized?.common||common[lang as 'en'|'ko'];
  const extra='extra' in definition&&typeof definition.extra==='string'?definition.extra:commonCopy.extra;
  return {...definition,...commonCopy,extra,lang,url:`/${lang}/categories/${term}/`,listAnchor:'articles',sections,extras,ordered,
    updatedAt:new Date(Math.max(pathUpdatedAt[term]||0,localized?copyUpdatedAt.getTime():updatedAt.getTime(),...ordered.map(e=>(e.updatedAt||e.publishedAt).getTime())))};
}
export function categoryGuideAlternates(term:string,all:Entry[]) {
  return ([...nativeLanguages,...translationLanguages]).flatMap(language=>{const guide=categoryGuide(term,language,all);return guide?[{language,url:guide.url}]:[];});
}
export function technicalGuides(lang:Language,all:Entry[]) {
  return guideTerms.flatMap(term=>{const guide=categoryGuide(term,lang,all);return guide?[guide]:[];});
}
export function guideIndexAlternates(all:Entry[]) {
  return ([...nativeLanguages,...translationLanguages]).filter(language=>technicalGuides(language,all).length>0).map(language=>({language,url:`/${language}/guides/`}));
}
export function guideIndexStructuredData(lang:Language,guides:CategoryGuide[],site:URL) {
  const copy=guideIndexCopy[lang];const url=new URL(`/${lang}/guides/`,site).href;
  const lastmod=new Date(Math.max(hasLocalizedGuide(lang)?localizedGuidesUpdatedAt.getTime():updatedAt.getTime(),...guides.map(g=>g.updatedAt.getTime()))).toISOString();
  return [
    {'@context':'https://schema.org','@type':'CollectionPage','@id':url+'#collection',url,name:copy.title,description:copy.description,inLanguage:lang,dateModified:lastmod,mainEntity:{'@id':url+'#paths'}},
    {'@context':'https://schema.org','@type':'ItemList','@id':url+'#paths',numberOfItems:guides.length,itemListElement:guides.map((g,i)=>({'@type':'ListItem',position:i+1,name:g.title,url:new URL(g.url,site).href}))},
    {'@context':'https://schema.org','@type':'BreadcrumbList',itemListElement:[{'@type':'ListItem',position:1,name:copy.home,item:new URL(`/${lang}/`,site).href},{'@type':'ListItem',position:2,name:copy.label,item:url}]},
  ];
}

export function additionalArticleGuides(entry:Entry,all:Entry[],guides=technicalGuides(entry.language,all)) {
  return guides.filter(guide=>
    !entry.categories.some(term=>guide.url===`/${entry.language}/categories/${term}/`) &&
    guide.ordered.some(candidate=>candidate.url===entry.url));
}
