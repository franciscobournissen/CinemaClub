# Running with Docker Compose

One command starts PostgreSQL, the Spring Boot backend and the Angular frontend (served by nginx).

> This is a **local demo setup, not a production deployment**. The seed data and demo accounts are public, and the database password default is for local use only.

## Run

```bash
JWT_SECRET=$(openssl rand -base64 48) docker compose up --build
```

Or with an environment file (git-ignored): copy `env.example` to a file named `.env`, set `JWT_SECRET` (generate one with `openssl rand -base64 48`; `APP_TMDB_API_KEY` is optional), then run:

```bash
docker compose up --build
```

If `JWT_SECRET` is missing, compose stops immediately with `Set JWT_SECRET (see env.example)`. The backend itself also refuses to start without it (minimum 32 characters).

The first build downloads Maven and npm dependencies and takes a few minutes.

## Ports

| Service  | URL                   | Notes |
|----------|-----------------------|-------|
| Frontend | http://localhost:4200 | nginx, SPA fallback to `index.html` |
| Backend  | http://localhost:8080 | REST API under `/api` |
| Database | not published         | reachable only inside the compose network, so it never clashes with a local PostgreSQL on 5432 |

Ports 4200 and 8080 are fixed on purpose: the frontend calls `http://localhost:8080` directly and the backend CORS config allows the `http://localhost:4200` origin.

## Demo users (from `CinemaManager/src/main/resources/data.sql`)

| Role   | Email                   | Password  |
|--------|-------------------------|-----------|
| ADMIN  | gerente@cineastral.test | admin1234 |
| CLIENT | ana@example.com         | demo1234  |
| CLIENT | luca@example.com        | demo1234  |

The seed (sample movies, rooms, functions, users) runs on every start and is idempotent.

## Posters (optional)

Set `APP_TMDB_API_KEY` to fetch posters from TMDB. Leave it empty to disable posters.

## Stop and reset

```bash
docker compose down        # stop, keep the database volume
docker compose down -v     # stop and delete the database volume (full reset)
```
