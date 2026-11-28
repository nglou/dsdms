# DSDMS front end

Angular single-page app (Angular Material, Vitest). It is served by nginx in production and talks to the backend
through `/api`.

Development needs Node 24 (`frontend/.npmrc` makes `npm ci` refuse other versions) and a running backend: `npm start`
serves http://localhost:4200 and proxies `/api` to localhost:8080. Setup, commands for Git Bash and PowerShell, and
how to run the tests are in the [root README](../README.md#running-the-front-end).
