# LogiTrans Express

Sistema Web de Control de Rutas y Transporte de Carga. Repositorio único del
proyecto: contiene el **frontend** y los **5 microservicios** del backend, todos
conectados a una sola base de datos (`logitrans`).

- **Frontend:** HTML5, CSS3 y JavaScript Vanilla (`fetch`).
- **Backend:** PHP 8.0+ + Slim Framework 4 + Eloquent ORM + Composer.
- **Base de datos:** MySQL / MariaDB, base única `logitrans`.
- **Autenticación:** token simple validado contra la tabla `usuarios`.

> Compatible con **PHP 8.0** en adelante. La plataforma de Composer está fijada
> en `8.0.30` en los cinco microservicios para que `vendor/` funcione en equipos
> con esa versión.

## Estructura

```
frontend-logistica/
├─ frontend/                     Interfaz web (puerto 5501)
│  ├─ index.html                 Inicio de sesión
│  ├─ pages/
│  │  ├─ dashboard.html          Panel con contadores y salidas activas
│  │  ├─ conductores.html        ABM de conductores
│  │  ├─ vehiculos.html          ABM de vehículos
│  │  ├─ rutas.html              ABM de rutas y tiempos estimados
│  │  ├─ programacion.html       Programación de viajes
│  │  ├─ viajes.html             Listado de viajes
│  │  └─ viaje-detalle.html      Detalle, novedades e historial
│  ├─ css/styles.css
│  └─ js/                        api.js, auth.js, login.js, dashboard.js,
│                                ui.js, conductores.js, vehiculos.js,
│                                rutas.js, programacion.js, viajes.js,
│                                viaje-detalle.js
├─ backend/
│  ├─ ms-auth/                   Autenticación            (8001)
│  ├─ ms-conductores/            Conductores              (8002)
│  ├─ ms-vehiculos/              Vehículos                (8003)
│  ├─ ms-rutas/                  Rutas y programación     (8004)
│  └─ ms-viajes/                 Viajes y seguimiento     (8005)
├─ db/
│  ├─ logitrans.sql              Esquema único + datos de prueba
│  └─ README.md                  Instrucciones de importación
├─ docs/
│  ├─ endpoints.md               Referencia consolidada de la API
│  ├─ contrato-programacion.md   Contrato de la programación (Día 10)
│  └─ flujo-integracion.md       Flujo end-to-end y pruebas (Día 14)
├─ scripts/
│  ├─ lib.ps1                    Detección de PHP, Composer y MySQL
│  ├─ setup.ps1                  Crea .env e instala dependencias
│  ├─ start-all.ps1              Levanta frontend y servicios
│  ├─ health-check.ps1           Verifica /health
│  ├─ smoke-test.ps1             Regresión end-to-end de la API
│  └─ import-db.ps1              Importa db/logitrans.sql
├─ instalar.bat                  Inicio rápido: instala dependencias (Windows)
├─ iniciar.bat                   Inicio rápido: levanta el sistema (Windows)
└─ README.md
```

Cada microservicio es **independiente**: tiene su propio `composer.json`,
`vendor/`, `.env` y puerto, y mantiene el patrón del profesor
(`Controllers / Models / Presentation\Repositories / Presentation\Routers /
Middlewares / global`). Comparten únicamente la base de datos `logitrans`.

## Requisitos

- PHP **8.0 o superior** con las extensiones `pdo_mysql`, `mbstring`,
  `fileinfo` y `openssl`.
- Composer 2 (`C:\xampp\php\composer.phar` en XAMPP).
- MySQL / MariaDB iniciados.

