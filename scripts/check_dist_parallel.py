"""Run independent read-only checks against the same finished Astro build."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import subprocess
import sys


def check(path):
    command = ['node'] if path.endswith('.mjs') else [sys.executable, '-B']
    result = subprocess.run([*command, path])
    if result.returncode:
        print(f'{Path(path).name} failed ({result.returncode})', file=sys.stderr)
    return result.returncode


if __name__ == '__main__':
    if not sys.argv[1:]:
        sys.exit('No checks specified')
    with ThreadPoolExecutor(max_workers=3) as pool:
        results = list(pool.map(check, sys.argv[1:]))
    sys.exit(1 if any(results) else 0)
