@echo off
REM ==========================================================================
REM  LogiTrans Express - Instalacion de dependencias
REM  Uso: doble clic sobre este archivo.
REM  Crea el .env de cada microservicio e instala vendor/ con Composer.
REM  Opcionalmente importa la base de datos logitrans.
REM ==========================================================================
setlocal EnableExtensions
title LogiTrans Express - Instalacion

set "ROOT=%~dp0"
if "%ROOT:~-1%"=="\" set "ROOT=%ROOT:~0,-1%"

echo ==================================================
echo  LogiTrans Express - Instalacion
echo ==================================================
echo.

call :detect_php
if errorlevel 1 goto :error

call :detect_composer
if errorlevel 1 goto :error

echo.
set "DBIMPORT="
set /p DBIMPORT=Importar la base de datos logitrans al finalizar? Se intentara iniciar MySQL si hace falta [S/N] (Enter = No): 

echo.
echo Instalando dependencias en los 5 microservicios...
echo.

call :install_one "%ROOT%\backend\ms-auth" ms-auth
if errorlevel 1 goto :install_fail
call :install_one "%ROOT%\backend\ms-conductores" ms-conductores
if errorlevel 1 goto :install_fail
call :install_one "%ROOT%\backend\ms-vehiculos" ms-vehiculos
if errorlevel 1 goto :install_fail
call :install_one "%ROOT%\backend\ms-rutas" ms-rutas
if errorlevel 1 goto :install_fail
call :install_one "%ROOT%\backend\ms-viajes" ms-viajes
if errorlevel 1 goto :install_fail

echo.
echo Dependencias instaladas correctamente.
echo.
if /i "%DBIMPORT%"=="S" (
    call :ensure_mysql
    if errorlevel 1 (
        echo.
        echo [AVISO] No se importo la base porque MySQL no esta disponible.
        echo         Inicia MySQL y ejecuta manualmente:
        echo         powershell -ExecutionPolicy Bypass -File scripts\import-db.ps1
    ) else (
        echo.
        echo Importando base de datos...
        powershell -ExecutionPolicy Bypass -File "%ROOT%\scripts\import-db.ps1"
        if errorlevel 1 (
            echo.
            echo [AVISO] No se pudo importar la base de datos.
            echo         Inicia MySQL y ejecuta manualmente:
            echo         powershell -ExecutionPolicy Bypass -File scripts\import-db.ps1
        ) else (
            echo Base de datos logitrans lista.
        )
    )
) else (
    echo Recuerda que la pagina necesita MySQL iniciado. Si usas XAMPP puedes
    echo arrancarlo desde su panel de control; iniciar.bat tambien lo intenta solo.
)
echo.
echo Listo. Ahora abre "iniciar.bat" para levantar el sistema.
echo.
pause
exit /b 0

REM --------------------------------------------------------------------------
:install_one
set "SVC_DIR=%~1"
echo === %~nx1 ===
if not exist "%SVC_DIR%\.env" if exist "%SVC_DIR%\.env.example" (
    copy /y "%SVC_DIR%\.env.example" "%SVC_DIR%\.env" >nul
    echo   .env creado desde .env.example
)
if defined COMPOSER_PHAR (
    "%PHP%" "%COMPOSER_PHAR%" install --working-dir="%SVC_DIR%" --no-interaction --no-progress
) else (
    call composer install --working-dir="%SVC_DIR%" --no-interaction --no-progress
)
if errorlevel 1 exit /b 1
echo.
exit /b 0

REM --------------------------------------------------------------------------
:ensure_mysql
netstat -ano | findstr /c:":3306" | findstr /c:"LISTENING" >nul
if not errorlevel 1 (
    echo MySQL ya esta escuchando en el puerto 3306.
    exit /b 0
)

echo MySQL no esta iniciado. Intentando arrancarlo...
set "MYSQLD="
if defined LOGITRANS_MYSQLD_BIN if exist "%LOGITRANS_MYSQLD_BIN%" set "MYSQLD=%LOGITRANS_MYSQLD_BIN%"
if not defined MYSQLD if exist "C:\xampp\mysql\bin\mysqld.exe" set "MYSQLD=C:\xampp\mysql\bin\mysqld.exe"
if not defined MYSQLD if exist "D:\xampp\mysql\bin\mysqld.exe" set "MYSQLD=D:\xampp\mysql\bin\mysqld.exe"
if not defined MYSQLD if exist "E:\xampp\mysql\bin\mysqld.exe" set "MYSQLD=E:\xampp\mysql\bin\mysqld.exe"
if not defined MYSQLD for %%M in (mysqld.exe) do if not "%%~$PATH:M"=="" set "MYSQLD=%%~$PATH:M"
if not defined MYSQLD (
    echo [AVISO] No se encontro mysqld.exe.
    echo         Inicia MySQL desde el panel de XAMPP antes de importar.
    exit /b 1
)

