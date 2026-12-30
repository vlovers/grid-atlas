#!/bin/sh
set -eu
# Official PostgreSQL drops to its own uid. Copy bootstrap inputs to tmpfs, not PGDATA.
install -d -m 0700 -o postgres -g postgres /run/grid-keys
for role in owner runtime backup; do
  install -m 0400 -o postgres -g postgres "/run/secrets/${role}_password" "/run/grid-keys/${role}"
done
exec /usr/local/bin/docker-entrypoint.sh "$@"
