@echo off
chcp 65001 >nul
cd /d "%~dp0"
node --env-file=.local-data/kma.env scripts/check-weather.mjs
pause
