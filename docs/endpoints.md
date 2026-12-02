# Referencia de endpoints — LogiTrans Express

Documento consolidado de la API. Cada microservicio mantiene además su propio
`README.md` y su `endpoints.http` con ejemplos ejecutables.

## Servicios y puertos

| Servicio | Puerto | Responsabilidad | Tablas |
|---|---|---|---|
| `ms-auth` | 8001 | Autenticación y usuarios | `usuarios` |
| `ms-conductores` | 8002 | Conductores | `conductores` |
| `ms-vehiculos` | 8003 | Vehículos | `vehiculos` |
| `ms-rutas` | 8004 | Rutas y programación de viajes | `rutas`, `programaciones_viajes` |
| `ms-viajes` | 8005 | Viajes, estados y seguimiento | `programaciones_viajes`, `seguimientos_viajes` |
| `frontend` | 5501 | Interfaz web (HTML/CSS/JS Vanilla) | — |

Todas las respuestas son `application/json; charset` con codificación UTF-8.

## Convenciones comunes

- **Autenticación:** todo endpoint excepto `GET /health` y `POST /login` requiere
  la cabecera `Authorization: Bearer <token>`.
- **Token:** se obtiene en `ms-auth` (`POST /login`) y se valida contra la tabla
  `usuarios` de la base compartida `logitrans` (`token = ? AND sesion_activa = 1`).
  No hay comunicación HTTP entre microservicios.
- **Códigos de error** con el cuerpo `{ "message": "..." }`:

| Código | Significado |
|---|---|
| `400` | Cuerpo JSON inválido o tipos incorrectos |
| `401` | Token ausente, inválido o sesión cerrada |
| `403` | Usuario inactivo (solo login) |
| `404` | Recurso no encontrado |
| `409` | Conflicto: duplicado, recurso ocupado o transición no permitida |
| `422` | Datos inválidos (obligatorios, formato, rangos) |
| `500` | Error de base de datos o error inesperado |

- **CORS:** cada servicio responde a `OPTIONS` y a las cabeceras
  `Access-Control-Allow-*` mediante `app/Middlewares/cors.php`.

---

## 1. ms-auth (8001)

| Método | Ruta | Auth | Descripción |
|---|---|---|---|
| GET | `/health` | No | Estado del servicio |
| POST | `/login` | No | Inicia sesión; acepta `usuario` o `correo` |
| GET | `/validate` | Sí | Verifica el token y devuelve el usuario |
| POST | `/logout` | Sí | Invalida el token y cierra la sesión |
| GET | `/usuarios` | Sí | Listado de usuarios (sin `contrasena`/`token`) |

### `POST /login`

```http
POST /login
Content-Type: application/json

{ "usuario": "admin", "password": "admin123" }
```

Respuesta `200`:

```json
{
  "token": "ae227ec9b9b91d999efd64d850918f2fd295fa95451cb0ef129a090d1514ef03",
  "user": {
    "id": 1,
    "nombre": "Administrador General",
    "correo": "admin@logitrans.com",
    "usuario": "admin",
    "rol": "administrador"
  }
}
```

- Credenciales inválidas → `401` `{ "message": "Credenciales incorrectas" }`.
- Usuario `inactivo` → `403`.
- El token se genera con `bin2hex(random_bytes(32))` y se guarda en `usuarios.token`
  con `sesion_activa = 1`.

### `GET /validate`

Respuesta `200`:

```json
{ "valid": true, "user": { "id": 1, "nombre": "...", "correo": "...", "usuario": "admin", "rol": "administrador" } }
```

### `POST /logout`

Respuesta `200`: `{ "message": "Sesión cerrada correctamente." }`.
Deja `token = NULL` y `sesion_activa = 0`.

---

## 2. ms-conductores (8002)

