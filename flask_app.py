"""Account-based probability workbench. Runs on PythonAnywhere WSGI or locally."""
from datetime import datetime, timedelta, timezone
from functools import wraps
from pathlib import Path
from urllib.parse import urlsplit
import hashlib
import hmac
import json
import os
import re
import secrets
import sqlite3
import time

from flask import Flask, abort, g, jsonify, request, send_from_directory, session
from werkzeug.exceptions import HTTPException
from werkzeug.security import check_password_hash, generate_password_hash

ROOT = Path(__file__).resolve().parent
KINDS = {'attempt', 'version', 'review', 'issue', 'document', 'goal', 'familiar'}


def create_app(config=None):
    app = Flask(__name__, static_folder=None)
    private = Path((config or {}).get('DATA_DIR') or os.environ.get('PROBABILITY_LAB_DATA_DIR', ROOT / 'instance'))
    private.mkdir(parents=True, exist_ok=True, mode=0o700)
    key_file = private / 'session.key'
    if not key_file.exists():
        try:
            with key_file.open('x') as out:
                os.chmod(key_file, 0o600)
                out.write(secrets.token_hex(32))
        except FileExistsError:
            pass
    app.config.update(
        SECRET_KEY=key_file.read_text().strip(), DATA_DIR=private,
        MAX_CONTENT_LENGTH=21 * 1024 * 1024, MAX_FORM_PARTS=10,
        SESSION_COOKIE_NAME='probability_lab_session', SESSION_COOKIE_HTTPONLY=True,
        SESSION_COOKIE_SECURE=os.environ.get('PROBABILITY_LAB_LOCAL_HTTP') != '1',
        SESSION_COOKIE_SAMESITE='Lax', PERMANENT_SESSION_LIFETIME=timedelta(days=14),
    )
    app.config.update(config or {})
    app.json.ensure_ascii = False

    def db():
        if 'db' not in g:
            g.db = sqlite3.connect(private / 'workbench.sqlite3', timeout=15)
            g.db.row_factory = sqlite3.Row
            g.db.execute('PRAGMA foreign_keys=ON')
        return g.db

    with app.app_context():
        db().executescript('''
            CREATE TABLE IF NOT EXISTS users(
                id INTEGER PRIMARY KEY, username TEXT NOT NULL UNIQUE,
                password_hash TEXT NOT NULL, recovery_hash TEXT NOT NULL,
                auth_version INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS events(
                id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id),
                kind TEXT NOT NULL, entity TEXT NOT NULL, payload TEXT NOT NULL,
                created_at TEXT NOT NULL, import_fingerprint TEXT);
            CREATE INDEX IF NOT EXISTS events_by_user ON events(user_id,id);
            CREATE UNIQUE INDEX IF NOT EXISTS imported_once ON events(user_id,import_fingerprint);
            CREATE TABLE IF NOT EXISTS files(
                id TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id),
                name TEXT NOT NULL, size INTEGER NOT NULL, mime TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS rate_limits(
                bucket TEXT PRIMARY KEY, attempts INTEGER NOT NULL, reset_at REAL NOT NULL);
        ''')
        db().commit()

    @app.teardown_appcontext
    def close_db(_):
        connection = g.pop('db', None)
        if connection is not None:
            connection.close()

    def now():
        return datetime.now(timezone.utc).isoformat()

    def json_object():
        value = request.get_json()
        if not isinstance(value, dict):
            abort(400)
        return value

    def user_info(row):
        return {'username': row['username']}

    def set_login(row):
        session.clear()
        session.update(uid=row['id'], ver=row['auth_version'], csrf=secrets.token_urlsafe(32))
        session.permanent = True

    def auth_required(fn):
        @wraps(fn)
        def wrapped(*args, **kwargs):
            if g.user is None:
                return jsonify(error='请先登录或注册，再保存你的学习记录。'), 401
            return fn(*args, **kwargs)
        return wrapped

    def limited(bucket, maximum=8, window=900):
        stamp = time.time()
        key = hmac.new(app.secret_key.encode(), bucket.encode(), hashlib.sha256).hexdigest()
        row = db().execute('SELECT * FROM rate_limits WHERE bucket=?', (key,)).fetchone()
        if row and row['reset_at'] > stamp and row['attempts'] >= maximum:
            return True
        count, reset = (row['attempts'] + 1, row['reset_at']) if row and row['reset_at'] > stamp else (1, stamp + window)
        db().execute('INSERT OR REPLACE INTO rate_limits VALUES(?,?,?)', (key, count, reset))
        db().execute('DELETE FROM rate_limits WHERE reset_at < ?', (stamp,))
        db().commit()
        return False

    @app.before_request
    def identify_and_protect():
        g.user = None
        if session.get('uid'):
            g.user = db().execute('SELECT * FROM users WHERE id=? AND auth_version=?',
                                  (session['uid'], session.get('ver'))).fetchone()
            if g.user is None:
                session.clear()
        if request.path.startswith('/api/') and request.method not in ('GET', 'HEAD', 'OPTIONS'):
            expected, supplied = session.get('csrf', ''), request.headers.get('X-CSRF-Token', '')
            if not expected or not supplied or not hmac.compare_digest(expected, supplied):
                return jsonify(error='登录状态已更新，请刷新页面后重试。'), 403
            origin = request.headers.get('Origin')
            if origin and urlsplit(origin).netloc != request.host:
                return jsonify(error='请求来源不匹配，请从本站重新操作。'), 403

    @app.after_request
    def security_headers(response):
        response.headers['X-Content-Type-Options'] = 'nosniff'
        response.headers['X-Frame-Options'] = 'DENY'
        response.headers['Referrer-Policy'] = 'strict-origin-when-cross-origin'
        response.headers['Content-Security-Policy'] = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'"
        if request.path.startswith('/api/') or request.path in ('/', '/login', '/register'):
            response.headers['Cache-Control'] = 'no-store'
        if request.is_secure:
            response.headers['Strict-Transport-Security'] = 'max-age=31536000'
        return response

    @app.errorhandler(HTTPException)
    def api_errors(error):
        if request.path.startswith('/api/'):
            message = {413: '文件过大，请上传不超过20 MB的附件。', 404: '找不到此资源。',
                       400: '请求格式不正确。', 405: '不支持此操作。'}.get(error.code, '请求未能完成。')
            return jsonify(error=message), error.code
        return error

    @app.get('/api/auth')
    def auth_status():
        if 'csrf' not in session:
            session['csrf'] = secrets.token_urlsafe(32)
        return jsonify(user=user_info(g.user) if g.user else None, csrf=session['csrf'])

    @app.post('/api/auth/register')
    def register():
        data = json_object()
        username, password = str(data.get('username', '')).strip().lower(), data.get('password', '')
        if not re.fullmatch(r'[a-z0-9_]{3,30}', username):
            return jsonify(error='用户名请用3—30位英文字母、数字或下划线。'), 400
        if not isinstance(password, str) or not 10 <= len(password) <= 128:
            return jsonify(error='密码长度须为10—128位。'), 400
        if limited('register:' + str(request.remote_addr), maximum=12, window=3600):
            return jsonify(error='注册操作过于频繁，请稍后再试。'), 429
        recovery = secrets.token_urlsafe(24)
        try:
            db().execute('INSERT INTO users(username,password_hash,recovery_hash,created_at) VALUES(?,?,?,?)',
                         (username, generate_password_hash(password), generate_password_hash(recovery), now()))
            db().commit()
        except sqlite3.IntegrityError:
            db().rollback()
            return jsonify(error='这个用户名已被使用，请换一个。'), 409
        user = db().execute('SELECT * FROM users WHERE username=?', (username,)).fetchone()
        set_login(user)
        return jsonify(user=user_info(user), csrf=session['csrf'], recoveryCode=recovery), 201

    @app.post('/api/auth/login')
    def login():
        data = json_object()
        username, password = str(data.get('username', '')).strip().lower(), data.get('password', '')
        if not isinstance(password, str) or len(password) > 128:
            return jsonify(error='用户名或密码不正确。'), 401
        if limited('login:' + username):
            return jsonify(error='登录尝试过于频繁，请15分钟后重试。'), 429
        user = db().execute('SELECT * FROM users WHERE username=?', (username,)).fetchone()
        if user is None or not check_password_hash(user['password_hash'], password):
            return jsonify(error='用户名或密码不正确。'), 401
        set_login(user)
        return jsonify(user=user_info(user), csrf=session['csrf'])

    @app.post('/api/auth/logout')
    def logout():
        session.clear()
        session['csrf'] = secrets.token_urlsafe(32)
        return jsonify(user=None, csrf=session['csrf'])

    @app.post('/api/auth/recover')
    def recover():
        data = json_object()
        username = str(data.get('username', '')).strip().lower()
        password, recovery = data.get('password', ''), data.get('recoveryCode', '')
        if not isinstance(password, str) or not 10 <= len(password) <= 128:
            return jsonify(error='新密码长度须为10—128位。'), 400
        if not isinstance(recovery, str) or len(recovery) > 128:
            return jsonify(error='用户名或恢复码不正确。'), 401
        if limited('recover:' + username, maximum=5):
            return jsonify(error='尝试过于频繁，请15分钟后重试。'), 429
        user = db().execute('SELECT * FROM users WHERE username=?', (username,)).fetchone()
        if user is None or not check_password_hash(user['recovery_hash'], recovery):
            return jsonify(error='用户名或恢复码不正确。'), 401
        fresh = secrets.token_urlsafe(24)
        db().execute('UPDATE users SET password_hash=?, recovery_hash=?, auth_version=auth_version+1 WHERE id=?',
                     (generate_password_hash(password), generate_password_hash(fresh), user['id']))
        db().commit()
        user = db().execute('SELECT * FROM users WHERE id=?', (user['id'],)).fetchone()
        set_login(user)
        return jsonify(user=user_info(user), csrf=session['csrf'], recoveryCode=fresh)

    def all_events():
        rows = db().execute('SELECT id,kind,entity,payload,created_at FROM events WHERE user_id=? ORDER BY id', (g.user['id'],)).fetchall()
        return [dict(id=r['id'], kind=r['kind'], entity=r['entity'], payload=json.loads(r['payload']), createdAt=r['created_at']) for r in rows]

    def valid_event(event):
        return (isinstance(event, dict) and event.get('kind') in KINDS
                and isinstance(event.get('entity'), str) and 0 < len(event['entity']) <= 200
                and isinstance(event.get('payload'), dict)
                and len(json.dumps(event['payload'], ensure_ascii=False).encode()) <= 250000)

    @app.get('/api/workspace')
    @auth_required
    def get_workspace():
        return jsonify(events=all_events())

    @app.post('/api/workspace')
    @auth_required
    def save_event():
        data = json_object()
        if not valid_event(data):
            return jsonify(error='保存内容格式不正确或过长。'), 400
        stamp = now()
        cursor = db().execute('INSERT INTO events(user_id,kind,entity,payload,created_at) VALUES(?,?,?,?,?)',
                               (g.user['id'], data['kind'], data['entity'], json.dumps(data['payload'], ensure_ascii=False), stamp))
        db().commit()
        return jsonify(id=cursor.lastrowid, kind=data['kind'], entity=data['entity'], payload=data['payload'], createdAt=stamp), 201

    @app.post('/api/import')
    @auth_required
    def import_backup():
        data = json_object()
        if not isinstance(data, dict) or data.get('format') != 'probability-workbench-v1' or not isinstance(data.get('events'), list):
            return jsonify(error='请选择旧平台导出的学习备份 JSON。'), 400
        incoming = [e for e in data['events'] if isinstance(e, dict) and e.get('kind') != 'file']
        if len(incoming) > 10000 or any(not valid_event(e) for e in incoming):
            return jsonify(error='备份格式不正确或超过10000条，请分批处理。'), 400
        imported = 0
        for event in incoming:
            stamp = event.get('createdAt', now())
            if not isinstance(stamp, str):
                return jsonify(error='备份中的记录日期格式不正确。'), 400
            try:
                datetime.fromisoformat(stamp.replace('Z', '+00:00'))
            except ValueError:
                return jsonify(error='备份中的记录日期格式不正确。'), 400
            canonical = json.dumps([event['kind'], event['entity'], event['payload'], stamp], ensure_ascii=False, sort_keys=True)
            fingerprint = hashlib.sha256(canonical.encode()).hexdigest()
            cursor = db().execute('INSERT OR IGNORE INTO events(user_id,kind,entity,payload,created_at,import_fingerprint) VALUES(?,?,?,?,?,?)',
                                   (g.user['id'], event['kind'], event['entity'], json.dumps(event['payload'], ensure_ascii=False), stamp, fingerprint))
            imported += cursor.rowcount
        db().commit()
        return jsonify(imported=imported, events=all_events())

    @app.post('/api/files')
    @auth_required
    def upload():
        upload = request.files.get('file')
        if upload is None or not upload.filename:
            return jsonify(error='请选择不超过20 MB的文件。'), 400
        used = db().execute('SELECT COALESCE(SUM(size),0) FROM files').fetchone()[0]
        content = upload.stream.read(20 * 1024 * 1024 + 1)
        if not content or len(content) > 20 * 1024 * 1024:
            return jsonify(error='请选择不超过20 MB的文件。'), 400
        if used + len(content) > 300 * 1024 * 1024:
            return jsonify(error='本站附件空间已满，请联系站点维护者。'), 413
        key = secrets.token_hex(16)
        directory = private / 'uploads'
        directory.mkdir(exist_ok=True, mode=0o700)
        name = upload.filename.replace('\\', '/').rsplit('/', 1)[-1][:180]
        (directory / key).write_bytes(content)
        info = dict(key=key, name=name, size=len(content), type=upload.mimetype, url=request.script_root + '/api/files?id=' + key)
        try:
            db().execute('INSERT INTO files VALUES(?,?,?,?,?)', (key, g.user['id'], name, len(content), upload.mimetype))
            db().execute('INSERT INTO events(user_id,kind,entity,payload,created_at) VALUES(?,?,?,?,?)',
                         (g.user['id'], 'file', key, json.dumps(info, ensure_ascii=False), now()))
            db().commit()
        except Exception:
            db().rollback()
            (directory / key).unlink(missing_ok=True)
            raise
        return jsonify(info), 201

    @app.get('/api/files')
    @auth_required
    def download():
        key = request.args.get('id', '')
        record = db().execute('SELECT * FROM files WHERE id=? AND user_id=?', (key, g.user['id'])).fetchone()
        if record is None:
            abort(404)
        return send_from_directory(private / 'uploads', record['id'], as_attachment=True,
                                   download_name=record['name'], mimetype='application/octet-stream')

    @app.get('/')
    @app.get('/login')
    @app.get('/register')
    def index():
        return send_from_directory(ROOT / 'static', 'index.html')

    @app.get('/<path:path>')
    def assets(path):
        if path.split('/')[0] not in {'assets', 'vendor', 'documents'} and path != 'favicon.svg':
            abort(404)
        return send_from_directory(ROOT / 'static', path)

    return app


app = create_app()

if __name__ == '__main__':
    app.run(host='127.0.0.1', port=int(os.environ.get('PORT', 4173)), debug=False)
