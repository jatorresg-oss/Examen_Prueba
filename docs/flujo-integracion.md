# Flujo de integración end-to-end (Día 14)

Este documento describe cómo se conectan el frontend y los cinco
microservicios para completar el ciclo operativo de un viaje, y deja constancia
de las pruebas ejecutadas el **1 de diciembre de 2026**.

## Participantes

| Componente | Puerto | Responsabilidad en el flujo |
|---|---|---|
| `frontend` | 5501 | Login, panel, programación, viajes y seguimiento |
| `ms-auth` | 8001 | Login, `/validate` y logout del token |
| `ms-conductores` | 8002 | Catálogo de conductores disponibles |
| `ms-vehiculos` | 8003 | Catálogo de vehículos disponibles |
| `ms-rutas` | 8004 | Rutas y creación/reprogramación de programaciones |
| `ms-viajes` | 8005 | Inicio, estados, novedades, finalización e historial |
| `logitrans` (MySQL) | — | Base única compartida por los cinco servicios |

No existe comunicación HTTP entre microservicios ni gateway: cada servicio lee
y escribe directamente en `logitrans`. El frontend es el único que orquesta las
llamadas a los distintos puertos.

## Flujo completo

1. **Login** (`POST /login` en ms-auth). El frontend guarda `token` y `user` en
   `sessionStorage`; el panel valida la sesión con `GET /validate`.
2. **Catálogos**. El panel y la programación consultan conductores y vehículos
   con `estado=disponible`, y todas las rutas. Los catálogos se cargan **antes**
   de pintar las tablas para resolver nombres desde la primera renderización.
3. **Programar** (`POST /programaciones` en ms-rutas). Se validan referencias,
   fechas, conductor no inactivo, vehículo sin mantenimiento y ausencia de otra
   programación activa del mismo conductor/vehículo en la fecha. El viaje nace
   en estado `programado`.
4. **Listado y detalle** (`GET /viajes` y `GET /viajes/{id}` en ms-viajes). El
   detalle combina la programación con los nombres de los catálogos y consulta
   el historial con `GET /viajes/{id}/historial`.
5. **Iniciar** (`POST /viajes/{id}/iniciar`). Pasa de `programado`/`retrasado` a
   `en_transito` y crea la primera fila en `seguimientos_viajes`.
6. **Novedad** (`POST /viajes/{id}/novedades`). Inserta la novedad y,
   opcionalmente, aplica una transición válida (por ejemplo `retrasado`).
7. **Cambio de estado** (`PATCH /viajes/{id}/estado`). Respeta las transiciones:
   `programado → en_transito/retrasado/cancelado`,
   `en_transito → retrasado/finalizado/cancelado`,
   `retrasado → en_transito/finalizado/cancelado`; `finalizado` y `cancelado`
   son terminales.
8. **Finalizar** (`POST /viajes/{id}/finalizar`). Solo si el viaje fue iniciado
   (existe un seguimiento `en_transito`). Registra la novedad de cierre.
9. **Panel** (`dashboard.html`). Refleja los contadores de los cinco servicios y
   las salidas activas; desde cada fila se abre el detalle para continuar el
   flujo.

## Reglas de integración

- **Token simple**: todos los endpoints salvo `/health` y `POST /login` exigen
  `Authorization: Bearer <token>`. Cualquier `401` limpia la sesión y vuelve al
  login.
- **Doble validación**: el frontend pre-valida para dar respuesta inmediata y el
  backend revalida todas las reglas antes de escribir.
- **Estados del viaje**: `programado`, `en_transito`, `retrasado`, `finalizado`
  y `cancelado`. ms-rutas solo reprograma/cancela programaciones editables;
  ms-viajes gestiona el resto de transiciones.
- **Persistencia del seguimiento**: iniciar, registrar novedad y finalizar
  insertan filas en `seguimientos_viajes` con fecha y hora del servidor.
- **Errores**: los servicios responden JSON con `{ "message": "..." }` y códigos
  400/401/404/409/422/500. El frontend muestra el mensaje del backend.
- **Degradación parcial**: el panel usa `Promise.allSettled`; si un servicio no
  responde, mantiene el resto de contadores y avisa cuál falló.

## Pruebas ejecutadas

### Flujo HTTP real (15 comprobaciones, 0 fallos)

Se levantaron MySQL, los cinco servicios y el frontend, y se ejecutó el flujo
completo con el usuario `admin`:

| # | Comprobación | Resultado |
|---|---|---|
| 1 | `POST /login` con `admin` / `admin123` | 200 con token y usuario |
| 2 | `GET /validate` con el token | 200 y sesión válida |
| 3 | Catálogo de conductores disponibles | 200, datos |
| 4 | Catálogo de vehículos disponibles | 200, datos |
| 5 | Catálogo de rutas | 200, datos |
| 6 | `POST /programaciones` con fecha futura | 201 en estado `programado` |
| 7 | Finalizar un viaje no iniciado | 409 |
| 8 | `POST /viajes/{id}/iniciar` | 200, estado `en_transito` |
| 9 | `POST /viajes/{id}/novedades` con `retrasado` | 201, estado `retrasado` |
| 10 | `PATCH /viajes/{id}/estado` a `en_transito` | 200 |
| 11 | `POST /viajes/{id}/finalizar` | 200, estado `finalizado` |
| 12 | `GET /viajes/{id}/historial` | 200, 3 registros |
| 13 | `GET /seguimientos?...&estado=finalizado` | 200, 1 registro |
| 14 | Iniciar un viaje finalizado | 409 |
| 15 | Endpoint protegido sin token | 401 |

Los datos creados por la prueba se eliminaron al final para conservar los seeds
de demostración.

### Renderizado real en navegador

Con Chrome headless y una sesión válida se cargaron las páginas y se verificó el
DOM final:

- `dashboard.html`: contadores (3 conductores, 3 vehículos, 3 rutas,
  2 viajes activos, 1 novedad), salidas activas con nombres y badges.
- `viajes.html`: conductor, placa y ruta resueltos por nombre.
- `viaje-detalle.html?id=1`: programación, estado e historial.
- `programacion.html`, `conductores.html`, `vehiculos.html` y `rutas.html`:
  tablas y catálogos cargados sin errores.
- Panel con ms-conductores detenido: mensaje de error parcial, tarjeta «Sin
  conexión» y resto de contadores intactos.

### Cómo repetir la verificación

```powershell
powershell -ExecutionPolicy Bypass -File scripts\start-all.ps1
powershell -ExecutionPolicy Bypass -File scripts\health-check.ps1
```

Después se puede recorrer el flujo manualmente desde
<http://127.0.0.1:5501> o usar los `endpoints.http` de ms-rutas y ms-viajes en
el orden descrito arriba.
