@echo off
rem 启动抖音多账号管理台并打开浏览器
cd /d "%~dp0"
if "%HUB_PORT%"=="" set HUB_PORT=8790
start "" "http://127.0.0.1:%HUB_PORT%/"
python server.py