Los scripts detectan PHP, Composer y MySQL automáticamente (PATH, XAMPP en
`C:\`, `D:\`, `E:\`, etc.). Si usas rutas distintas, define
`LOGITRANS_PHP_BIN`, `LOGITRANS_COMPOSER`, `LOGITRANS_MYSQL_BIN` y/o
`LOGITRANS_MYSQLD_BIN`.

## Puesta en marcha

### Inicio rápido en Windows (doble clic)

Si acabas de descargar el repositorio:

1. **MySQL**: si el puerto 3306 no está escuchando, los scripts intentan
   arrancar `mysqld` de XAMPP por su cuenta (verás una ventana
   `LogiTrans MySQL`; no la cierres mientras uses la página). También puedes
   iniciarlo desde el panel de XAMPP.
2. Doble clic en **`instalar.bat`**: detecta PHP y Composer, crea el `.env` de
   cada servicio, instala `vendor/` en los 5 microservicios y ofrece importar la
   base `logitrans` (arranca MySQL si hace falta).
3. Doble clic en **`iniciar.bat`**: comprueba MySQL, avisa si algún puerto ya
   está ocupado, abre una ventana por servicio (8001–8005) y el frontend
   (5501), y lanza el navegador en `http://127.0.0.1:5501`.

Ambos archivos detectan PHP y Composer en el PATH o en XAMPP (`C:`, `D:`, `E:`)
y respetan `LOGITRANS_PHP_BIN` y `LOGITRANS_COMPOSER` si están definidos.

### 1. Base de datos

```powershell
powershell -ExecutionPolicy Bypass -File scripts\import-db.ps1
```

o desde phpMyAdmin importando `db/logitrans.sql`. Ver `db/README.md`.

### 2. Dependencias y configuración (una sola vez)

```powershell
powershell -ExecutionPolicy Bypass -File scripts\setup.ps1
```

Crea el `.env` de cada servicio a partir de `.env.example` e instala `vendor/`
con Composer. Usa `-Force` para reinstalar todo.

### 3. Servicios y frontend

```powershell
powershell -ExecutionPolicy Bypass -File scripts\start-all.ps1
powershell -ExecutionPolicy Bypass -File scripts\health-check.ps1 -IncludeFrontend
```

Abrir <http://127.0.0.1:5501>.

### Prueba de regresión

```powershell
powershell -ExecutionPolicy Bypass -File scripts\smoke-test.ps1
```

Recorre login → conductores → vehículos → rutas → programación → viajes →
seguimiento → logout (38 comprobaciones, incluidos duplicados `409`, datos
inválidos `422` y `401` sin token).

### Arranque manual (una terminal por servicio)

```powershell
cd backend\ms-auth;        php -S 127.0.0.1:8001 -t public
cd backend\ms-conductores; php -S 127.0.0.1:8002 -t public
cd backend\ms-vehiculos;   php -S 127.0.0.1:8003 -t public
cd backend\ms-rutas;       php -S 127.0.0.1:8004 -t public
cd backend\ms-viajes;      php -S 127.0.0.1:8005 -t public
cd frontend;               php -S 127.0.0.1:5501
```

> El puerto 5500 está ocupado por el listener de Oracle (`tnslsnr`); por eso el
> frontend usa el 5501.

### Acceso desde otro equipo de la red

```powershell
powershell -ExecutionPolicy Bypass -File scripts\start-all.ps1 -BindHost 0.0.0.0
powershell -ExecutionPolicy Bypass -File scripts\health-check.ps1 -ServerHost 192.168.1.50 -IncludeFrontend
```

El frontend resuelve el host de las APIs a partir del host desde el que se abre
la página (`js/api.js`), así que funciona igual en `127.0.0.1`, `localhost` o la
IP del equipo que sirve el proyecto.

## Endpoints

| Servicio | Puerto | Base | Endpoints implementados |
|---|---|---|---|
| ms-auth | 8001 | `logitrans` | `GET /health`, `POST /login`, `GET /validate`, `POST /logout`, `GET /usuarios` |
| ms-conductores | 8002 | `logitrans` | `GET /health`, CRUD de `/conductores`, búsquedas y cambio de estado |
| ms-vehiculos | 8003 | `logitrans` | `GET /health`, CRUD de `/vehiculos`, búsquedas y cambio de estado |
| ms-rutas | 8004 | `logitrans` | `GET /health`, CRUD de `/rutas`, búsquedas, tiempos y CRUD de programaciones (alta, filtros, reprogramación y cancelación) |
| ms-viajes | 8005 | `logitrans` | `GET /health`, `GET /viajes`, `GET /viajes/{id}`, `GET /viajes/{id}/historial`, iniciar, cambio de estado, novedades, finalizar y `GET /seguimientos` con filtros |

Cada servicio documenta su contrato en su propio `README.md` y en
`endpoints.http`. La referencia consolidada de toda la API está en
[`docs/endpoints.md`](docs/endpoints.md); el contrato de programación de viajes
(implementado en el Día 10 y conectado al frontend en el Día 11) está en
[`docs/contrato-programacion.md`](docs/contrato-programacion.md).

## Autenticación

Todos los endpoints excepto `/health` y `POST /login` requieren la cabecera
`Authorization: Bearer <token>`. El token se obtiene con:

```http
POST http://127.0.0.1:8001/login
Content-Type: application/json

{ "usuario": "admin", "password": "admin123" }
```

Cada microservicio valida el token contra la tabla `usuarios` de `logitrans`
(consultando directamente la base compartida; no hay comunicación HTTP entre
servicios). El frontend guarda el token en `sessionStorage` y valida la sesión
al cargar el panel.

## Usuarios de prueba

| Usuario | Contraseña | Rol |
|---|---|---|
| `admin` | `admin123` | administrador |
| `logistica` | `logistica123` | logistica |

## Estado del proyecto

- **Día 1:** esqueleto de los 5 servicios, CORS, `/health`, login maquetado.
- **Día 2:** consolidación en un solo repositorio, base única `logitrans` con
  las 6 tablas, modelos ajustados y datos de prueba.
- **Día 3:** login, logout y `/validate` en ms-auth; middleware de token en los
  5 microservicios; guard de sesión en el frontend.
- **Día 4:** CRUD de conductores con búsquedas, cambio de estado y validaciones.
- **Día 5:** frontend de conductores: tabla con badges, filtros, formulario de
  alta/edición, cambio de estado y eliminación.
- **Día 6:** CRUD de vehículos con búsquedas por placa/estado/tipo, cambio de
  estado y validaciones.
- **Día 7:** frontend de vehículos y refactor de `api.js`/`ui.js` compartidos
  por los módulos de conductores y vehículos.
- **Día 8:** CRUD de rutas en ms-rutas con duplicados validados en PHP,
  distancia > 0, búsqueda por ciudad y consulta de tiempos estimados.
- **Día 9:** frontend de rutas (tabla, filtros, formulario y tiempos estimados)
  y diseño del contrato de programación para el Día 10.
- **Día 10:** programación de viajes en ms-rutas: alta, filtros, detalle,
  reprogramación y cancelación, con validación de disponibilidad en backend.
- **Día 11:** frontend de programación (catálogos dinámicos, filtros, alta,
  reprogramación y cancelación) y base de lectura de viajes en ms-viajes.
- **Día 12:** ms-viajes gestiona el viaje: iniciar, transiciones de estado,
  novedades y finalización, con registro en `seguimientos_viajes`.
- **Día 13:** historial por viaje y filtros en `/seguimientos` (ms-viajes) y
  frontend de viajes con detalle, novedades, estados e historial.
- **Día 14:** integración end-to-end del flujo (programar → iniciar → novedad →
  estado → finalizar), corrección de la carga de catálogos y panel operativo con
  contadores de los cinco servicios, salidas activas y accesos directos al
  detalle. Ver [`docs/flujo-integracion.md`](docs/flujo-integracion.md).
- **Cierre:** compatibilidad con PHP 8.0 (plataforma de Composer fijada),
  scripts portables (`setup.ps1`, `smoke-test.ps1`), tema visual pixel con fuente
  Minecraft y referencia consolidada en [`docs/endpoints.md`](docs/endpoints.md).

## Requisitos de entrega

- `vendor/`, `.env` y `composer.lock` **no** se versionan.
- Documentación de endpoints en el `README.md` y `endpoints.http` de cada
  servicio.
- Commits con el formato `Nombre: [descripción breve]`.
