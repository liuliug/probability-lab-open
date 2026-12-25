# Probability Lab Open / 概率研习室开源版

A self-hosted, Chinese-language study workbench for learning probability and
statistics. It adapts the author's existing private study website into an
open-source edition with a small, independently authored demonstration dataset.

以概率论学习为场景，帮助学习者独立做题、核对推导、记录错题及安排复习。
本公开版携带六道原创数学演示题和原创说明，**并非历年考研试题**；原私有站的题库、参考文件、账户、学习记录与部署信息不随仓库发布。

## Features / 功能

- Browse exercises without an account; search and filter by exercise year, type, topic and learning progress.
- View LaTeX equations, derivations and answers; record attempts, familiar questions and scheduled review.
- Save notes and versioned evidence, compare revisions, manage personal attachments, and view learning statistics.
- Register and sign in to persist personal records; account-scoped data, password hashing, CSRF protection, and recovery codes are implemented.
- Import study records using the application's JSON backup format.

## Architecture / 技术架构

- React / TypeScript / Vite frontend, with KaTeX and Lucide icons installed as pinned dependencies.
- Flask / Werkzeug backend, SQLite persistence and Flask sessions. Data is created in the local ignored `instance/` directory by default.
- The application is mounted at `/probability/`; no hosted service, API key, third-party exam database or model access is needed.

## Run locally / 本地运行

Requirements: Python 3.12+, Node.js 22.12+ (or 24+) and npm.

From the repository directory:

```sh
python -m venv .venv
# macOS / Linux:
source .venv/bin/activate
# Windows PowerShell: .venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
npm --prefix frontend ci
npm --prefix frontend run build
python run.py
```

Open http://127.0.0.1:4173/probability/. The local development entry point binds
to loopback; use an HTTPS production WSGI deployment for remote access. Configure
`PROBABILITY_LAB_DATA_DIR` to point to a private directory outside any public
web root if deploying elsewhere. Never publish account data or `session.key`.

For production, use `wsgi:application` as the WSGI entry point (serve via HTTPS).
This is a small self-hosted learning project, not a security-audited public
hosting service. Configure registration/access controls and backups as
appropriate for your deployment; only authorize file uploads you can manage.

## Development and tests

```sh
npm --prefix frontend run typecheck
npm --prefix frontend run build
npm --prefix frontend test
python -m unittest discover -s tests -v
```

The backend tests cover identity boundaries, CSRF, per-account data and attachment
access, recovery, import deduplication, rate limiting and subpath deployment.
The frontend interaction test runs in a simulated DOM.

The demonstration dataset lives under `frontend/src/data/seed.json`. Contribute
original exercises or material whose redistribution is authorized. Do not add
third-party exam papers, private data or copyrighted question banks without
permission.

## License

Original program and original demonstration content are released under the MIT
License. KaTeX and the fonts retain their own licenses, preserved in the bundled npm package; the KaTeX MIT notice and additional third-party licenses are in
`THIRD_PARTY_NOTICES/`. Their respective licenses remain unchanged.
