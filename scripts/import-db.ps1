# Importa db/logitrans.sql en MySQL / MariaDB.
#
# Uso:
#   powershell -ExecutionPolicy Bypass -File scripts\import-db.ps1
#   powershell -ExecutionPolicy Bypass -File scripts\import-db.ps1 -DbUser root -DbPassword "miClave"
#
# El script recrea las tablas de la base logitrans (ver db/logitrans.sql).

param(
    [string]$DbHost = '127.0.0.1',
    [int]$DbPort = 3306,
    [string]$DbUser = 'root',
    [string]$DbPassword = '',
    [string]$SqlFile = ''
)

$ErrorActionPreference = 'Stop'

. (Join-Path $PSScriptRoot 'lib.ps1')

$repo = Split-Path -Parent $PSScriptRoot
$mysql = Resolve-MySqlBin

if (-not $SqlFile) {
    $SqlFile = Join-Path $repo 'db\logitrans.sql'
}

if (-not (Test-Path $SqlFile)) {
    throw "No se encontro el esquema en $SqlFile."
}

$connection = @('-h', $DbHost, '-P', $DbPort, '-u', $DbUser, '--default-character-set=utf8mb4')
if ($DbPassword -ne '') {
    $connection += "-p$DbPassword"
}

Write-Host "Importando $SqlFile ..."
$sqlForClient = (Resolve-Path $SqlFile).Path.Replace('\', '/')
& $mysql @connection -e "source `"$sqlForClient`""

if ($LASTEXITCODE -ne 0) {
    throw "MySQL devolvio el codigo $LASTEXITCODE. Verifica que este iniciado y que el usuario/clave sean correctos."
}

Write-Host 'Base de datos logitrans creada/actualizada correctamente.'
& $mysql @connection -e 'USE logitrans; SHOW TABLES;'
