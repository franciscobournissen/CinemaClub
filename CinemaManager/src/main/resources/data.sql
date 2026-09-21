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
--  NOTA: los passwords van en texto plano a proposito (el backend
--  todavia no hashea). Cambiar cuando se agregue la capa de auth.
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

-- ---------- Usuarios ----------
-- user 1 pensado como gerente/demo; 2 y 3 como clientes.
-- (el campo 'role' todavia no existe en el modelo - ver "Alcance futuro" en el proyecto)
INSERT INTO users (id, name, email, password) VALUES
  (1, 'Gerente Demo', 'gerente@cineastral.test', 'admin1234'),
  (2, 'Ana Gomez',    'ana@example.com',         'demo1234'),
  (3, 'Luca Perez',   'luca@example.com',        'demo1234')
ON CONFLICT DO NOTHING;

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
