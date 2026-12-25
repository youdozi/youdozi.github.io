import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,writeFile,copyFile,cp,mkdir,mkdtemp,rm,symlink} from 'node:fs/promises';
import {join,dirname,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {applyCorrection,correctionsDirectory,listChanges,readCorrections,readFacts} from './technical-corrections.mjs';
import {applyRecordedCorrection,checkTechnicalPublications,inspectTechnicalBatch,prepareApprovedTechnicalBatch,readArticle,serializeArticle,sha,manifestPath} from './technical-publication.mjs';

const root=resolve(import.meta.dirname,'..');
const source='a'.repeat(64);
const draft=`---
state: "draft"
language: "ja"
translationKey: "2026-01-01-engine"
title: "Engine 4.7"
description: "Compare engine 4.7."
---

Version 4.7.2 is current. See the [notes](https://example.com/4.7/).

| Engine | Release |
| --- | --- |
| Alpha | 4.7.2 |
| Beta | 2 |

![Flow](flow.svg)

\`\`\`sh
engine --version 4.7.2
\`\`\`

Run \`engine\` to finish.
`;
// Lists are written by hand in a real record; here they come from the manuscript with one change applied.
const listed=(before,after,raw=draft)=>listChanges(readFacts(raw).facts,readFacts(raw.replace(before,()=>after)).facts);
const change=(before,after,extra={},raw=draft)=>({before,after,...listed(before,after,raw),reason:'New release',sources:['https://example.com/4.8/'],checkedAt:'2026-01-02',...extra});
const record=(changes,extra={})=>({schemaVersion:1,kind:'fact-correction',language:'ja',translationKey:'2026-01-01-engine',
  draftSha256:sha(draft),sourceSha256:source,correctedAt:'2026-01-02T03:00:00Z',review:{reviewedBy:'Test',scope:'Only the listed values.'},changes,...extra});
const apply=(raw,changes)=>applyCorrection(raw,record(changes,{draftSha256:sha(raw)}));
const none={removed:[],added:[]};
const version=change('Version 4.7.2 is current. See the [notes](https://example.com/4.7/).','Version 4.8 is current. See the [notes](https://example.com/4.8/).');

test('recorded numbers, links, table cells and new paragraphs are applied and nothing else',()=>{
  const corrected=apply(draft,[version,change('| Alpha | 4.7.2 |','| Alpha | 4.8 |'),change('Run `engine` to finish.','Run `engine` to finish.\n\nVersion 4.8 needs 16 GB.')]);
  const expected=draft.replace('Version 4.7.2 is','Version 4.8 is').replace('example.com/4.7/','example.com/4.8/').replace('| Alpha | 4.7.2 |','| Alpha | 4.8 |').replace('to finish.','to finish.\n\nVersion 4.8 needs 16 GB.');
  assert.equal(corrected,expected);
  assert.deepEqual([version.removed,version.added],[['4.7.2','https://example.com/4.7/'],['4.8','https://example.com/4.8/']]);
  assert.deepEqual(listed('to finish.','to finish.\n\nNeeds 16 GB.'),{removed:[],added:['[paragraph]','16']});
  assert.match(apply(draft,[change('Compare engine 4.7.','Compare engine 4.8.')]),/description: "Compare engine 4\.8\."/);
  // Text without a listed value may accompany a changed fact.
  assert.match(apply(draft,[version,change('to finish','to end')]),/to end/);
});
test('a value missing from the lists, or listed without a change, is refused',()=>{
  for(const lists of [{removed:[]},{added:[]},{added:['4.8']},{added:[...version.added,'16']},{removed:['4.7.2'],added:['4.8']},{added:[...version.added].reverse()}])
    assert.throws(()=>apply(draft,[{...version,...lists}]),/must list its changed values/);
  assert.throws(()=>apply(draft,[change('to finish','to end')]),/records no changed/);
});
test('a changed value cannot hide behind empty lists',()=>{
  const raw=draft.replace('Run `engine`','## Setup\n\nAlpha 4.1 and Beta 1.18 need 16 GB, see [one](https://a.example/x) and [two](https://b.example/y).\n\nRun `engine`');
  for(const [before,after] of [
    ['a.example/x','evil.example/x'],                      // a link seen only in part
    ['6 GB','28 GB'],                                      // the end of a number
    ['Alpha 4.1 and Beta 1.18','Alpha 1.18 and Beta 4.1'],  // the same values in another order
    ['[one](https://a.example/x) and [two](https://b.example/y)','[one](https://b.example/y) and [two](https://a.example/x)'],
    ['## Setup','#### Setup'],['## Setup','Setup'],['Run `engine`','- Run `engine`'],['Run `engine`','> Run `engine`'],
    ['| Alpha | 4.7.2 |\n','| Alpha | 4.7.2 |\n| Gamma | new |\n'],
    ['| Engine | Release |\n| --- | --- |\n| Alpha | 4.7.2 |\n| Beta | 2 |','| Engine | Release | Note |\n| --- | --- | --- |\n| Alpha | 4.7.2 | x |\n| Beta | 2 | x |'],
    ['16 GB','１２８ GB'],['16 GB','-16 GB'],['16 GB','&#x33;2 GB'],['16 GB','<https://c.example/>16 GB'],
    ['Run `engine`','Run `other`'],['Run `engine`','Run [engine][x]\n\n[x]: https://c.example/'],
    ['title: "Engine 4.7"','title: "Engine 4.8"'],
  ]){
    assert.equal(raw.split(before).length,2,before);
    assert.throws(()=>apply(raw,[{...version},{...change(before,after,{},raw),...none}]),/must list its changed values/,after);
  }
  const rich=raw.replace('Run `engine`','3. first\n4. second\n\n- [ ] task\n\n> Quoted\n>\n> Quoted too\n\nBoot 3.1 then 6.1, ~~old 7~~ 8.\n\nSee [three](https://c.example/ "Part 3") 12.\n\n[ref]: https://d.example/ "Part 9"\n\nRun `engine`');
  for(const [before,after] of [
    ['| Beta | 2 |','| Beta 2 | |'],                       // a value in another cell
    ['3. first\n4. second','7. first\n8. second'],['3. first\n4. second','- first\n- second'],['- [ ] task','- [x] task'],
    ['> Quoted\n>\n> Quoted too','> Quoted\n\nQuoted too'],
    ['![Flow](flow.svg)\n\n```sh\nengine --version 4.7.2\n```','```sh\nengine --version 4.7.2\n```\n\n![Flow](flow.svg)'],
    ['Boot 3.1 then 6.1','Boot 3.1**6.1**'],['~~old 7~~ 8','~~old 7 8~~'],['Alpha 4.1 and','Alpha 4.1**6** and'],['Beta 1.18','Beta ~~1.18~~'],['Alpha 4.1 and','Alpha 4.1½ and'],['Alpha 4.1 and','Alpha 4.1² and'],
    ['Alpha 4.1 and','Alpha \u202e4.1 and'],['Alpha 4.1 and','Alpha &#x202e;4.1 and'],['"Part 3"','"Part 5"'],['"Part 9"','"Part 5"'],
    ['Boot 3.1 then 6.1','Boot 3.1\u200d6.1'],['Boot 3.1 then 6.1','Boot 3.1\ufe0f6.1'],['[three](https://c.example/ "Part 3") 12','[three 12](https://c.example/ "Part 3")'],
    ['title: "Engine 4.7"\ndescription: "Compare engine 4.7."','title: "Engine"\ndescription: "4.7 Compare engine 4.7."'],
    ['## Setup','## 검토 기록'],                            // the site drops this whole section
  ]){
    assert.equal(rich.split(before).length,2,before);
    assert.throws(()=>apply(rich,[{...version},{...change(before,after,{},rich),...none}]),/must list its changed values/,after);
  }
  // Joiners used in Hindi spelling are not values.
  assert.deepEqual(listed('to finish','to fin\u200dish'),none);
  // Two neighbouring passages cannot join into a value that neither lists.
  assert.throws(()=>apply(raw,[{...change('6 GB','6',{},raw)},{...change(', see','0, see',{},raw),...none}]),/must list its changed values/);
});
test('text that is absent, ambiguous, unchanged or overlapping is refused',()=>{
  for(const [changes,message] of [
    [[change('Version 9 is','Version 4.8 is')],/exactly once/],
    [[change('4.7.2','4.8')],/exactly once/],
    [[change('Beta','Beta')],/changes nothing/],
    [[version,change('is current. See','is old. See')],/overlap/],
  ])assert.throws(()=>apply(draft,changes),message);
});
test('code, images, raw HTML and identity stay fixed even when recorded',()=>{
  const added=text=>change('to finish.',`to finish.\n\n${text}`);
  for(const [changes,message] of [
    [[change('engine --version 4.7.2','engine --version 4.8')],/code blocks/],
    [[added('```sh\nrm file\n```')],/code blocks/],[[added('~~~sh\nrm file\n~~~')],/code blocks/],[[added('    rm file')],/code blocks/],
    [[change('![Flow](flow.svg)','![Flow](other.svg)')],/images/],
    [[change('![Flow](flow.svg)','![Other flow](flow.svg)')],/images/],
    [[added('![q][z]\n\n[z]: https://c.example/a.svg')],/images/],
    [[added('<img src="//c.example/a.svg">')],/raw HTML/],[[added('<script src="//c.example/a.js"></script>')],/raw HTML/],[[added('<!-- hidden 5')],/raw HTML/],
    [[added('Text <b>5</b>')],/raw HTML/],
    [[change('language: "ja"','language: "de"')],/only the title/],[[change('state: "draft"','state: "approved"')],/only the title/],
    [[change('title: "Engine 4.7"','title: "Engine 4.8"\npublishedAt: "2020-01-01"')],/only the title/],
    [[change('title: "Engine 4.7"','title: ""')],/only the title/],[[change('description: "Compare engine 4.7."','description: ""')],/only the title/],
  ])assert.throws(()=>apply(draft,changes.some(c=>c.added.length+c.removed.length)?changes:[version,...changes]),message);
  // Front matter cannot be closed early, and one change cannot cross into the body.
  assert.throws(()=>apply(draft,[{...version,before:'description: "Compare engine 4.7."',after:'description: "x"\n---\nInjected 5'}]),/front matter or the body/);
  assert.throws(()=>apply(draft,[{...version,before:'---\n\nVersion',after:'---\n\nInjected 5. Version'}]),/front matter or the body/);
  assert.throws(()=>apply(draft,[{...version,before:'4.7."\n---\n\nVersion',after:'4.8."\n---\n\nVersion'}]),/front matter or the body/);
});
test('new links must be https or site-absolute, so they cannot take the diagram path',()=>{
  for(const url of ['http://c.example/','//c.example/','javascript:x','2026-01-01-engine.svg','../other/'])
    assert.throws(()=>apply(draft,[change('to finish.',`to [finish](${url}).`)]),/https or site-absolute/,url);
  assert.match(apply(draft,[change('to finish.','to [finish](/ja/posts/other/).')]),/\/ja\/posts\/other\//);
});
test('a relative link the approved draft already has may move',()=>{
  const raw=draft.replace('to finish.','to [finish](../other/) 1.2.');
  assert.match(apply(raw,[change('to [finish](../other/) 1.2.','1.3 to [finish](../other/).',{},raw)]),/1\.3 to \[finish\]/);
  const order=draft.replace('to finish.','[a](../one/) 1.2 [b](https://b.example/) 1.3');
  assert.match(apply(order,[change('[a](../one/) 1.2 [b](https://b.example/) 1.3','[b](https://b.example/) 1.3 [a](../one/) 1.2',{},order)]),/1\.3 \[a\]/);
});
test('a record for another approved draft is refused',()=>{
  assert.throws(()=>applyCorrection(draft+' ',record([version])),/different approved draft/);
});

// One published batch in a temporary project; no repository file is written.
async function published(work){
  const folder=await mkdtemp(join(tmpdir(),'technical-correction-')),base=join(folder,'site');
  try{
    const manifest=JSON.parse(await readFile(join(root,manifestPath),'utf8'));
    const paths=[manifestPath,...new Set(manifest.editions.flatMap(r=>[r.source.path,r.draft.path,r.diagram.path,r.diagramSource.path,r.sourceDiagram.path]))];
    for(const path of paths){await mkdir(dirname(join(base,path)),{recursive:true});await copyFile(join(root,path),join(base,path));}
    await writeFile(join(base,'.pipeline/technical-translations/batches.json'),JSON.stringify({schemaVersion:1,manifests:[manifestPath]}));
    await cp(join(root,'.pipeline/technical-translations/source-revisions'),join(base,'.pipeline/technical-translations/source-revisions'),{recursive:true});
    await mkdir(join(base,'src/content/technical-translations'),{recursive:true});
    const batch=await inspectTechnicalBatch(base);
    await prepareApprovedTechnicalBatch(base,{kind:'human',reviewedBy:'Test reviewer',pullRequest:1,basis:'Temporary directory only.'},batch.manifestSha256);
    const row=manifest.editions.find(r=>r.language==='de'),raw=await readFile(join(base,row.draft.path),'utf8');
    const paragraph=readArticle(raw).body.split('\n\n').find(block=>/^\p{L}/u.test(block)&&raw.split(block).length===2);
    const {data}=readArticle(await readFile(join(base,`src/content/technical-translations/de/${row.translationKey}.md`),'utf8'));
    const value={...record([]),language:'de',translationKey:row.translationKey,draftSha256:row.draft.sha256,sourceSha256:row.source.sha256,
      correctedAt:data.publishedAt,changes:[change(paragraph,`${paragraph} Version 4.8.`,{checkedAt:data.publishedAt.slice(0,10)},raw)]};
    const save=async(next=value,name=`${next.language}-${next.translationKey}.json`)=>{
      await mkdir(join(base,correctionsDirectory),{recursive:true});await writeFile(join(base,correctionsDirectory,name),JSON.stringify(next));
    };
    await work({base,row,value,save,target:join(base,`src/content/technical-translations/de/${row.translationKey}.md`),file:join(base,correctionsDirectory,`de-${row.translationKey}.json`)});
  }finally{await rm(folder,{recursive:true,force:true});}
}
const passes=async base=>assert.equal((await checkTechnicalPublications(base)).approvedEditions,12);

test('an applied record keeps the approval, first publication, English source and every other file',async()=>{
  await published(async({base,row,value,save,target})=>{
    await passes(base);
    const before=readArticle(await readFile(target,'utf8')),manifest=await readFile(join(base,manifestPath),'utf8');
    await save();await applyRecordedCorrection(base,row.key);await passes(base);
    const after=readArticle(await readFile(target,'utf8'));
    assert.match(after.body,/ Version 4\.8\./);
    const {updatedAt,correction,...kept}=after.data,{updatedAt:previous,...original}=before.data;
    assert.deepEqual(kept,original);
    assert.ok(new Date(updatedAt)>=new Date(previous));
    assert.equal(correction.path,`${correctionsDirectory}/${row.key}.json`);
    assert.equal(await readFile(join(base,manifestPath),'utf8'),manifest);
    // Without its record the same published text fails again.
    await rm(join(base,correction.path));
    await assert.rejects(checkTechnicalPublications(base),/not recorded/);
    await writeFile(target,serializeArticle(before.data,after.body));
    await assert.rejects(checkTechnicalPublications(base),/body differs/);
    assert.equal(value.changes.length,1);
  });
});
test('a changed record, an unlisted edit and an unapplied record fail',async()=>{
  await published(async({base,row,value,save,target})=>{
    await save();
    await assert.rejects(checkTechnicalPublications(base),/differs from reviewed correction/);
    await applyRecordedCorrection(base,row.key);await passes(base);
    const good=await readFile(target,'utf8');
    await writeFile(target,good.replace('Version 4.8.','Version 4.9.'));
    await assert.rejects(checkTechnicalPublications(base),/body differs/);
    await writeFile(target,good.replace(/"sha256": "[a-f0-9]{64}"/,`"sha256": "${'0'.repeat(64)}"`));
    await assert.rejects(checkTechnicalPublications(base),/differs from reviewed correction/);
    await writeFile(target,good);
    await save({...value,review:{...value.review,scope:'Edited later'}});
    await assert.rejects(checkTechnicalPublications(base),/differs from reviewed correction/);
  });
});
test('text that looks like the diagram path cannot replace the real image',async()=>{
  await published(async({base,row,value,save})=>{
    const raw=await readFile(join(base,row.draft.path),'utf8'),[only]=value.changes,name=`](${row.translationKey}.svg)`;
    assert.ok(raw.indexOf(only.before)<raw.indexOf(name));
    await save({...value,changes:[change(only.before,`${only.before} Version 4.8 ${name}`,{checkedAt:only.checkedAt},raw)]});
    await assert.rejects(applyRecordedCorrection(base,row.key),/breaks a diagram path/);
  });
});
test('hashes, dates and incomplete evidence are checked',async()=>{
  await published(async({base,row,value,save})=>{
    const [only]=value.changes,later=new Date(Date.now()+3*86400_000).toISOString();
    for(const [next,message] of [
      [{...value,draftSha256:source},/different approved draft/],
      [{...value,sourceSha256:source},/different English source/],
      [{...value,correctedAt:'2020-01-01T00:00:00Z'},/follow publication/],
      [{...value,correctedAt:later},/Invalid correction record/],
      [{...value,changes:[{...only,checkedAt:later.slice(0,10)}]},/Invalid correction record/],
      [{...value,changes:[{...only,sources:[]}]},/Invalid correction record/],
      [{...value,changes:[{...only,sources:['http://example.com/']}]},/Invalid correction record/],
      [{...value,changes:[{...only,reason:' '}]},/Invalid correction record/],
      [{...value,changes:[]},/Invalid correction record/],
      [{...value,review:{reviewedBy:'Test'}},/Invalid correction record/],
      [{...value,approvedAt:value.correctedAt},/Invalid correction record/],
      [{...value,review:{...value.review,approved:true}},/Invalid correction record/],
      [{...value,changes:[{...only,note:'x'}]},/Invalid correction record/],
    ]){await save(next);await assert.rejects(applyRecordedCorrection(base,row.key),message);}
  });
});
test('dates must follow the source check and reach the page',async()=>{
  await published(async({base,row,value,save,target})=>{
    const start=new Date(value.correctedAt).getTime();
    // The previous day's publication lets every later date stay in the past.
    const {data,body}=readArticle(await readFile(target,'utf8')),early=new Date(start-3*86400_000).toISOString();
    await writeFile(target,serializeArticle({...data,publishedAt:early,updatedAt:early,approval:{...data.approval,approvedAt:early}},body));
    const at=new Date(start-2*86400_000).toISOString(),[only]=value.changes;
    await save({...value,correctedAt:at,changes:[{...only,checkedAt:value.correctedAt.slice(0,10)}]});
    await assert.rejects(applyRecordedCorrection(base,row.key),/precedes the check|follow publication/);
    const first={...value,correctedAt:at,changes:[{...only,checkedAt:at.slice(0,10)}]};
    await save(first);await applyRecordedCorrection(base,row.key);await passes(base);
    const good=await readFile(target,'utf8');
    await writeFile(target,good.replace(`"updatedAt": "${at}"`,`"updatedAt": "${early}"`));
    await assert.rejects(checkTechnicalPublications(base),/reflected in updatedAt/);
    await writeFile(target,good);
    // A second correction needs its own date.
    const second={...first,review:{...first.review,scope:'Second check'}};
    await save(second);await assert.rejects(applyRecordedCorrection(base,row.key),/later correctedAt/);
    await save({...second,correctedAt:new Date(start-86400_000).toISOString()});await applyRecordedCorrection(base,row.key);await passes(base);
    const supplement=join(base,`src/content/article-supplements/${data.routeSlug}-de.md`);
    await mkdir(dirname(supplement),{recursive:true});
    await writeFile(supplement,`---\n${JSON.stringify({updatedAt:early})}\n---\nMore`);
    await assert.rejects(checkTechnicalPublications(base),/supplement still shows/);
    await writeFile(supplement,`---\n${JSON.stringify({updatedAt:value.correctedAt})}\n---\nMore`);await passes(base);
  });
});
test('unknown, misnamed, unpublished and symlinked records fail instead of being ignored',async()=>{
  await published(async({base,value,save,target,file})=>{
    const reset=()=>rm(join(base,correctionsDirectory),{recursive:true});
    await save({...value,translationKey:'2020-01-01-unknown'});await assert.rejects(checkTechnicalPublications(base),/no registered edition/);await reset();
    await save(value,'other.json');await assert.rejects(readCorrections(base),/name and edition differ/);await reset();
    await mkdir(dirname(file),{recursive:true});await writeFile(join(base,'outside.json'),JSON.stringify(value));await symlink(join(base,'outside.json'),file);
    await assert.rejects(readCorrections(base),/symlink/);await reset();
    await writeFile(join(base,'note.txt'),'');await save();await writeFile(join(dirname(file),'note.txt'),'{}');
    await assert.rejects(readCorrections(base),/Invalid correction record/);await reset();
    await save();const text=await readFile(target,'utf8');await rm(target);await writeFile(join(base,'linked.md'),text);await symlink(join(base,'linked.md'),target);
    await assert.rejects(applyRecordedCorrection(base,value.language+'-'+value.translationKey),/symlink/);
    await rm(target);await assert.rejects(checkTechnicalPublications(base),/unpublished edition/);
    const batch=await inspectTechnicalBatch(base);
    await assert.rejects(prepareApprovedTechnicalBatch(base,{kind:'human',reviewedBy:'Test reviewer',pullRequest:1,basis:'Temporary.'},batch.manifestSha256),/must not start with correction/);
  });
});