Todos los endpoints requieren token.

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/conductores` | Listado; acepta `?documento=&licencia=&estado=` |
| GET | `/conductores/buscar` | Alias de búsqueda con los mismos filtros |
| GET | `/conductores/estado/{estado}` | Filtra por estado (`disponible`, `en_ruta`, `inactivo`) |
| GET | `/conductores/{id}` | Detalle (`404` si no existe) |
| POST | `/conductores` | Crear (`201`) |
| PUT | `/conductores/{id}` | Editar todos los datos |
| PATCH | `/conductores/{id}` | Editar datos parciales |
| PATCH | `/conductores/{id}/estado` | Cambiar solo el estado |
| DELETE | `/conductores/{id}` | Eliminar (bloqueado si tiene programaciones) |

### `POST /conductores`

```http
POST /conductores
Authorization: Bearer <token>
Content-Type: application/json

{
  "nombres": "Carlos",
  "apellidos": "Ramírez",
  "documento": "1020304050",
  "telefono": "3001234567",
  "correo": "carlos@logitrans.com",
  "numero_licencia": "LIC-1020",
  "categoria_licencia": "C2",
  "fecha_vencimiento_licencia": "2027-06-30"
}
```

Validaciones: documento, correo y número de licencia **únicos** (`409`);
obligatorios (`422`); fecha de vencimiento válida y no vencida al crear (`422`).

### `PATCH /conductores/{id}/estado`

```json
{ "estado": "en_ruta" }
```

Estado fuera de `disponible | en_ruta | inactivo` → `422`.

---

## 3. ms-vehiculos (8003)

Todos los endpoints requieren token.

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/vehiculos` | Listado; acepta `?placa=&tipo=&estado=` |
| GET | `/vehiculos/buscar` | Alias de búsqueda |
| GET | `/vehiculos/estado/{estado}` | Filtra por estado |
| GET | `/vehiculos/tipo/{tipo}` | Filtra por tipo de vehículo |
| GET | `/vehiculos/{id}` | Detalle |
| POST | `/vehiculos` | Crear (`201`) |
| PUT | `/vehiculos/{id}` | Editar todos los datos |
| PATCH | `/vehiculos/{id}` | Editar datos parciales |
| PATCH | `/vehiculos/{id}/estado` | Cambiar solo el estado |
| DELETE | `/vehiculos/{id}` | Eliminar (bloqueado si tiene programaciones) |

### `POST /vehiculos`

```json
{
  "placa": "ABC123",
  "tipo_vehiculo": "Camión",
  "capacidad_carga": 12.5,
  "modelo": "2024",
  "marca": "Chevrolet",
  "estado": "disponible"
}
```

Validaciones: placa única (`409`), capacidad de carga **mayor que 0** (`422`),
obligatorios (`422`). Estados: `disponible | en_ruta | mantenimiento | inactivo`.

---

## 4. ms-rutas (8004)

Todos los endpoints requieren token.

### Rutas

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/rutas` | Listado; acepta `?ciudad=&origen=&destino=&tiempo=` |
| GET | `/rutas/buscar` | Alias de búsqueda |
| GET | `/rutas/ciudad/{ciudad}` | Origen **o** destino coincide |
| GET | `/rutas/tiempos` | Consulta de tiempos estimados |
| GET | `/rutas/{id}` | Detalle |
| POST | `/rutas` | Crear (`201`) |
| PUT | `/rutas/{id}` | Editar todos los datos |
| PATCH | `/rutas/{id}` | Editar datos parciales |
| DELETE | `/rutas/{id}` | Eliminar (bloqueado si tiene programaciones) |

```json
{
  "ciudad_origen": "Bogotá",
  "ciudad_destino": "Bucaramanga",
  "distancia": 390.5,
  "tiempo_estimado": "7 horas",
  "observaciones": "Ruta de prueba"
}
```

Validaciones: ruta duplicada (origen + destino, validada en PHP) → `409`;
`distancia` numérica **mayor que 0** → `422`; obligatorios → `422`.

### Programación de viajes

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/programaciones` | Listado; acepta `?conductor_id=&vehiculo_id=&ruta_id=&estado=&fecha=` |
| GET | `/programaciones/{id}` | Detalle (`404`) |
| POST | `/programaciones` | Programar (`201`); nace en `programado` |
| PUT | `/programaciones/{id}` | Reprogramar todos los campos editables |
| PATCH | `/programaciones/{id}` | Reprogramación parcial o cancelación |

