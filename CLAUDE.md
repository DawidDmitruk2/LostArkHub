# CLAUDE.md

## Workflow

After finishing any code change or feature, always:

1. Stage all modified files (`git add -A`).
2. Commit them with a clear, descriptive message.
3. Push directly to `main` on `origin` (`git push origin main`).

Pushing to `main` triggers Cloudflare Pages to automatically redeploy the live site.
