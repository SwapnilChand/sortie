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
draft: false
---

<figure class="briefmap">
<svg viewBox="0 0 680 340" role="img" aria-label="Tactical map: FastAPI service with a primary and a standby Postgres on the pgnet Docker network">
<defs>
<pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse"><path d="M40 0H0V40" fill="none" stroke="#ff6a1f" stroke-opacity="0.08"/></pattern>
<marker id="ao" markerWidth="9" markerHeight="9" refX="7" refY="4.5" orient="auto"><path d="M0 0 9 4.5 0 9z" fill="#ff8c42"/></marker>
<marker id="aa" markerWidth="9" markerHeight="9" refX="7" refY="4.5" orient="auto"><path d="M0 0 9 4.5 0 9z" fill="#ffb23d"/></marker>
<marker id="ag" markerWidth="9" markerHeight="9" refX="7" refY="4.5" orient="auto"><path d="M0 0 9 4.5 0 9z" fill="#6b645c"/></marker>
</defs>
<rect width="680" height="340" fill="#07070a"/>
<rect width="680" height="340" fill="url(#grid)"/>
<path d="M0 200 Q170 170 340 195 T680 185" fill="none" stroke="#241f1a" stroke-width="1"/>
<path d="M0 250 Q200 230 400 250 T680 240" fill="none" stroke="#1f1b17" stroke-width="1"/>
<text x="16" y="28" fill="#ffb23d" font-family="'JetBrains Mono',monospace" font-size="12" letter-spacing="2">GRID: pgnet — DOCKER BRIDGE NETWORK</text>
<line x1="197" y1="120" x2="483" y2="120" stroke="#ff6a1f" stroke-width="3" stroke-dasharray="10 7" marker-end="url(#ao)"><animate attributeName="stroke-dashoffset" from="34" to="0" dur="1s" repeatCount="indefinite"/></line>
<text x="340" y="109" fill="#ff8c42" font-family="'JetBrains Mono',monospace" font-size="12" text-anchor="middle">WAL STREAM · -X stream</text>
<line x1="318" y1="248" x2="188" y2="146" stroke="#ffb23d" stroke-width="2" marker-end="url(#aa)"/>
<text x="214" y="214" fill="#ffb23d" font-family="'JetBrains Mono',monospace" font-size="11" text-anchor="middle">read / write</text>
<line x1="362" y1="248" x2="492" y2="146" stroke="#6b645c" stroke-width="2" stroke-dasharray="5 5" marker-end="url(#ag)"/>
<text x="470" y="214" fill="#6b645c" font-family="'JetBrains Mono',monospace" font-size="11" text-anchor="middle">read (planned)</text>
<g><rect x="105" y="96" width="90" height="48" rx="4" fill="#17120d" stroke="#ff6a1f" stroke-width="2"/><text x="150" y="117" fill="#ffb23d" font-family="'JetBrains Mono',monospace" font-size="14" font-weight="bold" text-anchor="middle">pg-a</text><text x="150" y="134" fill="#9a9387" font-family="'JetBrains Mono',monospace" font-size="10" text-anchor="middle">PRIMARY</text></g>
<g><rect x="485" y="96" width="90" height="48" rx="4" fill="#120f12" stroke="#ff8c42" stroke-width="2" stroke-dasharray="6 4"/><text x="530" y="117" fill="#ffb23d" font-family="'JetBrains Mono',monospace" font-size="14" font-weight="bold" text-anchor="middle">pg-b</text><text x="530" y="134" fill="#9a9387" font-family="'JetBrains Mono',monospace" font-size="10" text-anchor="middle">STANDBY</text></g>
<g><rect x="295" y="246" width="90" height="48" rx="4" fill="#0d1413" stroke="#58d1c0" stroke-width="2"/><text x="340" y="267" fill="#8ff0e2" font-family="'JetBrains Mono',monospace" font-size="13" font-weight="bold" text-anchor="middle">hello-app</text><text x="340" y="284" fill="#9a9387" font-family="'JetBrains Mono',monospace" font-size="10" text-anchor="middle">FASTAPI :8000</text></g>
<g font-family="'JetBrains Mono',monospace" font-size="10" fill="#9a9387"><rect x="16" y="300" width="12" height="4" fill="#ff6a1f"/><text x="34" y="305">replication</text><rect x="150" y="300" width="12" height="4" fill="#ffb23d"/><text x="168" y="305">live traffic</text><rect x="270" y="300" width="12" height="4" fill="#6b645c"/><text x="288" y="305">planned</text></g>
</svg>
<figcaption>Operation Twin Engines — streaming replication topology (original diagram).</figcaption>
</figure>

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
