import test from 'node:test';
import assert from 'node:assert/strict';
import {articleLearningPath,learningPathCopy} from '../src/lib/article-learning.ts';
const make=(key,language='en',more={})=>({translationKey:key,title:key,url:`/${language}/posts/${key}/`,language,kind:'post',categories:['linux'],tags:[],publishedAt:new Date('2020-01-01Z'),...more});
const keys=['2023-09-20-linux-shellscript-function-error','2021-07-27-parse-yaml','2023-11-17-linux-shellscript-version-compare','2023-09-23-linux-shellscript-github-latest'];

test('Spring and PostgreSQL practices use their own same-language reading neighbors',()=>{
 const keys=['2026-11-28-spring-boot-request-validation','2026-11-29-spring-postgres-rollback','2026-11-26-postgres-skip-locked-queue','2026-11-27-postgres-queue-partial-index'];
 for(const language of ['en','ko']){
  const items=keys.map((key,i)=>make(key,language,{categories:[i<2?'springboot':'architecture']}));
  const [validation,rollback,claim,index]=items.map(entry=>articleLearningPath(entry,items));
  assert.equal(validation.next.url,items[1].url);
  assert.equal(rollback.previous.url,items[0].url);
  assert.equal(rollback.guide.url,`/${language}/categories/springboot/`);
  assert.equal(claim.guide.url,`/${language}/categories/postgresql/`);
  assert.equal(claim.next.url,items[3].url);
  assert.equal(index.previous.url,items[2].url);
  assert.equal(index.next,undefined);
 }
});

test('runtime reading sequence stays continuous across Spring, JDK and operations in every language',()=>{
 const runtime=[['2026-10-31-virtual-threads-jdk21-jdk25','jdk'],['2026-11-01-webflux-coroutines-mvc-virtual-threads','springboot'],['2026-11-03-virtual-threads-db-semaphore','jdk'],['2026-10-31-failure-fallback','architecture'],['2026-11-02-grafana-lgtm-log-trace','architecture']];
 for(const lang of ['en','ko','zh-CN','ja','de','fr','ru','es']){
  const entries=runtime.map(([key,category])=>make(key,lang,{categories:[category]}));
  for(const [i,entry] of entries.entries()){
   const path=articleLearningPath(entry,entries);
   assert.equal(path.guide.url,`/${lang}/categories/jdk/`);
   assert.equal(path.position,i+1);assert.equal(path.total,5);
   assert.equal(path.previous?.url,entries[i-1]?.url);
   assert.equal(path.next?.url,entries[i+1]?.url);
  }
 }
});

test('reading neighbors follow curated sections instead of dates, input order or extras',()=>{
 const entries=[make(keys[3]),make('extra'),make(keys[1]),make(keys[0]),make(keys[2])];
 const before=structuredClone(entries);
 const path=articleLearningPath(entries[2],entries);
 assert.equal(path.position,2);assert.equal(path.total,4);
 assert.equal(path.previous.url,`/en/posts/${keys[0]}/`);assert.equal(path.next.url,`/en/posts/${keys[2]}/`);
 assert.equal(path.guide.url,'/en/categories/linux/');assert.equal(articleLearningPath(entries[1],entries),undefined);
 assert.deepEqual(entries,before);
});
test('boundaries do not wrap; unavailable editions are omitted without cross-language fallback',()=>{
 for(const language of ['en','ko']){
  const entries=[make(keys[0],language),make(keys[1],language,{reviewStatus:'example'}),make(keys[2],language,{publishedAt:new Date('2999-01-01Z')}),make(keys[3],language),make(keys[1],language==='en'?'ko':'en')];
  const first=articleLearningPath(entries[0],entries),last=articleLearningPath(entries[3],entries);
  assert.equal(first.previous,undefined);assert.equal(first.next.url,entries[3].url);assert.equal(first.total,2);
  assert.equal(last.next,undefined);assert.equal(last.previous.url,entries[0].url);
  assert.equal(articleLearningPath(entries[1],entries),undefined);assert.equal(articleLearningPath(entries[2],entries),undefined);
 }
 for(const more of [{kind:'digest'},{language:'ja'},{reviewStatus:'example'}])assert.equal(articleLearningPath(make(keys[0],'en',more),[]),undefined);
 assert.equal(articleLearningPath(make(keys[0]),[make(keys[0])]),undefined);
});
test('named cross-category steps join their guide, with matching Korean and English directions',()=>{
 const key='2026-04-07-ruby-rbenv-jekyll-build-troubleshooting';
 for(const language of ['en','ko']){
  const entries=[make('2023-09-04-jekyll-install',language,{categories:['jekyll']}),make(key,language,{categories:['blog']})];
  const path=articleLearningPath(entries[1],entries);
  assert.equal(path.guide.url,`/${language}/categories/jekyll/`);assert.equal(path.previous.url,entries[0].url);assert.equal(path.next,undefined);
  assert.ok(learningPathCopy[language].previous&&learningPathCopy[language].next);
 }
});

