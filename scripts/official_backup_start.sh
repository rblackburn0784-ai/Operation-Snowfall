#!/bin/sh
set -eu
test "${RAILWAY_VOLUME_MOUNT_PATH:-}" = /backups
test -d /backups
# Standard PostgreSQL image user; only the private archive directory is assigned.
chown postgres:postgres /backups
chmod 700 /backups
exec gosu postgres python3 /app/official_backup.py
