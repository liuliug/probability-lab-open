"""Meaningful integration checks: identity boundaries, durable data, and recovery."""
import io
import tempfile
import unittest
from flask_app import create_app


class AccountFlow(unittest.TestCase):
    def setUp(self):
        self.storage = tempfile.TemporaryDirectory()
        self.app = create_app({'TESTING': True, 'DATA_DIR': self.storage.name,
                               'SESSION_COOKIE_SECURE': False})
        self.a, self.b = self.app.test_client(), self.app.test_client()

    def tearDown(self):
        self.storage.cleanup()

    def post(self, client, path, data=None, **kwargs):
        token = client.get('/api/auth').json['csrf']
        headers = {'X-CSRF-Token': token, **kwargs.pop('headers', {})}
        return client.post(path, json=data, headers=headers, **kwargs)

    def register(self, client, name):
        response = self.post(client, '/api/auth/register', {'username': name, 'password': 'test-password-for-integration'})
        self.assertEqual(response.status_code, 201)
        return response.json['recoveryCode']

    def test_user_records_and_files_are_isolated_and_persist(self):
        self.register(self.a, 'student_a')
        self.register(self.b, 'student_b')
        response = self.post(self.a, '/api/workspace', {'kind': 'familiar', 'entity': 'DEMO-01', 'payload': {'familiar': True}})
        self.assertEqual(response.status_code, 201)
        self.assertEqual(len(self.a.get('/api/workspace').json['events']), 1)
        self.assertEqual(self.b.get('/api/workspace').json['events'], [])
        token = self.a.get('/api/auth').json['csrf']
        upload = self.a.post('/api/files', data={'file': (io.BytesIO(b'private notes'), 'notes.txt')},
                             headers={'X-CSRF-Token': token})
        self.assertEqual(upload.status_code, 201)
        self.assertEqual(self.a.get(upload.json['url']).data, b'private notes')
        self.assertEqual(self.b.get(upload.json['url']).status_code, 404)
        self.post(self.a, '/api/auth/logout')
        self.assertEqual(self.a.get('/api/workspace').status_code, 401)
        self.assertEqual(self.post(self.a, '/api/auth/login', {'username': 'student_a', 'password': 'test-password-for-integration'}).status_code, 200)
        self.assertEqual(self.a.get('/api/workspace').json['events'][0]['payload']['familiar'], True)
        # A fresh app process must be able to validate the durable session and read the same DB.
        second = create_app({'TESTING': True, 'DATA_DIR': self.storage.name, 'SESSION_COOKIE_SECURE': False})
        self.assertEqual(second.secret_key, self.app.secret_key)

    def test_csrf_cross_origin_and_private_files_are_protected(self):
        self.register(self.a, 'student_a')
        item = {'kind': 'attempt', 'entity': 'DEMO-01', 'payload': {'result': '正确'}}
        self.assertEqual(self.a.post('/api/workspace', json=item).status_code, 403)
        self.assertEqual(self.post(self.a, '/api/workspace', item, headers={'Origin': 'https://other.example'}).status_code, 403)
        self.assertEqual(self.post(self.a, '/api/workspace', []).status_code, 400)
        for path in ['/flask_app.py', '/instance/session.key', '/instance/workbench.sqlite3', '/api/not-found']:
            self.assertEqual(self.a.get(path).status_code, 404)
        self.assertIn('HttpOnly', self.a.get('/api/auth').headers.get('Set-Cookie', '') or
                      self.post(self.a, '/api/auth/login', {'username':'student_a','password':'test-password-for-integration'}).headers.get('Set-Cookie', ''))

    def test_backup_import_is_repeatable_and_transactional(self):
        self.register(self.a, 'student_a')
        item = {'kind': 'attempt', 'entity': 'DEMO-01', 'payload': {'result': '错误'}, 'createdAt': '2026-12-25T12:00:00Z'}
        backup = {'format': 'probability-workbench-v1', 'events': [item]}
        first = self.post(self.a, '/api/import', backup)
        self.assertEqual(first.status_code, 200)
        self.assertEqual(first.json['imported'], 1)
        self.assertEqual(self.post(self.a, '/api/import', backup).json['imported'], 0)
        bad = {'format': 'probability-workbench-v1', 'events': [{**item, 'entity': 'other'}, {**item, 'createdAt': 'bad'}]}
        self.assertEqual(self.post(self.a, '/api/import', bad).status_code, 400)
        self.assertEqual(len(self.a.get('/api/workspace').json['events']), 1)

    def test_recovery_rotates_code_and_invalidates_other_sessions(self):
        code = self.register(self.a, 'student_a')
        self.post(self.b, '/api/auth/login', {'username': 'student_a', 'password': 'test-password-for-integration'})
        recovered = self.post(self.a, '/api/auth/recover', {'username': 'student_a', 'password': 'replacement-password-123', 'recoveryCode': code})
        self.assertEqual(recovered.status_code, 200)
        self.assertNotEqual(recovered.json['recoveryCode'], code)
        self.assertEqual(self.b.get('/api/workspace').status_code, 401)
        self.assertEqual(self.post(self.b, '/api/auth/login', {'username': 'student_a', 'password': 'test-password-for-integration'}).status_code, 401)
        self.assertEqual(self.post(self.b, '/api/auth/login', {'username': 'student_a', 'password': 'replacement-password-123'}).status_code, 200)
        self.assertEqual(self.post(self.a, '/api/auth/recover', {'username': 'student_a', 'password': 'replacement-password-456', 'recoveryCode': code}).status_code, 401)

    def test_login_rate_limit(self):
        self.register(self.a, 'student_a')
        for _ in range(8):
            self.assertEqual(self.post(self.b, '/api/auth/login', {'username': 'student_a', 'password': 'incorrect'}).status_code, 401)
        self.assertEqual(self.post(self.b, '/api/auth/login', {'username': 'student_a', 'password': 'incorrect'}).status_code, 429)

    def test_subpath_mount_preserves_other_application(self):
        from werkzeug.middleware.dispatcher import DispatcherMiddleware
        from werkzeug.test import Client
        from werkzeug.wrappers import Response
        self.app.config['SESSION_COOKIE_PATH'] = '/probability'
        legacy = Response('existing games site')
        client = Client(DispatcherMiddleware(legacy, {'/probability': self.app}), Response)
        self.assertEqual(client.get('/').text, 'existing games site')
        token = client.get('/probability/api/auth').json['csrf']
        registered = client.post('/probability/api/auth/register', json={'username': 'mounted_user', 'password': 'mounted-password-123'}, headers={'X-CSRF-Token': token})
        self.assertEqual(registered.status_code, 201)
        self.assertIn('Path=/probability', registered.headers['Set-Cookie'])
        token = registered.json['csrf']
        saved = client.post('/probability/api/workspace', json={'kind':'familiar','entity':'DEMO-01','payload':{'familiar':True}}, headers={'X-CSRF-Token':token})
        self.assertEqual(saved.status_code, 201)
        self.assertEqual(len(client.get('/probability/api/workspace').json['events']), 1)
        response = client.get('/probability/')
        self.assertEqual(response.status_code, 200)
        self.assertIn('/probability/assets/', response.text)


if __name__ == '__main__':
    unittest.main()
