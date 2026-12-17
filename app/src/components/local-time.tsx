"use client";

import { useSyncExternalStore } from "react";

const noSubscription = () => () => {};

/** "Dec 16, 2026, 18:40 UTC": the same text on the server and during hydration. */
export const formatUtc = (iso: string) =>
  `${new Date(iso).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: "UTC",
  })} UTC`;

/**
 * A date in the viewer's own time zone and locale. The server cannot know
 * them, so it renders UTC and the browser switches to local time right after
 * hydration: rendering local time on both sides made React throw error #418.
 */
export function LocalTime({ iso }: { iso: string }) {
  const text = useSyncExternalStore(
    noSubscription,
    () => new Date(iso).toLocaleString(),
    () => formatUtc(iso),
  );
  return <time dateTime={iso}>{text}</time>;
}
