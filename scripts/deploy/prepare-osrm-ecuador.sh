#!/usr/bin/env bash
# ==============================================================================
# Prepara el grafo vial de Ecuador (OpenStreetMap) para OSRM auto-hospedado.
# Uso en VPS Linux:
#   chmod +x scripts/deploy/prepare-osrm-ecuador.sh
#   ./scripts/deploy/prepare-osrm-ecuador.sh
# Luego levantar con:
#   ROUTING_OSRM_BASE_URL=http://osrm:5000 docker compose --profile osrm up -d
# ==============================================================================
set -euo pipefail

DATA_DIR="$(pwd)/docker/osrm-data"
PBF_URL="https://download.geofabrik.de/south-america/ecuador-latest.osm.pbf"
PBF_FILE="$DATA_DIR/ecuador-latest.osm.pbf"
OSRM_IMAGE="ghcr.io/project-osrm/osrm-backend:v5.27.1"

mkdir -p "$DATA_DIR"

echo "[OSRM] Descargando extracto OpenStreetMap de Ecuador..."
curl -fL "$PBF_URL" -o "$PBF_FILE"

echo "[OSRM] 1/3 Extrayendo red vial (perfil car.lua)..."
docker run --rm -t -v "$DATA_DIR:/data" "$OSRM_IMAGE" \
  osrm-extract -p /opt/car.lua /data/ecuador-latest.osm.pbf

echo "[OSRM] 2/3 Particionando grafo (MLD)..."
docker run --rm -t -v "$DATA_DIR:/data" "$OSRM_IMAGE" \
  osrm-partition /data/ecuador-latest.osrm

echo "[OSRM] 3/3 Optimizando pesos de enrutamiento..."
docker run --rm -t -v "$DATA_DIR:/data" "$OSRM_IMAGE" \
  osrm-customize /data/ecuador-latest.osrm

echo "[OSRM] Grafo vial listo en $DATA_DIR"
