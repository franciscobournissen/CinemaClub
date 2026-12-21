# Cine Astral

[![CI](https://github.com/franciscobournissen/CinemaClub/actions/workflows/ci.yml/badge.svg)](https://github.com/franciscobournissen/CinemaClub/actions/workflows/ci.yml)
![Java 21](https://img.shields.io/badge/Java-21-orange)
![Spring Boot 3.2](https://img.shields.io/badge/Spring%20Boot-3.2-6db33f)
![Angular 21](https://img.shields.io/badge/Angular-21-dd0031)
![License MIT](https://img.shields.io/badge/license-MIT-blue)

English · [Español](README.es.md)

A full-stack cinema management system: customers browse the catalog, pick seats on a map and buy tickets, while administrators manage movies, screenings, rooms and users from a responsive back office. It is a sample project built to practice and show production-minded engineering (security, data integrity, tests, accessibility, responsive design). The UI is in Spanish.

<p align="center">
  <img src="docs/screenshots/client-catalog-desktop.jpg" alt="Catalog with real posters and an instant title search" width="860">
</p>

## Features

**Customers**
- Catalog as a poster grid with instant search by title (partial matches, accent-insensitive, ranked, shareable through the URL).
- Movie page with upcoming screenings grouped by day.
- Seat map with occupied and out-of-service seats, multi-seat selection, live subtotal and an atomic purchase.
- "My tickets": upcoming and past screenings, with the purchase date as secondary information.
- Mobile-first layout with a bottom tab bar.

**Administrators**
- Dashboard: sales, occupancy, daily sales chart, top movies, upcoming screenings with a low-sales badge.
- Full CRUD for movies (with posters), screenings, rooms (interactive seat grid to disable seats) and users.
- Screening scheduling with room overlap validation and a mandatory review step before publishing.
- Safe deletes: an impact preview says what would be lost before anything is removed.
- Usable from a phone: reduced tables, per-row action menus and a collapsible section menu.

<table>
  <tr>
    <td><img src="docs/screenshots/client-seat-selection-desktop.jpg" alt="Seat selection" width="420"></td>
    <td><img src="docs/screenshots/client-my-tickets-desktop.jpg" alt="My tickets" width="420"></td>
  </tr>
  <tr>
    <td colspan="2"><img src="docs/screenshots/admin-dashboard-desktop.jpg" alt="Admin dashboard" width="860"></td>
  </tr>
</table>

<table>
  <tr>
    <td><img src="docs/screenshots/client-catalog-search-phone.jpg" alt="Catalog with search on a phone" width="250"></td>
    <td><img src="docs/screenshots/client-seat-selection-phone.jpg" alt="Seat selection on a phone" width="250"></td>
    <td><img src="docs/screenshots/admin-movies-row-menu-phone.jpg" alt="Admin movies on a phone" width="250"></td>
  </tr>
</table>

## Tech stack

| Layer | Technology |
|---|---|
| Backend | Java 21, Spring Boot 3.2, Spring Data JPA (Hibernate), Spring Security with JWT |
| Database | PostgreSQL |
| Frontend | Angular 21 (standalone components, signals), TypeScript 5.9, plain CSS with design tokens |
| Tests | JUnit 5 and Mockito (backend, 399 tests), Vitest (frontend, 599 tests) |
| Tooling | Maven, Docker Compose, GitHub Actions |
| External API | [TMDB](https://www.themoviedb.org/) for movie posters (optional) |

```mermaid
flowchart LR
    Browser["Angular SPA<br/>customers and admin"] -- "REST + JWT" --> API["Spring Boot API"]
    API --> DB[("PostgreSQL")]
    API -- "poster lookup" --> TMDB["TMDB API"]
```

## Engineering notes

- **Authentication.** Stateless JWT (120 minutes). The role is re-read from the database on every request, and a per-user token version invalidates every token of a user whose password was changed.
- **Brute-force protection.** Failed logins are throttled per account (5 per IP and email) and per IP (20), in a sliding 15-minute window, answering `429` with `Retry-After`. The counters live in memory, so they are per instance.
- **Data integrity.** The price paid is stored on each ticket, so editing a screening price never rewrites revenue history. Seats are protected by a unique constraint, and purchases of several seats are atomic and race-safe, with accurate error messages when someone else takes a seat first.
- **Safe destructive operations.** Deleting a movie, screening or room cascades to its tickets in one transaction, preceded by an impact preview. Audit log lines are written only after the transaction commits, so a rolled-back delete leaves no trace.
- **Frontend state.** Signals plus request-sequence guards so a late response never overwrites a newer one.
- **Design system.** A dark theme derived from the logo, built on semantic tokens, with checked contrast, visible focus, a skip link, reduced-motion support and 44 px touch targets.
- **Search.** In-memory index built once per list: every keystroke only scans normalized strings, no server round trips.
- **Testing.** Business rules, security rules and error shapes are covered on the backend; the frontend tests drive components through the DOM.

## Getting started

### With Docker (recommended)

```bash
JWT_SECRET=$(openssl rand -base64 48) docker compose up --build
```

Then open http://localhost:4200. Ports, an environment-file alternative and how to reset the database are in [docs/docker.md](docs/docker.md).

### Without Docker

Requirements: JDK 21, Maven, Node 22 and a PostgreSQL database named `cinema_db` (user `postgres`, no password, `localhost:5432`).

```bash
# Backend (http://localhost:8080)
# The JWT secret has no default: copy the example configuration file, or export JWT_SECRET (32+ characters).
cd CinemaManager
mvn spring-boot:run

# Frontend (http://localhost:4200)
cd cinema-front
npm ci
npx ng serve
```

The first start creates the tables and loads the sample data (movies, rooms, screenings and demo users). Posters need a free TMDB API key in `app.tmdb.api-key`; without it the app shows placeholders, except for the sample movies, whose poster URLs are part of the seed.

### Demo accounts

| Role | Email | Password |
|---|---|---|
| Administrator | `gerente@cineastral.test` | `admin1234` |
| Customer | `ana@example.com` | `demo1234` |
| Customer | `luca@example.com` | `demo1234` |

These accounts exist only in the sample data of this demo project.

### Tests

```bash
cd CinemaManager && mvn test
cd cinema-front && npx ng test --watch=false
```

## Project structure

```
CinemaManager/    Spring Boot API (controller, service, repository, model, dto, security, config)
cinema-front/     Angular app (pages, layouts, shared components, services, utils)
docs/             Docker guide and screenshots
docker-compose.yml
```

## Known limitations

- There are no payments or refunds, and no QR code or ticket validation: those are decisions for a real business.
- Deleting a screening deletes its tickets; archiving is not implemented.
- The title search does not tolerate typos, because that would be a business rule to be defined by the client.
- Login throttling is in memory, so it is per instance.
- The UI is Spanish only (no i18n).

## Credits and license

Movie data and posters come from TMDB. This product uses the TMDB API but is not endorsed or certified by TMDB.

Released under the [MIT License](LICENSE).