test('all six translated editions use curated same-language neighbors without unpublished prerequisites',()=>{
 for(const language of ['zh-CN','ja','de','fr','ru','es']){
  const entries=[make(keys[3],language),make(keys[2],language),make(keys[0],language),make(keys[1],'en'),make(keys[1],language,{publishedAt:new Date('2999-01-01Z')})];
  const middle=articleLearningPath(entries[1],entries);
  assert.equal(middle.guide.url,`/${language}/categories/linux/`);
  assert.equal(middle.position,2);assert.equal(middle.total,3);
  assert.equal(middle.previous.url,entries[2].url);assert.equal(middle.next.url,entries[0].url);
  assert.equal(articleLearningPath(entries[2],entries).previous,undefined);
  assert.equal(articleLearningPath(entries[0],entries).next,undefined);
  assert.ok(learningPathCopy[language].previous&&learningPathCopy[language].next);
  assert.equal(articleLearningPath(entries[4],entries),undefined);
 }
});

test('localized tool articles follow HTTP, code search and diagram order',()=>{
 for(const language of ['zh-CN','ja','de','fr','ru','es']){
  const entries=['2021-07-23-app-diagrams.net','2021-08-06-search-github','2021-07-20-http-status-test'].map(key=>make(key,language,{categories:['util']}));
  const path=articleLearningPath(entries[1],entries);
  assert.equal(path.position,2);assert.equal(path.total,3);
  assert.equal(path.guide.url,`/${language}/categories/util/`);
  assert.equal(path.previous.url,entries[2].url);assert.equal(path.next.url,entries[0].url);
  assert.equal(articleLearningPath(entries[2],entries).previous,undefined);
  assert.equal(articleLearningPath(entries[0],entries).next,undefined);
 }
});

test('new translated guide families provide correct boundaries and cross-category return paths',()=>{
 const paths=[
  ['springboot','2023-09-07-springboot-initializer','2023-09-19-springboot-test-webclient'],
  ['jdk','2023-09-20-jdk-21-release','2023-10-10-temurin-jdk21-delay'],
  ['automation','2026-04-07-jekyll-github-actions-content-pipeline','2026-04-07-jekyll-quality-gates-proof-html-bundler-audit'],
  ['jenkins','2023-09-28-jenkins-docker-install','2026-10-27-jenkins-home-backup-restore'],
  ['jekyll','2023-09-04-jekyll-install','2026-04-07-ruby-rbenv-jekyll-build-troubleshooting'],
 ];
 for(const language of ['zh-CN','ja','de','fr','ru','es'])for(const [term,first,last] of paths){
  const entries=[make(last,language,{categories:[term==='jekyll'?'blog':term]}),make(first,language,{categories:[term]}),make('extra',language,{categories:[term]}),make(first,'en',{categories:[term]})];
  const a=articleLearningPath(entries[1],entries),b=articleLearningPath(entries[0],entries);
  assert.equal(a.guide.url,`/${language}/categories/${term}/`);
  assert.equal(a.total,2);assert.equal(a.position,1);assert.equal(a.previous,undefined);assert.equal(a.next.url,entries[0].url);
  assert.equal(b.total,2);assert.equal(b.position,2);assert.equal(b.next,undefined);assert.equal(b.previous.url,entries[1].url);
  assert.equal(articleLearningPath(entries[2],entries),undefined);
 }
});
