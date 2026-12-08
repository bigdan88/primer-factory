---
name: deploy-primer
description: Build a primer from apps/<slug> and publish it to Vercel, then check the live site. Use when the user asks to deploy, publish, ship, upload or put a primer online, or to update a deployed one (e.g. "deploy learn-git", "put the Arduino primer on Vercel", "/deploy-primer learn-git").
---

# Deploy a primer to Vercel

Each primer is a static Vite build. `scripts/deploy.mjs` builds `apps/<slug>`, uploads its `dist/` folder to a Vercel project named after the app (creating it the first time), and prints the URL. Uploading the built folder means Vercel never has to resolve the `@primer/kit` workspace.

## 1. Work out what to deploy

- Which app(s): a slug from `apps/`, or `--all`. If the user didn't say and there is more than one app, ask.
- Which kind:
  - **production** (default): updates the public site.
  - **preview** (`--preview`): a separate URL; production stays as it is. Use it when the user wants to check before going live.
  - **temporary** (`--temporary`): no Vercel account needed. The deployment can be claimed into an account later.

## 2. Check before publishing

1. `git status --short`. If there are uncommitted changes, tell the user that the deploy will include them, and ask whether to commit first.
2. `npm run typecheck`. Fix errors before going on; don't publish a broken build.
3. **Confirm with the user** before every deploy, because it publishes to a public URL. Name the app(s), the kind (production / preview / temporary), and the Vercel project name. One confirmation covers one deploy. A yes from earlier in the conversation does not carry over to a later deploy.

## 3. Deploy

```sh
npm run deploy -- <slug>                # production
npm run deploy -- <slug> --preview      # preview URL
npm run deploy -- <slug> --temporary    # no account needed
npm run deploy -- --all                 # every app
# extra options: --project <name>, --scope <team>, --skip-build
```

Run it in the background if several apps are being deployed, since each build and upload takes a while.

**If the script says the user isn't signed in:** stop. Signing in is the user's job; never handle their Vercel credentials or tokens. Ask them to run this in a terminal and finish the login in their browser:

```sh
npx vercel login
```

Then run the deploy again. Alternatively, offer `--temporary`.

**If the project name is taken** (`learn-git` already exists under someone else's account), Vercel gives the site a different `*.vercel.app` domain. Report the URL the script prints, not the one you expected. Offer `--project <other-name>` if the user wants a specific name.

## 4. Verify the live site

Open the printed URL in the browser pane and check that:

- the loader finishes and the first lesson's scene appears, with no console errors;
- switching to another lesson works (the hash route changes and the scene rebuilds);
- Run works on one lesson.

Then report each app's URL to the user, and say whether it is production, preview or temporary.

## Notes

- The Vercel CLI is a dev dependency of the repo (`npx vercel …` uses it).
- `.vercel/` link folders are gitignored. The `--project` flag picks the project every time, so nothing needs to be linked by hand.
- To connect a GitHub repo for automatic deploys instead, each app needs its own Vercel project with Root Directory `apps/<slug>`, created in the Vercel dashboard. That is the user's call; this skill only does CLI deploys.
