// Interface text (home, /alerts, dashboard, Telegram bot, sign-in, privacy), in every alert language. English is the source:
// the other languages live in dashboard-text.json, written by
// scripts/translate-dashboard-text.mts (a missing key falls back to English).
// Placeholders such as {n} are filled with `fill`.
// Server only: pages pass the one language they need to client components.
import "server-only";
import { MAX_OWN_PAGES, MAX_WATCHES } from "../limits";
import { MAX_MANUAL_ACTIONS } from "../quota";
import translations from "./dashboard-text.json";
import { fill } from "./fill";

export const DASHBOARD_TEXT = {
  // Header and counters
  guest: "Guest",
  signOut: "Sign out",
  statPages: "Pages watched",
  statAlerts: "Alerts proven on-chain (all users)",
  statCritical: "Critical alerts on-chain",
  registryLive: "Live from the SolWatch registry {registry} on Solana devnet.",

  // Watched pages
  watchedPages: "Watched pages",
  labelPlaceholder: "Label (optional)",
  watch: "Watch",
  tryDemo: "+ Try it with our demo protocol blog",
  suggestedSources: "Suggested official Solana sources",
  watchSuggested: "+ Watch",
  limitAll: "You already watch {n} pages (paused ones count too). Remove one to add another.",
  limitGuest:
    "Guest accounts follow the official sources below and the demo blog. Sign in with your email to watch pages of your own.",
  limitOwn:
    "You already watch {n} pages of your own (paused ones count too). Remove one to add another, or add an official source below.",
  noPagesGuest: "No pages yet. Follow an official source above, or try the demo blog.",
  noPages: "No pages yet. Add a protocol blog or announcements page (up to 5), or an official source above.",
  active: "active",
  checkNow: "Check now",
  agentWorking: "Agent working…",
  publishDemo: "Publish a demo announcement",
  remove: "Remove",
  confirmRemove: "Stop watching this page?",
  monitorLive: "Firecrawl Monitor live · changes arrive by webhook",
  runMonitor: "Run monitor now",
  lastCheck: "Last check",
  neverChecked: "Never checked",
  resultAlert: "New alert!",
  resultBaseline: "Snapshot saved. Future changes will be detected.",
  resultUnchanged: "No change since last check.",
  resultInsignificant: "Changed, but nothing worth an alert.",
  paused: "Live analysis is paused for now. Existing alerts stay verifiable on-chain.",
  errorPrefix: "Error: {error}",
  checkCooldown: "Please wait a few seconds between two checks of the same page.",
  dailyLimit: `Daily limit reached: {n} manual actions per day (checks, voice sessions). Scheduled checks keep running; try again tomorrow.`,
  signInAgain: "Please sign in again.",
  demoPublished: "Announcement published on the demo blog. Press Check now to let the agent read it.",
  monitorUnavailable: "Monitor unavailable.",
  monitorRunning: "Monitor running on Firecrawl… an alert will appear here if the page changed.",
  monitorBusy: "A Firecrawl check is already running for this page… the alert will appear here.",
  monitorRateLimit: "Firecrawl rate limit: wait a minute, or use Check now.",
  // Last status of a page, as saved by the agent
  statusAlert: "alert",
  statusBaseline: "first snapshot",
  statusUnchanged: "unchanged",
  statusInsignificant: "minor change",
  statusOlderPost: "older post",
  statusAlreadyReported: "already reported",
  statusError: "error",

  // Kinds of official sources
  kindAnnouncements: "Announcements",
  kindGovernance: "Governance",
  kindInfrastructure: "Infrastructure",
  kindOracleGovernance: "Oracle governance",
  kindOutages: "Outages & incidents",
  kindProtocolChanges: "Protocol changes",
  kindValidatorClient: "Validator client",

  // Alerts column
  alerts: "Alerts",
  alertLanguage: "Alert language",
  voiceTitle: "Ask SolWatch out loud",
  voiceIdle: "Voice analyst powered by ElevenAgents. It reads only your alerts. Headphones recommended.",
  voiceConnecting: "Connecting…",
  voiceListening: "Listening… try “Any critical alerts this week?”",
  voiceSpeaking: "Speaking…",
  voiceThinking: "Thinking…",
  voiceDoneTalking: "✓ Done talking",
  voiceTypePlaceholder: "Noisy room? Type your question",
  voiceAsk: "Ask",
  voiceYou: "You",
  voiceStart: "Talk to SolWatch",
  voiceEnd: "End conversation",
  voiceMicBlocked:
    "Microphone blocked. Allow it for this site in your browser settings (lock icon next to the address), then try again.",
  voiceNoMic: "No microphone found on this device.",
  voiceGreeting: "Hi, I'm SolWatch. Want a quick briefing on your latest protocol alerts?",
  telegramConnect: "Get alerts on Telegram",
  telegramHint: "Private messages, in your alert language.",
  telegramFailed: "Could not create the link, please try again.",
  telegramConnected: "✓ Alerts also arrive on Telegram",
  telegramDisconnect: "Disconnect",
  telegramOpen: "Open Telegram and press Start",
  telegramWaiting: "Waiting for Telegram… this link works for 15 minutes.",
  telegramNoApp: "No Telegram app here? Open {link} (or on your phone) and send:",
  telegramWeb: "@{bot} in Telegram Web",
  copy: "Copy",
  copied: "Copied",
  officialTitle: "Latest from official Solana sources",
  officialAll: "All alerts →",
  officialIntro:
    "What SolWatch caught lately on the pages it watches for everyone, each alert proven on-chain. Follow a source above to get its next alerts live, in your language.",
  yourAlerts: "Your alerts",
  readAloud: "Read new alerts aloud",
  live: "live",
  noAlerts: "No alerts yet. The agent checks your pages every day, or press “Check now”.",
  olderPost: "Older post · {date}",
  playVoice: "▶ Play voice",
  voiceGenerating: "Generating voice…",
  voiceUnavailable: "Voice unavailable, try again",
  verifyProof: "✓ Verify on-chain proof",
  transaction: "Transaction ↗",
  proofFailed: "On-chain proof could not be written for this alert.",
  source: "Source: {source} ↗",
  translatedFromEnglish: "Translated from English: the proof covers the original",

  // Telegram bot (private chat)
  tgDashboard: "Dashboard",
  tgDashboardHint: "Open your SolWatch dashboard ({url}) and press “{button}” to connect your account.",
  tgDisconnected: "Disconnected: you will no longer get SolWatch alerts here. Connect again from your dashboard anytime.",
  tgLinkExpired: "This link has expired or was already used. {hint}",
  tgLinkFailed: "Something went wrong while connecting. Please try again from your dashboard.",
  tgConnected:
    "✅ Connected. New alerts about the pages you watch on SolWatch will arrive here, in your alert language.\n\nSend /stop to disconnect.",
  tgAlreadyConnected: "You are connected: new alerts about the pages you watch arrive here. Send /stop to disconnect.",
  tgHello: "Hi! I send SolWatch alerts about the pages you watch. {hint}",

  // Home page
  homeLatestAlerts: "Latest alerts",
  homeTitle: "Never miss what {protocols} announce.",
  homeTitleProtocols: "Solana protocols",
  homeIntro:
    "SolWatch is an AI agent that watches protocol announcements for you, tells you out loud what changed, and proves every alert on-chain.",
  homeStart: "Start watching",
  homeProgram: "View the program on devnet",
  homeStepWatch: "Watch",
  homeStepWatchText: "Add the official pages of the protocols you follow: blogs, announcements, governance forums.",
  homeStepJudge: "Judge",
  homeStepJudgeText: "An AI analyst reads every change, drops the noise and writes a short alert with a severity.",
  homeStepHear: "Hear",
  homeStepHearText: "Each alert is spoken aloud and lands in your live dashboard the moment it is detected.",
  homeStepVerify: "Verify",
  homeStepVerifyText:
    "Hashes of the page, the summary and a timestamp are written to a Solana program. Anyone can check them.",
  homeLanguageTag: "In your language",
  homeLanguageTitle: "Alerts written and spoken in 12 languages",
  homeLanguageText:
    "Protocols announce in technical English. SolWatch summarises every change and reads it aloud in the language you pick, on your dashboard and in your private Telegram messages.",
  homePickHint: "Pick yours, then start watching. You can change it any time from your dashboard.",
  homeStartIn: "Start watching, alerts in {language} →",
  homeTelegramTag: "On Telegram",
  homeTelegramTitle: "Get the alerts where you already read",
  homeTelegramText:
    "Follow the public channel for alerts about official Solana sources: validator releases, network status, governance forums and news. Or connect the bot from your dashboard to get the alerts of your own pages, in your language, as private messages.",
  homeJoinChannel: "Join @SolWatchAlerts",
  homePersonalAlerts: "Personal alerts",
  homeAgentsTag: "For AI agents · x402",
  homeAgentsTitle: "Pay per call, in USDC on Solana",
  homeAgentsText:
    "Other agents can buy the verified alert feed with no account and no API key: 0.001 USDC per request, paid on Solana with the x402 protocol. Every alert comes with its on-chain proof.",
  homeFooterProgram: "Program {address} · Solana devnet",

  // Public alerts page (/alerts)
  alertsTitle: "Latest Solana protocol alerts",
  alertsIntro:
    "What official Solana protocol pages announced lately, summarised by SolWatch's AI agent. Each alert is anchored on Solana devnet: open its proof to check it was not edited after the fact.",
  alertsCta: "Get these alerts spoken aloud, in your language, the moment a page changes. Or follow them on {telegram}.",
  alertsUnavailable: "Alerts are unavailable right now. Try again in a few minutes.",
  alertsNone: "No alerts yet.",

  // Sign-in page
  loginTitle: "Sign in",
  loginIntro: "Jump in as a guest, or get a magic link by email.",
  loginLinkError: "That link expired or was already used. Ask for a new one, or try as a guest.",
  loginGuest: "Try it instantly, no email",
  loginOpening: "Opening…",
  loginOr: "or keep your watches with an account",
  loginEmailPlaceholder: "you@example.com",
  loginSend: "Email me a link",
  loginSending: "Sending…",
  loginSent: "Check your inbox (and your spam folder), then open the link.",
  loginEmailOnly: "We only use your email to sign you in.",

  // Privacy page (legal text: the English version applies)
  privacyTitle: "Privacy",
  privacyDescription: "What SolWatch stores, which services see it, what goes on-chain and how to get your data deleted.",
  privacyUpdated: "Last updated {date}",
  privacyTranslation: "This page is a translation. If it differs from the {link}, the English version applies.",
  privacyEnglishLink: "English version",
  privacyIntro:
    "SolWatch is responsible for the data described here. It keeps only what it needs to watch pages for you and send you alerts. No ads, no ad trackers, and your data is never sold.",
  privacyStoreTitle: "What we store",
  privacyStoreAccount: "Your account",
  privacyStoreAccountText: "your email address if you sign in by email. Guest accounts are anonymous and have no email.",
  privacyStorePages: "Your pages and alerts",
  privacyStorePagesText: "the pages you watch, the alerts written about them, their audio files and your alert language.",
  privacyStoreTelegram: "Telegram",
  privacyStoreTelegramText: "your Telegram chat number, only if you connect it.",
  privacyStoreCounters: "Daily counters",
  privacyStoreCountersText: "how many manual checks and voice sessions you used today, to keep costs under control.",
  privacyStoreNoPasswords: "We do not store passwords (sign-in is by email link) and we never ask for a wallet.",
  privacyPublicTitle: "What is public",
  privacyPublicText:
    "Alerts about the official sources SolWatch suggests are public: on the {link} page, on the @SolWatchAlerts Telegram channel and in the paid feed for other agents. Alerts about pages you added yourself are never published.",
  privacyPublicLink: "latest alerts",
  privacyChainTitle: "What goes on-chain",
  privacyChainText:
    "Every alert is proven on Solana with SHA-256 fingerprints of the page address, the page content and the alert text, plus its severity, category and time. No name, email or account identifier is ever written on-chain.",
  privacyChainLimits:
    "A fingerprint cannot be turned back into the text, but anyone who already knows a page address can check whether SolWatch recorded an alert about it. Records on a blockchain cannot be deleted.",
  privacyServicesTitle: "Services that receive data",
  privacyServiceSupabase: "Database, sign-in and audio files. Hosted in the EU (Ireland).",
  privacyServiceVercel:
    "Hosts the app (servers in Dublin) and counts page views without cookies. Links are counted without their query string, so sign-in tokens are never sent.",
  privacyServiceBrevo:
    "Sends the sign-in emails and the replies from contact@solwatchapp.com. Clicks on the sign-in link are counted anonymously.",
  privacyServiceEmail:
    "Receive the emails you send to contact@solwatchapp.com: Porkbun forwards them to a Gmail inbox, where they are stored.",
  privacyServiceFirecrawl: "Fetches the pages you watch. It receives their URLs, never your email.",
  privacyServiceAnthropic: "Reads what changed on a watched page and writes the alert summary.",
  privacyServiceElevenLabs:
    "Reads alerts aloud. When you talk to the voice analyst, it also receives your voice and the list of your recent alerts and pages for that conversation.",
  privacyServiceTelegram: "Only if you connect it: delivers your alerts to your Telegram chat.",
  privacyServiceSolana: "Public blockchain where the proof of each alert is recorded (see below).",
  privacyCookiesTitle: "Cookies",
  privacyCookiesText:
    "One cookie keeps you signed in. If you pick an alert language on the home page or in your dashboard, a second one remembers it for a year, so SolWatch shows its pages in that language. There are no advertising or analytics cookies, so there is nothing to accept.",
  privacyRetentionTitle: "How long we keep it, and deletion",
  privacyRetentionText:
    "Your data stays as long as your account exists. Removing a page from your dashboard also deletes its alerts. To delete your whole account, write to {email} from the address you sign in with: it is done within 30 days. On-chain fingerprints stay, as explained above.",
  privacyRightsTitle: "Your rights",
  privacyRightsText:
    "You can ask to see, correct, export or delete your data, or object to how it is used, by writing to {email}. If you are not satisfied with the answer, you can complain to your data protection authority (in France, the CNIL).",

  // Severity and category labels
  severity1: "Info",
  severity2: "Notable",
  severity3: "Critical",
  categoryPoolLaunch: "Pool launch",
  categoryTokenLaunch: "Token launch",
  categoryProtocolUpdate: "Protocol update",
  categoryGovernance: "Governance",
  categorySecurity: "Security",
  categoryPartnership: "Partnership",
  categoryOther: "Other",
} as const;

export type DashboardTextKey = keyof typeof DASHBOARD_TEXT;
export type DashboardText = Record<DashboardTextKey, string>;

/** The dashboard text in `language`, English where a translation is missing. Limits are filled in. */
export function dashboardText(language: string): DashboardText {
  const own = (translations as Record<string, Partial<DashboardText>>)[language] ?? {};
  const t = { ...DASHBOARD_TEXT, ...own } as DashboardText;
  return {
    ...t,
    limitAll: fill(t.limitAll, { n: MAX_WATCHES }),
    limitOwn: fill(t.limitOwn, { n: MAX_OWN_PAGES }),
    dailyLimit: fill(t.dailyLimit, { n: MAX_MANUAL_ACTIONS }),
  };
}
