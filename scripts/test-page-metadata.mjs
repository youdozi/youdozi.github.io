import test from 'node:test';
import assert from 'node:assert/strict';
import {serializeJsonLd,articleMetadata,alternateLocales} from '../src/lib/page-metadata.ts';
import {checkDescriptions} from './check-post-descriptions.mjs';

test('JSON-LD round-trips special text without raw HTML opening delimiters or double escaping',()=>{
  const graph=[{headline:'Literal <tag> & "quote" </script><script>alert(1)</script>',description:'한글 日本語 简体 français русский \\u003c \u2028 \u2029'}];
  const serialized=serializeJsonLd(graph);
  assert.ok(!serialized.includes('<'));
  assert.deepEqual(JSON.parse(serialized),graph);
  assert.ok(serialized.includes('\\u003c/script>'));
});
test('article social dates reuse recorded dates and the actual author language fallback',()=>{
  const publishedAt=new Date('2023-09-18T15:00:00Z'),updatedAt=new Date('2026-10-27T05:23:47.316Z');
  for(const language of ['en','ko','zh-CN','ja','de','fr','ru','es','hi']){
    const original=articleMetadata({language,publishedAt});
    assert.equal(original.publishedTime,publishedAt.toISOString());assert.equal(original.modifiedTime,publishedAt.toISOString());
    assert.equal(articleMetadata({language,publishedAt,updatedAt}).modifiedTime,updatedAt.toISOString());
    assert.equal(original.authorUrl,'https://youdozi.github.io'+(['hi','ko'].includes(language)?`/${language}/about/`:'/en/about/'));
  }
});
test('social alternate locales use actual counterparts and exclude self and duplicates',()=>{
  assert.deepEqual(alternateLocales('en',[{language:'en'},{language:'ko'},{language:'ko'}]),['ko_KR']);
  assert.deepEqual(alternateLocales('ko',[{language:'ko'}]),[]);
  assert.deepEqual(alternateLocales('fr',[{language:'en'},{language:'fr'},{language:'zh-CN'}]),['en_US','zh_CN']);
});

test('new posts require a specific description and detect normalized same-language copies', () => {
  const english = {kind: 'post', language: 'en', title: 'Transaction retries', tags: ['PostgreSQL']};
  const articles = new Map([
    ['existing', {...english, routeSlug: 'existing', description: 'Old description'}],
    ['localized', {...english, language: 'fr', routeSlug: 'localized', description: 'PostgreSQL keeps both rows locked.'}],
    ['good', {...english, routeSlug: 'good', description: 'PostgreSQL keeps both rows locked.'}],
    ['duplicate', {...english, routeSlug: 'duplicate', description: 'ＰostgreSQL  keeps — a lock.'}],
    ['missing', {...english, routeSlug: 'missing', description: '  '}],
    ['title', {...english, routeSlug: 'title', description: 'Transaction retries!'}],
    ['generic', {...english, routeSlug: 'generic', description: 'Learn how it works with a practical example.'}],
    ['japanese', {kind: 'post', language: 'ja', routeSlug: 'japanese', title: '仮想スレッドの上限',
      description: '仮想スレッドでデータベースへの同時接続を制御する。'}],
    ['digest', {...english, kind: 'digest'}],
    ['example', {...english, reviewStatus: 'example'}],
    ['archive', {...english, routeSlug: 'archive'}],
  ]);
  const added = new Set(['good', 'duplicate', 'missing', 'title', 'generic', 'japanese', 'digest', 'example']);
  const result = checkDescriptions(articles, added, {'/en/posts/existing/': 'PostgreSQL keeps a lock'});
  assert.equal(result.checked, 6);
  assert.deepEqual(result.errors, [
    'duplicate: description duplicates existing',
    'missing: add a description that summarizes this post',
    'title: description repeats the title',
  ]);
  assert.deepEqual(result.warnings, ["generic: review whether the description identifies the post's specific topic"]);
});
