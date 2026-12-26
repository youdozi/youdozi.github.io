import test from 'node:test';
import assert from 'node:assert/strict';
import {cp,mkdtemp,mkdir,writeFile,readFile,rm,lstat,symlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync,spawnSync} from 'node:child_process';
import YAML from 'yaml';
import {fixturePlan,stageFixtures,withSnapshot,fingerprint,checks,runChecks,checkNewsOutput,checkSnapshot} from './translation-preview.mjs';
import {runPreviews} from './ci-translation-preview.mjs';
import {technicalCommands} from './technical-translation-preview.mjs';

const id='a'.repeat(16),key=`es-${id}`;
const item=()=>({key,status:'awaiting-approval',publicationFile:`src/content/translations/${key}.json`,draft:{language:'es',renewalId:id,state:'draft',edition:{title:'Fixture',claims:['One','Two'],followUp:[]}}});
const report=edition=>({summary:{blocked:0},editions:[edition]});
async function project(work){
  const base=await mkdtemp(join(tmpdir(),'translation-preview-contract-'));
  try{
    await mkdir(join(base,'src/content/translations'),{recursive:true});
    await mkdir(join(base,'node_modules'));
    await mkdir(join(base,'.pipeline/translations/releases'),{recursive:true});
    await mkdir(join(base,'dist'));
    await writeFile(join(base,'.gitignore'),'node_modules/\ndist/\n');
    await writeFile(join(base,'src/content/translations/keep.json'),'committed publication');
    await writeFile(join(base,'.pipeline/translations/releases/keep.json'),'approval pending');
    await writeFile(join(base,'dist/index.html'),'real public output');
    execFileSync('git',['init','-q'],{cwd:base});execFileSync('git',['add','.'],{cwd:base});
    execFileSync('git',['-c','user.name=Preview contract','-c','user.email=preview@example.invalid','commit','-qm','fixture'],{cwd:base});
    await work(base);
  }finally{await rm(base,{recursive:true,force:true});}
}

test('preview fixture metadata explicitly denies real human approval and never changes the draft',()=>{
  const edition=item(),before=structuredClone(edition);
  const plan=fixturePlan([report(edition)],'2026-10-01T00:00:00Z');
  assert.deepEqual(edition,before);
  assert.equal(plan.records.length,1);
  assert.match(plan.records[0].data.approval.reviewedBy,/NOT_HUMAN_APPROVAL/);
  assert.match(plan.records[0].data.approval.basis,/NOT a user publication approval/);
  assert.equal(plan.records[0].data.approval.pullRequest,Number.MAX_SAFE_INTEGER);
  assert.equal(plan.records[0].data.publishedAt,'2026-10-01T00:00:00Z');
});

test('blocked, duplicate, changed identity or destination abort before any fixtures exist',()=>{
  assert.throws(()=>fixturePlan([{summary:{blocked:1},editions:[item()]}]),/blocked/);
  assert.throws(()=>fixturePlan([report(item()),report(item())]),/Duplicate/);
  for(const mutate of [e=>e.status='blocked',e=>e.publicationFile='../outside.json',e=>e.key='different',e=>delete e.draft]){
    const edition=item();mutate(edition);assert.throws(()=>fixturePlan([report(edition)]),/Invalid/);
  }
});

test('already published editions are skipped and are never overwritten',()=>{
  const edition=item();edition.status='already-published';
  assert.deepEqual(fixturePlan([report(edition)]),{records:[],alreadyPublished:1});
});

