-- =====================================================================
--  data.sql - datos de ejemplo (seed) para desarrollo local
--  Motor: PostgreSQL. Spring Boot lo ejecuta en CADA arranque.
--
--  Requiere en application.properties:
--    spring.sql.init.mode=always
--    spring.jpa.defer-datasource-initialization=true
--  (la segunda hace que este script corra DESPUES de que Hibernate
--   cree/actualice las tablas con ddl-auto=update)
--
--  Es idempotente: usa INSERT ... ON CONFLICT DO NOTHING (sin objetivo),
--  asi que ante CUALQUIER restriccion unica (id, email, asiento por
--  funcion, etc.) la fila se omite en vez de romper el arranque.
--  Se puede reiniciar la app sin duplicar filas.
--  Pensado para una base vacia; sobre una base con datos propios solo
--  agrega lo que no choque.
--  Al final reajusta las secuencias de identidad para que los proximos
--  INSERT generados por la app no choquen con los ids fijos del seed.
--
--  NOTA: los passwords van hasheados con BCrypt (ver seccion Usuarios).
-- =====================================================================

-- ---------- Salas ----------
INSERT INTO cinema_rooms (id, name, total_rows, total_cols) VALUES
  (1, 'Sala 1',    8, 10),
  (2, 'Sala 2',    6,  8),
  (3, 'Sala IMAX', 10, 14)
ON CONFLICT DO NOTHING;

-- ---------- Peliculas ----------
INSERT INTO movies (id, title, description, length_min, genre, classification) VALUES
  (1, 'Interstellar',    'Un grupo de exploradores viaja a traves de un agujero de gusano en busca de un nuevo hogar para la humanidad.',        169, 'Ciencia ficcion', 'ATP'),
  (2, 'El Conjuro',      'Los investigadores paranormales Ed y Lorraine Warren asisten a una familia aterrorizada por una presencia.',          112, 'Terror',          '+18'),
  (3, 'Intensa-Mente 2', 'Riley entra en la adolescencia y nuevas emociones llegan a la central de mandos.',                                    96, 'Animacion',       'ATP'),
  (4, 'Dune: Parte Dos', 'Paul Atreides se une a los Fremen para vengar a su familia y evitar un futuro terrible.',                           166, 'Ciencia ficcion', '+13'),
  (5, 'La La Land',      'Una actriz y un musico de jazz se enamoran mientras persiguen sus suenos en Los Angeles.',                          128, 'Musical',         'ATP'),
  (6, 'El Padrino',      'El patriarca de una dinastia del crimen organizado transfiere el control de su imperio a su hijo menor.',           175, 'Drama',           '+16')
ON CONFLICT DO NOTHING;

-- ---------- Migracion: genero unico -> varios generos ----------
-- Copia el genero legado (movies.genre) a movie_genres como lista de un elemento
-- (position 0) y luego vacia la columna legada, asi en los proximos arranques no
-- se vuelve a copiar nada (ni se re-agrega un genero que el usuario ya edito).
-- La PK (movie_id, position) hace idempotente el INSERT.
INSERT INTO movie_genres (movie_id, position, genre)
SELECT id, 0, TRIM(genre) FROM movies WHERE genre IS NOT NULL AND TRIM(genre) <> ''
ON CONFLICT DO NOTHING;
UPDATE movies SET genre = NULL WHERE genre IS NOT NULL;

-- ---------- Usuarios ----------
-- user 1 es el ADMIN por defecto (gerente); 2 y 3 son clientes de demo.
-- Passwords hasheados con BCrypt. Credenciales de DESARROLLO:
--   admin:   gerente@cineastral.test / admin1234
--   clientes: ana@example.com, luca@example.com / demo1234
-- Cambiar la clave del admin antes de cualquier despliegue real.
INSERT INTO users (id, name, email, password, role) VALUES
  (1, 'Gerente Demo', 'gerente@cineastral.test', '$2y$10$Z9sDmaOK04EOetsUMQ.5veSSQjMIsbOhIPP2uM6hGsb8lUqc1Tk6W', 'ADMIN'),
  (2, 'Ana Gomez',    'ana@example.com',         '$2y$10$xTAgRJX595QG2E36/cRTKeyYOEVO0SpyA8mls4/XenmBqlQUFkPL.', 'CLIENT'),
  (3, 'Luca Perez',   'luca@example.com',        '$2y$10$xTAgRJX595QG2E36/cRTKeyYOEVO0SpyA8mls4/XenmBqlQUFkPL.', 'CLIENT')
