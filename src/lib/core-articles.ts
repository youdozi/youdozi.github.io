import registry from '../../content/seo/core-articles.json' with {type:'json'};
import runtimeRegistry from '../../content/seo/runtime-articles.json' with {type:'json'};
import priorityRegistry from '../../content/seo/priority-articles.json' with {type:'json'};
import type {Entry,Language} from './content';

function selectArticles(lang:Language,all:Entry[],keys:readonly string[]) {
  const eligible=new Map(all.filter(e=>e.language===lang&&e.kind==='post'&&e.reviewStatus!=='example'&&e.publishedAt.getTime()<=Date.now()).map(e=>[e.translationKey,e]));
  return keys.flatMap(key=>eligible.has(key)?[eligible.get(key)!]:[]);
}

export function coreArticles(lang:Language,all:Entry[]) {
  return lang==='en'||lang==='ko' ? selectArticles(lang,all,registry.articles.map(({key})=>key)) : [];
}

export function practiceArticles(lang:Language,all:Entry[]) {
  return selectArticles(lang,all,['2026-11-29-spring-postgres-rollback','2026-10-30-webclient-timeout-retry','2026-11-28-spring-boot-request-validation']);
}

export function runtimeArticles(lang:Language,all:Entry[]) {
  return selectArticles(lang,all,runtimeRegistry.articles.map(({key})=>key));
}

/** Each home lists the priority guides that its other featured groups do not already show. */
export function priorityArticles(lang:Language,all:Entry[]) {
  const homes:Partial<Record<Language,string[]>>=priorityRegistry.homes;
  return selectArticles(lang,all,homes[lang]??[]);
}
