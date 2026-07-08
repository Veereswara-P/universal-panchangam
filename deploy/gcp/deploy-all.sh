#!/usr/bin/env bash
# Runs the full first-time deployment in order. See README.md for prerequisites
# and what each step does. Safe to re-run individual numbered scripts afterward.
set -euo pipefail
cd "$(dirname "$0")"
source ./config.sh

./01-setup-infra.sh
./02-seed-database.sh
./03-deploy-backend.sh
./04-deploy-frontend.sh
./05-tighten-cors.sh

echo
echo "==> All done."
echo "    Backend:  $(cat ./.backend-url)"
echo "    Frontend: $(cat ./.frontend-url)"
