# Deploying

Each primer is a static site. `scripts/deploy.mjs` builds it and uploads `apps/<slug>/dist` to a Vercel project named after the app.

```sh
npx vercel login                          # once per machine, done by you in a browser
npm run deploy -- learn-git               # production
npm run deploy -- learn-git --preview     # a separate URL; production untouched
npm run deploy -- learn-git --temporary   # no account; claim it later
npm run deploy -- --all
# also: --project <name>  --scope <team>  --skip-build
```

In Claude Code, say *"deploy learn-git"*. The `deploy-primer` skill does the following:
1. Checks for uncommitted work.
2. Runs the typecheck.
3. **Asks before publishing.**
4. Deploys.
5. Opens the live site to verify it.

## The hub

`apps/primer-hub` is the central page that links to every demo. It's live at https://primer-hub-wine.vercel.app. When you deploy a **new** primer:

1. Add a card for it to `apps/primer-hub/src/demos.tsx`: the title, a one-line description, the lesson titles, the live URL, and its logo mark (copy it from the primer's `primer.tsx`).
2. Use the URL the deploy script printed. Vercel adds a suffix when a project name is already taken (`learn-arduino-delta`, `primer-hub-wine`), so the URL isn't always `<slug>.vercel.app`.
3. Deploy the hub: `npm run deploy -- primer-hub`.

The "All demos" link in every primer's header comes from `HUB_URL` in `packages/kit/src/hub.ts`. If the hub's domain ever changes, update that and redeploy everything (`npm run deploy -- --all`).

Board Lab's and Device Lab's sample files are gitignored, but they're in each app's `public/samples/` on the machine that deploys, so the build includes them. Deploy the labs from a machine that has them, or the demos open empty.

## Why upload `dist/` instead of letting Vercel build

The apps import `@primer/kit` from the npm workspace. If Vercel built from `apps/<slug>` alone it couldn't see `packages/kit`. Uploading the finished build avoids the problem and makes deploys fast.

The alternative is Git-connected auto-deploys: one Vercel project per app, Root Directory `apps/<slug>`, created in the dashboard. That works too, because Vercel installs from the repo root. It needs a GitHub remote, which this repo doesn't have yet.

## What happened on the first deploy

- `learn-git` was taken as a `*.vercel.app` name, so Vercel gave the project **learn-git-pi-six.vercel.app**. The script reports the alias (the public address) first, and the one-off deployment URL second.
- Projects live under the account's team `daniel-hans-projects`.
- `vercel whoami` printed a notice about enabling 2FA on the account. The script now passes such notices through.

To get a nicer address, rename the project or add a custom domain in the Vercel dashboard. Redeploys keep updating the same project, because `--project` pins it.
