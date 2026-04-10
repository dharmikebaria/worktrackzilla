@echo off
title Moniter Agent
echo ==========================================
echo   Starting Moniter Desktop Agent
echo ==========================================

cd /d "%~dp0"

echo [1/2] Checking Python Environment...
python --version >nul 2>&1
if %errorlevel% neq 0 (
    echo [ERROR] Python is not installed or not in PATH.
    echo         Please install Python 3.9+ from python.org
    pause
    exit /b 1
)

echo [2/2] Installing Dependencies...
pip install -r agent/python/requirements.txt >nul 2>&1
if %errorlevel% neq 0 (
    echo [WARNING] Failed to install some dependencies.
    echo           Please check agent/python/requirements.txt
)

echo.
echo ==========================================
echo   Agent is running...
echo   Press Ctrl+C to stop.
echo ==========================================

:: Allow passing arguments (email password)
if "%~1"=="" (
    python agent/python/tracker.py
) else (
    python agent/python/tracker.py %*
)

pause
