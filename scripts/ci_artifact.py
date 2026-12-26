"""Promote only checked site files from a successful same-repository PR run."""
import argparse
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
import hashlib
import json
import os
import re
from pathlib import Path
import stat
import subprocess
import tarfile
import tempfile
import time
from zipfile import ZipFile

WORKFLOW = '.github/workflows/site-quality-gates.yml'
RENDER_JOB, REQUIRED_JOB = 'render', 'build / build'


def git(*args):
    return subprocess.check_output(['git', *args], text=True).strip()


def site_digest(root):
    root = Path(root)
    rows = []
    for path in sorted(root.rglob('*')):
        mode = path.lstat().st_mode
        if stat.S_ISLNK(mode):
            raise ValueError('Site artifacts must not contain symlinks')
        if stat.S_ISREG(mode):
            relative = path.relative_to(root)
            if any(part in ('.git', '.github') for part in relative.parts):
                raise ValueError('Repository metadata in site artifact')
            rows.append([relative.as_posix(), hashlib.sha256(path.read_bytes()).hexdigest()])
    if not rows or not (root / 'index.html').is_file():
        raise ValueError('Site artifact is empty or lacks index.html')
    return rows_digest(rows)


def rows_digest(rows):
    return hashlib.sha256(json.dumps(rows, separators=(',', ':'), ensure_ascii=True).encode()).hexdigest()


def checked_member(member):
    if member.type not in (tarfile.REGTYPE, tarfile.AREGTYPE, tarfile.DIRTYPE) or member.sparse is not None:
        raise ValueError('Site archive must contain only files and directories')
    if member.name.startswith('/') or any(part in ('..', '.git', '.github') for part in member.name.split('/')):
        raise ValueError(f'Unexpected path in site archive: {member.name}')


def extract_site(stream, root):
    def site_member(member, _directory):
        checked_member(member)
        return member.replace(uid=None, gid=None, uname=None, gname=None,
                              mode=0o755 if member.isdir() else 0o644)

    root.mkdir()
    with tarfile.open(fileobj=stream, mode='r|*') as site:
        site.extractall(root, filter=site_member)


@contextmanager
def decoded(archive):
    if archive.suffix != '.zst':
        with archive.open('rb') as stream:
            yield stream
        return

    with subprocess.Popen(['zstd', '-dc', '--', str(archive)], stdout=subprocess.PIPE) as decoder:
        with decoder.stdout as stream:
            yield stream
            # Check the entire compressed stream even if tar stopped at its end marker.
            while stream.read(1024 * 1024):
                pass
        if decoder.wait():
            raise ValueError('Could not decompress checked site archive')


def unpack(archive, root):
    with decoded(archive) as stream:
        extract_site(stream, root)


class HashingReader:
    def __init__(self, stream):
        self.stream = stream
        self.digest = hashlib.sha256()

    def read(self, size):
        chunk = self.stream.read(size)
        self.digest.update(chunk)
        return chunk


def package_pages(archive, output, expected):
    # Rebuild headers so no untrusted link, mode or extended metadata reaches Pages.
    files = {}
    directories = set()
    with tempfile.NamedTemporaryFile(dir=output.parent) as temp:
        with decoded(archive) as stream, tarfile.open(fileobj=stream, mode='r|*', bufsize=65536) as source, \
                tarfile.open(fileobj=temp, mode='w', format=tarfile.GNU_FORMAT) as pages:
            for member in source:
                checked_member(member)
                path = Path(member.name)
                if path in files or path in directories or not member.name or '\\' in member.name:
                    raise ValueError(f'Invalid or duplicate site path: {path}')
                entry = tarfile.TarInfo('.' if path == Path('.') else './' + path.as_posix())
                if member.isdir():
                    directories.add(path)
                    entry.type, entry.mode = tarfile.DIRTYPE, 0o755
                    pages.addfile(entry)
                    continue
                entry.size = member.size
                with source.extractfile(member) as data:
                    reader = HashingReader(data)
                    pages.addfile(entry, reader)
                    files[path] = reader.digest.hexdigest()
        if Path('.') in files or any(parent in files for path in files.keys() | directories for parent in path.parents):
            raise ValueError('Conflicting paths in checked archive')
        # Same component ordering as sorted(Path.rglob(...)) in site_digest.
        rows = [[path.as_posix(), files[path]] for path in sorted(files)]
        if Path('index.html') not in files or rows_digest(rows) != expected:
            raise ValueError('Checked site files changed; refusing deployment')
        temp.flush()
        os.link(temp.name, output)


