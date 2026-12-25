import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,writeFile,copyFile,cp,mkdir,mkdtemp,rm,symlink} from 'node:fs/promises';
import {join,dirname,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {applyCorrection,correctionsDirectory,factChanges,readCorrections} from './technical-corrections.mjs';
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
const change=(before,after,extra={})=>({before,after,...factChanges(before,after),reason:'New release',sources:['https://example.com/4.8/'],checkedAt:'2026-01-02',...extra});
const record=(changes,extra={})=>({schemaVersion:1,kind:'fact-correction',language:'ja',translationKey:'2026-01-01-engine',
  draftSha256:sha(draft),sourceSha256:source,correctedAt:'2026-01-02T03:00:00Z',review:{reviewedBy:'Test',scope:'Only the listed values.'},changes,...extra});
const version=change('Version 4.7.2 is current. See the [notes](https://example.com/4.7/).','Version 4.8 is current. See the [notes](https://example.com/4.8/).');

test('recorded numbers, links, table cells and new paragraphs are applied and nothing else',()=>{
  const corrected=applyCorrection(draft,record([version,change('| Alpha | 4.7.2 |','| Alpha | 4.8 |'),change('Run `engine` to finish.','Run `engine` to finish.\n\nVersion 4.8 needs 16 GB.')]));
  const expected=draft.replace('Version 4.7.2 is','Version 4.8 is').replace('example.com/4.7/','example.com/4.8/').replace('| Alpha | 4.7.2 |','| Alpha | 4.8 |').replace('to finish.','to finish.\n\nVersion 4.8 needs 16 GB.');
  assert.equal(corrected,expected);
  assert.deepEqual(version.removed,['4.7.2','https://example.com/4.7/']);
  assert.deepEqual(version.added,['4.8','https://example.com/4.8/']);
  assert.deepEqual(factChanges('End.','End.\n\nNeeds 16 GB.'),{removed:[],added:['16','[paragraph]']});
});
test('a value missing from the lists, or listed without a change, is refused',()=>{
  for(const lists of [{removed:[]},{added:[]},{added:['4.8']},{added:[...version.added,'16']},{removed:['4.7.2'],added:['4.8']}])
    assert.throws(()=>applyCorrection(draft,record([{...version,...lists}])),/must list what it has/);
  const paragraph=change('Run `engine` to finish.','Run `engine` to finish.\n\nMore.');
  assert.deepEqual(paragraph.added,['[paragraph]']);
  assert.throws(()=>applyCorrection(draft,record([{...paragraph,added:[]}])),/must list/);
  assert.throws(()=>applyCorrection(draft,record([change('Run `engine` to finish.','Run `other` to finish.',{added:[],removed:[]})])),/must list/);
});
test('text that is absent, ambiguous, unchanged or overlapping is refused',()=>{
  for(const [changes,message] of [
    [[change('Version 9 is','Version 4.8 is')],/exactly once/],
    [[change('4.7.2','4.8')],/exactly once/],
    [[change('Beta','Beta')],/changes nothing/],
    [[version,change('is current. See','is old. See')],/overlap/],
  ])assert.throws(()=>applyCorrection(draft,record(changes)),message);
});
test('code, images, identity and table widths stay fixed even when recorded',()=>{
  for(const [changes,message] of [
    [[change('engine --version 4.7.2','engine --version 4.8')],/code blocks/],
    [[change('Run `engine` to finish.','Run `engine` to finish.\n\n```sh\nrm file\n```')],/code blocks/],
    [[change('![Flow](flow.svg)','![Flow](other.svg)')],/images/],
    [[change('![Flow](flow.svg)','![Other flow](flow.svg)')],/images/],
    [[change('language: "ja"','language: "de"')],/only the title/],
    [[change('state: "draft"','state: "approved"')],/only the title/],
    [[change('title: "Engine 4.7"','title: ""')],/only the title/],
    [[change('| Beta | 2 |','| Beta | 2 | 3 |')],/different widths/],
  ])assert.throws(()=>applyCorrection(draft,record(changes)),message);
  assert.match(applyCorrection(draft,record([change('Compare engine 4.7.','Compare engine 4.8.')])),/description: "Compare engine 4\.8\."/);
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
      correctedAt:data.publishedAt,changes:[change(paragraph,`${paragraph} Version 4.8.`,{checkedAt:data.publishedAt.slice(0,10)})]};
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
    ]){await save(next);await assert.rejects(applyRecordedCorrection(base,row.key),message);}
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
    await save();await rm(target);await assert.rejects(checkTechnicalPublications(base),/unpublished edition/);
    const batch=await inspectTechnicalBatch(base);
    await assert.rejects(prepareApprovedTechnicalBatch(base,{kind:'human',reviewedBy:'Test reviewer',pullRequest:1,basis:'Temporary.'},batch.manifestSha256),/must not start with correction/);
  });
});
