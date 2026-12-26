import copy
from datetime import datetime, timedelta, timezone
import hashlib
from io import BytesIO
import json
import os
import shutil
import subprocess
import sys
import tarfile
import tempfile
from pathlib import Path
import unittest
from unittest.mock import patch
from zipfile import ZipFile
from ci_artifact import checked_render, find, read_proof, package_pages
from ci_artifact import eligible_pr, valid_evidence, site_digest, unpack


class ArtifactTest(unittest.TestCase):
    def test_only_merged_same_repository_pr_can_supply_artifacts(self):
        pr = {'merged_at': 'now', 'merge_commit_sha': 'merged',
              'head': {'repo': {'full_name': 'owner/blog'}},
              'base': {'ref': 'main', 'repo': {'full_name': 'owner/blog'}}}
        self.assertTrue(eligible_pr(pr, 'owner/blog', 'merged'))
        for field, value in [('merged_at', None), ('merge_commit_sha', 'old'), ('base', {**pr['base'], 'ref': 'develop'})]:
            changed = copy.deepcopy(pr); changed[field] = value
            self.assertFalse(eligible_pr(changed, 'owner/blog', 'merged'))
        pr['head']['repo']['full_name'] = 'fork/blog'
        self.assertFalse(eligible_pr(pr, 'owner/blog', 'merged'))

    def test_tree_run_workflow_and_success_must_match(self):
        run = {'id': 123, 'run_attempt': 2, 'conclusion': 'success', 'event': 'pull_request',
               'path': '.github/workflows/site-quality-gates.yml',
               'repository': {'full_name': 'owner/blog'}, 'head_repository': {'full_name': 'owner/blog'}}
        proof = {'schema': 1, 'repository': 'owner/blog', 'run_id': 123, 'run_attempt': 2,
                 'tree': 'tree', 'site_digest': 'a' * 64}
        self.assertTrue(valid_evidence(proof, run, 'owner/blog', 'tree'))
        for field, value in [('tree', 'old'), ('run_id', 124), ('schema', 0), ('repository', 'fork/blog'), ('site_digest', 'short')]:
            changed = {**proof, field: value}
            self.assertFalse(valid_evidence(changed, run, 'owner/blog', 'tree'))
        for field, value in [('conclusion', 'failure'), ('event', 'workflow_dispatch'), ('path', 'other.yml'),
                             ('repository', {'full_name': 'fork/blog'}), ('head_repository', {'full_name': 'fork/blog'})]:
            self.assertFalse(valid_evidence(proof, {**run, field: value}, 'owner/blog', 'tree'))

    def test_expired_or_unverifiable_archive_is_never_downloaded(self):
        with patch('ci_artifact.subprocess.run') as download:
            for artifact in [{'expired': True}, {'expired': False, 'digest': 'missing'},
                             {'digest': 'sha256:' + 'a' * 64, 'size_in_bytes': 2000000}]:
                self.assertIsNone(read_proof('owner/blog', artifact))
            download.assert_not_called()

    def test_missing_evidence_falls_back_instead_of_reusing_old_site(self):
        pr = {'merged_at': 'now', 'merge_commit_sha': 'merged',
              'head': {'sha': 'head', 'repo': {'full_name': 'owner/blog'}},
              'base': {'ref': 'main', 'repo': {'full_name': 'owner/blog'}}}
        run = {'id': 123, 'head_sha': 'head'}
        with patch('ci_artifact.api', side_effect=[[pr], {'workflow_runs': [run]},
                   {'total_count': 1, 'artifacts': [{'name': 'site-build-output', 'expired': False}]}]):
            self.assertEqual(find('owner/blog', 'merged', 'tree'), {'reuse': 'false'})

    def test_successful_run_for_another_head_cannot_supply_artifacts(self):
        pr = {'merged_at': 'now', 'merge_commit_sha': 'merged',
              'head': {'sha': 'head', 'repo': {'full_name': 'owner/blog'}},
              'base': {'ref': 'main', 'repo': {'full_name': 'owner/blog'}}}
        with patch('ci_artifact.api', side_effect=[[pr], {'workflow_runs': [{'id': 123, 'head_sha': 'old'}]}]) as requests:
            self.assertEqual(find('owner/blog', 'merged', 'tree'), {'reuse': 'false'})
            self.assertEqual(requests.call_count, 2)

    def test_pr_output_must_last_through_the_pages_artifact_window(self):
        pr = {'merged_at': 'now', 'merge_commit_sha': 'merged',
              'head': {'sha': 'head', 'repo': {'full_name': 'owner/blog'}},
              'base': {'ref': 'main', 'repo': {'full_name': 'owner/blog'}}}
        run = {'id': 123, 'head_sha': 'head', 'run_attempt': 1}
        for expired, lifetime, reusable in [(True, 48, False), (False, 23, False), (False, 25, True)]:
            expires_at = (datetime.now(timezone.utc) + timedelta(hours=lifetime)).isoformat()
            artifacts = [{'name': 'site-build-output', 'expired': expired, 'expires_at': expires_at},
                         {'name': 'site-build-evidence', 'expired': False}]
            with patch('ci_artifact.api', side_effect=[[pr], {'workflow_runs': [run]},
                       {'total_count': 2, 'artifacts': artifacts}]), \
                 patch('ci_artifact.read_proof', return_value={'site_digest': 'digest', 'run_attempt': 1}) as read, \
                 patch('ci_artifact.valid_evidence', return_value=True):
                self.assertEqual(find('owner/blog', 'merged', 'tree')['reuse'], str(reusable).lower())
                self.assertEqual(read.call_count, int(reusable))

    def test_file_names_hidden_files_and_bytes_are_bound_and_symlinks_rejected(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory); (root / 'index.html').write_text('checked')
            first = site_digest(root)
            (root / '.nojekyll').write_text('')
            self.assertNotEqual(first, site_digest(root))
            second = site_digest(root)
            (root / 'index.html').write_text('tampered')
            self.assertNotEqual(second, site_digest(root))
            (root / 'link').symlink_to(root / 'index.html')
            with self.assertRaises(ValueError): site_digest(root)

    def test_site_archive_preserves_the_digest_and_rejects_unsafe_members(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            original = root / 'original'
            original.mkdir()
            (original / 'index.html').write_text('checked')
            (original / '.nojekyll').touch()
            (original / 'image with spaces.png').write_bytes(b'\x89PNG\x00')
            archive = root / 'site.tar'
            with tarfile.open(archive, 'w') as site:
                site.add(original, arcname='.')
            unpack(archive, root / 'restored')
            self.assertEqual(site_digest(original), site_digest(root / 'restored'))

            pages = root / 'artifact.tar'
            package_pages(archive, pages, site_digest(original))
            unpack(pages, root / 'published')
            self.assertEqual(site_digest(original), site_digest(root / 'published'))
            pages.unlink()
            with tarfile.open(archive, 'w') as site:
                site.add(original, arcname='.')
                site.add(original / 'index.html', arcname='index.html')
            with self.assertRaisesRegex(ValueError, 'duplicate'):
                package_pages(archive, pages, site_digest(original))
            self.assertFalse(pages.exists())

            unsafe = [tarfile.TarInfo('../outside'), tarfile.TarInfo('/absolute'), tarfile.TarInfo('.github/workflow')]
            for kind in (tarfile.SYMTYPE, tarfile.LNKTYPE):
                link = tarfile.TarInfo('index.html')
                link.type, link.linkname = kind, '../outside'
                unsafe.append(link)
            for number, member in enumerate(unsafe):
                with self.subTest(member=member.name, kind=member.type):
                    with tarfile.open(archive, 'w') as site:
                        site.addfile(member, BytesIO())
                    with self.assertRaises(ValueError):
                        unpack(archive, root / f'rejected-{number}')
                    with self.assertRaisesRegex(ValueError, 'Unexpected path|only files'):
                        package_pages(archive, pages, site_digest(original))
                    self.assertFalse(pages.exists())
            self.assertFalse((root / 'outside').exists())

    @unittest.skipUnless(shutil.which('zstd'), 'requires zstd on PATH')
    def test_checked_archive_rejects_missing_changed_or_corrupt_files_and_other_trees(self):
        script = Path(__file__).resolve().with_name('ci_artifact.py')
        tree = subprocess.check_output(['git', 'rev-parse', 'HEAD^{tree}'], text=True).strip()
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            original = root / 'original'
            original.mkdir()
            (original / 'index.html').write_text('checked')
            image = original / 'unregistered.png'
            image.write_bytes(b'\x89PNG\x00')
            expected = site_digest(original)
            archive = root / 'site-dist.tar.zst'

            def pack():
                raw_tar = root / 'site.tar'
                with tarfile.open(raw_tar, 'w') as site:
                    site.add(original, arcname='.')
                subprocess.run(['zstd', '-qf', '--long=27', str(raw_tar), '-o', str(archive)], check=True)

            def verify(label, expected_tree=tree, pages=False):
                return subprocess.run(
                    [sys.executable, '-B', script, 'verify', '--artifact-dir', root, '--dist', root / label]
                    + (['--pages-tar', root / 'artifact.tar'] if pages else []),
                    env={**os.environ, 'EXPECTED_TREE': expected_tree, 'EXPECTED_DIGEST': expected},
                    capture_output=True,
                )

            self.assertNotEqual(verify('absent-archive').returncode, 0)
            pack()
            valid = verify('valid')
            self.assertEqual(valid.returncode, 0, valid.stderr)
            self.assertEqual((root / 'valid' / image.name).read_bytes(), image.read_bytes())
            self.assertIn(b'source tree changed', verify('other-tree', 'wrong').stderr)
            output = root / 'artifact.tar'
            self.assertNotEqual(verify('other', 'wrong', True).returncode, 0)
            self.assertFalse(output.exists())
            packaged = verify('unused', pages=True)
            self.assertEqual(packaged.returncode, 0, packaged.stderr)
            self.assertFalse((root / 'unused').exists())
            unpack(output, root / 'pages')
            self.assertEqual(site_digest(root / 'pages'), expected)
            output.unlink()
            archive.write_bytes(archive.read_bytes()[:-1])
            self.assertNotEqual(verify('broken', pages=True).returncode, 0)
            self.assertFalse(output.exists())
            self.assertNotEqual(verify('truncated').returncode, 0)
            image.write_bytes(b'\x89PNG\x01')
            pack()
            self.assertIn(b'site files changed', verify('changed').stderr)
            self.assertIn(b'site files changed', verify('tampered', pages=True).stderr)
            self.assertFalse(output.exists())
            image.unlink()
            pack()
            self.assertIn(b'site files changed', verify('missing-file').stderr)


def at(minute):
    return f'2026-12-26T01:{minute:02}:00Z'


class RerunTest(unittest.TestCase):
    """Follow a merged PR through find(), with GitHub's answers after each kind of re-run."""

    def setUp(self):
        self.pr = {'merged_at': at(50), 'merge_commit_sha': 'merged',
                   'head': {'sha': 'head', 'repo': {'full_name': 'owner/blog'}},
                   'base': {'ref': 'main', 'repo': {'full_name': 'owner/blog'}}}
        self.run_record = {'id': 123, 'head_sha': 'head', 'run_attempt': 1, 'conclusion': 'success',
                           'event': 'pull_request', 'path': '.github/workflows/site-quality-gates.yml',
                           'repository': {'full_name': 'owner/blog'}, 'head_repository': {'full_name': 'owner/blog'}}
        self.jobs, self.artifacts, self.archives, self.requests = {}, [], {}, []
        self.unlisted = 0

    def attempt(self, number, rendered, render='success', required='success'):
        """Add an attempt. `rendered` is the minute its render job started; a carried job keeps the old one."""
        self.run_record.update(run_attempt=number, conclusion=required)
        shared = {'run_id': 123, 'run_attempt': number, 'head_sha': 'head'}
        self.jobs[number] = [
            {**shared, 'name': 'render', 'conclusion': render, 'started_at': at(rendered), 'completed_at': at(rendered + 2)},
            {**shared, 'name': 'regression (units)', 'conclusion': required, 'started_at': at(number * 10), 'completed_at': at(number * 10 + 3)},
            {**shared, 'name': 'build / build', 'conclusion': required, 'started_at': at(number * 10 + 4), 'completed_at': at(number * 10 + 5)}]

    def upload(self, attempt, rendered, **proof):
        """Add the two outputs that the render job of this attempt left."""
        proof = {'schema': 1, 'repository': 'owner/blog', 'run_id': 123, 'run_attempt': attempt, 'commit': 'merge',
                 'tree': 'tree', 'site_digest': str(attempt) * 64, **proof}
        archive = BytesIO()
        with ZipFile(archive, 'w') as zipped:
            zipped.writestr('site-build-evidence.json', json.dumps(proof))
        for name in ('site-build-evidence', 'site-build-output'):
            number = len(self.artifacts) + 1
            self.archives[number] = archive.getvalue()
            self.artifacts.append({
                'id': number, 'name': name, 'expired': False, 'size_in_bytes': len(archive.getvalue()),
                'digest': 'sha256:' + hashlib.sha256(archive.getvalue()).hexdigest(), 'created_at': at(rendered + 1),
                'expires_at': (datetime.now(timezone.utc) + timedelta(days=30)).isoformat(),
                'workflow_run': {'id': 123, 'head_sha': 'head', 'repository_id': 7, 'head_repository_id': 7}})

    def api(self, path):
        self.requests.append(path)
        if path.endswith('/commits/merged/pulls'):
            return [self.pr]
        if '/workflows/' in path:
            return {'workflow_runs': [run for run in [self.run_record] if run['conclusion'] == 'success']}
        if '/runs/123/artifacts' in path:
            return {'total_count': len(self.artifacts) + self.unlisted, 'artifacts': self.artifacts}
        jobs = self.jobs[int(path.split('/attempts/')[1].split('/')[0])]
        return {'total_count': len(jobs), 'jobs': jobs}

    def download(self, command, stdout, check):
        stdout.write(self.archives[int(command[2].split('/')[-2])])

    def find(self):
        self.requests = []
        with patch('ci_artifact.api', side_effect=self.api), patch('ci_artifact.subprocess.run', side_effect=self.download):
            return find('owner/blog', 'merged', 'tree')

    def assertRebuilds(self):
        self.assertEqual(self.find(), {'reuse': 'false'})

    def assertReuses(self, attempt):
        self.assertEqual(self.find(), {'reuse': 'true', 'run_id': '123', 'tree': 'tree', 'site_digest': str(attempt) * 64})

    def only_tests_rerun(self, attempts=2):
        self.attempt(1, 10, required='failure')
        self.upload(1, 10)
        for number in range(2, attempts + 1):
            self.attempt(number, 10, required='success' if number == attempts else 'failure')

    def test_first_attempt_is_reused_without_reading_jobs(self):
        self.attempt(1, 10)
        self.upload(1, 10)
        self.assertReuses(1)
        self.assertFalse([path for path in self.requests if '/attempts/' in path])

    def test_failed_run_is_not_reused(self):
        self.attempt(1, 10, required='failure')
        self.upload(1, 10)
        self.assertRebuilds()

    def test_site_is_reused_after_only_the_failed_tests_ran_again(self):
        self.only_tests_rerun()
        self.assertReuses(1)

    def test_site_is_reused_after_several_test_reruns(self):
        self.only_tests_rerun(attempts=4)
        self.assertReuses(1)

    def test_failed_render_is_replaced_by_the_output_of_its_rerun(self):
        self.attempt(1, 10, render='failure', required='failure')
        self.attempt(2, 20)
        self.upload(2, 20)
        self.assertReuses(2)

    def test_output_of_a_failed_render_is_never_reused(self):
        # The render job can fail after its uploads, and its rerun may not leave outputs.
        self.attempt(1, 10, render='failure', required='failure')
        self.upload(1, 10)
        self.attempt(2, 20)
        self.assertRebuilds()
        self.upload(2, 20)
        self.assertRebuilds()

    def test_full_rerun_needs_one_unambiguous_output(self):
        self.attempt(1, 10)
        self.upload(1, 10)
        self.attempt(2, 20)
        self.assertRebuilds()  # Only the replaced output is left.
        self.upload(2, 20)
        self.assertRebuilds()  # Both outputs are left.
        del self.artifacts[0]
        self.assertRebuilds()  # The new evidence is alone, but both sites are left.
        del self.artifacts[0]
        self.assertReuses(2)  # GitHub removed the replaced outputs, as in a re-run of all jobs.
        self.upload(1, 10)
        del self.artifacts[-1]
        self.assertRebuilds()  # The new site is alone, but both evidence files are left.

    def test_incomplete_artifact_list_is_refused(self):
        self.attempt(1, 10)
        self.upload(1, 10)
        self.unlisted = 1
        self.assertRebuilds()

    def test_mixed_outputs_of_two_attempts_are_ambiguous(self):
        self.only_tests_rerun()
        self.upload(2, 20)
        for extra in ('site-build-evidence', 'site-build-output'):
            with self.subTest(extra=extra):
                kept = self.artifacts
                self.artifacts = kept[:2] + [item for item in kept[2:] if item['name'] == extra]
                self.assertRebuilds()
                self.artifacts = kept

    def test_render_repeated_between_two_test_reruns_is_not_the_first_one(self):
        self.attempt(1, 10, required='failure')
        self.upload(1, 10)
        self.attempt(2, 20, required='failure')
        self.attempt(3, 20)
        self.assertRebuilds()

    def test_expired_or_damaged_outputs_are_not_reused_after_a_rerun(self):
        self.only_tests_rerun()
        for index, field, value in [
                (0, 'expired', True), (1, 'expired', True), (1, 'expires_at', None),
                (1, 'expires_at', (datetime.now(timezone.utc) + timedelta(hours=23)).isoformat()), (0, 'digest', None)]:
            with self.subTest(index=index, field=field):
                original = self.artifacts[index][field]
                self.artifacts[index][field] = value if field != 'digest' else 'missing'
                self.assertRebuilds()
                self.artifacts[index][field] = original
        self.archives[1] = self.archives[1][:-1]
        with self.assertRaisesRegex(ValueError, 'digest mismatch'):  # main() turns this into a new build.
            self.find()

    def test_other_commit_tree_or_fork_is_not_reused_after_a_rerun(self):
        def set_in(target, field, value):
            target[field] = value

        for label, change in {
                'head': lambda: set_in(self.run_record, 'head_sha', 'other'),
                'fork run': lambda: set_in(self.run_record, 'head_repository', {'full_name': 'fork/blog'}),
                'fork pull request': lambda: set_in(self.pr['head'], 'repo', {'full_name': 'fork/blog'}),
                'other merge': lambda: set_in(self.pr, 'merge_commit_sha', 'other'),
                'artifact head': lambda: set_in(self.artifacts[1]['workflow_run'], 'head_sha', 'other'),
                'artifact fork': lambda: set_in(self.artifacts[1]['workflow_run'], 'head_repository_id', 8),
                'artifact without repository': lambda: self.artifacts[1].update(workflow_run={'id': 123, 'head_sha': 'head'}),
                'artifact run': lambda: set_in(self.artifacts[0]['workflow_run'], 'id', 124),
                'artifact without origin': lambda: set_in(self.artifacts[0], 'workflow_run', None)}.items():
            with self.subTest(label):
                self.setUp()
                self.only_tests_rerun()
                self.assertReuses(1)
                change()
                self.assertRebuilds()
        for proof in ({'tree': 'other'}, {'run_id': 124}, {'repository': 'fork/blog'}, {'run_attempt': 3},
                      {'run_attempt': 0}, {'run_attempt': None}, {'run_attempt': True}, {'run_attempt': '1'}):
            with self.subTest(proof=proof):
                self.setUp()
                self.attempt(1, 10, required='failure')
                self.attempt(2, 10)
                self.upload(1, 10, **proof)
                self.assertRebuilds()

    def test_job_records_that_do_not_prove_the_same_render_are_refused(self):
        def edit(attempt, name, **values):
            next(job for job in self.jobs[attempt] if job['name'] == name).update(values)

        for label, change in {
                'started again': lambda: edit(2, 'render', started_at=at(11)),
                'completed again': lambda: edit(2, 'render', completed_at=at(13)),
                'no times': lambda: [edit(n, 'render', started_at=None, completed_at=None) for n in (1, 2)],
                'render skipped': lambda: edit(2, 'render', conclusion='skipped'),
                'sealed render failed': lambda: edit(1, 'render', conclusion='failure'),
                'required failed': lambda: edit(2, 'build / build', conclusion='failure'),
                'required before render': lambda: edit(2, 'build / build', started_at=at(9)),
                'other head': lambda: edit(2, 'render', head_sha='other'),
                'other run': lambda: edit(1, 'render', run_id=124),
                'other attempt': lambda: edit(2, 'render', run_attempt=1),
                'render missing': lambda: self.jobs[2].pop(0),
                'required missing': lambda: self.jobs[2].pop(),
                'render twice': lambda: self.jobs[2].append(dict(self.jobs[2][0])),
                'uploaded before render': lambda: self.artifacts[1].update(created_at=at(9)),
                'uploaded after render': lambda: self.artifacts[0].update(created_at=at(20)),
                'no upload time': lambda: self.artifacts[1].pop('created_at')}.items():
            with self.subTest(label):
                self.setUp()
                self.only_tests_rerun()
                self.assertReuses(1)
                change()
                self.assertRebuilds()

    def test_incomplete_job_list_is_refused(self):
        self.only_tests_rerun()
        proof = {'run_attempt': 1}
        with patch('ci_artifact.api', side_effect=lambda path: {**self.api(path), 'total_count': 101}):
            self.assertFalse(checked_render(proof, self.run_record, 'owner/blog', self.artifacts))
        with patch('ci_artifact.api', side_effect=self.api):
            self.assertTrue(checked_render(proof, self.run_record, 'owner/blog', self.artifacts))

    def test_failed_lookup_builds_again(self):
        script = Path(__file__).resolve().with_name('ci_artifact.py')
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            gh = root / 'gh'
            # A request can fail, answer in another shape, or name a pull request whose fork was deleted.
            for number, answer in enumerate(('exit 1', 'echo broken', 'echo "[1]"', 'echo \'[{"merged_at": "now", "merge_commit_sha": '
                                             '"\'"$(git rev-parse HEAD)"\'", "base": {"ref": "main"}, "head": {"repo": null}}]\'')):
                with self.subTest(answer=answer):
                    output = root / f'output-{number}'
                    gh.write_text(f'#!/bin/sh\n{answer}\n')
                    gh.chmod(0o755)
                    result = subprocess.run([sys.executable, '-B', script, 'find'], capture_output=True, text=True, env={
                        **os.environ, 'PATH': f'{root}{os.pathsep}{os.environ["PATH"]}', 'GITHUB_REPOSITORY': 'owner/blog',
                        'GITHUB_OUTPUT': str(output)})
                    self.assertEqual(result.returncode, 0, result.stderr)
                    self.assertIn('Could not check the PR site', result.stdout)
                    self.assertEqual(output.read_text(), 'reuse=false\n')

    def test_job_names_are_the_ones_in_the_workflow(self):
        workflow = (Path(__file__).resolve().parents[1] / '.github/workflows/site-quality-gates.yml').read_text()
        self.assertIn('\n  render:\n    outputs:\n', workflow)
        self.assertIn('\n    name: build / build\n', workflow)


if __name__ == '__main__':
    unittest.main()