def api(path):
    return json.loads(subprocess.check_output(['gh', 'api', path], text=True))


def eligible_pr(pr, repository, sha):
    return (pr.get('merged_at') and pr.get('merge_commit_sha') == sha
            and pr.get('base', {}).get('ref') == 'main'
            and pr.get('head', {}).get('repo', {}).get('full_name') == repository
            and pr.get('base', {}).get('repo', {}).get('full_name') == repository)


def timestamp(value):
    return datetime.fromisoformat(value.replace('Z', '+00:00')) if isinstance(value, str) else None


def checked_render(proof, run, repository, artifacts):
    """Tell whether the latest attempt checked the render job that sealed this proof.

    Re-running failed jobs raises the run attempt, but a successful render job is not repeated. GitHub lists it
    again in the new attempt with its original start and completion times. A repeated render has new times.
    """
    sealed, latest = proof.get('run_attempt'), run.get('run_attempt')
    if type(sealed) is not int or type(latest) is not int or not 1 <= sealed <= latest:
        return False
    if sealed == latest:
        return True

    def attempt_jobs(attempt):
        listing = api(f'repos/{repository}/actions/runs/{run["id"]}/attempts/{attempt}/jobs?per_page=100')
        jobs = listing['jobs']
        if listing['total_count'] != len(jobs):
            return None
        found = []
        for name in (RENDER_JOB, REQUIRED_JOB):
            named = [job for job in jobs if job.get('name') == name]
            if len(named) != 1 or any(named[0].get(key) != value for key, value in [
                    ('run_id', run['id']), ('run_attempt', attempt), ('head_sha', run.get('head_sha'))]):
                return None
            found.append(named[0])
        return found

    before, now = attempt_jobs(sealed), attempt_jobs(latest)
    if not before or not now:
        return False
    render, (same_render, required) = before[0], now
    if any(job.get('conclusion') != 'success' for job in (render, same_render, required)):
        return False
    started, completed, checked = map(timestamp, (render.get('started_at'), render.get('completed_at'),
                                                  required.get('started_at')))
    if (not started or not completed or not checked or not started <= completed <= checked
            or same_render.get('started_at') != render['started_at']
            or same_render.get('completed_at') != render['completed_at']):
        return False
    for artifact in artifacts:
        source, created = artifact.get('workflow_run') or {}, timestamp(artifact.get('created_at'))
        if (source.get('id') != run['id'] or source.get('head_sha') != run.get('head_sha')
                or not source.get('repository_id') or source.get('head_repository_id') != source['repository_id']
                or not created or not started <= created <= completed):
            return False
    return True


def valid_evidence(proof, run, repository, tree):
    return (isinstance(proof, dict) and proof.get('schema') == 1 and proof.get('repository') == repository
            and proof.get('run_id') == run['id'] and proof.get('tree') == tree
            and bool(re.fullmatch(r'[a-f0-9]{64}', proof.get('site_digest', '')))
            and run.get('conclusion') == 'success' and run.get('event') == 'pull_request'
            and run.get('path') == WORKFLOW
            and run.get('repository', {}).get('full_name') == repository
            and run.get('head_repository', {}).get('full_name') == repository)


def read_proof(repository, artifact):
    if artifact.get('expired') or artifact.get('size_in_bytes', 0) > 1048576 or not re.fullmatch(r'sha256:[a-f0-9]{64}', artifact.get('digest', '')):
        return None
    with tempfile.TemporaryFile() as archive:
        subprocess.run(['gh', 'api', f'repos/{repository}/actions/artifacts/{artifact["id"]}/zip'],
                       stdout=archive, check=True)
        archive.seek(0)
        if hashlib.file_digest(archive, 'sha256').hexdigest() != artifact['digest'].split(':')[1]:
            raise ValueError('Evidence archive digest mismatch')
        archive.seek(0)
        with ZipFile(archive) as zipped:
            if zipped.namelist() != ['site-build-evidence.json']:
                raise ValueError('Unexpected evidence archive contents')
            if zipped.getinfo('site-build-evidence.json').file_size > 16384:
                raise ValueError('Oversized evidence')
            return json.loads(zipped.read('site-build-evidence.json'))


