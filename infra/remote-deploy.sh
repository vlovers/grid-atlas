#!/usr/bin/env bash
# Host is prepared by the owner; this script never provisions infrastructure.
set -euo pipefail
sha=${1:?Full commit SHA required}
environment=${2:?staging or production required}
[[ "$sha" =~ ^[0-9a-f]{40}$ ]]
[[ "$environment" =~ ^(staging|production)$ ]]
repository=/srv/grid-atlas/repository
release=/srv/grid-atlas/releases/$sha
configuration=/srv/grid-atlas/$environment/config.env
exec 9>/srv/grid-atlas/remote-deployment.lock
flock -n 9
git -C "$repository" fetch origin main
git -C "$repository" merge-base --is-ancestor "$sha" origin/main
if [ ! -d "$release" ]; then git -C "$repository" worktree add --detach "$release" "$sha"; fi
test "$(git -C "$release" rev-parse HEAD)" = "$sha"
# Config contains no passwords. Its release SHA changes under the outer host lock.
python3 - "$configuration" "$sha" <<'PY'
from pathlib import Path
import sys
path=Path(sys.argv[1]);lines=path.read_text().splitlines()
assert sum(line.startswith('RELEASE_SHA=') for line in lines)==1
path.write_text('\n'.join('RELEASE_SHA='+sys.argv[2] if line.startswith('RELEASE_SHA=') else line for line in lines)+'\n')
PY
docker compose --env-file "$configuration" -f "$release/infra/compose.yaml" --profile maintenance pull api web tools postgres
python3 "$release/infra/ops.py" --env "$configuration" validate
# New migrations require a separate, rehearsed operator invocation; no silent override.
python3 "$release/infra/ops.py" --env "$configuration" deploy
