-- Sample data for local development (PostgreSQL). Runs on every startup; requires
-- spring.sql.init.mode=always and spring.jpa.defer-datasource-initialization=true
-- so it runs after Hibernate has created the tables.
--
-- Idempotent: INSERT ... ON CONFLICT DO NOTHING (no target) skips a row on ANY unique
-- violation (id, email, seat per function...) instead of failing startup.
-- Meant for an empty database; on a populated one it only adds what does not clash.
-- Identity sequences are realigned at the end so app-generated ids do not collide with
-- the fixed seed ids. Passwords are BCrypt hashes (see Users).

-- Rooms
INSERT INTO cinema_rooms (id, name, total_rows, total_cols) VALUES
  (1, 'Sala 1',    8, 10),
  (2, 'Sala 2',    6,  8),
  (3, 'Sala IMAX', 10, 14)
ON CONFLICT DO NOTHING;

-- Movies
INSERT INTO movies (id, title, description, length_min, genre, classification) VALUES
  (1, 'Interstellar',    'Un grupo de exploradores viaja a traves de un agujero de gusano en busca de un nuevo hogar para la humanidad.',        169, 'Ciencia ficcion', 'ATP'),
  (2, 'El Conjuro',      'Los investigadores paranormales Ed y Lorraine Warren asisten a una familia aterrorizada por una presencia.',          112, 'Terror',          '+18'),
  (3, 'Intensa-Mente 2', 'Riley entra en la adolescencia y nuevas emociones llegan a la central de mandos.',                                    96, 'Animacion',       'ATP'),
  (4, 'Dune: Parte Dos', 'Paul Atreides se une a los Fremen para vengar a su familia y evitar un futuro terrible.',                           166, 'Ciencia ficcion', '+13'),
  (5, 'La La Land',      'Una actriz y un musico de jazz se enamoran mientras persiguen sus suenos en Los Angeles.',                          128, 'Musical',         'ATP'),
  (6, 'El Padrino',      'El patriarca de una dinastia del crimen organizado transfiere el control de su imperio a su hijo menor.',           175, 'Drama',           '+16')
ON CONFLICT DO NOTHING;

-- Migration: single genre -> multiple genres.
-- Copies the legacy movies.genre into movie_genres as a one-element list (position 0),
-- then empties the legacy column so later startups neither re-copy nor re-add a genre
-- the user already edited. The PK (movie_id, position) makes the INSERT idempotent.
INSERT INTO movie_genres (movie_id, position, genre)
SELECT id, 0, TRIM(genre) FROM movies WHERE genre IS NOT NULL AND TRIM(genre) <> ''
ON CONFLICT DO NOTHING;
UPDATE movies SET genre = NULL WHERE genre IS NOT NULL;

-- Users
-- User 1 is the default ADMIN; 2 and 3 are demo clients. Passwords are BCrypt hashes.
-- DEVELOPMENT credentials:
--   admin:   gerente@cineastral.test / admin1234
--   clients: ana@example.com, luca@example.com / demo1234
-- Change the admin password before any real deployment.
INSERT INTO users (id, name, email, password, role) VALUES
  (1, 'Gerente Demo', 'gerente@cineastral.test', '$2y$10$Z9sDmaOK04EOetsUMQ.5veSSQjMIsbOhIPP2uM6hGsb8lUqc1Tk6W', 'ADMIN'),
  (2, 'Ana Gomez',    'ana@example.com',         '$2y$10$xTAgRJX595QG2E36/cRTKeyYOEVO0SpyA8mls4/XenmBqlQUFkPL.', 'CLIENT'),
  (3, 'Luca Perez',   'luca@example.com',        '$2y$10$xTAgRJX595QG2E36/cRTKeyYOEVO0SpyA8mls4/XenmBqlQUFkPL.', 'CLIENT')
ON CONFLICT DO NOTHING;

-- Migration for existing databases seeded with plain-text passwords and no role.
-- Only touches rows whose password is not yet a BCrypt hash, so it never overwrites
-- passwords changed later; on an old all-plain-text database it DOES reset the 3 seed
-- accounts to the development credentials above.
UPDATE users SET role = 'ADMIN', password = '$2y$10$Z9sDmaOK04EOetsUMQ.5veSSQjMIsbOhIPP2uM6hGsb8lUqc1Tk6W'
  WHERE email = 'gerente@cineastral.test' AND password NOT LIKE '$2%';
UPDATE users SET role = 'CLIENT', password = '$2y$10$xTAgRJX595QG2E36/cRTKeyYOEVO0SpyA8mls4/XenmBqlQUFkPL.'
  WHERE email IN ('ana@example.com', 'luca@example.com') AND password NOT LIKE '$2%';

