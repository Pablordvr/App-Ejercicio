#!/bin/sh
# Lanza todas las pruebas con servidores y bases de datos nuevos. Uso: sh tests/run.sh
# Necesita: pip install playwright && playwright install chromium
cd "$(dirname "$0")/.." || exit 1
dir=""; pid=""
up() { DATA_DIR="$dir" PORT="$1" node server.js >>"$dir/log" 2>&1 & pid=$!; sleep 1; }
down() { kill "$pid"; wait "$pid" 2>/dev/null; }
t() { echo "== $1"; python3 "tests/$1.py" || echo "FALLO: $1"; }
for x in t10 t11 t12 t13 cardio registro pendientes guias sec5 sec6; do
  dir=$(mktemp -d); case $x in sec*) up 8791 ;; *) up 8790 ;; esac
  t "$x"; down; rm -rf "$dir"
done
# sec4 usa las cuentas que crea sec3; se reinicia el servidor entre las dos para vaciar el límite de intentos
dir=$(mktemp -d); up 8791; t sec3; down; up 8791; t sec4; down; rm -rf "$dir"
