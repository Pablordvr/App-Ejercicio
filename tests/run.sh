#!/bin/sh
# Lanza las pruebas con servidores y bases de datos nuevos. Uso: sh tests/run.sh [prueba...]  (sin nombres, todas)
# Termina con error si alguna falla. Necesita: pip install playwright && playwright install chromium
cd "$(dirname "$0")/.." || exit 1
dir=""; pid=""; mal=""
[ $# -gt 0 ] || set -- t10 t11 t12 t13 cardio registro pendientes guias sec5 sec6 sec4
for x in "$@"; do [ -f "tests/$x.py" ] || { echo "No existe la prueba: $x"; exit 2; }; done
up() { DATA_DIR="$dir" PORT="$1" node server.js >>"$dir/log" 2>&1 & pid=$!; sleep 1; }
down() { kill "$pid"; wait "$pid" 2>/dev/null; }
t() {
  echo "== $1"; python3 "tests/$1.py" >"$dir/salida" 2>&1; r=$?; cat "$dir/salida"
  if [ $r -ne 0 ] || grep -q '^FALLO' "$dir/salida"; then echo "FALLO: $1"; mal="$mal $1"; fi
}
for x in "$@"; do
  dir=$(mktemp -d); case $x in sec*) up 8791 ;; *) up 8790 ;; esac
  # sec4 usa las cuentas que crea sec3; se reinicia el servidor entre las dos para vaciar el límite de intentos
  if [ "$x" = sec4 ]; then t sec3; down; up 8791; fi
  t "$x"; down; rm -rf "$dir"
done
[ -z "$mal" ] && echo "TODO BIEN" || { echo "HAN FALLADO:$mal"; exit 1; }
