@echo off
title Smart Parking FE - Unit Test and Code Coverage
echo =====================================================================
echo    SMART PARKING FRONTEND - UNIT TEST + COVERAGE (VITEST, NGUONG 92%%)
echo =====================================================================
echo.
rem Cach dung: test-coverage.bat [duong-dan-node.exe]
rem Vitest + jsdom can Node 24 tro len (Node 22 bi loi undici/jsdom).
rem Thu tu chon Node: tham so 1, bien moi truong NODE24, D:\smart-parking\tools\node24, roi node tren PATH.

cd /d "%~dp0"

set NODE_EXE=%~1
if "%NODE_EXE%"=="" if not "%NODE24%"=="" set NODE_EXE=%NODE24%
if "%NODE_EXE%"=="" if exist "D:\smart-parking\tools\node24\node_modules\node\bin\node.exe" set NODE_EXE=D:\smart-parking\tools\node24\node_modules\node\bin\node.exe
if "%NODE_EXE%"=="" set NODE_EXE=node

echo [1/3] Kiem tra Node (%NODE_EXE%)...
"%NODE_EXE%" -e "process.exit(Number(process.versions.node.split('.')[0]) >= 24 ? 0 : 1)"
if %ERRORLEVEL% NEQ 0 (
    echo [CANH BAO] Node dang dung nho hon 24, test giao dien co the loi. Truyen duong dan node 24 vao tham so 1.
)
if not exist "node_modules\vitest\vitest.mjs" (
    echo [LOI] Chua cai thu vien. Chay "npm ci" truoc.
    exit /b 1
)

echo.
echo [2/3] Don dep ket qua cu...
rmdir /s /q test-results 2>nul

echo.
echo [3/3] Chay toan bo test va do coverage (cau hinh trong vitest.config.ts)...
"%NODE_EXE%" node_modules\vitest\vitest.mjs run --coverage --coverage.reportOnFailure --maxWorkers=2 --reporter=default --reporter=junit --outputFile.junit=test-results/junit-fe.xml
set RESULT=%ERRORLEVEL%

echo.
echo =====================================================================
if %RESULT% NEQ 0 (
    echo [LOI] Co test that bai hoac coverage duoi nguong ^(xem bang o tren^).
) else (
    echo [HOAN TAT] Tat ca test pass va coverage dat nguong.
)
echo   Bao cao HTML : %~dp0coverage\index.html
echo   Cho Sonar    : %~dp0coverage\lcov.info
echo   JUnit        : %~dp0test-results\junit-fe.xml
echo =====================================================================
exit /b %RESULT%
