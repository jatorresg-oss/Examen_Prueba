@echo off
REM ==========================================================================
REM  LogiTrans Express - Iniciar servicios
REM  Uso: doble clic sobre este archivo (despues de ejecutar instalar.bat).
REM  Levanta el frontend y los 5 microservicios con el servidor de PHP.
REM ==========================================================================
setlocal EnableExtensions
title LogiTrans Express - Iniciar

set "ROOT=%~dp0"
if "%ROOT:~-1%"=="\" set "ROOT=%ROOT:~0,-1%"

echo ==================================================
echo  LogiTrans Express - Iniciar servicios
echo ==================================================
echo.

call :detect_php
if errorlevel 1 goto :error

set "MISSING="
if not exist "%ROOT%\backend\ms-auth\vendor\autoload.php" set "MISSING=1"
if not exist "%ROOT%\backend\ms-conductores\vendor\autoload.php" set "MISSING=1"
if not exist "%ROOT%\backend\ms-vehiculos\vendor\autoload.php" set "MISSING=1"
if not exist "%ROOT%\backend\ms-rutas\vendor\autoload.php" set "MISSING=1"
if not exist "%ROOT%\backend\ms-viajes\vendor\autoload.php" set "MISSING=1"
if defined MISSING (
    echo [AVISO] Faltan dependencias. Ejecuta primero "instalar.bat".
    echo.
    pause
    goto :error
)

set "NOENV="
if not exist "%ROOT%\backend\ms-auth\.env" set "NOENV=1"
if not exist "%ROOT%\backend\ms-conductores\.env" set "NOENV=1"
if not exist "%ROOT%\backend\ms-vehiculos\.env" set "NOENV=1"
if not exist "%ROOT%\backend\ms-rutas\.env" set "NOENV=1"
if not exist "%ROOT%\backend\ms-viajes\.env" set "NOENV=1"
if defined NOENV (
    echo [AVISO] Falta algun archivo .env. Ejecuta primero "instalar.bat".
    echo.
    pause
    goto :error
)

call :ensure_mysql
echo.
call :check_ports
echo Levantando microservicios y frontend...
echo.

start "LogiTrans ms-auth (8001)" /D "%ROOT%\backend\ms-auth" "%PHP%" -S 127.0.0.1:8001 -t public
start "LogiTrans ms-conductores (8002)" /D "%ROOT%\backend\ms-conductores" "%PHP%" -S 127.0.0.1:8002 -t public
start "LogiTrans ms-vehiculos (8003)" /D "%ROOT%\backend\ms-vehiculos" "%PHP%" -S 127.0.0.1:8003 -t public
start "LogiTrans ms-rutas (8004)" /D "%ROOT%\backend\ms-rutas" "%PHP%" -S 127.0.0.1:8004 -t public
start "LogiTrans ms-viajes (8005)" /D "%ROOT%\backend\ms-viajes" "%PHP%" -S 127.0.0.1:8005 -t public
start "LogiTrans frontend (5501)" /D "%ROOT%\frontend" "%PHP%" -S 127.0.0.1:5501 -t .

echo Servicios iniciados:
echo   Auth          http://127.0.0.1:8001
echo   Conductores   http://127.0.0.1:8002
echo   Vehiculos     http://127.0.0.1:8003
echo   Rutas         http://127.0.0.1:8004
echo   Viajes        http://127.0.0.1:8005
echo   Frontend      http://127.0.0.1:5501
echo.

echo Abriendo el navegador...
ping -n 4 127.0.0.1 >nul
start "" "http://127.0.0.1:5501/index.html"

echo.
echo Credenciales de prueba:  admin / admin123   y   logistica / logistica123
echo.
echo Cada servicio corre en su propia ventana. Para detenerlos, cierralas.
echo Si una ventana muestra "address already in use", ya habia un servicio
echo usando ese puerto: cierra la ventana anterior o reinicia el equipo.
echo.
pause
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
    echo         Inicia MySQL desde el panel de XAMPP antes de usar la pagina.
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
echo         Inicia MySQL desde el panel de XAMPP antes de usar la pagina.
exit /b 1

REM --------------------------------------------------------------------------
:check_ports
set "BUSY="
netstat -ano | findstr /c:":8001" | findstr /c:"LISTENING" >nul
if not errorlevel 1 set "BUSY=%BUSY% 8001"
netstat -ano | findstr /c:":8002" | findstr /c:"LISTENING" >nul
if not errorlevel 1 set "BUSY=%BUSY% 8002"
netstat -ano | findstr /c:":8003" | findstr /c:"LISTENING" >nul
if not errorlevel 1 set "BUSY=%BUSY% 8003"
netstat -ano | findstr /c:":8004" | findstr /c:"LISTENING" >nul
if not errorlevel 1 set "BUSY=%BUSY% 8004"
netstat -ano | findstr /c:":8005" | findstr /c:"LISTENING" >nul
if not errorlevel 1 set "BUSY=%BUSY% 8005"
netstat -ano | findstr /c:":5501" | findstr /c:"LISTENING" >nul
if not errorlevel 1 set "BUSY=%BUSY% 5501"
if defined BUSY (
    echo [AVISO] Estos puertos ya estan en uso:%BUSY%
    echo         Cierra las ventanas de una ejecucion anterior de LogiTrans
    echo         o reinicia el equipo. Si continuas, esos servicios no arrancaran.
    echo.
    pause
)
exit /b 0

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
exit /b 0

:error
echo.
pause
exit /b 1