No existe `DELETE`: un viaje se cancela con
`PATCH { "estado": "cancelado" }` para conservar el historial.

```json
{
  "conductor_id": 1,
  "vehiculo_id": 1,
  "ruta_id": 1,
  "fecha_salida": "2026-12-10",
  "hora_salida": "06:00",
  "fecha_estimada_llegada": "2026-12-11",
  "observaciones": "Salida desde el centro de carga"
}
```

Validaciones: IDs existentes (`422`); conductor `inactivo` o vehículo en
`mantenimiento`/`inactivo` → `409`; solapamiento de conductor o vehículo en la
misma fecha con viajes `programado`/`en_transito`/`retrasado` → `409`; fechas
coherentes (`422`). El contrato completo está en
[`contrato-programacion.md`](contrato-programacion.md).

---

## 5. ms-viajes (8005)

Todos los endpoints requieren token. Opera sobre `programaciones_viajes`
(compartida con `ms-rutas`) y `seguimientos_viajes`.

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/viajes` | Listado; acepta `?conductor_id=&vehiculo_id=&ruta_id=&estado=&fecha=` |
| GET | `/viajes/{id}` | Detalle del viaje (`404`) |
| POST | `/viajes/{id}/iniciar` | `programado`/`retrasado` → `en_transito` |
| PATCH | `/viajes/{id}/estado` | Cambia el estado respetando transiciones |
| POST | `/viajes/{id}/novedades` | Registra una novedad en el historial (`201`) |
| POST | `/viajes/{id}/finalizar` | Finaliza un viaje iniciado |
| GET | `/viajes/{id}/historial` | Programación + cronología de seguimientos |
| GET | `/seguimientos` | Listado; acepta `?programacion_viaje_id=&estado=&fecha=` |

### Transiciones permitidas

| Desde | Hacia |
|---|---|
| `programado` | `en_transito`, `retrasado`, `cancelado` |
| `en_transito` | `retrasado`, `finalizado`, `cancelado` |
| `retrasado` | `en_transito`, `finalizado`, `cancelado` |
| `finalizado` | — |
| `cancelado` | — |

Transición no permitida → `409`. No se puede iniciar un viaje `cancelado` ni
finalizar uno que no se haya iniciado.

### `POST /viajes/{id}/novedades`

```json
{ "novedad": "Retraso por lluvia en la vía", "estado": "retrasado" }
```

Inserta una fila en `seguimientos_viajes` y actualiza el estado actual en
`programaciones_viajes`.

### `POST /viajes/{id}/finalizar`

```json
{ "novedad": "Llegada sin novedad" }
```

`novedad` es opcional; el estado pasa a `finalizado`.

---

## Flujo end-to-end de referencia

```
POST /login                          (8001)  → token
POST /conductores                    (8002)  → conductor_id
POST /vehiculos                      (8003)  → vehiculo_id
POST /rutas                          (8004)  → ruta_id
POST /programaciones                 (8004)  → programacion_id  (estado programado)
POST /viajes/{id}/iniciar            (8005)  → en_transito
POST /viajes/{id}/novedades          (8005)  → seguimiento + estado
PATCH /viajes/{id}/estado            (8005)  → transición
POST /viajes/{id}/finalizar          (8005)  → finalizado
GET  /viajes/{id}/historial          (8005)  → programación + cronología
POST /logout                         (8001)  → cierra sesión
```

Este flujo se verifica automáticamente con `scripts/smoke-test.ps1`.
