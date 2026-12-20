@echo off
chcp 65001 >nul
setlocal
pushd "%~dp0" || exit /b 1
py -3 -c "import http.server,sys;sys.exit(sys.version_info<(3,7))" >nul 2>&1
if not errorlevel 1 (
  py -3 -X utf8 launch.py
  goto end
)
python -c "import http.server,sys;sys.exit(sys.version_info<(3,7))" >nul 2>&1
if not errorlevel 1 (
  python -X utf8 launch.py
  goto end
)
where node >nul 2>&1
if not errorlevel 1 (
  node launch.cjs
  goto end
)
echo Не найден Python 3 или Node.js. Установите Python с https://www.python.org/downloads/
echo При установке выберите Add Python to PATH и снова откройте START_WINDOWS.bat.
:end
popd
pause
