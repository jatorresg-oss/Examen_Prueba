# Utilidades compartidas por los scripts de LogiTrans Express.
# Detectan PHP, Composer y MySQL sin depender de una ruta fija de XAMPP.
#
# Variables de entorno opcionales:
#   LOGITRANS_PHP_BIN     ruta a php.exe
#   LOGITRANS_COMPOSER    ruta a composer.phar
#   LOGITRANS_MYSQL_BIN   ruta a mysql.exe

function Resolve-PhpBin {
    $candidates = @()

    if ($env:LOGITRANS_PHP_BIN) { $candidates += $env:LOGITRANS_PHP_BIN }

    $command = Get-Command php -ErrorAction SilentlyContinue
    if ($command) { $candidates += $command.Source }

    $candidates += @(
        'C:\xampp\php\php.exe',
        'D:\xampp\php\php.exe',
        'E:\xampp\php\php.exe',
        'C:\php\php.exe',
        'C:\Program Files\php\php.exe'
    )

    foreach ($path in $candidates) {
        if ($path -and (Test-Path $path)) { return (Resolve-Path $path).Path }
    }

    throw 'No se encontro PHP. Instala XAMPP o define LOGITRANS_PHP_BIN con la ruta a php.exe.'
}

function Resolve-Composer {
    $php = Resolve-PhpBin

    $pharCandidates = @()
    if ($env:LOGITRANS_COMPOSER) { $pharCandidates += $env:LOGITRANS_COMPOSER }
    $pharCandidates += @(
        'C:\xampp\php\composer.phar',
        'D:\xampp\php\composer.phar',
        'E:\xampp\php\composer.phar',
        'C:\ProgramData\ComposerSetup\bin\composer.phar'
    )

    foreach ($path in $pharCandidates) {
        if ($path -and (Test-Path $path)) {
            return [pscustomobject]@{ File = $php; Arguments = @((Resolve-Path $path).Path) }
        }
    }

    $command = Get-Command composer -ErrorAction SilentlyContinue
    if ($command) {
        return [pscustomobject]@{ File = $command.Source; Arguments = @() }
    }

    throw 'No se encontro Composer. Instalalo o define LOGITRANS_COMPOSER con la ruta a composer.phar.'
}

function Resolve-MySqlBin {
    $candidates = @()

    if ($env:LOGITRANS_MYSQL_BIN) { $candidates += $env:LOGITRANS_MYSQL_BIN }

    $command = Get-Command mysql -ErrorAction SilentlyContinue
    if ($command) { $candidates += $command.Source }

    $candidates += @(
        'C:\xampp\mysql\bin\mysql.exe',
        'D:\xampp\mysql\bin\mysql.exe',
        'E:\xampp\mysql\bin\mysql.exe'
    )

    foreach ($pattern in @('C:\Program Files\MariaDB*\bin\mysql.exe', 'C:\Program Files\MySQL\MySQL Server*\bin\mysql.exe')) {
        $found = Get-ChildItem -Path $pattern -ErrorAction SilentlyContinue | Select-Object -First 1
        if ($found) { $candidates += $found.FullName }
    }

    foreach ($path in $candidates) {
        if ($path -and (Test-Path $path)) { return (Resolve-Path $path).Path }
    }

    throw 'No se encontro el cliente MySQL. Instala XAMPP o define LOGITRANS_MYSQL_BIN con la ruta a mysql.exe.'
}
