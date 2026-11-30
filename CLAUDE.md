# Project conventions

- Write all source code in English: identifiers, code comments, README/docs and git commit messages.
- User-facing UI text (labels, prayers, sutra texts) stays in Vietnamese, since the app targets Vietnamese users.
- Stack: React 19 + Vite + TypeScript, React Three Fiber / drei / postprocessing, zustand.
- Check with `npx tsc --noEmit` and `npm run build` before committing.

# Git workflow

- Commit locally after each completed, verified change.
- Never `git push` unless the user explicitly asks to push. Pushing triggers an automatic Cloudflare deploy.

# Working style

- Delegate every implementation task to a background agent, so the conversation with the user is never
  blocked. The main session stays available for questions, reviews the agent's result (typecheck, build,
  screenshots) and reports back. Quick answers and small lookups are done directly.
