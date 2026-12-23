# AGENTS.md

Shared rules for every AI agent working in this repository (Claude Code, Kiro, Codex, Cursor, Copilot, Gemini and others). This is the only place to add or change a rule. Tool-specific files such as `CLAUDE.md` and `GEMINI.md` only point here.

## Rules

### Page URLs are in English

Everything a visitor sees in a page URL is English, lowercase, kebab-case: route folders under `src/app`, rewrite sources in `next.config.mjs`, dynamic slugs (including vote round ids in the Google Sheet), query parameters and `#anchor` ids. Proper names (`AresVN`, `dormsday`) are fine as they are. Visible text stays Vietnamese: only the URL is English.

The site is live and links have been shared, so renaming a published URL also needs a permanent redirect from the old one in `next.config.mjs`.

### Git

- Do not add any `Co-Authored-By` trailer or "Generated with ..." line to commits or PR descriptions. Commits are attributed to the user only.
- Commit subjects are `area: lowercase summary`, for example `chronicle: start from the top`.

## Commands

Node 22 or newer.

```bash
npm run dev                                    # http://localhost:3000
npm run build
npx vitest run                                 # all tests (no "test" script)
npx vitest run src/data/players.test.ts        # one file
npx vitest run -t "part of the test name"      # one test
npx tsc --noEmit --incremental false           # type check
```

- There is no working lint setup: the repository has no ESLint config (ESLint may pick one up from a parent folder and fail; the build carries on), and `biome.json` exists but Biome is not installed.
- `npm run dev` and `npm run build` share `.next/`. Do not build or delete `.next/` while a dev server is running; both end up broken.
- Both `package-lock.json` and `yarn.lock` are committed. Vercel installs with `npm install`, so a dependency change must update `package-lock.json`.
- Tests are only picked up from `src/**/*.test.ts`.

## Architecture

Next.js 15 App Router, React 19, Once UI, SCSS modules, deployed on Vercel at https://aresvn.vercel.app. `@/` means `src/`. The site is always dark mode and its copy is Vietnamese.

### Adding or renaming a page

A page is spread over several places:

1. `src/app/<route>/page.tsx`, with metadata built by `shareMeta` (`src/lib/shareMeta.ts`).
2. `src/resources/content.jsx`: the page's `path`, label, title and description, exported through `src/resources/index.ts`.
3. `routes` in `src/resources/once-ui.config.js`: a path that is missing or `false` renders Not Found (`RouteGuard`). This list also feeds the sitemap.
4. `FULLSCREEN_ROUTES` in `src/components/AppChrome.tsx`, only for pages without background and footer.

`AppChrome` wraps every page with the wheel menu (`WheelNav`), background, footer and `RouteGuard`.

### Content

Site text and timeline live in `src/resources/content.jsx`; team members in `src/data/players.ts`.

`/chronicle` renders `about.timeline` as a scroll film. Each entry's `id` selects a scene in `src/components/chronicle/scenes.tsx` and is also the `#anchor`; an entry without a scene gets the default text scene.

### Static tools outside React

`/vote` and `/search` are plain HTML files in `public/` (`vote.html`, `vote-admin.html`, `search.html`, shared `vote-ui.css`), reached through rewrites in `next.config.mjs`. They do not use `AppChrome` or `routes`. Their data is in Google Sheets behind Apps Script, at the `SCRIPT_URL` set inside each file. The vote script source is `scripts/vote-apps-script.gs` and has to be redeployed by hand in Google; the search script lives in another repository. See `README.md`.

### Community

`/community` is the only part with a backend: `src/app/api/community/**` routes call `src/lib/community/` (accounts, OAuth for Discord and Steam, guest sessions, SQL store, image storage).

- Production: Neon Postgres (`DATABASE_URL`) and Vercel Blob. The schema in `schema.ts` is applied on first connection.
- Local: with no `DATABASE_URL`, an embedded PGlite in `.data/` and images in `public/uploads-dev/`, no setup needed. Sign in as a member with `/api/community/auth/dev?as=h1enle`.
- Member names in env vars must match `src/data/players.ts`. Setup steps are in `docs/community-setup.md`.

## Legacy

`v1/` (old site), `wiki/` (XML export) and `.kiro/specs/v1-to-v2-migration/` are history, not the current app.
