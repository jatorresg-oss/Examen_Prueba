# Verifica que el frontend y los 5 microservicios respondan.
#
# Reintenta cada comprobación durante unos segundos para tolerar el arranque en
# frío de los servicios.
#
# Uso:
#   powershell -ExecutionPolicy Bypass -File scripts\health-check.ps1
#   powershell -ExecutionPolicy Bypass -File scripts\health-check.ps1 -ServerHost 192.168.1.50
#   powershell -ExecutionPolicy Bypass -File scripts\health-check.ps1 -IncludeFrontend -Retries 15

param(
    [string]$ServerHost = '127.0.0.1',
    [switch]$IncludeFrontend,
    [int]$Retries = 10,
    [int]$DelaySeconds = 1
)

$ErrorActionPreference = 'Continue'

$services = @(
    @{ Name = 'ms-auth';        Port = 8001 },
    @{ Name = 'ms-conductores'; Port = 8002 },
    @{ Name = 'ms-vehiculos';   Port = 8003 },
    @{ Name = 'ms-rutas';       Port = 8004 },
    @{ Name = 'ms-viajes';      Port = 8005 }
)

$failures = 0

function Test-Url {
    param([string]$Url, [int]$Attempts, [int]$Delay)

    for ($attempt = 1; $attempt -le $Attempts; $attempt++) {
        try {
            return Invoke-WebRequest $Url -UseBasicParsing -TimeoutSec 5
        }
        catch {
            if ($attempt -lt $Attempts) { Start-Sleep -Seconds $Delay }
        }
    }

    return $null
}

foreach ($service in $services) {
    $url = "http://$($ServerHost):$($service.Port)/health"
    $response = Test-Url -Url $url -Attempts $Retries -Delay $DelaySeconds

    if ($response) {
        Write-Host ("OK   {0,-14} {1}" -f $service.Name, $response.Content)
    }
    else {
        $failures++
        Write-Warning ("FALLO {0,-14} {1}" -f $service.Name, $url)
    }
}

if ($IncludeFrontend) {
    $url = "http://$($ServerHost):5501/index.html"
    $response = Test-Url -Url $url -Attempts $Retries -Delay $DelaySeconds

    if ($response) {
        Write-Host ("OK   {0,-14} {1} ({2} bytes)" -f 'frontend', $url, $response.RawContentLength)
    }
    else {
        $failures++
        Write-Warning ("FALLO {0,-14} {1}" -f 'frontend', $url)
    }
}

if ($failures -gt 0) {
    Write-Host ''
    Write-Host "$failures comprobacion(es) fallaron. Revisa que MySQL este iniciado y que los servicios esten levantados."
    exit 1
}

Write-Host ''
Write-Host 'Todo respondio correctamente.'
