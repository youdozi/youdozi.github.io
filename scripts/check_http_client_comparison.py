#!/usr/bin/env python3
"""Execute paired source-derived RestClient/WebClient ZIP contracts on loopback HTTP."""
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
from build_example_archives import catalog, extract_example

KEY = '2026-10-31-webclient-restclient-comparison'
COMMAND = 'gradle --no-daemon --console=plain -q clean run'
GRADLE_TIMEOUT = 240
EXPECTED = '''before-rest-terminal=0
rest=hello
before-subscribe=1
web=hello
after-first-subscribe=2
web-again=hello
after-second-subscribe=3
rest-404=404
web-404=404
rest-503=503
web-503=503
requests=7'''

GRADLE_FAILURE_CLUES = (
    ('Dependency resolution error', r'(?:> +)?Could not (?:resolve|find|download) '),
    ('Repository request failed', r"(?:> +)?Could not (?:GET|HEAD) '"),
    ('Repository request timed out', r'(?:> +)?(?i:read|connect|connection) timed out\b'),
    ('TLS certificate validation error', r'(?:> +)?(?:PKIX path building failed|unable to find valid certification path|'
     r'(?:\S*\.)?SunCertPathBuilderException: unable to find valid certification path)\b'),
    ('TLS handshake error', r"(?:> +)?(?:The server may not support the client's requested TLS protocol versions"
     r'|Remote host terminated the handshake)\b'),
    ('DNS resolution error', r'(?:> +)?(?:Temporary failure in name resolution|Name or service not known)\b'),
    ('Java compilation failed', r'(?:> +)?Compilation failed\b'),
    ('Java process exited unsuccessfully', r"(?:> +)?Process 'command '[^\n]*'' finished with non-zero exit value "),
    ('Java main class could not be loaded', r'Error: Could not find or load main class\b'),
)
PUBLIC_DEPENDENCIES = ('org.springframework:spring-framework-bom', 'org.springframework:spring-webflux')
GRADLE_DEPENDENCY = re.compile(
    r'^[ \t]*(?:> +)?Could not (?:(?:resolve|find) |download [^\r\n]+? \()('
    + '|'.join(map(re.escape, PUBLIC_DEPENDENCIES)) + r')(?::[^\s:)]+)?\.?\)?[ \t]*\r?$', re.M
)
REPOSITORY_STATUS = re.compile(
    r"^[ \t]*(?:> +)?Could not (?:GET|HEAD) 'https?://[^\r\n]*?'\. "
    r'Received status code ([1-5][0-9]{2}) from server(?=[:. \t\r]|$)', re.M
)
GRADLE_TASK = re.compile(
    r"^(?:> Task (:(?:clean|compileJava|processResources|classes|run)) FAILED[ \t]*$"
    r"|Execution failed for task '(:(?:clean|compileJava|processResources|classes|run))'\.)", re.M
)
JAVA_EXCEPTION = re.compile(
    r'^[ \t]*(?:> +)?(?:Caused by: |Exception in thread "[^"\n]*" )?'
    r'(java\.(?:net\.(?:BindException|ConnectException|UnknownHostException|SocketTimeoutException)'
    r'|lang\.(?:AssertionError|IllegalStateException|NoClassDefFoundError|UnsupportedClassVersionError))'
    r'|javax\.net\.ssl\.(?:SSLHandshakeException|SSLException))(?=[: \t\r]|$)', re.M
)


def gradle_failure(error):
    output = (error.stdout or '') + '\n' + (error.stderr or '')
    # Only fixed labels and allowlisted names can appear in the CI message.
    tasks = dict.fromkeys(match.group(1) or match.group(2) for match in GRADLE_TASK.finditer(output))
    exceptions = dict.fromkeys(match.group(1) for match in JAVA_EXCEPTION.finditer(output))
    dependencies = dict.fromkeys(GRADLE_DEPENDENCY.findall(output))
    statuses = dict.fromkeys(REPOSITORY_STATUS.findall(output))
    clues = [f'Failed task {task}' for task in tasks]
    clues += [label for label, pattern in GRADLE_FAILURE_CLUES
              if re.search(r'^[ \t]*' + pattern, output, re.M)]
    clues += [f'Public dependency {name}' for name in dependencies]
    clues += [f'Repository HTTP status {status}' for status in statuses]
    clues += [f'Java exception {name}' for name in exceptions]
    if not clues:
        clues.append('No recognized Gradle failure details' if output.strip()
                     else 'Gradle produced no output')
    return f'Gradle clean/run failed (exit {error.returncode}). ' + '. '.join(clues) + '.'


def main():
    if not shutil.which('gradle'):
        raise SystemExit('JDK 17 and Gradle 8.4 are required.')
    editions = []
    for language in ('en', 'ko'):
        article = Path(f'src/content/posts/{language}/{KEY}.md').read_text()
        files = re.findall(r'^### `([^`]+)`\n\n```(?:java|groovy)\n([\s\S]*?)\n```', article, re.M)
        assert len(files) == len(dict(files)) == 3, 'Three unique project files required'
        editions.append(dict(files))
        assert re.findall(r'^```sh\n([\s\S]*?)\n```', article, re.M) == [COMMAND]
        assert re.findall(r'^```text\n([\s\S]*?)\n```', article, re.M) == [EXPECTED]
    assert editions[0] == editions[1], 'Full paired project sources must match'
    assert next(item for item in catalog() if item['key'] == KEY)['commands'] == COMMAND
    env = os.environ.copy()
    if sys.platform == 'darwin':
        env['JAVA_HOME'] = subprocess.check_output(['/usr/libexec/java_home', '-v', '17'], text=True).strip()
    java = str(Path(env['JAVA_HOME']) / 'bin/java') if env.get('JAVA_HOME') else 'java'
    java_output = subprocess.check_output([java, '-version'], stderr=subprocess.STDOUT, text=True)
    version = re.search(r'^(?:openjdk|java) version "([0-9]{1,3}(?:\.[0-9]{1,3}){0,3})(?:-ea)?"', java_output, re.M)
    print('JDK:', version.group(1) if version else 'unknown version', flush=True)
    with tempfile.TemporaryDirectory(prefix='youdozi-http-clients-') as directory:
        root = Path(directory)
        extract_example(KEY, root, editions[0])
        try:
            result = subprocess.run(COMMAND.split(), cwd=root, env=env, check=True,
                                    text=True, errors='replace', capture_output=True, timeout=GRADLE_TIMEOUT)
        except subprocess.CalledProcessError as error:
            raise SystemExit(gradle_failure(error)) from None
        except subprocess.TimeoutExpired:
            raise SystemExit(f'Gradle clean/run timed out after {GRADLE_TIMEOUT} seconds.') from None
        if result.stdout.strip() != EXPECTED:
            raise SystemExit('Gradle clean/run succeeded (exit 0), but stdout did not match the expected HTTP contract.')
        print(EXPECTED)
        print('[ok] Exact ZIP project executed: seven loopback HTTP requests, terminal/subscription timing and both 404/503 error contracts. No performance or timeout test.')


if __name__ == '__main__':
    main()