test('snapshot uses committed files, ignores untracked drafts and preserves normal output',async()=>{
  await project(async base=>{
    await writeFile(join(base,'user-untracked-draft.json'),'user draft');
    await writeFile(join(base,'src/content/translations/keep.json'),'uncommitted user edit');
    const before=await fingerprint(base,['src/content','.pipeline/translations','dist']);let captured;
    const result=await withSnapshot(base,async(sandbox,commit)=>{
      captured=sandbox;
      assert.match(commit,/^[a-f0-9]{40}$/);
      assert.equal(await readFile(join(sandbox,'src/content/translations/keep.json'),'utf8'),'committed publication');
      await assert.rejects(lstat(join(sandbox,'user-untracked-draft.json')),{code:'ENOENT'});
      assert.equal((await lstat(join(sandbox,'node_modules'))).isSymbolicLink(),true);
      await stageFixtures(sandbox,base,fixturePlan([report(item())]).records,data=>data);
      assert.equal(JSON.parse(await readFile(join(sandbox,`src/content/translations/${key}.json`),'utf8')).approval.reviewedBy,'AUTOMATED_RENDER_FIXTURE_NOT_HUMAN_APPROVAL');
      return {checked:true};
    });
    assert.equal(result.fixtureOnly,true);assert.equal(result.checked,true);
    await assert.rejects(lstat(captured),{code:'ENOENT'});
    assert.equal(await fingerprint(base,['src/content','.pipeline/translations','dist']),before);
    assert.equal(await readFile(join(base,'user-untracked-draft.json'),'utf8'),'user draft');
  });
});

test('snapshot and staged files are removed when validation or rendering fails',async()=>{
  await project(async base=>{
    let captured;
    await assert.rejects(withSnapshot(base,async sandbox=>{
      captured=sandbox;
      await stageFixtures(sandbox,base,fixturePlan([report(item())]).records,data=>data);
      throw new Error('Render contract failure');
    }),/Render contract failure/);
    await assert.rejects(lstat(captured),{code:'ENOENT'});
    await assert.rejects(lstat(join(base,`src/content/translations/${key}.json`)),{code:'ENOENT'});
  });
});

test('root preservation detects concurrent changes without discarding user edits',async()=>{
  await project(async base=>{
    await assert.rejects(withSnapshot(base,async()=>{
      await writeFile(join(base,'src/content/translations/keep.json'),'concurrent user edit');
      return {};
    }),/Protected working inputs\/output changed/);
    assert.equal(await readFile(join(base,'src/content/translations/keep.json'),'utf8'),'concurrent user edit');
  });
});

test('staging refuses the working checkout, missing marker, invalid paths and symlinked content',async()=>{
  await project(async base=>{
    await assert.rejects(stageFixtures(base,base,[],data=>data),/outside/);
    await withSnapshot(base,async sandbox=>{
      const marker=join(sandbox,'.translation-preview-fixture.json');
      const saved=await readFile(marker);
      await writeFile(marker,'{}');
      await assert.rejects(stageFixtures(sandbox,base,[],data=>data),/marker/);
      await writeFile(marker,saved);
      await assert.rejects(stageFixtures(sandbox,base,[{path:'../escape.json',data:{}}],data=>data),/destination/);
      await rm(join(sandbox,'src/content/translations'),{recursive:true});
      await symlink(join(base,'src/content/translations'),join(sandbox,'src/content/translations'),'dir');
      await assert.rejects(stageFixtures(sandbox,base,[],data=>data),/symlink/);
      return {};
    });
  });
});

test('fixture validation rejects all records before writing and refuses existing files',async()=>{
  await project(async base=>{
    await withSnapshot(base,async sandbox=>{
      const plan=fixturePlan([report(item())]);
      await assert.rejects(stageFixtures(sandbox,base,plan.records,()=>{throw new Error('Schema failed');}),/Schema failed/);
      await assert.rejects(lstat(join(sandbox,plan.records[0].path)),{code:'ENOENT'});
      await stageFixtures(sandbox,base,plan.records,data=>data);
      const before=await readFile(join(sandbox,plan.records[0].path));
      await assert.rejects(stageFixtures(sandbox,base,plan.records,data=>data),{code:'EEXIST'});
      assert.deepEqual(await readFile(join(sandbox,plan.records[0].path)),before);
      return {};
    });
  });
});

test('preview commands cannot submit IndexNow or publish and include reader/SEO/discovery gates',()=>{
  const commands=JSON.stringify(checks);
  assert.ok(!/indexnow|--submit|publish|deploy|npm/.test(commands));
  for(const name of ['check_site.py','check_seo.py','check_migration.py','check_metadata.py','check_listing_metadata.py','check_learning_paths.py','check_discovery.py','check_reader_content.py','check_article_images.py','check_translation_preview.py','build_example_archives.py'])assert.ok(commands.includes(name));
});

