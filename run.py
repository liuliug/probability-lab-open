"""Local preview: python run.py, then open http://127.0.0.1:4173/probability/."""
import os

if __name__ == '__main__':
    # Only this local development entrypoint allows HTTP cookies.
    # PythonAnywhere loads mounted_wsgi.py and retains secure HTTPS cookies.
    os.environ['PROBABILITY_LAB_LOCAL_HTTP'] = '1'
    from werkzeug.serving import run_simple
    from wsgi import application
    print('概率研习室 → http://127.0.0.1:4173/probability/')
    run_simple('127.0.0.1', int(os.environ.get('PORT', '4173')), application)
