from django.conf import settings
from django.contrib.auth import get_user_model
from django.test import Client, TestCase, override_settings


@override_settings(SECURE_SSL_REDIRECT=False, SESSION_COOKIE_SECURE=False, CSRF_COOKIE_SECURE=False)
class SessionAuthTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.user = get_user_model().objects.create_user(username='operador-auth', password='senha-teste-forte')
        get_user_model().objects.create_user(username='inativo-auth', password='senha-teste-forte', is_active=False)

    def setUp(self):
        self.client = Client(enforce_csrf_checks=True)

    def csrf(self):
        response = self.client.get('/api/auth/csrf/')
        self.assertEqual(response.status_code, 200)
        self.assertIn('no-store', response['Cache-Control'])
        return response.json()['csrfToken']

    def login(self, **kwargs):
        return self.client.post('/api/auth/login/', {
            'username': 'operador-auth', 'password': 'senha-teste-forte', **kwargs,
        }, content_type='application/json', HTTP_X_CSRFTOKEN=self.csrf())

    def test_login_and_persisted_session(self):
        response = self.login()
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()['user'], {'id': self.user.pk, 'username': self.user.username})
        self.assertTrue(self.client.cookies[settings.SESSION_COOKIE_NAME]['httponly'])
        fresh = Client(enforce_csrf_checks=True)
        fresh.cookies = self.client.cookies.copy()
        self.assertEqual(fresh.get('/api/auth/me/').json()['user']['id'], self.user.pk)

    def test_invalid_credentials_and_inactive_are_indistinguishable(self):
        bodies = []
        for credentials in ({'password': 'errada'}, {'username': 'desconhecido'}, {'username': 'inativo-auth'}):
            response = self.login(**credentials)
            self.assertEqual(response.status_code, 401)
            bodies.append(response.json())
            self.assertEqual(self.client.get('/api/auth/me/').status_code, 401)
        self.assertEqual(bodies, [bodies[0]] * 3)

    def test_me_anonymous(self):
        response = self.client.get('/api/auth/me/')
        self.assertEqual(response.status_code, 401)
        self.assertIn('no-store', response['Cache-Control'])

    def test_logout_invalidates_session(self):
        self.login()
        old_cookies = self.client.cookies.copy()
        self.assertEqual(self.client.post('/api/auth/logout/', HTTP_X_CSRFTOKEN=self.csrf()).status_code, 200)
        self.assertEqual(self.client.get('/api/auth/me/').status_code, 401)
        self.client.cookies = old_cookies
        self.assertEqual(self.client.get('/api/auth/me/').status_code, 401)

    def test_logout_without_session_is_idempotent(self):
        self.assertEqual(self.client.post('/api/auth/logout/', HTTP_X_CSRFTOKEN=self.csrf()).status_code, 200)

    def test_csrf_required_even_anonymous(self):
        for path in ('login', 'logout'):
            response = self.client.post(f'/api/auth/{path}/', {}, content_type='application/json')
            self.assertEqual(response.status_code, 403)
            self.assertIn('detail', response.json())
        self.login()
        self.assertEqual(self.client.post('/api/auth/logout/').status_code, 403)
        self.assertEqual(self.client.get('/api/auth/me/').status_code, 200)

    def test_csrf_rotation_wrong_token_and_untrusted_origin(self):
        old_cookie = self.client.get('/api/auth/csrf/').cookies['csrftoken'].value
        self.login()
        self.assertNotEqual(old_cookie, self.client.cookies['csrftoken'].value)
        for headers in ({'HTTP_X_CSRFTOKEN': old_cookie}, {
            'HTTP_X_CSRFTOKEN': self.csrf(), 'HTTP_ORIGIN': 'https://untrusted.example',
        }):
            self.assertEqual(self.client.post('/api/auth/logout/', **headers).status_code, 403)

    @override_settings(CORS_ALLOWED_ORIGINS=['http://localhost:5173'], CSRF_TRUSTED_ORIGINS=['http://localhost:5173'])
    def test_local_cors_and_csrf_origin(self):
        response = self.client.post('/api/auth/login/', {
            'username': 'operador-auth', 'password': 'senha-teste-forte',
        }, content_type='application/json', HTTP_X_CSRFTOKEN=self.csrf(), HTTP_ORIGIN='http://localhost:5173')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response['Access-Control-Allow-Origin'], 'http://localhost:5173')
        self.assertEqual(response['Access-Control-Allow-Credentials'], 'true')
        response = self.client.get('/api/auth/csrf/', HTTP_ORIGIN='https://untrusted.example')
        self.assertNotIn('Access-Control-Allow-Origin', response)

    def test_bad_payloads(self):
        for payload in ('{', '[]', '{}', '{"username":[],"password":true}'):
            self.assertEqual(self.client.post('/api/auth/login/', payload, content_type='application/json', HTTP_X_CSRFTOKEN=self.csrf()).status_code, 400)

    def test_existing_endpoints_remain_protected(self):
        for resource in ('clientes', 'vendas', 'parcelas', 'pagamentos'):
            self.assertEqual(self.client.get(f'/api/{resource}/').status_code, 403)
        self.login()
        for resource in ('clientes', 'vendas', 'parcelas', 'pagamentos'):
            self.assertEqual(self.client.get(f'/api/{resource}/').status_code, 200)
            self.assertEqual(self.client.post(f'/api/{resource}/', {}, content_type='application/json').status_code, 403)

    def test_inactive_user_loses_existing_session(self):
        self.login()
        self.user.is_active = False
        self.user.save(update_fields=['is_active'])
        self.assertEqual(self.client.get('/api/auth/me/').status_code, 401)

    def test_get_cannot_login_or_logout(self):
        for endpoint in ('login', 'logout'):
            self.assertEqual(self.client.get(f'/api/auth/{endpoint}/').status_code, 405)
