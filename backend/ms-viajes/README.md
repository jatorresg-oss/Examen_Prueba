# ms-viajes · Viajes y seguimiento

Microservicio de viajes, estados y seguimiento del sistema **LogiTrans Express** (control de rutas y transporte de carga).

## Stack

- PHP 8.0+
- Slim Framework 4
- Eloquent ORM (`illuminate/database`)
- MySQL / MariaDB
- Composer

## Estructura

```
ms-viajes/
├─ app/
│  ├─ Controllers/          Lógica de negocio
│  ├─ Models/               Modelos Eloquent (incluye Usuario para auth)
│  ├─ Presentation/
│  │  ├─ Repositories/      Adaptadores HTTP (request → response)
│  │  └─ Routers/           Definición de endpoints
│  ├─ Middlewares/
│  │  ├─ cors.php
│  │  └─ auth.php            Valida token Bearer contra logitrans
│  └─ global/
│     └─ database_config.php
├─ public/index.php         Punto de entrada
├─ db/                      Scripts de la base de datos
├─ endpoints.http           Pruebas manuales de la API
├─ .env.example
├─ composer.json
└─ README.md
```

## Puesta en marcha

```bash
composer install
copy .env.example .env          # Linux/macOS: cp .env.example .env
C:\xampp\php\php.exe -S 127.0.0.1:8005 -t public
```

> `vendor/`, `.env` y `composer.lock` **no** se versionan (requisito del examen).

## Endpoints

| Método | Ruta | Autenticación | Descripción |
|---|---|---|---|
| GET | `/health` | No | Estado del microservicio |
| GET | `/viajes` | Sí (Bearer) | Listado de viajes programados (verificación de BD) |
| GET | `/viajes/{id}` | Sí (Bearer) | Detalle de un viaje programado |
| GET | `/viajes/{id}/historial` | Sí (Bearer) | Programación + cronología de novedades (`404` si no existe) |
| POST | `/viajes/{id}/iniciar` | Sí (Bearer) | `programado`/`retrasado` → `en_transito` |
| PATCH | `/viajes/{id}/estado` | Sí (Bearer) | Cambiar estado respetando las transiciones |
| POST | `/viajes/{id}/novedades` | Sí (Bearer) | Registrar novedad y actualizar estado (`201`) |
| POST | `/viajes/{id}/finalizar` | Sí (Bearer) | Finalizar un viaje iniciado |
| GET | `/seguimientos` | Sí (Bearer) | Listado de seguimientos (filtros opcionales) |

Todos los recursos excepto `/health` exigen `Authorization: Bearer <token>`. El
token se obtiene en `POST http://127.0.0.1:8001/login` y se valida contra la base
compartida `logitrans`, sin comunicación HTTP con ms-auth.

## Base de datos

Base de datos: **`logitrans`**, compartida con todos los servicios del
proyecto. Este microservicio vive en `backend/ms-viajes/` dentro del repositorio único.

### Programaciones

`ms-rutas` crea las filas de `programaciones_viajes`. `ms-viajes` lee esa misma
tabla (está en la base compartida `logitrans`) para iniciar el viaje, cambiar su
estado y finalizarlo. Cada novedad se registra en `seguimientos_viajes`.

## Base de viajes (Día 11)

`GET /viajes` admite los filtros `?conductor_id=&vehiculo_id=&ruta_id=&estado=&fecha=`
y `GET /viajes/{id}` devuelve una programación o `404` con `{ "message": "..." }`.
Los errores de base de datos responden `500` con el mismo formato.

## Operaciones de viaje (Día 12)

