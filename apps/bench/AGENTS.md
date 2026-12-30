# motif bench

Next.js app (port 4400) that hosts Motif's homepage and free checker (`/seamless-texture-checker`), their share cards, icons, `robots.txt` and `sitemap.xml`. It mounts the docs site (`apps/docs`) under `/docs` and redirects the pages the docs replaced. The homepage's words are in `lib/site/home/`, its layout in `components/home/` and its grid and type in `app/home.css`. The checker in `components/checker/` opens local files entirely in the browser. See the root `AGENTS.md`.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
