#!/usr/bin/env node
import {execFileSync} from 'node:child_process';
import {existsSync, realpathSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

const repository = 'youdozi.github.io';
const owner = 'youdozi';
const workflowName = 'Site Quality Gates and Pages';
const requiredGate = 'build / build';
const postPath = /^src\/content\/posts\/(?:en|ko|zh-CN|ja|de|fr|ru|es|hi)\/(\d{4}-\d{2}-\d{2}-[a-z0-9-]+)\.md$/;
const assetPath = /^assets\/img\/architecture\/([a-zA-Z0-9-]+)\.(?:png|svg)$/;

const query = `query($owner:String!, $repo:String!, $number:Int!) {
  repository(owner:$owner, name:$repo) {
    ref(qualifiedName:"refs/heads/main") { target { oid } }
    pullRequest(number:$number) {
      state isDraft baseRefName baseRefOid headRefOid mergeable mergeStateStatus reviewDecision
      potentialMergeCommit { parents(first:2) { nodes { oid } } }
      files(first:100) { pageInfo { hasNextPage } nodes { path changeType } }
      reviewThreads(first:100) { pageInfo { hasNextPage } nodes { isResolved } }
      commits(last:1) { nodes { commit {
        oid
        statusCheckRollup {
          state
          contexts(first:100) {
            pageInfo { hasNextPage }
            nodes {
              __typename
              ... on CheckRun {
                name status conclusion isRequired(pullRequestNumber:$number)
                checkSuite { workflowRun { databaseId event workflow { name } } }
              }
              ... on StatusContext { context state isRequired(pullRequestNumber:$number) }
            }
          }
        }
      } } }
    }
  }
}`;

function publicationPaths(paths) {
  const topics = new Set(paths.map(path => path.match(postPath)?.[1]).filter(Boolean));
  return topics.size > 0 && paths.length === new Set(paths).size &&
    paths.every(path => postPath.test(path) || [...topics].some(topic => path.match(assetPath)?.[1]?.startsWith(topic + '-')));
}

export function checkPublishPr(repo, head, paths, {prepare = false} = {}) {
  const {pullRequest: pr, ref} = repo;
  const main = ref?.target.oid;
  const errors = [];
  const require = (condition, message) => { if (!condition) errors.push(message); };
  const complete = connection => connection?.pageInfo.hasNextPage === false;
  const commit = pr.commits.nodes[0]?.commit;
  const rollup = commit?.statusCheckRollup;
  const checks = rollup?.contexts.nodes ?? [];
  const workflow = check => check?.checkSuite?.workflowRun;
  const siteRun = check => workflow(check)?.event === 'pull_request' && workflow(check)?.workflow.name === workflowName;
  const gate = checks.find(check => check.name === requiredGate && check.isRequired && siteRun(check) && check.conclusion === 'SUCCESS');

  require(pr.state === 'OPEN' && !pr.isDraft && pr.baseRefName === 'main', 'Expected an open, ready PR targeting main');
  require(pr.headRefOid === head && commit?.oid === head, 'PR HEAD or CI commit differs from the expected SHA');
  const parents = pr.potentialMergeCommit?.parents.nodes.map(parent => parent.oid);
  require(main && pr.baseRefOid === main && parents?.[0] === main && parents[1] === head, 'PR or test merge is not based on current main');
  const files = pr.files?.nodes ?? [];
  const allowed = new Set(paths);
  require(publicationPaths(paths) && complete(pr.files) && files.length === allowed.size &&
    files.every(file => file.changeType === 'ADDED' && allowed.delete(file.path)), 'Changed files differ from the approved new post and asset list');
  const blockers = [];
  if (pr.mergeable !== 'MERGEABLE' || pr.mergeStateStatus !== 'CLEAN') blockers.push(`GitHub merge state is ${pr.mergeStateStatus}`);
  if (pr.reviewDecision !== null && pr.reviewDecision !== 'APPROVED') blockers.push(`Review decision is ${pr.reviewDecision}`);
  if (!complete(pr.reviewThreads) || !pr.reviewThreads.nodes.every(thread => thread.isResolved)) blockers.push('Unresolved threads or incomplete thread listing');
  if (!complete(rollup?.contexts) || rollup.state !== 'SUCCESS' || !gate) blockers.push('HEAD check listing or protected site gate is incomplete');
  for (const check of checks) {
    if (check.__typename === 'StatusContext' && check.state === 'SUCCESS') continue;
    if (check.__typename === 'CheckRun' && check.status === 'COMPLETED') {
      if (check.conclusion === 'SUCCESS') continue;
      // The Pages deploy job is push-only in this workflow.
      if (!check.isRequired && check.name === 'deploy' && check.conclusion === 'SKIPPED' &&
          siteRun(check) && workflow(check).databaseId === workflow(gate)?.databaseId) continue;
    }
    blockers.push(`Check ${check.name ?? check.context} is ${check.conclusion ?? check.state ?? check.status}`);
  }
  const result = {head, main, files: files.length, checks: checks.length, runId: gate && workflow(gate).databaseId, errors};
  if (prepare) {
    const runIds = [...new Set(checks.filter(siteRun).map(check => workflow(check).databaseId))];
    return {...result, ready: errors.length === 0 && blockers.length === 0, runIds, blockers};
  }
  errors.push(...blockers);
  return result;
}

if (process.argv[1] && existsSync(process.argv[1]) && fileURLToPath(import.meta.url) === realpathSync(process.argv[1])) {
  try {
    const prepare = process.argv[2] === '--prepare';
    const [number, head, ...paths] = process.argv.slice(prepare ? 3 : 2);
    if (!/^[1-9]\d*$/.test(number) || !/^[a-f0-9]{40}$/.test(head) || !publicationPaths(paths)) {
      throw new Error('Usage: node scripts/check_publish_pr.mjs [--prepare] PR_NUMBER EXPECTED_HEAD APPROVED_NEW_POST_PATH [APPROVED_PATH ...]');
    }
    const result = execFileSync('gh', ['api', 'graphql', '--hostname', 'github.com', '-f', `query=${query}`, '-f', `owner=${owner}`,
      '-f', `repo=${repository}`, '-F', `number=${number}`], {encoding: 'utf8', timeout: 15000});
    const snapshot = JSON.parse(result);
    if (snapshot.errors?.length) throw new Error(JSON.stringify(snapshot.errors));
    const report = checkPublishPr(snapshot.data.repository, head, paths, {prepare});
    console.log(JSON.stringify({pr: Number(number), ...report}, null, 2));
    if (report.errors.length) process.exitCode = 1;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
