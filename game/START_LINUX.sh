#!/bin/sh
cd "$(dirname "$0")" || exit 1
if python3 -c 'import sys,http.server;sys.exit(sys.version_info<(3,7))' 2>/dev/null; then
  exec python3 launch.py
elif command -v node >/dev/null 2>&1; then
  exec node launch.cjs
fi
echo 'Не найден Python 3 или Node.js. Установите Python с https://www.python.org/downloads/'
echo 'Затем снова запустите этот файл. Нажмите Enter для выхода.'
read -r answer
exit 1