ON CONFLICT DO NOTHING;

-- Migracion de bases ya existentes (seed anterior con passwords en texto plano
-- y sin rol). Solo toca filas cuyo password todavia NO es un hash BCrypt:
-- una vez migradas no pisa claves cambiadas despues, pero en una base vieja
-- (todo en texto plano) SI reemplaza el password de las 3 cuentas del seed por
-- las credenciales de desarrollo de arriba.
UPDATE users SET role = 'ADMIN', password = '$2y$10$Z9sDmaOK04EOetsUMQ.5veSSQjMIsbOhIPP2uM6hGsb8lUqc1Tk6W'
  WHERE email = 'gerente@cineastral.test' AND password NOT LIKE '$2%';
UPDATE users SET role = 'CLIENT', password = '$2y$10$xTAgRJX595QG2E36/cRTKeyYOEVO0SpyA8mls4/XenmBqlQUFkPL.'
  WHERE email IN ('ana@example.com', 'luca@example.com') AND password NOT LIKE '$2%';

-- ---------- Funciones ----------
-- Horarios relativos a "ahora" para que la cartelera siempre muestre funciones futuras.
INSERT INTO cinema_functions (id, movie_id, room_id, start_time, price) VALUES
  (1, 1, 3, date_trunc('day', now()) + interval '1 day'  + interval '20 hours', 4200),
  (2, 1, 1, date_trunc('day', now()) + interval '2 days' + interval '22 hours', 3500),
  (3, 4, 3, date_trunc('day', now()) + interval '1 day'  + interval '21 hours', 4200),
  (4, 3, 2, date_trunc('day', now()) + interval '2 days' + interval '17 hours', 3000),
  (5, 2, 1, date_trunc('day', now()) + interval '3 days' + interval '23 hours', 3500),
  (6, 5, 2, date_trunc('day', now()) + interval '4 days' + interval '19 hours', 3200),
  (7, 6, 1, date_trunc('day', now()) + interval '5 days' + interval '20 hours', 3500)
ON CONFLICT DO NOTHING;

-- ---------- Tickets (asientos ya vendidos) ----------
-- Dejan la funcion 1 con la fila 5 parcialmente ocupada, util para probar
-- el manejo optimista de asientos ocupados y la vista "Mis entradas" de Ana.
INSERT INTO tickets (id, user_id, function_id, "row_number", "col_number", purchase_date) VALUES
  (1, 2, 1, 5, 5, now() - interval '2 days'),
  (2, 2, 1, 5, 6, now() - interval '2 days'),
  (3, 3, 1, 5, 7, now() - interval '1 day'),
  (4, 2, 3, 2, 3, now() - interval '6 hours')
ON CONFLICT DO NOTHING;

-- ---------- Reajuste de secuencias de identidad ----------
-- Necesario porque insertamos ids explicitos: sin esto, el proximo INSERT
-- de la app reutilizaria id=1 y fallaria por clave duplicada.
SELECT setval(pg_get_serial_sequence('cinema_rooms',     'id'), COALESCE((SELECT MAX(id) FROM cinema_rooms),     1));
SELECT setval(pg_get_serial_sequence('movies',           'id'), COALESCE((SELECT MAX(id) FROM movies),           1));
SELECT setval(pg_get_serial_sequence('users',            'id'), COALESCE((SELECT MAX(id) FROM users),            1));
SELECT setval(pg_get_serial_sequence('cinema_functions', 'id'), COALESCE((SELECT MAX(id) FROM cinema_functions), 1));
SELECT setval(pg_get_serial_sequence('tickets',          'id'), COALESCE((SELECT MAX(id) FROM tickets),          1));

-- ---------- Backfill del precio pagado ----------
-- Solo rellena NULLs (tickets previos a la columna y los del seed): nunca pisa un valor ya guardado,
-- asi un cambio posterior de precio de la funcion no se "deshace" al reiniciar.
UPDATE tickets SET price_paid = (SELECT f.price FROM cinema_functions f WHERE f.id = tickets.function_id)
WHERE price_paid IS NULL;

-- ---------- Garantia de admin ----------
-- Si la base ya tenia otro usuario con id 1, el INSERT de arriba omitio al gerente
-- (ON CONFLICT por id). Despues del reajuste de secuencias, lo crea con un id libre.
-- En una base nueva esto no hace nada (el gerente ya existe).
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
