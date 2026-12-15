#!/usr/bin/env python3
"""Run the WebClient and WebTestClient tests from the paired published articles."""
from pathlib import Path
import os
import re
import shutil
import subprocess
import sys
import tempfile
from xml.etree import ElementTree
from build_example_archives import extract_example


def main():
    if not shutil.which('gradle'):
        raise SystemExit('Gradle is required; use JDK 17 and a compatible Gradle 8.x release.')
    env=os.environ.copy()
    if sys.platform=='darwin':
        env['JAVA_HOME']=subprocess.check_output(['/usr/libexec/java_home','-v','17'],text=True).strip()
    test_counts={'ExternalApiTest': 8, 'GreetingEndpointTest': 2}
    examples=[]
    for language in ('en','ko'):
        article=Path(f'src/content/posts/{language}/2023-09-19-springboot-test-webclient.md').read_text()
        files=dict(re.findall(r'^### `(src/test/java/[^\n`]+)`\n\n```java\n([\s\S]*?)\n```',article,re.M))
        files['build.gradle']=re.findall(r'```groovy\n([\s\S]*?)\n```',article)[0]
        examples.append(files)
    if examples[0] != examples[1]:
        raise SystemExit('English and Korean WebClient code and build files must match.')
    with tempfile.TemporaryDirectory(prefix='youdozi-webclient-') as directory:
        root=Path(directory)
        extract_example('2023-09-19-springboot-test-webclient',root,examples[0])
        subprocess.run(['gradle','-p',directory,'--no-daemon','test'],env=env,check=True,timeout=240)
        suites=[ElementTree.parse(path).getroot() for path in (root/'build/test-results/test').glob('TEST-*.xml')]
        tests={suite.get('name'):int(suite.get('tests','0')) for suite in suites}
        unsuccessful=sum(int(suite.get(key,'0')) for suite in suites for key in ('failures','errors','skipped'))
        if tests != test_counts or unsuccessful:
            raise SystemExit(f'Expected {test_counts} passing published tests; got {tests} and {unsuccessful} unsuccessful.')
        print('[ok] Eight WebClient response contracts and two WebTestClient endpoint tests passed from both editions.')

if __name__=='__main__':main()
