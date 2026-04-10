#!/usr/bin/env sh
set -eu

python << END
import time
import psycopg2
import os
import sys

host = os.environ.get('POSTGRES_HOST', 'db')
port = int(os.environ.get('POSTGRES_PORT', '5432'))
db = os.environ.get('POSTGRES_DB', 'worktrackzilla')
user = os.environ.get('POSTGRES_USER', 'worktrackzilla')
pw = os.environ.get('POSTGRES_PASSWORD', 'worktrackzilla')

deadline = time.time() + 60
err = None
print('Waiting for db...')
while time.time() < deadline:
    try:
        conn = psycopg2.connect(host=host, port=port, dbname=db, user=user, password=pw)
        conn.close()
        err = None
        break
    except Exception as e:
        err = e
        time.sleep(1)

if err:
    print(f"DB connection failed: {err}")
    sys.exit(1)
print('DB ready')
END

if [ "$1" != "celery" ]; then
    python manage.py migrate --noinput
    python manage.py seed_demo
fi

exec "$@"

