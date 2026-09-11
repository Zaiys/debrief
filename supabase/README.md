# Hosted mode

Debrief works with a free provider or the user's own key out of the box.
Hosted mode lets you use it on any device without typing a key anywhere: the
keys stay on a server, you sign in once per device with an email link, and
the session persists from then on. It is also the only route to the Fish
Audio voice, which cannot be called from a browser.

It runs on Supabase — Auth for sign-in, two Edge Functions as the proxy, and
one table for budgets. No conversation content is stored, only token counts.

## What is deployed

Project `debrief` (`fhopcfgxdbwcqlpgscgk`, London). The migration and both
functions are deployed. The project's public identifiers are committed in
`.env.production` and `.env.development` — they are designed to be shipped in
the app; every request still carries the signed-in user's token and is
checked server-side.

## Secrets the functions read

Set these in the dashboard under **Edge Functions → Secrets** (or with
`supabase secrets set NAME=value` after `supabase link`). Never commit them.

| Secret | Purpose |
| --- | --- |
| `ANTHROPIC_API_KEY` | Pays for the officer and assistant. |
| `FISH_API_KEY` | Pays for the voice. |
| `ALLOWED_EMAILS` | Comma-separated list of accounts that are served. Anyone else gets 403 even if they manage to sign up. Set it to your own address for a personal deployment. |
| `FISH_MODEL` | Optional. `s2.1-pro-free` while Fish keeps the free tier open (the default); `s2.1-pro` otherwise. |
| `FISH_VOICE_ID` | Optional default library voice; the app's voice setting overrides it. |

## Sign-in addresses

Under **Authentication → URL configuration** set the Site URL to where the
app is served and add every address you open it from to the redirect list,
for example:

    https://<you>.github.io/debrief/**
    http://localhost:5173/**

The sign-in email links back to the page you signed in from; an address not
on the list is refused.

## Hosting the app

`.github/workflows/deploy.yml` publishes the production build to GitHub Pages
on every push to `main`. Enable it once under **Settings → Pages → Source:
GitHub Actions**. (GitHub's free plan serves Pages for public repositories;
a private repository needs a paid plan, or use Netlify / Vercel / Cloudflare
Pages, which import private repositories for free — build command
`npm run build`, output `dist`.)

## Budgets

`public.usage_limits` holds one row of limits — per-user AI requests and
output tokens per day, per-user speech bytes per day, and global daily caps
that bound the bill however many accounts exist. Edit the row to change
them. `public.usage_daily` records what each account used; users can read
their own row, nothing else.

## Redeploying a function

The functions import `../_shared/http.ts`. `supabase functions deploy ai`
(and `tts`) from the repository root handles that path. When deploying by
other means, upload `http.ts` next to `index.ts` and import it as `./http.ts`.