for %%D in ("%MYSQLD%") do set "MYSQLBIN=%%~dpD"
set "MYINI="
if exist "%MYSQLBIN%my.ini" set "MYINI=%MYSQLBIN%my.ini"
if not defined MYINI if exist "%MYSQLBIN%..\my.ini" set "MYINI=%MYSQLBIN%..\my.ini"
if not defined MYINI if exist "%MYSQLBIN%..\..\my.ini" set "MYINI=%MYSQLBIN%..\..\my.ini"

if defined MYINI (
    start "LogiTrans MySQL" /min "%MYSQLD%" --defaults-file="%MYINI%" --standalone
) else (
    start "LogiTrans MySQL" /min "%MYSQLD%" --standalone
)

echo Esperando a que MySQL acepte conexiones...
set /a MYSQLTRY=0
:wait_mysql
ping -n 2 127.0.0.1 >nul
netstat -ano | findstr /c:":3306" | findstr /c:"LISTENING" >nul
if not errorlevel 1 (
    echo MySQL iniciado correctamente.
    exit /b 0
)
set /a MYSQLTRY+=1
if %MYSQLTRY% LSS 15 goto :wait_mysql

echo [AVISO] MySQL no respondio despues de 15 intentos.
echo         Inicia MySQL desde el panel de XAMPP antes de importar.
exit /b 1

REM --------------------------------------------------------------------------
:detect_php
set "PHP="
if defined LOGITRANS_PHP_BIN if exist "%LOGITRANS_PHP_BIN%" set "PHP=%LOGITRANS_PHP_BIN%"
if not defined PHP for %%P in (php.exe) do if not "%%~$PATH:P"=="" set "PHP=%%~$PATH:P"
if not defined PHP if exist "C:\xampp\php\php.exe" set "PHP=C:\xampp\php\php.exe"
if not defined PHP if exist "D:\xampp\php\php.exe" set "PHP=D:\xampp\php\php.exe"
if not defined PHP if exist "E:\xampp\php\php.exe" set "PHP=E:\xampp\php\php.exe"
if not defined PHP if exist "C:\php\php.exe" set "PHP=C:\php\php.exe"
if not defined PHP (
    echo [ERROR] No se encontro PHP.
    echo Instala XAMPP o define LOGITRANS_PHP_BIN con la ruta a php.exe.
    exit /b 1
)
set "PHPVER="
set "TMPVER=%TEMP%\logitrans_phpver_%RANDOM%.txt"
"%PHP%" -r "echo PHP_VERSION;" > "%TMPVER%" 2>nul
if exist "%TMPVER%" set /p PHPVER=<"%TMPVER%"
if exist "%TMPVER%" del "%TMPVER%" >nul 2>nul
echo PHP detectado: %PHPVER%  (%PHP%)
"%PHP%" -r "exit(version_compare(PHP_VERSION,'8.0.0','>=') ? 0 : 1);"
if errorlevel 1 (
    echo [ERROR] Se requiere PHP 8.0 o superior. Version actual: %PHPVER%
    exit /b 1
)
exit /b 0

REM --------------------------------------------------------------------------
:detect_composer
set "COMPOSER_PHAR="
if defined LOGITRANS_COMPOSER if exist "%LOGITRANS_COMPOSER%" set "COMPOSER_PHAR=%LOGITRANS_COMPOSER%"
if not defined COMPOSER_PHAR if exist "C:\xampp\php\composer.phar" set "COMPOSER_PHAR=C:\xampp\php\composer.phar"
if not defined COMPOSER_PHAR if exist "D:\xampp\php\composer.phar" set "COMPOSER_PHAR=D:\xampp\php\composer.phar"
if not defined COMPOSER_PHAR if exist "E:\xampp\php\composer.phar" set "COMPOSER_PHAR=E:\xampp\php\composer.phar"
if defined COMPOSER_PHAR (
    echo Composer detectado: %COMPOSER_PHAR%
    exit /b 0
)
for %%P in (composer) do if not "%%~$PATH:P"=="" (
    echo Composer detectado: %%~$PATH:P
    exit /b 0
)
echo [ERROR] No se encontro Composer.
echo Instala Composer o define LOGITRANS_COMPOSER con la ruta a composer.phar.
exit /b 1

REM --------------------------------------------------------------------------
:install_fail
echo.
echo [ERROR] Fallo la instalacion de dependencias. Revisa el mensaje anterior.
echo.
pause
exit /b 1

:error
echo.
pause
exit /b 1
