# Prepara el proyecto en un equipo nuevo:
#   1. Crea el .env de cada microservicio a partir de .env.example.
#   2. Instala las dependencias de Composer si falta vendor/.
#
# Uso:
#   powershell -ExecutionPolicy Bypass -File scripts\setup.ps1
#   powershell -ExecutionPolicy Bypass -File scripts\setup.ps1 -Force

param(
    [switch]$Force
)

$ErrorActionPreference = 'Stop'

. (Join-Path $PSScriptRoot 'lib.ps1')

$repo = Split-Path -Parent $PSScriptRoot
$php = Resolve-PhpBin
$composer = Resolve-Composer

$services = @('ms-auth', 'ms-conductores', 'ms-vehiculos', 'ms-rutas', 'ms-viajes')

Write-Host "PHP: $php"
Write-Host ''

foreach ($service in $services) {
    $dir = Join-Path $repo "backend\$service"
    $envExample = Join-Path $dir '.env.example'
    $envFile = Join-Path $dir '.env'
    $vendor = Join-Path $dir 'vendor'

    Write-Host "=== $service ==="

    if ((Test-Path $envExample) -and ($Force -or -not (Test-Path $envFile))) {
        Copy-Item $envExample $envFile -Force
        Write-Host '  .env creado desde .env.example'
    } elseif (Test-Path $envFile) {
        Write-Host '  .env ya existe (se conserva)'
    }

    if ($Force -or -not (Test-Path $vendor)) {
        $arguments = @()
        $arguments += $composer.Arguments
        $arguments += @('install', "--working-dir=$dir", '--no-interaction', '--no-progress')
        & $composer.File @arguments
        if ($LASTEXITCODE -ne 0) {
            throw "Composer fallo en $service (codigo $LASTEXITCODE)."
        }
    } else {
        Write-Host '  vendor/ ya existe'
    }
}

Write-Host ''
Write-Host 'Listo. Siguientes pasos:'
Write-Host '  1. Inicia MySQL desde el panel de XAMPP.'
Write-Host '  2. Importa la base: powershell -ExecutionPolicy Bypass -File scripts\import-db.ps1'
Write-Host '  3. Levanta todo:   powershell -ExecutionPolicy Bypass -File scripts\start-all.ps1'
Write-Host '  4. Verifica:       powershell -ExecutionPolicy Bypass -File scripts\health-check.ps1'
