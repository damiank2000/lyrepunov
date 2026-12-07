# CLAUDE.md

Chaotic Garden: a React + TypeScript app that renders Lyapunov fractals with
WebGL and turns them into generative music with Tone.js. `README.md` explains
the features, how they work and why they were built that way.

## Policy: keep README.md up to date

Any change that adds, removes or alters something a user can see or hear, or
changes how the app works under the hood, must update `README.md` in the same
commit. Specifically:

- **Using the app**: describe new or changed controls and behaviour.
- **How it works** / **Audio signal path**: update when the maths, music
  mapping, routing or data flow changes.
- **Design decisions**: record the *why* behind any non-obvious choice,
  including approaches that were tried and replaced.
- **Project history**: add an entry for each feature or notable fix,
  including bugs fixed along the way.
- **Known limitations**: add new ones; remove ones that are fixed.
- **Project layout**: keep the file list in step with `src/`.

Before committing, check the README against the change. A commit that changes
behaviour without touching the README is incomplete.

## Policy: commit and push when done

This is a hobby project, so there is no need to ask first: once a piece of work
is finished and `npm test` and `npm run build` pass, commit it and push to
`main` straight away. Every push to `main` deploys to GitHub Pages, so check
that the deploy run succeeded (`gh run list --limit 1`) before reporting the
work as live.

## Working in this repo

- `npm test` and `npm run build` (which type-checks) must pass before committing.
- The Lyapunov calculation exists in both `src/engine/lyapunov.ts` and the
  shader in `src/render/fractalRenderer.ts`; change them together.
- Saved gardens and share links must keep working across versions. When adding
  fields to `Snapshot` or `Mix`, give them defaults in the sanitize functions
  so older data still loads, and add a test for it.
- Audio behaviour can't be unit-tested; verify it in a real browser (for
  example headless Firefox) and, where it matters, by measuring recorded audio.
