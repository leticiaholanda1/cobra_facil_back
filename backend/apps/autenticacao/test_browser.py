"""Optional end-to-end test against real PostgreSQL-backed Django sessions."""
import os
from pathlib import Path
import subprocess
from unittest import skipUnless

from django.contrib.auth import get_user_model
from django.test import LiveServerTestCase


@skipUnless(os.environ.get('COBRA_BROWSER_TEST') == '1', 'Opt-in: COBRA_BROWSER_TEST=1; requires Chromium/Playwright and frontend npm install.')
class AuthBrowserTests(LiveServerTestCase):
    def test_real_session_in_browser(self):
        user = 'operador-browser'
        password = 'senha-browser-test-isolado'
        get_user_model().objects.create_user(username=user, password=password)
        frontend = Path(os.environ.get('COBRA_FRONTEND_DIR', Path(__file__).resolve().parents[3] / 'frontend'))
        result = subprocess.run(
            ['npm', 'run', 'test:browser'], cwd=frontend,
            env={**os.environ, 'COBRA_TEST_API': self.live_server_url,
                 'COBRA_TEST_USER': user, 'COBRA_TEST_PASSWORD': password},
            capture_output=True, text=True, timeout=120,
        )
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
