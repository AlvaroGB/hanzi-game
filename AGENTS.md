# Branch workflow

- ALL fixes and features go to `dev` first
- `main` only receives changes via: `git checkout main && git merge dev && git push`
- Never commit directly to main
- Never commit directly to main from a worktree — always target dev
- institutional features live in dev only, gated by user role — do not create separate branches for features
- To deploy a fix to production: merge dev → main, Vercel auto-deploys
