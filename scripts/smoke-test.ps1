# Prueba de humo end-to-end de LogiTrans Express.
#
# Requiere los 5 microservicios levantados y la base logitrans importada.
#
# Uso:
#   powershell -ExecutionPolicy Bypass -File scripts\smoke-test.ps1
#   powershell -ExecutionPolicy Bypass -File scripts\smoke-test.ps1 -ServerHost 192.168.1.50

param(
    [string]$ServerHost = '127.0.0.1'
)

$ErrorActionPreference = 'Stop'

$auth = "http://${ServerHost}:8001"
$conductores = "http://${ServerHost}:8002"
$vehiculos = "http://${ServerHost}:8003"
$rutas = "http://${ServerHost}:8004"
$viajes = "http://${ServerHost}:8005"

$script:checks = 0
$script:failures = 0

function Ok([string]$message) {
    $script:checks++
    Write-Host "OK    $message"
}

function Bad([string]$message) {
    $script:checks++
    $script:failures++
    Write-Host "FALLO $message"
}

function Api {
    param(
        [string]$Method,
        [string]$Url,
        $Body = $null,
        [string]$Token = ''
    )

    $headers = @{ Accept = 'application/json' }
    if ($Token) { $headers['Authorization'] = "Bearer $Token" }

    $params = @{
        Method         = $Method
        Uri            = $Url
        Headers        = $headers
        UseBasicParsing = $true
        TimeoutSec     = 20
    }

    if ($null -ne $Body) {
        $json = $Body | ConvertTo-Json -Depth 8 -Compress
        $params['Body'] = [Text.Encoding]::UTF8.GetBytes($json)
        $params['ContentType'] = 'application/json; charset=utf-8'
    }

    Invoke-RestMethod @params
}

function StatusOf($errorRecord) {
    if ($errorRecord.Exception.Response) {
        return [int]$errorRecord.Exception.Response.StatusCode
    }
    return 0
}

function Step {
    param([string]$Name, [scriptblock]$Action)

    try {
        $result = & $Action
        Ok $Name
        return $result
    }
    catch {
        Bad "$Name -> $($_.Exception.Message)"
        throw
    }
}

function ExpectStatus {
    param([string]$Name, [int]$Expected, [scriptblock]$Action)

    try {
        & $Action | Out-Null
        Bad "$Name (respondio 2xx, se esperaba $Expected)"
    }
    catch {
        $code = StatusOf $_
        if ($code -eq $Expected) {
            Ok "$Name -> $code"
        } else {
            Bad "$Name -> $code (esperado $Expected)"
        }
    }
}

$stamp = Get-Date -Format 'yyyyMMddHHmmss'
$suffix = $stamp.Substring(7)

Write-Host '=== Autenticacion ==='
$login = Step 'Login con admin / admin123' {
    Api -Method POST -Url "$auth/login" -Body @{ usuario = 'admin'; password = 'admin123' }
}

$token = $login.token
if (-not $token) {
    Bad 'El login no devolvio token.'
    exit 1
}

Step 'GET /validate con el token' {
    Api -Method GET -Url "$auth/validate" -Token $token
} | Out-Null

ExpectStatus 'GET /conductores sin token -> 401' 401 {
    Api -Method GET -Url "$conductores/conductores"
}

ExpectStatus 'Login con credenciales invalidas -> 401' 401 {
    Api -Method POST -Url "$auth/login" -Body @{ usuario = 'admin'; password = 'incorrecta' }
}

Write-Host ''
Write-Host '=== Conductores ==='
$conductorPayload = @{
    nombres                    = 'Prueba'
    apellidos                  = 'Automatica'
    documento                  = "DOC$suffix"
    telefono                   = '3001234567'
    correo                     = "prueba$suffix@logitrans.test"
    numero_licencia            = "LIC$suffix"
    categoria_licencia         = 'C2'
    fecha_vencimiento_licencia = (Get-Date).AddYears(2).ToString('yyyy-MM-dd')
}

$conductor = Step 'Crear conductor' {
    Api -Method POST -Url "$conductores/conductores" -Body $conductorPayload -Token $token
}
$conductorId = $conductor.id

$busqueda = Step 'Buscar conductor por documento' {
    Api -Method GET -Url "$conductores/conductores/buscar?documento=DOC$suffix" -Token $token
}
if (@($busqueda).Count -ge 1) {
    Ok "La busqueda devolvio $(@($busqueda).Count) registro(s)"
} else {
    Bad 'La busqueda por documento no devolvio resultados'
}

Step 'Cambiar conductor a en_ruta' {
    Api -Method PATCH -Url "$conductores/conductores/$conductorId/estado" -Body @{ estado = 'en_ruta' } -Token $token
} | Out-Null

