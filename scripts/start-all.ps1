# Levanta el frontend y los 5 microservicios, cada uno en su ventana.
#
# Uso:
#   powershell -ExecutionPolicy Bypass -File scripts\start-all.ps1
#   powershell -ExecutionPolicy Bypass -File scripts\start-all.ps1 -BindHost 0.0.0.0
#
# Con -BindHost 0.0.0.0 el frontend y las APIs quedan accesibles desde otros
# equipos de la red local (el frontend usa el mismo host desde el que se abre).

param(
    [string]$BindHost = '127.0.0.1',
    [switch]$NoFrontend,
    [switch]$NoServices
)

$ErrorActionPreference = 'Stop'

. (Join-Path $PSScriptRoot 'lib.ps1')

$repo = Split-Path -Parent $PSScriptRoot
$php = Resolve-PhpBin
$version = & $php -r "echo PHP_VERSION;"

Write-Host "PHP detectado: $version ($php)"
if ([version]$version -lt [version]'8.0.0') {
    throw "Se requiere PHP 8.0 o superior. Version detectada: $version"
}

$services = @(
    @{ Name = 'ms-auth';        Port = 8001 },
    @{ Name = 'ms-conductores'; Port = 8002 },
    @{ Name = 'ms-vehiculos';   Port = 8003 },
    @{ Name = 'ms-rutas';       Port = 8004 },
    @{ Name = 'ms-viajes';      Port = 8005 }
)

if (-not $NoServices) {
    foreach ($service in $services) {
        $workdir = Join-Path $repo "backend\$($service.Name)"

        if (-not (Test-Path (Join-Path $workdir 'vendor'))) {
            Write-Warning "$($service.Name) no tiene vendor/. Ejecuta: powershell -ExecutionPolicy Bypass -File scripts\setup.ps1"
            continue
        }

        Start-Process -FilePath $php `
            -ArgumentList '-S', "${BindHost}:$($service.Port)", '-t', 'public' `
            -WorkingDirectory $workdir
        Write-Host "Iniciado $($service.Name) en http://$($BindHost):$($service.Port)"
    }
}

if (-not $NoFrontend) {
    $frontend = Join-Path $repo 'frontend'
    Start-Process -FilePath $php -ArgumentList '-S', "${BindHost}:5501", '-t', '.' -WorkingDirectory $frontend
    Write-Host "Iniciado frontend en http://$($BindHost):5501"
}

$openHost = if ($BindHost -eq '0.0.0.0') { '127.0.0.1' } else { $BindHost }

Write-Host ''
Write-Host "Abre http://${openHost}:5501 en el navegador."
Write-Host 'Credenciales de prueba: admin / admin123  y  logistica / logistica123'
