"""Standalone WSGI entrypoint, mounted at the frontend's /probability path."""
import sys
from pathlib import Path
from werkzeug.middleware.dispatcher import DispatcherMiddleware
from werkzeug.wrappers import Response

project_root = str(Path(__file__).resolve().parent)
if project_root not in sys.path:
    sys.path.insert(0, project_root)
from flask_app import app
app.config['SESSION_COOKIE_PATH'] = '/probability'
application = DispatcherMiddleware(Response('Open /probability/'), {'/probability': app})
