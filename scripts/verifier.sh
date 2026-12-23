#!/usr/bin/env bash
# Vérification générique, à copier dans scripts/verifier.sh d'un projet (init-projet.sh le fait).
# Usage : bash scripts/verifier.sh [--rapide]   (--rapide saute build et scripts/tester-rls.sh)
# Détecte : JS/TS (tsc, lint, test, build), Python, PHP, Rust, Go, Swift, Make, scripts/tester-rls.sh.
# Ajouts propres au projet : écrire scripts/verifier-extra.sh (lancé comme une étape "extra").
# Variable : DUREE_ETAPE (secondes, défaut 900 ; 0 = sans limite) : au-delà, l'étape et ses
#   sous-processus sont arrêtés et l'étape est en échec.
# Codes de retour : 0 tout vert, 1 échec d'une étape, 3 aucune vérification détectée,
#   130 interrompu (Ctrl-C, kill).
set -uo pipefail
cd "$(git rev-parse --show-toplevel 2>/dev/null || pwd)"
RAPIDE=0; [[ "${1:-}" == "--rapide" ]] && RAPIDE=1
LOG="$(mktemp -d "${TMPDIR:-/tmp}/verifier.XXXXXX")"
aucun=1
DUREE_ETAPE="${DUREE_ETAPE:-900}"
[[ "$DUREE_ETAPE" =~ ^[0-9]+$ ]] || { echo "DUREE_ETAPE illisible ($DUREE_ETAPE) : 900 s utilisées."; DUREE_ETAPE=900; }
DUREE_ETAPE=$((10#$DUREE_ETAPE))
# arreter_arbre <pid> : arrête le processus, son groupe (enfants dont le parent est déjà mort) et ses
# descendants, relevés avant.
arreter_arbre() {
  local tous="$1" a_voir="$1" p e
  while [[ -n "$a_voir" ]]; do
    p="${a_voir%% *}"; [[ "$a_voir" == *" "* ]] && a_voir="${a_voir#* }" || a_voir=""
    for e in $(pgrep -P "$p" 2>/dev/null); do tous="$tous $e"; a_voir="${a_voir:+$a_voir }$e"; done
  done
  kill -TERM -- "-$1" $tous 2>/dev/null; sleep 0.5; kill -KILL -- "-$1" $tous 2>/dev/null
}
# lancer_limite <journal> <commande...> : code de la commande, ou 1 avec TROP_LONG=1 si DUREE_ETAPE dépassée.
lancer_limite() {
  local journal="$1" t0=$SECONDS rc; shift; TROP_LONG=0
  # set -m : l'étape a son propre groupe de processus (arrêt complet) et n'ignore pas SIGINT.
  set -m; "$@" >"$journal" 2>&1 </dev/null &
  ETAPE_PID=$!; set +m
  while kill -0 "$ETAPE_PID" 2>/dev/null; do
    # « > » et non « >= » : SECONDS est arrondi, une étape n'est jamais arrêtée avant la limite.
    if (( DUREE_ETAPE > 0 && SECONDS - t0 > DUREE_ETAPE )); then
      { arreter_arbre "$ETAPE_PID"; wait "$ETAPE_PID"; } 2>/dev/null; ETAPE_PID=""; TROP_LONG=1; return 1
    fi
    sleep 0.05
  done
  wait "$ETAPE_PID"; rc=$?; ETAPE_PID=""; return $rc
}
# Interruption (Ctrl-C, kill) : l'étape est dans un autre groupe, on l'arrête nous-mêmes.
ETAPE_PID=""; trap '[[ -n "$ETAPE_PID" ]] && arreter_arbre "$ETAPE_PID"; exit 130' INT TERM
etape() {
  local nom="$1"; shift; local debut=$SECONDS limite=""; aucun=0
  if lancer_limite "$LOG/$nom.log" "$@"; then printf 'OK     %-8s (%ss)\n' "$nom" $((SECONDS-debut))
  else
    (( TROP_LONG )) && limite="plus de $DUREE_ETAPE s, étape arrêtée ; "
    printf 'ECHEC  %-8s (%ss) — %sdernières lignes :\n' "$nom" $((SECONDS-debut)) "$limite"; tail -n 20 "$LOG/$nom.log" | sed 's/^/    /'; echo "Log complet : $LOG/$nom.log"; exit 1
  fi
}
# etape_si <outil requis> <nom> <commande...> : saute (sans échec) si l'outil est absent. Si rien d'autre
# n'a pu être vérifié, la fin du script sort en 1.
manquants=""
etape_si() {
  local outil="$1"; shift
  if command -v "$outil" >/dev/null 2>&1; then etape "$@"; else printf 'SAUTE  %-8s (%s absent)\n' "$1" "$outil"; manquants="$manquants $outil"; fi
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

[[ $aucun -eq 1 && -n "$manquants" ]] && { echo "Vérification impossible, outil absent :$manquants"; exit 1; }
[[ $aucun -eq 1 ]] && { echo "Aucune vérification détectée : créer scripts/verifier-extra.sh avec la commande du projet."; exit 3; }
git checkout next-env.d.ts >/dev/null 2>&1 || true
echo "Tout est vert."
