import subprocess
import sys
import tempfile
import unittest
from pathlib import Path


class SiteLinks(unittest.TestCase):
    def test_shared_targets_still_check_each_fragment_and_relative_base(self):
        script = Path(__file__).with_name('check_site.py').resolve()
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root / 'src/lib').mkdir(parents=True)
            (root / 'src/lib/locales.json').write_text('{"locales":["en","ko"]}')
            for lang in ('en', 'ko'):
                page = root / 'dist' / lang
                page.mkdir(parents=True)
                (page / 'search-index.json').write_text('[]')
                (page / 'index.html').write_text(
                    f'<html lang="{lang}"><link rel="canonical" href="/{lang}/">'
                    '<h1 id="title">Title</h1><a href="/en/#title">OK</a>'
                    '<a href="/en/#missing">Broken</a><img src="local.svg"></html>')
            (root / 'dist/en/local.svg').touch()
            (root / 'dist/favicon.ico').write_bytes((script.parent.parent / 'public/favicon.ico').read_bytes())
            result = subprocess.run([sys.executable, '-B', script], cwd=root,
                                    text=True, capture_output=True)
            self.assertEqual(result.returncode, 1)
            self.assertEqual(result.stdout.count('missing anchor /en/#missing'), 2)
            self.assertIn('ko/index.html: missing target local.svg', result.stdout)
            self.assertEqual(result.stdout.count('[error]'), 3)