def find(repository, sha, tree):
    # Leave the push run its Pages artifact lifetime to finish using the PR output.
    usable_until = datetime.now(timezone.utc) + timedelta(days=1)
    for pr in api(f'repos/{repository}/commits/{sha}/pulls'):
        if not eligible_pr(pr, repository, sha):
            continue
        head = pr['head']['sha']
        runs = api(f'repos/{repository}/actions/workflows/site-quality-gates.yml/runs?event=pull_request&head_sha={head}&status=success&per_page=20')['workflow_runs']
        for run in runs:
            if run.get('head_sha') != head:
                continue
            listing = api(f'repos/{repository}/actions/runs/{run["id"]}/artifacts?per_page=100')
            artifacts = listing['artifacts']
            if listing['total_count'] != len(artifacts):
                continue
            sites = [a for a in artifacts if a['name'] == 'site-build-output' and not a['expired']]
            evidence = [a for a in artifacts if a['name'] == 'site-build-evidence' and not a['expired']]
            # Attempts that both rendered can leave several outputs. Do not guess which one was checked.
            if len(sites) != 1 or len(evidence) != 1:
                continue
            expires_at = sites[0].get('expires_at')
            if not isinstance(expires_at, str) or datetime.fromisoformat(expires_at.replace('Z', '+00:00')) <= usable_until:
                continue
            proof = read_proof(repository, evidence[0])
            if (proof and valid_evidence(proof, run, repository, tree)
                    and checked_render(proof, run, repository, [*sites, *evidence])):
                return {'reuse': 'true', 'run_id': str(run['id']), 'tree': tree, 'site_digest': proof['site_digest']}
    return {'reuse': 'false'}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('command', choices=['seal', 'find', 'verify', 'unpack'])
    parser.add_argument('--dist', type=Path, default=Path('dist'))
    parser.add_argument('--output', type=Path)
    parser.add_argument('--archive', type=Path)
    parser.add_argument('--artifact-dir', type=Path)
    parser.add_argument('--pages-tar', type=Path)
    args = parser.parse_args()
    if args.artifact_dir:
        candidates = [args.artifact_dir / name for name in ('site-dist.tar.zst', 'site-dist.tar.gz')]
        archives = [archive for archive in candidates if archive.is_file()]
        if args.archive or len(archives) != 1:
            parser.error('--artifact-dir must contain exactly one checked site archive')
        args.archive = archives[0]
    if args.command == 'unpack':
        if not args.archive:
            parser.error('unpack requires --archive')
        unpack(args.archive, args.dist)
        return
    tree = git('rev-parse', 'HEAD^{tree}')
    if args.command == 'seal':
        proof = {'schema': 1, 'repository': os.environ['GITHUB_REPOSITORY'],
                 'run_id': int(os.environ['GITHUB_RUN_ID']), 'run_attempt': int(os.environ['GITHUB_RUN_ATTEMPT']),
                 'commit': git('rev-parse', 'HEAD'), 'tree': tree, 'site_digest': site_digest(args.dist)}
        args.output.write_text(json.dumps(proof) + '\n')
    elif args.command == 'verify':
        if tree != os.environ['EXPECTED_TREE']:
            raise SystemExit('Checked site source tree changed; refusing deployment')
        if args.pages_tar:
            if not args.archive:
                parser.error('--pages-tar requires a checked archive')
            package_pages(args.archive, args.pages_tar, os.environ['EXPECTED_DIGEST'])
            print('Verified and packaged checked site for the exact merged source tree')
            return
        if args.archive:
            start = time.perf_counter()
            unpack(args.archive, args.dist)
            print(f'Extracted checked site in {time.perf_counter() - start:.2f}s')
        start = time.perf_counter()
        if site_digest(args.dist) != os.environ['EXPECTED_DIGEST']:
            raise SystemExit('Checked site files changed; refusing deployment')
        print(f'Checked site file digest in {time.perf_counter() - start:.2f}s')
        print('Verified checked site files and exact merged source tree')
    else:
        try:
            result = find(os.environ['GITHUB_REPOSITORY'], git('rev-parse', 'HEAD'), tree)
        except Exception as error:
            # Unavailable or malformed evidence cannot authorize reuse; perform a new complete build.
            print(f'Could not check the PR site: {type(error).__name__}')
            result = {'reuse': 'false'}
        with open(os.environ['GITHUB_OUTPUT'], 'a') as output:
            for key, value in result.items():
                output.write(f'{key}={value}\n')
        print('Reuse checked PR site' if result['reuse'] == 'true' else 'No matching trusted artifact; build and verify normally')


if __name__ == '__main__':
    main()
