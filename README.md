# ShareCode

Real-time collaborative code editing for shared projects.

## Overview

ShareCode is a FastAPI application that combines REST APIs and WebSockets to let teams create projects, manage access, and edit files together in real time.

## Features

- Real-time multi-user editing over WebSockets
- Project creation with role-based access (Owner, Read/Write, Read)
- File creation, rename, delete, and save
- JWT-based authentication
- Web UI served via Jinja2 templates

## Tech Stack

- FastAPI + Uvicorn
- PostgreSQL + SQLAlchemy (async) + Alembic
- WebSockets for live collaboration
- Jinja2 templates + HTMX + CodeMirror

## Architecture (High Level)

- REST APIs handle auth, projects, and access control.
- WebSocket sessions broadcast file edits and CRDT changes to connected users.
- Project files are cached in memory during active sessions and persisted to the database on save.

## Local Setup (uv)

1) Create a virtual environment and install dependencies:

```bash
uv venv
source .venv/bin/activate
uv sync
```

2) Set the required environment variables:

```bash
export DATABASE_URL="postgresql+asyncpg://user:pass@localhost:5432/sharecode"
export ALGORITHM="HS256"
export SECRET_KEY="replace-with-a-strong-secret"
```

3) Run migrations:

```bash
alembic upgrade head
```

4) Start the server:

```bash
uvicorn main:app --reload
```

- App: http://localhost:8000
- API docs: http://localhost:8000/docs

## API Reference (Key Endpoints)

### Authentication

- `POST /api/register` - Register a user
- `POST /api/token` - Login and receive JWT
- `GET /api/users/me` - Current user profile
- `GET /api/search-username?q=...` - Search users by username

### Projects

- `POST /api/project` - Create a project
- `GET /api/project` - List projects for current user
- `GET /api/project/{project_id}` - Project details
- `PUT /api/project/{project_id}` - Update project
- `DELETE /api/project/{project_id}` - Delete project

### Project Access

- `POST /api/project/{project_id}/access` - Grant access
- `PUT /api/project/{project_id}/access` - Update access
- `DELETE /api/project/{project_id}/access/{access_id}` - Revoke access
- `GET /api/project/{project_id}/access` - List access entries

### WebSocket (Real-Time Editing)

- `WS /api/ws/join-project/{project_id}?token=Bearer%20<JWT>`

Supported message types include:

- `file-update`
- `file-create`
- `file-rename`
- `file-delete`
- `crdt-init`
- `crdt-change`
- `save-project`

## License

See LICENSE.
