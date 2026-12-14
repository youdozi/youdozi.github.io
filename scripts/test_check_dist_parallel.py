from pathlib import Path
import subprocess
import sys
import tempfile
import unittest


class ParallelChecks(unittest.TestCase):
    def test_failure_cannot_be_hidden_by_a_later_success(self):
        runner = Path(__file__).with_name('check_dist_parallel.py')
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root / 'ok.py').write_text("print('checked')")
            (root / 'fail.py').write_text("raise SystemExit(2)")
            for files, expected in [([], 1), (['ok.py'], 0), (['fail.py', 'ok.py'], 1)]:
                with self.subTest(files=files):
                    result = subprocess.run([sys.executable, runner.resolve(), *files], cwd=root,
                                            capture_output=True, text=True)
                    self.assertEqual(result.returncode, expected)
                    if files:
                        self.assertIn('checked', result.stdout)
                    if 'fail.py' in files:
                        self.assertIn('fail.py failed', result.stderr)
