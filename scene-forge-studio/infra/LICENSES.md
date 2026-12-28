# Licences

Every library this server is built with, direct dependencies. The rule: MIT, Apache-2.0, BSD, ISC or PostgreSQL; anything under GPL, LGPL
or another such licence only as a separate program that we start, never linked or bundled. `pnpm licenses list` shows the indirect ones.

## Libraries

| Package | Used for | Licence |
|---|---|---|
| fastify 5 | the HTTP server | MIT |
| @fastify/multipart | uploads | MIT |
| @fastify/rate-limit | requests a minute | MIT |
| pg | PostgreSQL | MIT |
| ws | the phone's WebSocket | MIT |
| zod 4 | the contracts | MIT |
| tsx, esbuild | runs and bundles TypeScript | MIT |
| playwright-core | drives Chromium for the export | Apache-2.0 |
| SQLite (`node:sqlite`) | the default database, part of Node.js | public domain |
| Node.js | | MIT |

Only while developing: typescript (Apache-2.0), vitest (MIT), @types/* (MIT). vitest brings lightningcss (MPL-2.0); it isn't in anything
that runs or is shipped. The other packages of the studio (the motion engine, the web app, the AI worker) have their own lists.

## Separate programs

| Program | Used for | Licence |
|---|---|---|
| FFmpeg, ffprobe (Debian's build) | video and sound | GPL-2.0-or-later |
| Blender 5.3 (its Python module, in a process of its own) | 3D | GPL-3.0-or-later |
| Chromium | draws the frames | BSD-3-Clause and others |
| PostgreSQL | database | PostgreSQL |
| Ollama | runs the director's model (each model has a licence of its own) | MIT |
| SeaweedFS | S3 file storage | Apache-2.0 |
| tini | starts the program in the container | MIT |

Whoever gives the container images to others gives FFmpeg and Blender with them, and has to offer their source as the GPL asks.

## Left out on purpose

- **Redis** from 7.4 on (RSALv2 / SSPL, AGPL from 8): not needed, the queue is in the database. Should something need one: Valkey (BSD-3-Clause).
- **n8n** (Sustainable Use License): not included. The studio sends signed webhooks to one that you run.
- **MinIO** (AGPL-3.0): works as an S3 server if you run one; SeaweedFS is the one in docker-compose.yml.
- **Remotion** (its own licence): not used.
