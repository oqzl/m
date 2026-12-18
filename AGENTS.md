# AGENTS.md

Deployment contract for this repository (rationale: KnowledgeBase
`patterns/app-development/PWA_REPOSITORY_DEPLOYMENT_LAYOUT.md` and
`CLOUDFLARE_DEPLOYMENT_PREFLIGHT.md`).

- Canonical source root: `web/`
- Static asset root: `wrangler.jsonc` → `assets.directory = "./web"`
- Workers Builds root directory: repository root (where `package.json` and
  `wrangler.jsonc` live). Do not set it to `web/`.
- Build command: none (no build step). Deploy command: `npx wrangler deploy`
- `wrangler.jsonc` `name` must match the Workers Builds connected Worker name.
- `compatibility_date` must be a date Cloudflare accepts (UTC current date or
  earlier). JST runs ahead of UTC; do not blindly use the local calendar date.
- Dashboard-managed variables: `keep_vars: true` is set. Runtime credentials
  belong in Worker Secrets, never in this repository.
- Commits: one semantic commit per change unit. Every push to `main` will
  trigger a Workers Builds deployment once connected, so do not land
  work-in-progress commits on `main`.
- Do not move the static asset root to `dist/` / `public/` / `build/`.
