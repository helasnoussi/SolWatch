/** Public address of the app: links in posts, sitemap, canonical URLs. */
export function siteUrl(): string {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/+$/, "");
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  return host ? `https://${host}` : "https://www.solwatchapp.com";
}

/**
 * True for a deployment URL of this Vercel project other than production:
 * Vercel names them sol-watch-<hash>-sol-watch.vercel.app and
 * sol-watch-git-<branch>-sol-watch.vercel.app (production is
 * www.solwatchapp.com, still also served at sol-watch-phi.vercel.app).
 */
export function isPreviewDeployment(url: string): boolean {
  try {
    return /^sol-watch-.+-sol-watch\.vercel\.app$/i.test(new URL(url).hostname);
  } catch {
    return false;
  }
}

export const SITE_TITLE = "SolWatch · AI alerts for Solana protocol announcements, proven on-chain";
export const SITE_DESCRIPTION =
  "SolWatch is an AI agent that watches official Solana pages (governance forums, validator client releases, network status, protocol blogs), tells you what changed in plain words, reads it aloud in 12 languages and proves every alert on Solana.";

/** Public Telegram channel with the alerts about official sources. */
export const TELEGRAM_CHANNEL_URL = "https://t.me/SolWatchAlerts";
