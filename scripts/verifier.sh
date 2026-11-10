#!/usr/bin/env bash
# Vérification générique, à copier dans scripts/verifier.sh d'un projet (init-projet.sh le fait).
# Usage : bash scripts/verifier.sh [--rapide]   (--rapide saute build et scripts/tester-rls.sh)
# Détecte : JS/TS (tsc, lint, test, build), Python, PHP, Rust, Go, Swift, Make, scripts/tester-rls.sh.
# Ajouts propres au projet : écrire scripts/verifier-extra.sh (lancé comme une étape "extra").
# Codes de retour : 0 tout vert, 1 échec d'une étape, 3 aucune vérification détectée.
set -uo pipefail
cd "$(git rev-parse --show-toplevel 2>/dev/null || pwd)"
RAPIDE=0; [[ "${1:-}" == "--rapide" ]] && RAPIDE=1
LOG="$(mktemp -d "${TMPDIR:-/tmp}/verifier.XXXXXX")"
aucun=1
etape() {
  local nom="$1"; shift; local debut=$SECONDS; aucun=0
  if "$@" >"$LOG/$nom.log" 2>&1 </dev/null; then printf 'OK     %-8s (%ss)\n' "$nom" $((SECONDS-debut))
  else printf 'ECHEC  %-8s (%ss) — dernières lignes :\n' "$nom" $((SECONDS-debut)); tail -n 20 "$LOG/$nom.log" | sed 's/^/    /'; echo "Log complet : $LOG/$nom.log"; exit 1; fi
}
# etape_si <outil requis> <nom> <commande...> : saute (sans échec) si l'outil est absent.
etape_si() {
  local outil="$1"; shift
  if command -v "$outil" >/dev/null 2>&1; then etape "$@"; else printf 'SAUTE  %-8s (%s absent)\n' "$1" "$outil"; fi
}
script_npm() { [[ -f package.json ]] && grep -q "\"$1\"[[:space:]]*:" package.json; }

# --- JavaScript / TypeScript
[[ -f tsconfig.json ]] && etape tsc npx tsc --noEmit
script_npm typecheck && [[ ! -f tsconfig.json ]] && etape typecheck npm run typecheck --silent
script_npm lint && etape lint npm run lint --silent
script_npm test && etape tests npm test --silent
# --- Python
if [[ -f pyproject.toml || -f pytest.ini || -f setup.py || -f requirements.txt ]]; then
  if [[ -d tests || -f pytest.ini ]] || grep -qs pytest pyproject.toml; then etape_si python3 pytest python3 -m pytest -q; fi
  grep -qs '\[tool.ruff' pyproject.toml && etape_si ruff ruff ruff check .
fi
# --- PHP
if [[ -f composer.json ]]; then
  grep -q '"test"' composer.json && etape_si composer composer composer test
fi
# --- Rust, Go, Swift
[[ -f Cargo.toml ]] && etape_si cargo cargo-test cargo test --quiet
[[ -f go.mod ]] && etape_si go go-test go test ./...
[[ -f Package.swift ]] && etape_si swift swift-test swift test
# --- Makefile
if [[ -f Makefile ]] && grep -qE '^test:' Makefile && [[ ! -f package.json ]]; then etape_si make make-test make test; fi
# --- Étapes lourdes
if [[ $RAPIDE -eq 0 ]]; then
  [[ -f scripts/tester-rls.sh ]] && etape rls bash scripts/tester-rls.sh
  script_npm build && etape build npm run build --silent
  [[ -f Cargo.toml ]] && etape_si cargo cargo-build cargo build --quiet
  [[ -f go.mod ]] && etape_si go go-build go build ./...
else
  echo "SAUTE  build, rls (--rapide)"
fi
# --- Étapes propres au projet
[[ -f scripts/verifier-extra.sh ]] && etape extra bash scripts/verifier-extra.sh

[[ $aucun -eq 1 ]] && { echo "Aucune vérification détectée : créer scripts/verifier-extra.sh avec la commande du projet."; exit 3; }
git checkout next-env.d.ts >/dev/null 2>&1 || true
echo "Tout est vert."