Step 'Restaurar conductor a disponible' {
    Api -Method PATCH -Url "$conductores/conductores/$conductorId/estado" -Body @{ estado = 'disponible' } -Token $token
} | Out-Null

ExpectStatus 'Documento duplicado -> 409' 409 {
    Api -Method POST -Url "$conductores/conductores" -Body $conductorPayload -Token $token
}

ExpectStatus 'Estado de conductor invalido -> 422' 422 {
    Api -Method PATCH -Url "$conductores/conductores/$conductorId/estado" -Body @{ estado = 'volando' } -Token $token
}

Write-Host ''
Write-Host '=== Vehiculos ==='
$vehiculoPayload = @{
    placa           = "T$suffix"
    tipo_vehiculo   = 'Camion'
    capacidad_carga = 12.5
    modelo          = '2024'
    marca           = 'Chevrolet'
    estado          = 'disponible'
}

$vehiculo = Step 'Crear vehiculo' {
    Api -Method POST -Url "$vehiculos/vehiculos" -Body $vehiculoPayload -Token $token
}
$vehiculoId = $vehiculo.id

Step 'Buscar vehiculo por placa' {
    Api -Method GET -Url "$vehiculos/vehiculos/buscar?placa=T$suffix" -Token $token
} | Out-Null

ExpectStatus 'Placa duplicada -> 409' 409 {
    Api -Method POST -Url "$vehiculos/vehiculos" -Body $vehiculoPayload -Token $token
}

ExpectStatus 'Capacidad invalida -> 422' 422 {
    Api -Method POST -Url "$vehiculos/vehiculos" -Body @{
        placa = "X$suffix"; tipo_vehiculo = 'Camion'; capacidad_carga = 0; modelo = '2024'; marca = 'Chevrolet'
    } -Token $token
}

Write-Host ''
Write-Host '=== Rutas ==='
$ruta = Step 'Crear ruta' {
    Api -Method POST -Url "$rutas/rutas" -Body @{
        ciudad_origen   = "Origen $suffix"
        ciudad_destino  = "Destino $suffix"
        distancia       = 145.5
        tiempo_estimado = '3 horas'
        observaciones   = 'Ruta de prueba automatizada'
    } -Token $token
}
$rutaId = $ruta.id

Step 'Consultar tiempos estimados' {
    Api -Method GET -Url "$rutas/rutas/tiempos" -Token $token
} | Out-Null

ExpectStatus 'Ruta duplicada -> 409' 409 {
    Api -Method POST -Url "$rutas/rutas" -Body @{
        ciudad_origen = "Origen $suffix"; ciudad_destino = "Destino $suffix"; distancia = 100; tiempo_estimado = '2 horas'
    } -Token $token
}

ExpectStatus 'Distancia invalida -> 422' 422 {
    Api -Method POST -Url "$rutas/rutas" -Body @{
        ciudad_origen = "Otro $suffix"; ciudad_destino = "Lugar $suffix"; distancia = 0; tiempo_estimado = '1 hora'
    } -Token $token
}

Write-Host ''
Write-Host '=== Programacion ==='
$programacion = Step 'Programar viaje' {
    Api -Method POST -Url "$rutas/programaciones" -Body @{
        conductor_id          = $conductorId
        vehiculo_id           = $vehiculoId
        ruta_id               = $rutaId
        fecha_salida          = (Get-Date).AddDays(20).ToString('yyyy-MM-dd')
        hora_salida           = '08:30'
        fecha_estimada_llegada = (Get-Date).AddDays(21).ToString('yyyy-MM-dd')
        observaciones         = 'Programacion de prueba'
    } -Token $token
}
$programacionId = $programacion.id

Step 'Filtrar programaciones por conductor' {
    Api -Method GET -Url "$rutas/programaciones?conductor_id=$conductorId" -Token $token
} | Out-Null

Write-Host ''
Write-Host '=== Viajes y seguimiento ==='
Step 'Iniciar viaje' {
    Api -Method POST -Url "$viajes/viajes/$programacionId/iniciar" -Body @{ novedad = 'Salida de prueba' } -Token $token
} | Out-Null

Step 'Registrar novedad con estado retrasado' {
    Api -Method POST -Url "$viajes/viajes/$programacionId/novedades" -Body @{
        novedad = 'Retraso por lluvia'; estado = 'retrasado'
    } -Token $token
} | Out-Null

Step 'Volver a en_transito' {
    Api -Method PATCH -Url "$viajes/viajes/$programacionId/estado" -Body @{ estado = 'en_transito' } -Token $token
} | Out-Null

