#!/bin/bash
# Puts the built game, and nothing else, on a branch of its own, for a static host to serve
# (GitHub Pages: Settings → Pages → Deploy from a branch → that branch, "/ (root)").
#
# The branch has a single commit, replaced at each publication: it is a copy of dist/, not a history.
#
#   npm run build
#   scripts/publish-play-branch.sh [branch] [remote]
#   DIST=/another/build scripts/publish-play-branch.sh     (a build of this same commit made elsewhere)
set -euo pipefail
cd "$(dirname "$0")/.."
BRANCH="${1:-cursor/play-online-0bee}"
REMOTE="${2:-origin}"
DIST="${DIST:-dist}"
test -f "$DIST/index.html" || { echo "no $DIST/index.html: run npm run build first" >&2; exit 1; }
SOURCE=$(git rev-parse --short HEAD)
if ! git diff --quiet HEAD -- src public index.html vite.config.ts package.json; then
  echo "the sources differ from the last commit: commit first, so that the branch says what it was built from" >&2
  exit 1
fi
STAGE=$(mktemp -d)
trap 'rm -rf "$STAGE"' EXIT
cp -r "$DIST/." "$STAGE/site"
# No Jekyll: the files are served as they are.
touch "$STAGE/site/.nojekyll"
cat > "$STAGE/site/README.md" <<TEXT
# L’Atelier des Ponts — le jeu, prêt à servir

Cette branche ne contient que le jeu construit (le contenu de \`dist/\`), pour qu’un hébergeur de
pages statiques le serve tel quel. Elle est réécrite à chaque publication : un seul commit, pas
d’historique. Le code source est sur la branche \`main\`.

Construit à partir du commit \`$SOURCE\`.
TEXT
export GIT_INDEX_FILE="$STAGE/index"
git --work-tree="$STAGE/site" add -A
TREE=$(git write-tree)
COMMIT=$(git commit-tree "$TREE" -m "The game as built from $SOURCE, ready to be served")
unset GIT_INDEX_FILE
git push --force "$REMOTE" "$COMMIT:refs/heads/$BRANCH"
echo "published $SOURCE on $REMOTE/$BRANCH as $(git rev-parse --short "$COMMIT")"
