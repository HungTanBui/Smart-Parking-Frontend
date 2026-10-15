@echo off
title Smart Parking - Frontend SonarQube Scanner
echo =====================================================================
echo    SMART PARKING SYSTEM - FRONTEND QUALITY SCAN (TARGET: 90%+)
echo =====================================================================
echo.

cd /d "%~dp0"

set SONAR_HOST=http://localhost:9000
set PROJECT_KEY=SmartParkingSystem_Frontend
set PROJECT_NAME=SmartParkingSystem_Frontend

if "%SONAR_TOKEN%"=="" (
    echo [LUU Y] Bien moi truong SONAR_TOKEN chua duoc dat.
    set /p SONAR_TOKEN="Nhap SonarQube Analysis Token (hoac nhan Enter de dung admin token mac dinh): "
)

if "%SONAR_TOKEN%"=="" (
    set SONAR_TOKEN=sqp_admin_token_default
)

echo.
echo [1/3] Chay Unit Tests va tao bao cao Code Coverage LCOV...
call npm.cmd run test:coverage

if %ERRORLEVEL% NEQ 0 (
    echo [LOI] Unit test that bai hoac khong dat nguong coverage!
    pause
    exit /b %ERRORLEVEL%
)

echo.
echo [2/3] Gui ket qua phan tich len SonarQube...
call npx.cmd sonarqube-scanner -Dsonar.host.url="%SONAR_HOST%" -Dsonar.token="%SONAR_TOKEN%"

if %ERRORLEVEL% NEQ 0 (
    echo [LOI] Khong the gui bao cao len SonarQube!
    echo Vui long kiem tra SonarQube server tai %SONAR_HOST%
    pause
    exit /b %ERRORLEVEL%
)

echo.
echo =====================================================================
echo [HOAN TAT] Kiem tra ket qua phan tich va Quality Gate tai:
echo           %SONAR_HOST%/dashboard?id=%PROJECT_KEY%
echo =====================================================================
echo.
echo [DEMO] Dang tu dong mo SonarQube Dashboard tren trinh duyet...
start "" "%SONAR_HOST%/dashboard?id=%PROJECT_KEY%"
pause
