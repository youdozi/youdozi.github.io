import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import YAML from 'yaml';
import registry from '../content/seo/core-articles.json' with {type:'json'};
import priority from '../content/seo/priority-articles.json' with {type:'json'};
import {coreArticles,practiceArticles,priorityArticles,runtimeArticles} from '../src/lib/core-articles.ts';

test('core article registry preserves existing route identities and paired editions',()=>{
  assert.equal(new Set(registry.articles.map(a=>a.key)).size,10);
  assert.equal(registry.articles.filter(a=>a.focus).length,4);
  for(const {key,legacyPath} of registry.articles)for(const language of ['en','ko']){
    const source=fs.readFileSync(`src/content/posts/${language}/${key}.md`,'utf8');
    const data=YAML.parse(source.split('---')[1]);
    assert.equal(data.translationKey,key);assert.equal(data.routeSlug,key);
    assert.equal(data.kind,'post');assert.notEqual(data.reviewStatus,'example');
    if(language==='ko')assert.equal(data.legacyUrl,legacyPath);
  }
});
test('featured selection keeps editorial order and excludes unavailable editions',()=>{
  const make=(key,more={})=>({translationKey:key,language:'en',kind:'post',publishedAt:new Date('2020-01-01Z'),...more});
  const keys=registry.articles.map(a=>a.key);
  const entries=[make(keys[3]),make(keys[2],{publishedAt:new Date('2999-01-01Z')}),make(keys[1],{reviewStatus:'example'}),make(keys[0]),make(keys[4],{kind:'digest'}),make('unregistered')];
  assert.deepEqual(coreArticles('en',entries).map(e=>e.translationKey),[keys[0],keys[3]]);
  assert.deepEqual(coreArticles('ja',entries),[]);assert.deepEqual(coreArticles('ko',entries),[]);
});

import {answerCitations} from '../src/lib/answer-pilot.ts';
import pilot from '../content/seo/answer-pilot.json' with {type:'json'};
test('answer evidence is exposed only when actually linked in a pilot introduction',()=>{
 for(const article of pilot.articles)for(const language of ['en','ko']){
  const entry={language,kind:'post',translationKey:article.key,post:{body:`A supported claim. [Official source](${article.evidence[0]})\n\nDetails.`}};
  assert.deepEqual(answerCitations(entry),article.evidence);
  for(const body of ['No supporting link.',`Intro without citation.\n\n[Later](${article.evidence[0]})`,`\`\`\`text\n[Not visible evidence](${article.evidence[0]})\n\`\`\``])assert.deepEqual(answerCitations({...entry,post:{body}}),[]);
  for(const patch of [{language:'ja'},{kind:'digest'},{translationKey:'unrelated'},{reviewStatus:'example'}])assert.deepEqual(answerCitations({...entry,...patch}),[]);
 }
});

test('runtime discovery selects published same-language articles in reading order',()=>{
 const keys=['2026-10-31-virtual-threads-jdk21-jdk25','2026-10-31-webclient-restclient-comparison','2026-11-01-webflux-coroutines-mvc-virtual-threads','2026-11-03-jdk-gc-evolution','2026-11-02-grafana-lgtm-log-trace','2026-11-03-virtual-threads-db-semaphore'];
 for(const language of ['en','ko','zh-CN','ja','de','fr','ru','es']){
  const make=(key,more={})=>({translationKey:key,language,kind:'post',publishedAt:new Date('2020-01-01Z'),...more});
  const items=[make(keys[5]),make(keys[4]),make(keys[3],{publishedAt:new Date('2999-01-01Z')}),make(keys[2],{reviewStatus:'example'}),make(keys[1],{kind:'digest'}),make(keys[0]),make('unregistered'),make(keys[1],{language:'other'})];
  const before=[...items];
  assert.deepEqual(runtimeArticles(language,items).map(e=>e.translationKey),[keys[0],keys[5],keys[4]]);
  assert.deepEqual(items,before);
  assert.deepEqual(runtimeArticles(language,[]),[]);
 }
});

test('each priority home covers every priority article once, in its own order',()=>{
 assert.ok(priority.articles.length>=10&&priority.articles.length<=12);
 assert.equal(new Set(priority.articles).size,priority.articles.length);
 assert.deepEqual(Object.keys(priority.homes),['ko','en','zh-CN','ja']);
 const keys=[...new Set([...priority.articles,...registry.articles.map(a=>a.key),'2026-11-29-spring-postgres-rollback','2026-11-28-spring-boot-request-validation'])];
 for(const [language,home] of Object.entries(priority.homes)){
  const all=keys.map(key=>({translationKey:key,language,kind:'post',publishedAt:new Date('2020-01-01Z')}));
  assert.deepEqual(priorityArticles(language,all).map(e=>e.translationKey),home);
  const shown=[...priorityArticles(language,all),...practiceArticles(language,all),...coreArticles(language,all),...runtimeArticles(language,all)].map(e=>e.translationKey);
  assert.equal(new Set(shown).size,shown.length,`${language} home must not repeat an article`);
  for(const key of priority.articles)assert.ok(shown.includes(key),`${language} home must feature ${key}`);
  for(const key of home)assert.ok(priority.articles.includes(key));
 }
 for(const language of ['de','fr','ru','hi','es'])assert.deepEqual(priorityArticles(language,keys.map(key=>({translationKey:key,language,kind:'post',publishedAt:new Date('2020-01-01Z')}))),[]);
});
