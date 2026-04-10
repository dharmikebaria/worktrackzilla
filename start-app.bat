@echo off
title Moniter Launcher
echo ==========================================
echo   Starting Moniter System
echo ==========================================

cd /d "%~dp0"

echo [1/3] Checking Docker Environment...
docker info >nul 2>&1
if %errorlevel% neq 0 (
    echo [WARNING] Docker is not running or not installed!
    echo           MinIO ^(Screenshots^) and Redis ^(Tasks^) require Docker.
    echo           Please start Docker Desktop and run this script again.
    echo.
    echo           Press any key to continue anyway - Backend and Frontend only...
    pause
) else (
    echo       Docker is running. Starting infrastructure...
    docker-compose up -d minio redis minio_init
)

echo.
echo [2/3] Launching Backend Server...
:: Set environment variables for local development
set S3_ENDPOINT_URL=http://localhost:9000
set CELERY_BROKER_URL=redis://localhost:6379/0

start "Moniter Backend" cmd /k "cd backend && python manage.py runserver 0.0.0.0:8000"

echo [3/3] Launching Frontend Client...
start "Moniter Frontend" cmd /k "cd frontend && npm run dev"

echo.
echo ==========================================
echo   Services are starting in new windows.
echo   Frontend: http://localhost:3000
echo   Backend:  http://localhost:8000
echo   MinIO:    http://localhost:9001 (Console)
echo ==========================================

:AGENT_MENU
echo.
echo [4/4] Agent Options:
echo   1. Start Desktop Agent (Real Screenshots)
echo   2. Simulate Team Activity (Fake Traffic for Demo)
echo   3. Skip
echo.
set /p AGENT_CHOICE="Select an option (1-3): "

if "%AGENT_CHOICE%"=="1" (
    echo Starting Desktop Agent...
    start "Desktop Agent" cmd /k "call start-agent.bat"
)
if "%AGENT_CHOICE%"=="2" (
    echo Starting Team Simulation...
    start "Team Simulation" cmd /k "python agent/python/simulate_team.py"
)

pause
