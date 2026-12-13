from contextlib import redirect_stdout
from io import StringIO
import subprocess
import unittest
from unittest.mock import ANY, patch

import check_http_client_comparison as comparison


class HttpClientComparisonTests(unittest.TestCase):
    @patch.object(comparison.shutil, 'which', return_value='/gradle')
    @patch.object(comparison.subprocess, 'check_output', return_value='test JDK\n')
    @patch.object(comparison.subprocess, 'run')
    def test_checker_reports_only_allowlisted_details_for_gradle_failure(self, run, *_):
        private_output = (
            'Authorization: Bearer secret-token\nCookie: secret-cookie\n'
            'HOME=/Users/private-user\n'
            '\x1b[31m::error::private-command\r\n'
            "Execution failed for task ':private-task'.\n"
            'Caused by: private.package.PrivateException: password=private-password\n'
        )
        run.side_effect = subprocess.CalledProcessError(
            1, comparison.COMMAND.split(), output=private_output * 500 + '> Task :compileJava FAILED\n',
            stderr=(
                "Execution failed for task ':compileJava'.\n"
                '> Could not resolve all files for configuration \':compileClasspath\'.\n'
                "> Could not GET 'https://user:pass@example.com/repo?secret-query'.\n"
                'Caused by: java.net.UnknownHostException: private-host\n'
            ),
        )
        with redirect_stdout(StringIO()), self.assertRaises(SystemExit) as failure:
            comparison.main()
        self.assertEqual(
            str(failure.exception),
            'Gradle clean/run failed (exit 1). Failed task :compileJava. '
            'Dependency resolution error. Repository request failed. '
            'Java exception java.net.UnknownHostException.',
        )
        run.assert_called_once_with(comparison.COMMAND.split(), cwd=ANY, env=ANY, check=True,
                                    text=True, capture_output=True, timeout=240)

    def test_failure_clues_and_fallbacks(self):
        for stderr, clues in (
            ("Execution failed for task ':compileJava'.\n> Compilation failed; private-path",
             'Failed task :compileJava. Java compilation failed.'),
            ("Execution failed for task ':run'.\n"
             "> Process 'command '/private/jdk/bin/java'' finished with non-zero exit value 1\n"
             'Exception in thread "main" java.lang.AssertionError: private-message',
             'Failed task :run. Java process exited unsuccessfully. Java exception java.lang.AssertionError.'),
            ('::warning::private-output', 'No recognized Gradle failure details.'),
            ('', 'Gradle produced no output.'),
        ):
            with self.subTest(clues=clues):
                error = subprocess.CalledProcessError(2, comparison.COMMAND.split(), stderr=stderr)
                self.assertEqual(comparison.gradle_failure(error), f'Gradle clean/run failed (exit 2). {clues}')

    @patch.object(comparison.shutil, 'which', return_value='/gradle')
    @patch.object(comparison.subprocess, 'check_output', return_value='test JDK\n')
    @patch.object(comparison.subprocess, 'run')
    def test_checker_compares_stdout_without_exposing_captured_streams(self, run, *_):
        run.return_value = subprocess.CompletedProcess(
            comparison.COMMAND.split(), 0, comparison.EXPECTED + '\nprivate-stdout', 'private-stderr',
        )
        with redirect_stdout(StringIO()) as stdout, self.assertRaises(SystemExit) as failure:
            comparison.main()
        self.assertEqual(
            str(failure.exception),
            'Gradle clean/run succeeded (exit 0), but stdout did not match the expected HTTP contract.',
        )
        self.assertEqual(stdout.getvalue(), 'JDK: test JDK\n')

        run.return_value.stdout = '\n' + comparison.EXPECTED + '\n'
        with redirect_stdout(StringIO()) as stdout:
            comparison.main()
        self.assertEqual(
            stdout.getvalue(),
            f'JDK: test JDK\n{comparison.EXPECTED}\n'
            '[ok] Exact ZIP project executed: seven loopback HTTP requests, terminal/subscription timing '
            'and both 404/503 error contracts. No performance or timeout test.\n',
        )