| Método | Ruta | Cuerpo | Respuesta |
|---|---|---|---|
| POST | `/viajes/{id}/iniciar` | `{}` o `{ "novedad": "..." }` (opcional) | `200` con `programacion` y `seguimiento` |
| PATCH | `/viajes/{id}/estado` | `{ "estado": "retrasado" }` | `200` con la programación |
| POST | `/viajes/{id}/novedades` | `{ "novedad": "...", "estado"?: "..." }` | `201` con `seguimiento` y `programacion` |
| POST | `/viajes/{id}/finalizar` | `{}` o `{ "novedad": "..." }` (opcional) | `200` con `programacion` y `seguimiento` |

Ejemplo:

```http
POST /viajes/1/novedades
Authorization: Bearer <token>
Content-Type: application/json

{ "novedad": "Retraso por bloqueo en la vía", "estado": "retrasado" }
```

### Reglas de negocio

- Un viaje nace `programado` en ms-rutas. Puede iniciarse desde `programado` o
  `retrasado`; un viaje cancelado o finalizado **no** se puede iniciar (`409`).
- Transiciones permitidas: `programado` → `en_transito` / `retrasado` /
  `cancelado`; `en_transito` → `retrasado` / `finalizado` / `cancelado`;
  `retrasado` → `en_transito` / `finalizado` / `cancelado`.
  `finalizado` y `cancelado` son terminales (`409` al intentar salir de ellos).
- Solo se puede finalizar un viaje `en_transito` o `retrasado` (`409` si está
  `programado`, `cancelado` o ya finalizado), y debe existir un seguimiento
  `en_transito` que acredite que el viaje fue iniciado (`409` en caso contrario).
- Toda novedad inserta una fila en `seguimientos_viajes` con la fecha y hora del
  servidor y actualiza el `estado` de `programaciones_viajes`. Si no se envía
  `estado`, se conserva el actual. Se permite repetir el mismo estado (por
  ejemplo, varias novedades seguidas en `retrasado`).
- Iniciar y finalizar también dejan su fila de seguimiento (`Viaje iniciado.` /
  `Viaje finalizado.`, o el texto enviado en `novedad`).
- `PATCH /estado` solo cambia la columna `estado`; para dejar constancia en el
  historial use `POST /novedades`.
- Errores con `{ "message": "..." }`: `400` cuerpo inválido, `401` token,
  `404` programación inexistente, `409` transición no permitida, `422` estado o
  novedad inválidos, `500` base de datos.

## Historial y consulta de novedades (Día 13)

| Método | Ruta | Respuesta |
|---|---|---|
| GET | `/viajes/{id}/historial` | `200` con `{ "programacion": {...}, "seguimientos": [...] }`; `404` si la programación no existe |
| GET | `/seguimientos` | `200` con todas las filas de `seguimientos_viajes` |

`GET /viajes/{id}/historial` devuelve el estado actual de `programaciones_viajes`
junto a todas sus filas de `seguimientos_viajes`, ordenadas por `fecha`, `hora`
e `id` (cronología). Un viaje recién programado responde con la lista vacía.

`GET /seguimientos` admite los filtros opcionales `programacion_viaje_id`,
`estado` y `fecha`, por ejemplo
`GET /seguimientos?programacion_viaje_id=2&estado=en_transito`. Si el filtro
`programacion_viaje_id` no es numérico se ignora; los errores de base de datos
responden `500` con `{ "message": "..." }`, sin exponer detalles SQL.

## Estado del proyecto

- **Día 1:** esqueleto del microservicio, CORS, conexión a la base de datos y
  endpoint de salud.
- **Día 2:** base única `logitrans`, modelo ajustado y datos de prueba.
- **Día 3:** middleware de token compartido por los 5 microservicios.
- **Día 11:** base de viajes: `ViajesController`, `ViajesRepository` y lectura de
  `programaciones_viajes` desde la base compartida.
- **Día 12:** iniciar, cambiar estado, registrar novedades y finalizar, con
  transiciones validadas y registro en `seguimientos_viajes`.
- **Día 13:** historial por viaje (`GET /viajes/{id}/historial`), filtros en
  `/seguimientos` y pantalla de detalle en el frontend.