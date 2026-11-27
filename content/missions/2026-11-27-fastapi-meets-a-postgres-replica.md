---
title: FastAPI meets a Postgres replica
date: 2026-11-27
campaign: postgres-replication
mission: 1
status: in-progress
tags: [postgres, docker, fastapi, replication]
summary: Built a tiny FastAPI service on a Docker network, then started cloning the primary Postgres into a streaming standby with pg_basebackup.
reel:
x:
draft: true
---

## Objective

Get a primary Postgres (`pg-a`) and a streaming standby (`pg-b`) running in Docker, with a small FastAPI app on the same network that I can later point at either one.

## What I did

**1. A tiny API to have something real to test against.** Two routes: `/` says hello, `/notes` reads from Postgres with `psycopg`.

```python
import psycopg
from fastapi import FastAPI

app = FastAPI()

@app.get("/")
def hello():
    return {"message": "hello"}
```

Containerised it as `hello-app` and put it on a user-defined bridge network, `pgnet`, so containers can reach each other by name (`pg-a`, `pg-b`) instead of IPs.

```bash
docker run -p 8000:8000 --network pgnet hello-app
```

Both `GET /` and `GET /notes` came back `200 OK`.

**2. Let the replication user in on the primary.** After editing the primary's config to allow the `replicator` role to connect for replication, I reloaded it without a restart:

```bash
docker exec pg-a psql -U postgres -c "select pg_reload_conf();"
```

`pg_reload_conf()` returning `t` means the signal was sent. It does not mean every setting took effect, since some settings only apply after a full restart.

**3. Clone the primary into a standby.**

```bash
docker run -d --name pg-b --network pgnet --user postgres \
  -e PGPASSWORD=rep postgres:16 bash -c \
  "pg_basebackup -h pg-a -U replicator -D /var/lib/postgresql/data -R -X stream && ..."
```

The two flags that matter:

- `-X stream` streams WAL over a second connection *while* the base backup runs, so the copy is consistent without needing archived WAL.
- `-R` writes `standby.signal` and `primary_conninfo` into the data directory. When Postgres starts on that directory it boots as a standby and starts following `pg-a` straight away.

## Snag

```
permission denied while trying to connect to the docker API at unix:///var/run/docker.sock
```

My user isn't in the `docker` group, so I used `sudo` for now. The usual fix is `sudo usermod -aG docker $USER` and logging in again. Worth knowing: membership in the `docker` group is effectively root on that machine, so on shared boxes rootless Docker or Podman is the safer choice.

## Next sortie

- Confirm streaming: `select * from pg_stat_replication;` on the primary, `select pg_is_in_recovery();` on the standby.
- Send `/notes` reads to `pg-b`.
- Measure replay lag under a write burst.
