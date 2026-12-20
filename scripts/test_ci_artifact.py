import copy
from datetime import datetime, timedelta, timezone
from io import BytesIO
import os
import shutil
import subprocess
import sys
import tarfile
import tempfile
from pathlib import Path
import unittest
from unittest.mock import patch
from ci_artifact import find, read_proof, package_pages
from ci_artifact import eligible_pr, valid_evidence, site_digest, unpack


class ArtifactTest(unittest.TestCase):
    def test_only_merged_same_repository_pr_can_supply_artifacts(self):
        pr = {'merged_at': 'now', 'merge_commit_sha': 'merged',
              'head': {'repo': {'full_name': 'owner/blog'}},
              'base': {'ref': 'main', 'repo': {'full_name': 'owner/blog'}}}
        self.assertTrue(eligible_pr(pr, 'owner/blog', 'merged'))
        for field, value in [('merged_at', None), ('merge_commit_sha', 'old')]:
            changed = copy.deepcopy(pr); changed[field] = value
            self.assertFalse(eligible_pr(changed, 'owner/blog', 'merged'))
        pr['head']['repo']['full_name'] = 'fork/blog'
        self.assertFalse(eligible_pr(pr, 'owner/blog', 'merged'))

    def test_tree_attempt_workflow_and_success_must_match(self):
        run = {'id': 123, 'run_attempt': 2, 'conclusion': 'success', 'event': 'pull_request',
               'path': '.github/workflows/site-quality-gates.yml',
               'repository': {'full_name': 'owner/blog'}, 'head_repository': {'full_name': 'owner/blog'}}
        proof = {'schema': 1, 'repository': 'owner/blog', 'run_id': 123, 'run_attempt': 2,
                 'tree': 'tree', 'site_digest': 'a' * 64}
        self.assertTrue(valid_evidence(proof, run, 'owner/blog', 'tree'))
        for field, value in [('tree', 'old'), ('run_attempt', 1), ('run_id', 124), ('schema', 0)]:
            changed = {**proof, field: value}
            self.assertFalse(valid_evidence(changed, run, 'owner/blog', 'tree'))
        for field, value in [('conclusion', 'failure'), ('event', 'workflow_dispatch'), ('path', 'other.yml'),
                             ('head_repository', {'full_name': 'fork/blog'})]:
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
                   {'artifacts': [{'name': 'site-build-output', 'expired': False}]}]):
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
        run = {'id': 123, 'head_sha': 'head'}
        for expired, lifetime, reusable in [(True, 48, False), (False, 23, False), (False, 25, True)]:
            expires_at = (datetime.now(timezone.utc) + timedelta(hours=lifetime)).isoformat()
            artifacts = [{'name': 'site-build-output', 'expired': expired, 'expires_at': expires_at},
                         {'name': 'site-build-evidence', 'expired': False}]
            with patch('ci_artifact.api', side_effect=[[pr], {'workflow_runs': [run]}, {'artifacts': artifacts}]), \
                 patch('ci_artifact.read_proof', return_value={'site_digest': 'digest'}) as read, \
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


if __name__ == '__main__':
    unittest.main()
