// Dashboard interface text, in every alert language. English is the source:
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
