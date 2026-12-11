"use client";

import { Analytics } from "@vercel/analytics/next";

/**
 * Vercel Web Analytics (cookieless page views). Query strings are dropped
 * before sending so sign-in tokens or other parameters never leave the app.
 */
export function PageAnalytics() {
  return <Analytics beforeSend={(event) => ({ ...event, url: event.url.split("?")[0] })} />;
}
