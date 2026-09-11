# Hosted mode

Debrief works with the user's own Anthropic key out of the box. Hosted mode
lets people use the app without one: the key stays on a server, users sign in
with an email link, and every account has a daily budget.

It runs on Supabase — Auth for sign-in, two Edge Functions as the proxy, and
one table for budgets. No conversation content is stored.

## Set up

1. Create a Supabase project and install the CLI (`npm i -g supabase`).
2. `supabase link --project-ref <ref>` from the repository root.
3. Apply the migration: `supabase db push`.
4. Set the secrets the functions read:

       supabase secrets set ANTHROPIC_API_KEY=sk-ant-...
       supabase secrets set FISH_API_KEY=...            # fish.audio → API keys
       supabase secrets set FISH_VOICE_ID=...           # optional default library voice
       supabase secrets set FISH_MODEL=s2.1-pro-free    # or s2.1-pro once the free tier closes

5. Deploy: `supabase functions deploy ai` and `supabase functions deploy tts`.
6. In **Authentication → URL configuration**, set the Site URL to where the
   app is served and add it to the redirect allow-list (plus
   `http://localhost:5173` for development). Sign-in emails link back there.
7. Build the app with the project's URL and publishable key:

       VITE_SUPABASE_URL=https://<ref>.supabase.co
       VITE_SUPABASE_ANON_KEY=sb_publishable_...

   Without these two variables the app hides hosted mode entirely and behaves
   as before.

## Budgets

`public.usage_limits` holds one row of limits — per-user AI requests and
output tokens per day, per-user speech bytes per day, and global daily caps
that bound the bill however many accounts exist. Edit the row to change them.
`public.usage_daily` records what each account used; users can read their own
row, nothing else.

## Restricting who can sign in

Supabase Auth accepts any email by default. To keep the deployment personal,
disable sign-ups under **Authentication → Providers → Email** after creating
the accounts you want, or add a `before user created` auth hook that checks
an allow-list.
