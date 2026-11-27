# Project conventions

- Write all source code in English: identifiers, code comments, README/docs and git commit messages.
- User-facing UI text (labels, prayers, sutra texts) stays in Vietnamese, since the app targets Vietnamese users.
- Stack: React 19 + Vite + TypeScript, React Three Fiber / drei / postprocessing, zustand.
- Check with `npx tsc --noEmit` and `npm run build` before committing.

# Git workflow

- Commit locally after each completed, verified change.
- Never `git push` unless the user explicitly asks to push. Pushing triggers an automatic Cloudflare deploy.