-- Functions
-- Start times are relative to now() so the catalog always shows upcoming functions.
INSERT INTO cinema_functions (id, movie_id, room_id, start_time, price) VALUES
  (1, 1, 3, date_trunc('day', now()) + interval '1 day'  + interval '20 hours', 4200),
  (2, 1, 1, date_trunc('day', now()) + interval '2 days' + interval '22 hours', 3500),
  (3, 4, 3, date_trunc('day', now()) + interval '1 day'  + interval '21 hours', 4200),
  (4, 3, 2, date_trunc('day', now()) + interval '2 days' + interval '17 hours', 3000),
  (5, 2, 1, date_trunc('day', now()) + interval '3 days' + interval '23 hours', 3500),
  (6, 5, 2, date_trunc('day', now()) + interval '4 days' + interval '19 hours', 3200),
  (7, 6, 1, date_trunc('day', now()) + interval '5 days' + interval '20 hours', 3500)
ON CONFLICT DO NOTHING;

-- Tickets (already sold seats)
-- Leaves row 5 of function 1 partially taken, to exercise taken-seat handling and
-- Ana's "my tickets" view.
INSERT INTO tickets (id, user_id, function_id, "row_number", "col_number", purchase_date) VALUES
  (1, 2, 1, 5, 5, now() - interval '2 days'),
  (2, 2, 1, 5, 6, now() - interval '2 days'),
  (3, 3, 1, 5, 7, now() - interval '1 day'),
  (4, 2, 3, 2, 3, now() - interval '6 hours')
ON CONFLICT DO NOTHING;

-- Realign identity sequences
-- Needed because the seed inserts explicit ids: otherwise the app's next INSERT would
-- reuse id=1 and fail on a duplicate key.
SELECT setval(pg_get_serial_sequence('cinema_rooms',     'id'), COALESCE((SELECT MAX(id) FROM cinema_rooms),     1));
SELECT setval(pg_get_serial_sequence('movies',           'id'), COALESCE((SELECT MAX(id) FROM movies),           1));
SELECT setval(pg_get_serial_sequence('users',            'id'), COALESCE((SELECT MAX(id) FROM users),            1));
SELECT setval(pg_get_serial_sequence('cinema_functions', 'id'), COALESCE((SELECT MAX(id) FROM cinema_functions), 1));
SELECT setval(pg_get_serial_sequence('tickets',          'id'), COALESCE((SELECT MAX(id) FROM tickets),          1));

-- Backfill price_paid
-- Only fills NULLs (tickets predating the column, and seed tickets); never overwrites a
-- stored value, so a later function price change is not undone on restart.
UPDATE tickets SET price_paid = (SELECT f.price FROM cinema_functions f WHERE f.id = tickets.function_id)
WHERE price_paid IS NULL;

-- Ensure the admin exists
-- If another user already had id 1, the INSERT above skipped the manager (ON CONFLICT on id).
-- After the sequence realignment, this creates it with a free id.
-- On a fresh database it is a no-op (the manager already exists).
INSERT INTO users (name, email, password, role)
SELECT 'Gerente Demo', 'gerente@cineastral.test', '$2y$10$Z9sDmaOK04EOetsUMQ.5veSSQjMIsbOhIPP2uM6hGsb8lUqc1Tk6W', 'ADMIN'
WHERE NOT EXISTS (SELECT 1 FROM users WHERE email = 'gerente@cineastral.test');

-- ---------- Sample posters ----------
-- TMDB image URLs for the sample movies, so a fresh install (for example docker compose) shows real
-- posters without a TMDB key. Only fills NULLs: a poster set later by the app or by an admin is never overwritten.
UPDATE movies SET poster_url = 'https://image.tmdb.org/t/p/w342/d1QKiYtceF3GDtxvTFXFAqwwah9.jpg' WHERE id = 1 AND poster_url IS NULL;
UPDATE movies SET poster_url = 'https://image.tmdb.org/t/p/w342/sKuHxkCogdk6YWzTyXYPoo9qd9n.jpg' WHERE id = 2 AND poster_url IS NULL;
UPDATE movies SET poster_url = 'https://image.tmdb.org/t/p/w342/lE3DCRI7bQgHSiIuEPcFiXpiuGV.jpg' WHERE id = 3 AND poster_url IS NULL;
UPDATE movies SET poster_url = 'https://image.tmdb.org/t/p/w342/v2NN1TMK3ifuiEyawa3ukkcSOUQ.jpg' WHERE id = 4 AND poster_url IS NULL;
UPDATE movies SET poster_url = 'https://image.tmdb.org/t/p/w342/7pFsAaJmiOppVHcldBzg8JKBHwe.jpg' WHERE id = 5 AND poster_url IS NULL;
UPDATE movies SET poster_url = 'https://image.tmdb.org/t/p/w342/5HlLUsmsv60cZVTzVns9ICZD6zU.jpg' WHERE id = 6 AND poster_url IS NULL;
