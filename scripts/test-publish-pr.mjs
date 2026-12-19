import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtemp, rm, symlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {checkPublishPr} from './check_publish_pr.mjs';

test('CLI reports usage when invoked through a symlink from home', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'publish-pr-'));
  t.after(() => rm(dir, {recursive: true, force: true}));
  const script = join(dir, 'check.mjs');
  await symlink(new URL('./check_publish_pr.mjs', import.meta.url), script);
  const result = spawnSync(process.execPath, [script], {cwd: dir, encoding: 'utf8'});
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Usage:/);
});

const main = 'a'.repeat(40);
const head = 'b'.repeat(40);
const paths = [
  'src/content/posts/en/2026-12-19-new-post.md',
  'assets/img/architecture/2026-12-19-new-post-output.png',
  'assets/img/architecture/2026-12-19-new-post-zh-CN.svg',
];
const connection = nodes => ({nodes, pageInfo: {hasNextPage: false}});
const workflowRun = {databaseId: 123, event: 'pull_request', workflow: {name: 'Site Quality Gates and Pages'}};
const gate = {
  __typename: 'CheckRun', name: 'build / build', isRequired: true,
  status: 'COMPLETED', conclusion: 'SUCCESS', checkSuite: {workflowRun},
};

function fixture() {
  const checks = structuredClone([
    gate,
    {...gate, name: 'verify (search-desktop)', isRequired: false},
    {...gate, name: 'deploy', isRequired: false, conclusion: 'SKIPPED'},
  ]);
  return {
    ref: {target: {oid: main}},
    pullRequest: {
      state: 'OPEN', isDraft: false, baseRefName: 'main', baseRefOid: main, headRefOid: head,
      mergeable: 'MERGEABLE', mergeStateStatus: 'CLEAN', reviewDecision: 'APPROVED',
      potentialMergeCommit: {parents: {nodes: [{oid: main}, {oid: head}]}},
      files: connection(paths.map(path => ({path, changeType: 'ADDED'}))),
      reviewThreads: connection([{isResolved: true}]),
      commits: {nodes: [{commit: {oid: head, statusCheckRollup: {state: 'SUCCESS', contexts: connection(checks)}}}]},
    },
  };
}

test('accepts the approved additions and completed checks on the expected HEAD', () => {
  assert.deepEqual(checkPublishPr(fixture(), head, paths), {head, main, files: 3, checks: 3, runId: 123, errors: []});
});

test('prepares during CI with separate blockers and rechecks readiness in strict mode', () => {
  const repo = fixture();
  const pr = repo.pullRequest;
  pr.mergeStateStatus = 'BLOCKED';
  pr.reviewDecision = 'REVIEW_REQUIRED';
  pr.commits.nodes[0].commit.statusCheckRollup.contexts.nodes[0].conclusion = null;
  const prepared = checkPublishPr(repo, head, paths, {prepare: true});
  assert.equal(prepared.ready, false);
  assert.deepEqual(prepared.runIds, [123]);
  assert.deepEqual(prepared.errors, []);
  assert.match(prepared.blockers.join('\n'), /REVIEW_REQUIRED/);
  assert.deepEqual(checkPublishPr(repo, head, paths).errors, prepared.blockers);
  assert.match(checkPublishPr(repo, main, paths, {prepare: true}).errors.join('\n'), /CI commit differs/);
  assert.match(checkPublishPr(repo, head, paths.slice(0, 1), {prepare: true}).errors.join('\n'), /Changed files/);
});

for (const [description, change, error] of [
  ['changed HEAD', pr => { pr.headRefOid = 'c'.repeat(40); }, /CI commit differs/],
  ['stale CI', (pr, commit) => { commit.oid = main; }, /CI commit differs/],
  ['advanced main', (pr, commit, checks, repo) => { repo.ref.target.oid = head; }, /current main/],
  ['conflicts', pr => { pr.mergeable = 'CONFLICTING'; pr.mergeStateStatus = 'DIRTY'; }, /DIRTY/],
  ['changes requested', pr => { pr.reviewDecision = 'CHANGES_REQUESTED'; }, /CHANGES_REQUESTED/],
  ['unresolved thread', pr => { pr.reviewThreads.nodes[0].isResolved = false; }, /Unresolved threads/],
  ['incomplete file listing', pr => { pr.files.pageInfo.hasNextPage = true; }, /Changed files/],
  ['unexpected path', pr => { pr.files.nodes[1].path = '.github/workflows/new.yml'; }, /Changed files/],
  ['existing file change', pr => { pr.files.nodes[1].changeType = 'MODIFIED'; }, /Changed files/],
  ['missing required check', (pr, commit, checks) => { checks.shift(); }, /protected site gate/],
  ['incomplete check listing', (pr, commit) => { commit.statusCheckRollup.contexts.pageInfo.hasNextPage = true; }, /check listing/],
  ['failed optional check', (pr, commit, checks) => { checks[1].conclusion = 'FAILURE'; }, /search-desktop.*FAILURE/],
  ['pending optional check', (pr, commit, checks) => { checks[1].status = 'IN_PROGRESS'; checks[1].conclusion = null; }, /search-desktop.*IN_PROGRESS/],
  ['skipped optional browser check', (pr, commit, checks) => { checks[1].conclusion = 'SKIPPED'; }, /search-desktop.*SKIPPED/],
]) {
  test(`reports ${description}`, () => {
    const repo = fixture();
    const pr = repo.pullRequest;
    const commit = pr.commits.nodes[0].commit;
    change(pr, commit, commit.statusCheckRollup.contexts.nodes, repo);
    assert.match(checkPublishPr(repo, head, paths).errors.join('\n'), error);
  });
}
