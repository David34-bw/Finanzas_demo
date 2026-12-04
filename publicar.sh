#!/usr/bin/env bash
# Publica el código de apps-script/ en la web (misma URL /exec) en un solo paso:
#   1. pruebas  2. clasp push  3. nueva versión  4. redeploy de la implementación
# No hace nada con Git.
#
# Uso:  ./publicar.sh "qué cambió"
# Requiere: node, clasp (con `clasp login` hecho), .clasp.json y .publicar.env (ver README).

set -euo pipefail
cd "$(dirname "$0")"

fallar() { echo "✕ $*" >&2; exit 1; }

DESCRIPCION="${1:-Actualización $(date '+%Y-%m-%d %H:%M')}"

# ── Requisitos ──
command -v node  >/dev/null 2>&1 || fallar "No se encontró node. Instala Node.js (LTS)."
command -v clasp >/dev/null 2>&1 || fallar "No se encontró clasp. Ejecuta: npm install -g @google/clasp"
[ -f .clasp.json ] || fallar "Falta .clasp.json. Copia .clasp.json.example y pon el ID del script."
[ -f .publicar.env ] || fallar "Falta .publicar.env. Copia .publicar.env.example y pon el ID de la implementación."

# shellcheck disable=SC1091
source ./.publicar.env
DEPLOYMENT_ID="${DEPLOYMENT_ID:-}"
DEPLOYMENT_ID="${DEPLOYMENT_ID//$'\r'/}"   # por si el archivo quedó con fin de línea de Windows
[[ "$DEPLOYMENT_ID" =~ ^AKfyc[A-Za-z0-9_-]+$ ]] || fallar "DEPLOYMENT_ID inválido en .publicar.env (debe empezar por AKfyc)."

# ── 1. Pruebas ──
echo "▶ 1/4 Ejecutando pruebas…"
if ! node pruebas/logica.js > /tmp/finanzas-pruebas.log 2>&1; then
  grep -E "FALLO|Error" /tmp/finanzas-pruebas.log >&2 || cat /tmp/finanzas-pruebas.log >&2
  fallar "Las pruebas fallaron. No se publicó nada."
fi
echo "  ✓ $(grep -c '^ok' /tmp/finanzas-pruebas.log) pruebas pasaron"

# ── 2. Subir código ──
echo "▶ 2/4 Subiendo código (clasp push)…"
clasp push -f

# ── 3. Crear versión ──
echo "▶ 3/4 Creando versión…"
SALIDA_VERSION="$(clasp version "$DESCRIPCION" 2>&1)" || { echo "$SALIDA_VERSION" >&2; fallar "No se pudo crear la versión."; }
echo "  $SALIDA_VERSION"
VERSION="$(printf '%s\n' "$SALIDA_VERSION" | grep -oiE 'version[^0-9]*[0-9]+' | grep -oE '[0-9]+' | tail -n1 || true)"
[ -n "$VERSION" ] || fallar "No pude leer el número de versión. Publica a mano: clasp redeploy $DEPLOYMENT_ID -V <número> -d \"$DESCRIPCION\""

# ── 4. Publicar en la misma URL ──
echo "▶ 4/4 Publicando versión $VERSION en la web…"
clasp redeploy "$DEPLOYMENT_ID" -V "$VERSION" -d "$DESCRIPCION"

echo
echo "✓ Publicado: versión $VERSION — \"$DESCRIPCION\""
echo "  Recarga tu URL /exec para ver los cambios."
