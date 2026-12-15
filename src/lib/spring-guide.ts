import type { Entry, Language } from './content';
import type { CategoryGuide } from './category-guide';
import {nativeLanguages,translationLanguages} from './locales.ts';
import {guideLocales,hasLocalizedGuide} from './guide-locales.ts';
import {springGuideLocales,springGuideLocalesUpdatedAt} from './spring-guide-locales.ts';

const groups = [
  {id:'start',keys:['2023-09-07-springboot-initializer','2023-09-13-springboot-history','2023-09-10-springboot-intellij-import','2023-09-15-springboot-intellij-lombok']},
  {id:'data',keys:['2023-09-08-springboot3-migration','2023-09-05-querydsl-no-release','2023-09-09-springboot3-querydsl']},
  {id:'deliver',keys:['2026-10-31-webclient-restclient-comparison','2026-11-09-spring-mvc-webclient-execution','2026-11-01-webflux-coroutines-mvc-virtual-threads','2023-09-19-springboot-test-webclient','2026-10-30-webclient-timeout-retry','2021-07-23-multiple-gradle-build','2026-12-14-spring-boot-graceful-shutdown']},
] as const;
const practice = {id:'practice',keys:['2026-11-28-spring-boot-request-validation','2026-11-29-spring-postgres-rollback']} as const;
const practiceCopy = {
  en:{title:'Validate requests and rehearse rollback',description:'Start with a missing JSON title at the HTTP boundary. Then check whether the previous application build can still read and write after a PostgreSQL migration.'},
  ko:{title:'요청 검증과 롤백 실습',description:'JSON 제목이 누락된 요청부터 확인합니다. 이어서 PostgreSQL 스키마를 변경한 뒤 이전 앱 빌드가 데이터를 읽고 쓸 수 있는지 검사합니다.'},
};
const copy = {
  en:{label:'Spring Boot guides',title:'Spring Boot Guides: Setup, Persistence, Testing and Packaging',
    description:'Follow working Spring Boot examples from project setup and IDE checks to Jakarta persistence, query comparisons, HTTP tests and frontend packaging.',
    intro:'Start with a reproducible project, then inspect how the build, persistence and HTTP contracts fit together. Use each article’s documented Boot, JDK and Gradle combination; these examples span different release lines.',
    extra:'More Spring Boot articles',home:'Home',categories:'Categories',
    groups:{
      start:{title:'Create and run',description:'Generate the project, distinguish component versions, then verify command-line execution and Lombok before diagnosing IDE recognition.'},
      data:{title:'Persistence and migration',description:'Review Java and Jakarta compatibility, compare representative query predicates, then generate and execute Querydsl Q types.'},
      deliver:{title:'Test and package',description:'Compare synchronous and reactive HTTP clients, evaluate an MVC and virtual-thread migration, check response, timeout and retry contracts locally, then package separate Vue outputs into an executable JAR and verify how an in-flight request behaves at shutdown.'},
    }},
  ko:{label:'Spring Boot 학습 안내',title:'Spring Boot 학습 안내: 생성·영속성·테스트·패키징',
    description:'프로젝트 생성과 IDE 확인부터 Jakarta 영속성, 쿼리 비교, HTTP 테스트, 프런트엔드 패키징까지 재현 가능한 Spring Boot 예제를 연결합니다.',
    intro:'재현 가능한 프로젝트에서 시작해 빌드·영속성·HTTP 계약을 이어 확인합니다. 예제마다 Boot·JDK·Gradle의 재현 조합을 따르세요. 서로 다른 릴리스 계열의 예제를 함께 다룹니다.',
    extra:'다른 Spring Boot 글',home:'홈',categories:'카테고리',
    groups:{
      start:{title:'프로젝트 생성과 실행',description:'프로젝트를 생성하고 구성요소의 버전을 구분합니다. 명령행 실행과 Lombok 컴파일을 확인한 뒤 IDE 인식 문제를 살펴봅니다.'},
      data:{title:'영속성과 이관',description:'Java·Jakarta 호환성을 확인하고 대표 쿼리 조건을 비교합니다. 이후 Q 타입을 생성해 실제 조회를 실행합니다.'},
      deliver:{title:'테스트와 패키징',description:'동기·반응형 HTTP 클라이언트를 비교하고 MVC·가상 스레드 전환을 살펴봅니다. 로컬 응답·타임아웃·재시도 계약을 확인한 뒤 별도 빌드한 Vue 앱을 실행 JAR에 패키징하고, 종료할 때 처리 중인 요청이 어떻게 끝나는지 확인합니다.'},
    }},
  hi:{label:'Spring Boot की मार्गदर्शिकाएँ',title:'Spring Boot की मार्गदर्शिकाएँ: सेटअप, पर्सिस्टेंस, टेस्टिंग और पैकेजिंग',
    description:'प्रोजेक्ट और IDE के सेटअप से लेकर Jakarta पर्सिस्टेंस, क्वेरी की तुलना, HTTP टेस्ट और फ़्रंटएंड पैकेजिंग तक, Spring Boot के चलने वाले उदाहरण देखें।',
    intro:'ऐसे प्रोजेक्ट से शुरू करें जिसे दोबारा बनाया और चलाया जा सके। फिर देखें कि बिल्ड, पर्सिस्टेंस और HTTP के अनुबंध एक-दूसरे से कैसे जुड़ते हैं। उदाहरण अलग-अलग रिलीज़ शृंखलाओं के हैं। हर लेख में दिए गए Boot, JDK और Gradle के संयोजन का इस्तेमाल करें।',
    extra:'Spring Boot के अन्य लेख',home:'मुखपृष्ठ',categories:'श्रेणियाँ',
    groups:{
      start:{title:'प्रोजेक्ट बनाएँ और चलाएँ',description:'प्रोजेक्ट बनाएँ और उसके घटकों के वर्शन पहचानें। IDE प्रोजेक्ट को क्यों नहीं पहचान रहा है, यह देखने से पहले कमांड लाइन से उसे चलाकर और Lombok की जाँच करके देखें।'},
      data:{title:'पर्सिस्टेंस और माइग्रेशन',description:'Java और Jakarta की संगतता जाँचें, क्वेरी की प्रमुख शर्तों की तुलना करें, फिर Querydsl के Q टाइप जनरेट करके उनसे क्वेरी चलाएँ।'},
      deliver:{title:'टेस्टिंग और पैकेजिंग',description:'सिंक्रोनस और रिएक्टिव HTTP क्लाइंट की तुलना करें और MVC व वर्चुअल थ्रेड पर जाने का आकलन करें। स्थानीय परिवेश में जवाब, टाइमआउट और दोबारा कोशिश का व्यवहार जाँचें। फिर अलग से बिल्ड किए गए Vue ऐप को एक्ज़ीक्यूटेबल JAR में पैक करें।'},
    }},
};
function eligible(lang:Language, all:Entry[]) {
  return all.filter(e=>e.language===lang && e.kind==='post' && e.categories.includes('springboot') && e.reviewStatus!=='example' && e.publishedAt.getTime()<=Date.now());
}
export function springCategoryLabel(lang:Language) {return hasLocalizedGuide(lang)?springGuideLocales[lang].label:copy[lang].label;}
export function springCategoryAlternates(all:Entry[]) {
  return ([...nativeLanguages,...translationLanguages]).filter(lang=>eligible(lang,all).length>0).map(language=>({language,url:`/${language}/categories/springboot/`}));
}
export function springGuide(lang:Language,all:Entry[]):CategoryGuide|undefined {
  const localized=hasLocalizedGuide(lang);
  const definition=localized?{...springGuideLocales[lang],...guideLocales[lang].common,extra:springGuideLocales[lang].extra}:copy[lang];
  const items=eligible(lang,all);if(!items.length)return undefined;
  const byKey=new Map(items.map(e=>[e.translationKey,e]));let position=1;
  const sections:CategoryGuide['sections']=groups.map(group=>{
    const entries=group.keys.flatMap(key=>byKey.has(key)?[byKey.get(key)!]:[]);
    const start=position;position+=entries.length;
    return {id:group.id,...definition.groups[group.id],entries,start};
  }).filter(group=>group.entries.length>0);
  let practiceUpdatedAt=0;
  if(lang==='en'||lang==='ko'){
    const practiceEntries=practice.keys.flatMap(key=>byKey.has(key)?[byKey.get(key)!]:[]);
    if(practiceEntries.length===practice.keys.length){
      sections.push({id:practice.id,...practiceCopy[lang],entries:practiceEntries,start:position});
      practiceUpdatedAt=Date.parse('2026-12-01T03:03:00Z');
    }
  }
  const selected=new Set(sections.flatMap(g=>g.entries.map(e=>e.translationKey)));
  const extras=items.filter(e=>!selected.has(e.translationKey));const ordered=[...sections.flatMap(g=>g.entries),...extras];
  return {...definition,lang,url:`/${lang}/categories/springboot/`,eyebrow:'Spring Boot',listAnchor:'articles',sections,extras,ordered,
    updatedAt:new Date(Math.max(localized?springGuideLocalesUpdatedAt.getTime():Date.parse(lang==='hi'?'2026-11-29T13:15:01Z':'2026-10-27T00:00:00Z'),practiceUpdatedAt,...ordered.map(e=>(e.updatedAt||e.publishedAt).getTime())))};
}
