#!/usr/bin/env bash
# Installs Docker and starts Jenkins on the VM.
# Usage: vm-setup.sh <jenkins host name> <git repository URL>
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive
apt-get update && apt-get install -y docker.io docker-compose-v2 docker-buildx git
[ -d /opt/library ] || git clone --depth 1 "$2" /opt/library
cd /opt/library/jenkins
printf 'JENKINS_HOST=%s\nDOCKER_GID=%s\n' "$1" "$(getent group docker | cut -d: -f3)" > .env
docker compose up -d --build
docker compose ps
