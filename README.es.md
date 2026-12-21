# Cine Astral

[![CI](https://github.com/franciscobournissen/CinemaClub/actions/workflows/ci.yml/badge.svg)](https://github.com/franciscobournissen/CinemaClub/actions/workflows/ci.yml)
![Java 21](https://img.shields.io/badge/Java-21-orange)
![Spring Boot 3.2](https://img.shields.io/badge/Spring%20Boot-3.2-6db33f)
![Angular 21](https://img.shields.io/badge/Angular-21-dd0031)
![License MIT](https://img.shields.io/badge/license-MIT-blue)

[English](README.md) · Español

Un sistema de gestión de cine full-stack: los clientes recorren la cartelera, eligen butacas en un mapa y compran entradas, mientras que los administradores gestionan películas, funciones, salas y usuarios desde un panel responsive. Es un proyecto de muestra, hecho para practicar y mostrar una ingeniería pensada para producción (seguridad, integridad de datos, tests, accesibilidad y diseño responsive). La interfaz está en español.

<p align="center">
  <img src="docs/screenshots/client-catalog-desktop.jpg" alt="Cartelera con pósters reales y búsqueda instantánea por título" width="860">
</p>

## Funcionalidades

**Clientes**
- Cartelera como grilla de pósters con búsqueda instantánea por título (coincidencias parciales, sin distinguir acentos, ordenadas por relevancia y compartibles por URL).
- Página de la película con las próximas funciones agrupadas por día.
- Mapa de butacas con asientos ocupados y fuera de servicio, selección múltiple, subtotal en vivo y compra atómica.
- "Mis tickets": funciones próximas y pasadas, con la fecha de compra como dato secundario.
- Diseño mobile-first con barra de pestañas inferior.

**Administradores**
- Panel: ventas, ocupación, gráfico de ventas diarias, películas más vendidas y próximas funciones con insignia de poca venta.
- ABM completo de películas (con pósters), funciones, salas (grilla interactiva para inhabilitar butacas) y usuarios.
- Programación de funciones con validación de superposición en la sala y un paso de revisión obligatorio antes de publicar.
- Eliminaciones seguras: una vista previa del impacto avisa qué se perdería antes de borrar nada.
- Usable desde el celular: tablas reducidas, menús de acciones por fila y un menú de secciones desplegable.

<table>
  <tr>
    <td><img src="docs/screenshots/client-seat-selection-desktop.jpg" alt="Selección de butacas" width="420"></td>
    <td><img src="docs/screenshots/client-my-tickets-desktop.jpg" alt="Mis tickets" width="420"></td>
  </tr>
  <tr>
    <td colspan="2"><img src="docs/screenshots/admin-dashboard-desktop.jpg" alt="Panel del administrador" width="860"></td>
  </tr>
</table>

<table>
  <tr>
    <td><img src="docs/screenshots/client-catalog-search-phone.jpg" alt="Cartelera con búsqueda en un celular" width="250"></td>
    <td><img src="docs/screenshots/client-seat-selection-phone.jpg" alt="Selección de butacas en un celular" width="250"></td>
    <td><img src="docs/screenshots/admin-movies-row-menu-phone.jpg" alt="Películas del admin en un celular" width="250"></td>
  </tr>
</table>

## Stack tecnológico

| Capa | Tecnología |
|---|---|
| Backend | Java 21, Spring Boot 3.2, Spring Data JPA (Hibernate), Spring Security con JWT |
| Base de datos | PostgreSQL |
| Frontend | Angular 21 (componentes standalone, signals), TypeScript 5.9, CSS plano con tokens de diseño |
| Tests | JUnit 5 y Mockito (backend, 399 tests), Vitest (frontend, 599 tests) |
| Herramientas | Maven, Docker Compose, GitHub Actions |
| API externa | [TMDB](https://www.themoviedb.org/) para los pósters (opcional) |

```mermaid
flowchart LR
    Browser["SPA Angular<br/>clientes y admin"] -- "REST + JWT" --> API["API Spring Boot"]
    API --> DB[("PostgreSQL")]
    API -- "búsqueda de pósters" --> TMDB["API de TMDB"]
```

## Notas de ingeniería

- **Autenticación.** JWT sin estado (120 minutos). El rol se vuelve a leer de la base en cada request, y una versión de token por usuario invalida todos los tokens de quien cambió su contraseña.
- **Protección contra fuerza bruta.** Los logins fallidos se limitan por cuenta (5 por IP y email) y por IP (20), en una ventana deslizante de 15 minutos, respondiendo `429` con `Retry-After`. Los contadores viven en memoria, así que son por instancia.
- **Integridad de datos.** El precio pagado se guarda en cada ticket, así que editar el precio de una función nunca reescribe el historial de ingresos. Las butacas están protegidas por una restricción única y las compras de varias butacas son atómicas y resistentes a condiciones de carrera, con mensajes de error precisos cuando otra persona se queda con un asiento primero.
- **Operaciones destructivas seguras.** Eliminar una película, función o sala borra en cascada sus tickets en una sola transacción, precedido por una vista previa del impacto. Las líneas de auditoría se escriben solo después del commit, así que un borrado revertido no deja rastro.
- **Estado del frontend.** Signals más guardas de secuencia de requests, para que una respuesta tardía nunca pise a una más nueva.
- **Sistema de diseño.** Un tema oscuro derivado del logo, construido sobre tokens semánticos, con contraste verificado, foco visible, enlace para saltar al contenido, soporte de movimiento reducido y áreas táctiles de 44 px.
- **Búsqueda.** Índice en memoria que se arma una vez por lista: cada tecla solo recorre cadenas normalizadas, sin viajes al servidor.
- **Testing.** En el backend están cubiertas las reglas de negocio, las reglas de seguridad y la forma de los errores; los tests del frontend manejan los componentes a través del DOM.

## Primeros pasos

### Con Docker (recomendado)

```bash
JWT_SECRET=$(openssl rand -base64 48) docker compose up --build
```

Después abrí http://localhost:4200. Los puertos, la alternativa con un archivo de entorno y cómo reiniciar la base están en [docs/docker.md](docs/docker.md).

### Sin Docker

Requisitos: JDK 21, Maven, Node 22 y una base PostgreSQL llamada `cinema_db` (usuario `postgres`, sin contraseña, `localhost:5432`).

```bash
# Backend (http://localhost:8080)
# El secreto JWT no tiene valor por defecto: copiá el archivo de configuración de ejemplo o exportá JWT_SECRET (32+ caracteres).
cd CinemaManager
mvn spring-boot:run

# Frontend (http://localhost:4200)
cd cinema-front
npm ci
npx ng serve
```

El primer arranque crea las tablas y carga los datos de ejemplo (películas, salas, funciones y usuarios de demo). Los pósters necesitan una clave gratuita de TMDB en `app.tmdb.api-key`; sin ella la app muestra marcadores de posición, salvo en las películas de ejemplo, cuyas URLs de póster forman parte del seed.

### Cuentas de demo

| Rol | Email | Contraseña |
|---|---|---|
| Administrador | `gerente@cineastral.test` | `admin1234` |
| Cliente | `ana@example.com` | `demo1234` |
| Cliente | `luca@example.com` | `demo1234` |

Estas cuentas existen solo en los datos de ejemplo de este proyecto de demostración.

### Tests

```bash
cd CinemaManager && mvn test
cd cinema-front && npx ng test --watch=false
```

## Estructura del proyecto

```
CinemaManager/    API Spring Boot (controller, service, repository, model, dto, security, config)
cinema-front/     App Angular (pages, layouts, componentes compartidos, services, utils)
docs/             Guía de Docker y capturas de pantalla
docker-compose.yml
```

## Limitaciones conocidas

- No hay pagos ni reembolsos, ni código QR ni validación de tickets: son decisiones de un negocio real.
- Eliminar una función elimina sus tickets; no se implementó el archivado.
- La búsqueda por título no tolera errores de tipeo, porque eso sería una regla de negocio a definir por el cliente.
- La limitación de logins está en memoria, así que es por instancia.
- La interfaz está solo en español (sin i18n).

## Créditos y licencia

Los datos y pósters de las películas provienen de TMDB. This product uses the TMDB API but is not endorsed or certified by TMDB.

Publicado bajo la [Licencia MIT](LICENSE).