test('CI previews before uploading normal dist and package separates preview from normal build',async()=>{
  const config=await readFile(new URL('../.github/workflows/site-checks.yml',import.meta.url),'utf8');
  const preview=config.indexOf('npm run check:pending-translations');
  assert.ok(preview>config.indexOf('run: npm run build'));
  assert.ok(preview<config.indexOf('uses: actions/upload-artifact'));
  const {scripts}=JSON.parse(await readFile(new URL('../package.json',import.meta.url),'utf8'));
  assert.equal(scripts['check:translation-preview'],'node scripts/translation-preview.mjs');
  assert.equal(scripts['check:pending-translations'],'node scripts/ci-translation-preview.mjs');
  const quality=YAML.parse(await readFile(new URL('../.github/workflows/site-quality-gates.yml',import.meta.url),'utf8'));
  assert.equal(quality.jobs.preview.steps.filter(step=>step.run==='npm run check:pending-translations'&&!step.if).length,1);
  assert.ok(!scripts.build.includes('translation-preview'));
  assert.ok(scripts.build.includes('scripts/check_migration.py'));
  assert.ok(scripts.build.includes('scripts/check_learning_paths.py'));
  assert.ok(scripts['test:units'].includes('scripts/test-translation-preview.mjs'));
});

const build=['node',['node_modules/astro/bin/astro.mjs','build']],reader=name=>['python3',['-B',`scripts/${name}.py`]];
test('the site is written in order before any check reads it, and checks then overlap',async()=>{
  const events=[];let active=0,peak=0;
  const run=async(tool,args)=>{
    const name=args.find(arg=>/\.(?:mjs|py)$/.test(arg));
    events.push(`start ${name}`);active++;peak=Math.max(peak,active);
    await new Promise(resolve=>setTimeout(resolve,20));
    active--;events.push(`end ${name}`);
    return {stdout:`[ok] ${name}\nnoise`};
  };
  const commands=[['node',['scripts/prepare-public.mjs']],build,...['a','b','c','d'].map(reader)];
  const {summaries,seconds}=await runChecks('.',commands,{limit:2,run});
  assert.deepEqual(events.slice(0,4),['start scripts/prepare-public.mjs','end scripts/prepare-public.mjs',`start ${build[1][0]}`,`end ${build[1][0]}`]);
  assert.equal(peak,2);
  // Reported in the listed order, whichever check finishes first.
  assert.deepEqual(summaries,commands.map(([,args])=>`[ok] ${args.find(arg=>/\.(?:mjs|py)$/.test(arg))}`));
  assert.equal(Object.keys(seconds).length,commands.length);
});
test('one failing check fails the preview after every other check has run',async()=>{
  const started=[];
  const run=async(tool,args)=>{
    started.push(args.at(-1));
    if(/[ac]\.py$/.test(args.at(-1)))throw Object.assign(new Error('Command failed'),{stderr:'details'});
    return {stdout:''};
  };
  await assert.rejects(runChecks('.',[build,...['a','b','c','d'].map(reader)],{limit:4,run}),error=>{
    assert.match(error.message,/scripts\/a\.py, scripts\/c\.py/);
    assert.deepEqual(error.failures.map(({cause})=>cause.stderr),['details','details']);
    return true;
  });
  assert.equal(started.length,5);
});
test('a failed build stops before the checks, and a list without a build is refused',async()=>{
  const started=[];
  const run=async(tool,args)=>{started.push(args.at(-1));throw new Error('Command failed');};
  await assert.rejects(runChecks('.',[build,reader('a')],{run}),/astro\.mjs/);
  assert.deepEqual(started,['build']);
  await assert.rejects(runChecks('.',[reader('a')],{run}),/do not include the site build/);
});
test('previews share one render unless pending technical editions make the snapshots differ',async()=>{
  const cases=[
    [{previews:false,newsPreview:false},0,[],'not-needed'],
    [{previews:true,newsPreview:false},0,['technical'],'checked'],
    [{previews:true,newsPreview:true},0,['technical'],'checked'],
    [{previews:true,newsPreview:true},2,['technical','news'],'checked'],
    [{previews:true,newsPreview:true},undefined,['technical','news'],'checked'],
    // An incomplete selection runs both.
    [{},2,['technical','news'],'checked'],
    [{previews:false,newsPreview:true},2,['technical','news'],'checked'],
  ];
  for(const [plan,technicalFixtureEditions,expected,outcome] of cases){
    const calls=[];
    const result=await runPreviews(plan,{technical:async()=>{calls.push('technical');return {technicalFixtureEditions};},news:async()=>{calls.push('news');return {};}});
    assert.deepEqual(calls,expected,JSON.stringify(plan));
    assert.equal(result.outcome,outcome);
  }
  const failure=async()=>{throw new Error('Render failed');};
  await assert.rejects(runPreviews({previews:true,newsPreview:true},{technical:failure}),/Render failed/);
  await assert.rejects(runPreviews({previews:true,newsPreview:true},{technical:async()=>({technicalFixtureEditions:1}),news:failure}),/Render failed/);
});
test('release titles and claims are compared with the sitemap and search data',async()=>{
  const base=await mkdtemp(join(tmpdir(),'translation-preview-output-'));
  const {records}=fixturePlan([report(item())]);
  const save=async(content,url='/es/digest/fixture/',title='Fixture')=>{
    await writeFile(join(base,'dist/sitemap.xml'),`<loc>https://youdozi.github.io${url}</loc>`);
    await writeFile(join(base,'dist/es/search-index.json'),JSON.stringify([{url:'/es/digest/fixture/',title,content}]));
  };
  try{
    await mkdir(join(base,'src/content/renewals'),{recursive:true});await mkdir(join(base,'dist/es'),{recursive:true});
    await writeFile(join(base,`src/content/renewals/${id}.json`),JSON.stringify({slug:'fixture'}));
    await save('One Two');await checkNewsOutput(base,records);
    // The shared last step runs the commands and this comparison.
    const ran=[],run=async(tool,args)=>{ran.push(args.at(-1));return {stdout:''};};
    await checkSnapshot(base,[build,reader('a')],records,{run});assert.deepEqual(ran,['build','scripts/a.py']);
    await save('One');await assert.rejects(checkSnapshot(base,[build,reader('a')],records,{run}),/claims missing/);
    await save('One');await assert.rejects(checkNewsOutput(base,records),/claims missing/);
    await save('One Two',undefined,'Other');await assert.rejects(checkNewsOutput(base,records),/title or claims/);
    await save('One Two','/es/digest/other/');await assert.rejects(checkNewsOutput(base,records),/sitemap/);
  }finally{await rm(base,{recursive:true,force:true});}
});
test('the technical preview keeps every news check and adds its own for pending editions',async()=>{
  assert.deepEqual(technicalCommands(0),checks);
  assert.deepEqual(technicalCommands(2),[...checks,['python3',['-B','scripts/check_technical_preview.py']]]);
  for(const name of ['translation-preview','technical-translation-preview']){
    const code=await readFile(new URL(`./${name}.mjs`,import.meta.url),'utf8');
    assert.equal(code.match(/=await checkSnapshot\(sandbox,(?:checks,plan|technicalCommands\(technical\.length\),news)\.records\)/g)?.length,1,name);
  }
});
test('a preview that cannot run exits with an error and reports no outcome',async()=>{
  // Other test files write posts and dist in this checkout while this one runs. The preview guards both, so use a copy.
  await project(async base=>{
    for(const path of ['package.json','scripts','src/lib','content/ci','.github/workflows','.pipeline/drafts'])await cp(new URL(`../${path}`,import.meta.url),join(base,path),{recursive:true});
    await rm(join(base,'node_modules'),{recursive:true});
    await symlink(fileURLToPath(new URL('../node_modules',import.meta.url)),join(base,'node_modules'),'dir');
    const output=join(base,'output'),empty=join(base,'empty');
    await mkdir(empty);await writeFile(output,'');
    // Without Git no snapshot can be made. An unknown base asks for every preview.
    const result=spawnSync(process.execPath,['scripts/ci-translation-preview.mjs'],{encoding:'utf8',
      cwd:base,env:{...process.env,PATH:empty,CI_BASE:'',GITHUB_OUTPUT:output}});
    assert.equal(result.status,1,result.stderr);
    assert.match(result.stderr,/^spawn git ENOENT$/m);
    assert.equal(await readFile(output,'utf8'),'');
  });
});
