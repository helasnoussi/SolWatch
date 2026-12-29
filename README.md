# SolWatch

[![CI](https://github.com/helasnoussi/SolWatch/actions/workflows/ci.yml/badge.svg)](https://github.com/helasnoussi/SolWatch/actions/workflows/ci.yml)

**AI agent tracking Solana protocol announcements, delivering curated voice alerts with verifiable on-chain proof.**

Protocols announce exploits, parameter changes and governance votes on their own blogs and forums, and users who miss them can lose funds. SolWatch watches those official pages for you. When one changes, it tells you in a few spoken sentences what changed, how urgent it is, and whether you need to act, and it anchors the alert on Solana so anyone can check that the alert was not edited after the fact.

Solana protocols publish their security notices and governance changes in English, on their own blogs and forums. SolWatch is built for the many Solana users who don't read technical English fast enough to act on them: each alert is spoken in their own language (12 supported).

## Traction

As of December 29, 2026, the agent has anchored **249 alerts from real sources** on Solana devnet since November 29. They cover **159 changes** it detected on 12 official ecosystem sources: Solana news, the Solana, Jito, Marinade and Pyth forums, Jupiter research (since retired), Drift updates, the Anza and Helius blogs, and the Agave, Jito-Solana and Firedancer validator releases. It has kept running on its own since the hackathon ended: forums, validator releases, network status and feature activations are read through their APIs every 10 minutes, the other pages every 12 hours. The latest alerts are public at [/alerts](https://sol-watch-phi.vercel.app/alerts).

The [registry counter `8os4rWy1…`](https://explorer.solana.com/address/8os4rWy1D8dsNU8Jvj3kvGGUHd8JVutPayjFP6EHLaU7?cluster=devnet) reads 349: the 100 other alerts come from the fictional demo blog used in the walkthrough below (including its three sample alerts translated into the 11 other alert languages, each with its own proof) and from test pages. That is also where all 35 *critical* alerts so far come from: no real source has announced anything the agent rated critical yet.

Built for the Dev3pack Global Hackathon (co-hosted by Solana).

## Deployments (Solana devnet)

| What | Address |
|---|---|
| SolWatch program | [`2C4pPTDk8JEYxEJbvFQwsZ3SwAyhxkHRyNEZW5wYKTKA`](https://explorer.solana.com/address/2C4pPTDk8JEYxEJbvFQwsZ3SwAyhxkHRyNEZW5wYKTKA?cluster=devnet) |
| Program upgrade authority (Ledger), receives x402 payments | [`411AgiS53yvfdDRQSRLuu84N76nbftm44KmXkmiRmjvF`](https://explorer.solana.com/address/411AgiS53yvfdDRQSRLuu84N76nbftm44KmXkmiRmjvF?cluster=devnet) |
| Agent wallet (signs every proof since December 29, 2026) | [`3X6wY2noXqboPazMerGwKiKRYWdMhsNtqMXK5DxCMTjh`](https://explorer.solana.com/address/3X6wY2noXqboPazMerGwKiKRYWdMhsNtqMXK5DxCMTjh?cluster=devnet) |
| Previous agent wallet (signed the proofs before) | [`B7ZDvZfrBsX4iMt7fzVYjESie2zd6VB21iG8ohTAwo8K`](https://explorer.solana.com/address/B7ZDvZfrBsX4iMt7fzVYjESie2zd6VB21iG8ohTAwo8K?cluster=devnet) |
| Agent registry PDA | [`8os4rWy1D8dsNU8Jvj3kvGGUHd8JVutPayjFP6EHLaU7`](https://explorer.solana.com/address/8os4rWy1D8dsNU8Jvj3kvGGUHd8JVutPayjFP6EHLaU7?cluster=devnet) |

Demo video (3 min): **https://youtu.be/41CU_LndGtM**

Follow the build: **[@SolWatchApp on X](https://x.com/SolWatchApp)** · Alerts on Telegram: **[t.me/SolWatchAlerts](https://t.me/SolWatchAlerts)**

Live demo: **https://sol-watch-phi.vercel.app** · Latest alerts, no sign-in: [/alerts](https://sol-watch-phi.vercel.app/alerts) · On-chain proof example: [/proof/DGH4NSii…](https://sol-watch-phi.vercel.app/proof/DGH4NSiiXdZba8KyheXNThzZWu7VzUqjiBtBxaV4TG8s) · x402 payment example: [tx 4fzVKm…](https://explorer.solana.com/tx/4fzVKm4coPa8AwTMhB4jQ6ixirg18uFY85VRcai31QBT8U2aQXWtkEcsktAgDeo5DkSzAKGCbkAPbFADM4Xe38q5?cluster=devnet)

## Try it in two minutes

1. Open **https://sol-watch-phi.vercel.app/login** and click **Try it instantly, no email** (guest account).
2. Click **+ Try it with our demo protocol blog**. It watches [`/demo`](https://sol-watch-phi.vercel.app/demo), a fictional protocol blog ("Quillfern Finance", not a real project) and attaches a Firecrawl Monitor to it.
3. Press **Check now** once (first snapshot), then **Publish a demo announcement**.
4. Press **Run monitor now** (Firecrawl detects the change and calls our webhook) or **Check now** (direct scrape). About 30–60 seconds later the alert appears, its severity jingle plays and the voice reads it.
5. Open **✓ Verify on-chain proof** and press **Verify against Solana**.
6. Pick a language in **Alert language**, then press 🎙 **Ask SolWatch out loud** and ask "any critical alerts?". Headphones help. In a noisy room, press **✓ Done talking** after your question (or type it): voices around you can keep the agent waiting for the end of your sentence. Say "stop" or "bye" to end the call.
7. Run `curl -i https://sol-watch-phi.vercel.app/api/x402/alerts` to see the `402 Payment Required` terms other AI agents pay to read the verified feed (see [x402](#pay-per-call-feed-for-ai-agents-x402)).

To follow real protocols, open **Suggested official Solana sources** and add Solana news, Solana network status, Solana feature activations, the Agave, Firedancer or Jito-Solana validator client releases, the Solana, Jito, Marinade or Pyth governance forums, Drift, Anza or Helius in one click (as many pages as there are suggested sources, 13 today, at most 5 of them pages of your own).

## How it works

![SolWatch workflow: watched pages → Firecrawl → Claude → Solana proof → Supabase Realtime dashboard, with the ElevenLabs voice generated on first listen, plus an x402 paid feed for other AI agents](docs/solwatch-workflow.png)

<sub>Editable source: [`docs/solwatch-workflow.excalidraw`](docs/solwatch-workflow.excalidraw) (open it on excalidraw.com).</sub>

1. **Watch.** A user adds official protocol pages (blog, announcements, governance forum), by URL or from a list of suggested official Solana sources.
2. **Detect.** Each watched URL gets one **Firecrawl Monitor** (a re-scrape every 12 hours by default, `FIRECRAWL_MONITOR_SCHEDULE`), shared by everyone watching it. When the page changes, Firecrawl calls `/api/webhooks/firecrawl` (HMAC-signed `monitor.page` event) and the agent runs right away. "Check now" and a daily cron use Firecrawl scrape with change tracking as a fallback. The same cron keeps the monitors in line with the watches: it deletes monitors nobody watches any more, pauses those whose watches are all off, creates the missing monitor of any actively watched page (added before monitors existed, or whose creation failed; never for a Vercel preview of the app, whose pages sit behind Vercel authentication), and moves every monitor to the configured schedule, one change every 30 seconds to stay under Firecrawl's limit of 3 monitor requests a minute; schedules are compared as cron expressions, the only form Firecrawl returns (what does not fit in the run waits for the next one). Some sources are read through a free public API instead of Firecrawl: Solana's status page (`status.solana.com`, outages and incidents), the Solana, Jito, Marinade and Pyth governance forums (Discourse's `latest.json`: only new topics count, with the start of their first post, so replies that bump an old topic are ignored), the GitHub releases of the three validator clients (Agave, Firedancer, Jito-Solana: a new release or a pre-release promoted to a release, with the first lines of its notes, which say whether it is recommended for mainnet; set an optional `GITHUB_TOKEN` to avoid GitHub's 60 requests an hour limit for anonymous calls) and Anza's [feature gate tracker](https://github.com/anza-xyz/agave/wiki/Feature-Gate-Tracker-Schedule) (which protocol changes, such as rent or inflation changes, are scheduled or activated on mainnet; it has no dates, so the last state read is kept in `source_snapshots` to tell what moved). They are checked every 10 minutes (`/api/status-check`, called by an external cron service such as cron-job.org; GitHub Actions schedules ran far less often than asked), so their alerts land within minutes at no scraping cost. Every path checks a URL once for all its watchers: one scrape, then one Claude verdict and one on-chain proof per language, and one alert per user.
3. **Judge.** Claude reads the diff (it sees the page's public name, never a user's own label), ignores cosmetic noise, and writes a short alert meant to be heard, with a conservative severity: *critical* only when funds or access are at risk or action is needed within about 24 hours, *notable* for governance votes, parameter changes and launches, *info* for the rest. Page content is treated as untrusted data: the prompt tells Claude to report instructions found in a page, never follow them.
4. **Speak.** ElevenLabs turns the alert into audio in the user's language (12 languages), stored privately in Supabase Storage. The voice is generated on first listen (play button, or right away when "Read new alerts aloud" is on), so only alerts someone hears cost ElevenLabs credits, and an exhausted quota never leaves an alert without a voice for good: pressing play again later generates it. Alerts with identical text share one generated file. In the dashboard each alert starts with a jingle that tells the severity by ear (three sounds generated with ElevenLabs Sound Effects, see `app/scripts/jingles.mts`).
5. **Prove.** The agent wallet calls the SolWatch Anchor program, which emits the hashes in an `AlertRecorded` event with the on-chain clock time. The transaction signature is the proof; it costs only the 5,000-lamport fee.
6. **Ask.** A voice analyst built on ElevenAgents (Claude Haiku + the same voice) answers questions such as "any critical alerts this week?". It receives only the signed-in user's alerts, read with their session under RLS, and speaks in their language. It hangs up by itself when the user says stop or goodbye, or after 20 seconds of silence. Config: `app/scripts/agent.mts`.
7. **Verify.** Anyone can open `/proof/<transaction signature>`: the page reads the transaction directly from Solana and re-hashes the alert text in the browser to show it was not altered. Alerts about the official sources are public: [`/alerts`](https://sol-watch-phi.vercel.app/alerts) lists the latest ones, and their proof pages show the alert text, so a shared proof link says what it proves. Alerts logged before 2026-12-10 have their own Alert account and keep working at `/proof/<alert PDA>`.
8. **Broadcast.** New English alerts about the official sources are also posted to the public Telegram channel [@SolWatchAlerts](https://t.me/SolWatchAlerts), with the source and the proof link. Alerts about an item published more than 7 days earlier are not posted, so a page that resurfaces old posts does not flood the channel. The channel is optional: without `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHANNEL`, nothing is sent, and a Telegram outage never blocks an alert (`app/src/lib/telegram-channel.ts`).
9. **Personal alerts on Telegram.** In the dashboard, **Get alerts on Telegram** opens [@SolWatchAppBot](https://t.me/SolWatchAppBot) with a one-time link (valid 15 minutes, only its SHA-256 is stored); pressing Start links the account. Every new alert about the user's own watches then also arrives as a private message, in their alert language, with the proof link. `/stop`, **Disconnect** or blocking the bot unlinks it (`app/src/lib/telegram-personal.ts`, webhook `app/src/app/api/telegram/webhook`).
9. **Sell to other agents.** Other AI agents can buy the verified alert feed per call with [x402](https://www.x402.org) payments in USDC on Solana (see below).

## Pay-per-call feed for AI agents (x402)

`GET /api/x402/alerts` serves the latest verified alerts as JSON: title, summary, severity, category, source, the three hashes and the on-chain proof (transaction, legacy Alert PDA when there is one, verify link). No account and no API key: each call costs **0.001 USDC on Solana devnet**, paid with the x402 protocol.

1. The agent calls the endpoint and gets `402 Payment Required`, with the price, the USDC mint and the address to pay in the `PAYMENT-REQUIRED` header.
2. It signs a USDC `TransferChecked` transaction and retries with it in the `PAYMENT-SIGNATURE` header.
3. SolWatch checks the payment through the public x402 facilitator (which also pays the network fee), serves the feed, and the payment is settled on-chain only if the response succeeded. The receipt, with the transaction signature, comes back in `PAYMENT-RESPONSE`.

```bash
curl -i https://sol-watch-phi.vercel.app/api/x402/alerts          # → 402 with the payment terms

# A paying agent (needs devnet USDC from https://faucet.circle.com, no SOL needed)
cd app
solana-keygen new -o payer.json
X402_PAYER_KEYPAIR=payer.json node scripts/paying-agent.mts
```

Only alerts about public sources are sold (the suggested official Solana pages and the demo blog), each change once. Pages a user added by hand never leave their dashboard. Built with `@x402/next`, `@x402/svm` and `@x402/fetch`; payments go to the program upgrade authority (the Ledger), which does not change when the agent key is rotated.

## Solana program

Anchor 1.2.2, in [`program/`](program/).

- `init_registry` creates one `Registry` PDA per agent wallet: `["registry", authority]`.
- `record_alert(url_hash, content_hash, summary_hash, severity, category)` increments the counters (`alert_count`, `critical_count`) and emits an `AlertRecorded` event with the hashes, the alert index and `Clock::unix_timestamp`. No account is created, so concurrent alerts cannot collide. Only the registry authority can record alerts; severity must be 1–3 and category 0–6.
- `rotate_authority(new_authority)` replaces the agent key stored in a registry. Only the program upgrade authority (a Ledger) can sign it, checked through the program's `ProgramData` account, so a leaked agent key can be replaced without using it. The registry keeps its address, so existing proofs stay valid; each rotation emits an `AuthorityRotated` event. The app always writes to the fixed registry `AGENT_REGISTRY` (`app/src/lib/solana/program.ts`), never to one derived from the current key. Step by step, with the Ledger script and a Surfpool rehearsal: [docs/agent-key-rotation.md](docs/agent-key-rotation.md). First rotation on December 29, 2026: `B7ZD…` → `3X6w…`, same registry, every earlier proof still verifies.
- `log_alert` (legacy, no longer called by the app) stored each alert in an `Alert` PDA at `["alert", registry, alert_count]`. It stays in the program so those accounts remain readable.
- Only hashes go on-chain: the text stays private, but its integrity can be proven.

The TypeScript client in `app/src/generated/solwatch` is generated from the IDL with [Codama](https://github.com/codama-idl/codama) and used with `@solana/kit` 8 plugin clients (transactions v1).

## Stack

Next.js 16 · Supabase (Auth incl. anonymous guests, Postgres + RLS, Realtime, Storage) · Firecrawl · Claude (Anthropic API) · ElevenLabs (TTS, Sound Effects, ElevenAgents) · Anchor / Rust · @solana/kit · Codama · x402 (USDC payments) · LiteSVM · Vercel (hosting, Cron, Web Analytics) · Telegram Bot API.

## Run it locally

Requirements: Node 20+, Rust, Solana CLI, Anchor 1.2.2.

### 1. Program

```bash
cd program
anchor build
cargo test            # LiteSVM tests
anchor deploy --provider.cluster devnet   # only if you deploy your own copy
```

If you deploy your own copy, update the program ID (`anchor keys sync`), copy the new IDL to `program/idl/solwatch.json` and run `npm run codama` in `app/`.

### 2. Supabase

1. Create a project, open **SQL Editor** and run [`supabase/schema.sql`](supabase/schema.sql), then [`supabase/002_profiles.sql`](supabase/002_profiles.sql), [`supabase/003_monitors.sql`](supabase/003_monitors.sql), [`supabase/004_published_on.sql`](supabase/004_published_on.sql), [`supabase/005_source_snapshots.sql`](supabase/005_source_snapshots.sql), [`supabase/006_telegram_links.sql`](supabase/006_telegram_links.sql), [`supabase/007_guest_limits.sql`](supabase/007_guest_limits.sql) and [`supabase/008_daily_budgets.sql`](supabase/008_daily_budgets.sql).
2. **Authentication → Sign In / Providers**: enable anonymous sign-ins (the "Try it instantly" button).
3. **Authentication → URL Configuration**: set the Site URL to your app URL and add `<app URL>/auth/callback` to the redirect URLs. For Vercel preview deployments, also add `https://*-<vercel team>.vercel.app/auth/callback`.
4. **Authentication → Emails → SMTP Settings**: enable custom SMTP. Supabase's built-in mailer sends only to members of your Supabase team, at most 2 emails per hour, so other people never receive their sign-in link. Any SMTP provider works; the live demo uses the free Brevo plan (`smtp-relay.brevo.com`, port 587, login and SMTP key from Brevo → SMTP & API, a verified sender address). Then raise the email limit in **Authentication → Rate Limits** if needed.
5. **Authentication → Emails → Templates**: in **Confirm signup** and **Magic Link**, replace `{{ .ConfirmationURL }}` with `{{ .RedirectTo }}?token_hash={{ .TokenHash }}&type=email`. The link is then verified by the server (`app/src/app/auth/callback/route.ts`), so it works in any browser or device, not only the one that asked for it.

### 3. App

```bash
cd app
cp .env.example .env.local   # fill in the values
npm install
npm run dev
```

Generate the severity jingles once with `node --env-file=.env.local scripts/jingles.mts` (already committed in `public/sounds`), and create the voice agent with `node --env-file=.env.local scripts/agent.mts`, then put the printed `ELEVENLABS_AGENT_ID` in `.env.local`. The ElevenLabs key needs Text to Speech, Sound Effects and ElevenAgents (write) permissions.

Create an agent wallet with `solana-keygen new -o agent.json`, fund it on devnet, and paste the file content (a JSON array) into `SOLANA_AGENT_SECRET_KEY`.

The x402 feed works without extra setup: payments go to SolWatch's Ledger by default (set `X402_PAY_TO` to your own wallet) through the public facilitator at x402.org (`X402_FACILITATOR_URL`). The receiving wallet needs a devnet USDC token account: `spl-token create-account 4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU --owner <wallet> -u devnet`.

Open http://localhost:3000 and follow "Try it in two minutes" above.

### 4. Tests

```bash
cd app && npm test        # Vitest: proof hashing and PDAs checked against real devnet accounts, x402 feed filtering, webhook signatures, Claude verdict schema
cd program && cargo build-sbf && cargo test   # LiteSVM tests of the Anchor program
```

GitHub Actions runs lint, typecheck and both test suites on every push (`.github/workflows/ci.yml`). Firecrawl Monitors need a public URL for their webhook, so locally use **Check now**; set `FIRECRAWL_WEBHOOK_SECRET` (Firecrawl → Settings → Advanced) on the deployed app.

### 5. Deploy on Vercel

Create a Vercel project with **Root Directory** set to `app`, then link and deploy from the repository root (from `app/`, the deploy fails with `The specified Root Directory "app" does not exist`):

```bash
npx vercel link
npx vercel deploy --prod
```

Add the variables of `app/.env.example` in **Settings → Environment Variables**. Set `CRON_SECRET` from the CLI so no trailing newline sneaks in (a secret with whitespace makes every build fail with `INVALID_CRON_SECRET`):

```bash
printf '%s' "$(openssl rand -hex 32)" | npx vercel env add CRON_SECRET production
```

`app/vercel.json` runs the functions in `dub1` (Dublin), next to the Supabase project (`eu-west-1`): each request makes several database calls, so a function on another continent adds seconds (a new alert voice took about 6 s from `iad1`). Pick the Vercel region closest to your own Supabase region. It also runs `/api/cron/check` every day at 08:00 UTC. For the 10-minute API sources check, create a job on an external cron service (for example [cron-job.org](https://cron-job.org), free) that sends `GET https://<your app>/api/status-check` every 10 minutes with the header `Authorization: Bearer <CRON_SECRET>`. The `API sources check` workflow runs the same call by hand from the Actions tab (it needs the secret in the repository: `gh secret set CRON_SECRET`; change the production URL in `.github/workflows/network-status.yml` for your own deployment). To run it by hand: `curl -H "Authorization: Bearer $CRON_SECRET" https://<your app>/api/cron/check`.

For personal Telegram alerts, set `TELEGRAM_WEBHOOK_SECRET` (`openssl rand -hex 32`) next to `TELEGRAM_BOT_TOKEN`, deploy, then register the bot's webhook and commands once: `curl -X POST -H "Authorization: Bearer $CRON_SECRET" https://<your app>/api/telegram/setup`.

## Security notes

- Row Level Security on every table: users only see their own watches, alerts and audio files (private bucket, signed URLs). Watches can be read and deleted by their owner but only added or changed by the server, which applies the page limits below.
- Firecrawl webhooks are verified with HMAC-SHA256 (`X-Firecrawl-Signature`) before anything runs.
- The voice agent is private (ElevenAgents auth enabled): the app hands out a short-lived signed URL to signed-in users only.
- Cost guards: one page per suggested source per user (13), at most 5 of them outside the official sources (official sources are shared: one scrape or API read for everyone) and none for guest accounts, which get the official sources and the demo blog, one check per page every 15 seconds, 20 manual actions per account per day (Check now, Run monitor now, demo announcements, voice analyst sessions; `take_manual_action` in `supabase/007_guest_limits.sql`), daily ElevenLabs budgets shared by all guest accounts (5 voice analyst sessions, 30 new alert voices; `take_daily_budget` in `supabase/008_daily_budgets.sql`), 25 monitors in total (one per distinct URL, `FIRECRAWL_MAX_MONITORS`), each re-scraped every 12 hours, and no monitor left running for a page nobody actively watches. Sources read through an API never get a monitor.
- Only hashes are written on-chain; the agent wallet holds devnet SOL and devnet USDC only.
- The paid feed exposes only alerts about public sources, never a user's own watch list. The public `/alerts` page and proof pages show only alerts about the official sources SolWatch suggests (not the demo blog), with no information about who watches them.
- The Telegram channel follows the same rule as `/alerts`: only alerts about current official sources, never a user's own pages or the demo blog. In private chats the bot only reads `/start <token>` and `/stop`; its webhook checks Telegram's secret header (`TELEGRAM_WEBHOOK_SECRET`), and a chat gets only the alerts of the account it is linked to.
- Content Security Policy on every response, with a fresh nonce per request (`app/src/proxy.ts`, `app/src/lib/csp.ts`): inline scripts run only with that nonce, and the browser may connect only to the app, Supabase and ElevenLabs. No page can be framed (`frame-ancestors 'none'`, `X-Frame-Options: DENY`), and the other security headers are in `app/next.config.ts`. A new browser-side service needs its domain added in `csp.ts`.
- Vercel Web Analytics counts page views without cookies, and query strings are stripped before sending (`app/src/app/analytics.tsx`).

## License

MIT