Step 'Finalizar viaje' {
    Api -Method POST -Url "$viajes/viajes/$programacionId/finalizar" -Body @{ novedad = 'Llegada sin novedad' } -Token $token
} | Out-Null

$historial = Step 'Consultar historial del viaje' {
    Api -Method GET -Url "$viajes/viajes/$programacionId/historial" -Token $token
}

if (@($historial.seguimientos).Count -ge 3) {
    Ok "El historial tiene $(@($historial.seguimientos).Count) seguimientos"
} else {
    Bad "El historial tiene $(@($historial.seguimientos).Count) seguimientos (se esperaban al menos 3)"
}

$seguimientos = Step 'Filtrar seguimientos por programacion' {
    Api -Method GET -Url "$viajes/seguimientos?programacion_viaje_id=$programacionId" -Token $token
}

if (@($seguimientos).Count -ge 3) {
    Ok "El filtro devolvio $(@($seguimientos).Count) seguimientos"
} else {
    Bad "El filtro devolvio $(@($seguimientos).Count) seguimientos (se esperaban al menos 3)"
}

Write-Host ''
Write-Host '=== Validaciones adicionales del PDF ==='

ExpectStatus 'Conductor con licencia vencida -> 422' 422 {
    Api -Method POST -Url "$conductores/conductores" -Body @{
        nombres                    = 'Licencia'
        apellidos                  = 'Vencida'
        documento                  = "VENC$suffix"
        telefono                   = '3009876543'
        correo                     = "vencida$suffix@logitrans.test"
        numero_licencia            = "VLIC$suffix"
        categoria_licencia         = 'C2'
        fecha_vencimiento_licencia = (Get-Date).AddYears(-1).ToString('yyyy-MM-dd')
    } -Token $token
}

$vehiculoMantenimiento = Step 'Crear vehiculo en mantenimiento' {
    Api -Method POST -Url "$vehiculos/vehiculos" -Body @{
        placa           = "M$suffix"
        tipo_vehiculo   = 'Camion'
        capacidad_carga = 8
        modelo          = '2022'
        marca           = 'Volvo'
        estado          = 'mantenimiento'
    } -Token $token
}

ExpectStatus 'Programar con vehiculo en mantenimiento -> 409' 409 {
    Api -Method POST -Url "$rutas/programaciones" -Body @{
        conductor_id           = $conductorId
        vehiculo_id            = $vehiculoMantenimiento.id
        ruta_id                = $rutaId
        fecha_salida           = (Get-Date).AddDays(25).ToString('yyyy-MM-dd')
        hora_salida            = '09:00'
        fecha_estimada_llegada = (Get-Date).AddDays(26).ToString('yyyy-MM-dd')
    } -Token $token
}

$programacion2 = Step 'Programar segundo viaje' {
    Api -Method POST -Url "$rutas/programaciones" -Body @{
        conductor_id           = $conductorId
        vehiculo_id            = $vehiculoId
        ruta_id                = $rutaId
        fecha_salida           = (Get-Date).AddDays(25).ToString('yyyy-MM-dd')
        hora_salida            = '10:00'
        fecha_estimada_llegada = (Get-Date).AddDays(26).ToString('yyyy-MM-dd')
    } -Token $token
}
$programacion2Id = $programacion2.id

ExpectStatus 'Finalizar un viaje no iniciado -> 409' 409 {
    Api -Method POST -Url "$viajes/viajes/$programacion2Id/finalizar" -Body @{ novedad = 'No aplica' } -Token $token
}

Step 'Cancelar el segundo viaje' {
    Api -Method PATCH -Url "$rutas/programaciones/$programacion2Id" -Body @{ estado = 'cancelado' } -Token $token
} | Out-Null

ExpectStatus 'Iniciar un viaje cancelado -> 409' 409 {
    Api -Method POST -Url "$viajes/viajes/$programacion2Id/iniciar" -Body @{} -Token $token
}

Write-Host ''
Write-Host '=== Cierre de sesion ==='
Step 'Logout' {
    Api -Method POST -Url "$auth/logout" -Body @{} -Token $token
} | Out-Null

ExpectStatus 'Token invalidado -> 401' 401 {
    Api -Method GET -Url "$auth/validate" -Token $token
}

Write-Host ''
Write-Host "Comprobaciones: $script:checks  Correctas: $($script:checks - $script:failures)  Fallos: $script:failures"
Write-Host "Datos de prueba: conductor=$conductorId vehiculo=$vehiculoId ruta=$rutaId viaje=$programacionId"

if ($script:failures -gt 0) {
    exit 1
}
