import { OFFICIAL_SOURCES, SUGGESTED_SOURCES } from "./suggested-sources";

/**
 * Pages one account can watch, paused ones included. Official sources are
 * shared (one scrape or API read for everyone), so an account can follow all
 * of them; a page of one's own is a new URL to scrape, so those stay few.
 */
export const MAX_WATCHES = SUGGESTED_SOURCES.length;
export const MAX_OWN_PAGES = 5;

export const WATCH_LIMIT_MESSAGE = `You already watch ${MAX_WATCHES} pages (paused ones count too). Remove one to add another.`;
export const GUEST_OWN_PAGES_MESSAGE =
  "Guest accounts follow the official sources below and the demo blog. Sign in with your email to watch pages of your own.";
export const OWN_PAGES_LIMIT_MESSAGE = `You already watch ${MAX_OWN_PAGES} pages of your own (paused ones count too). Remove one to add another, or add an official source below.`;

/** A page that is not one of SolWatch's official sources. */
export const isOwnPage = (url: string) => !OFFICIAL_SOURCES.some((s) => s.url === url);

/**
 * Pages of one's own an account can add. Guest accounts cost nothing to
 * create, so they get none: each own page is scraped and analysed at
 * SolWatch's expense. (The demo blog is added through its own button.)
 */
export const ownPagesAllowed = (guest: boolean) => (guest ? 0 : MAX_OWN_PAGES);

/** Pure: how full an account is, from the URLs it watches. */
export function watchRoom(watchedUrls: string[], guest = false) {
  return {
    full: watchedUrls.length >= MAX_WATCHES,
    ownFull: watchedUrls.filter(isOwnPage).length >= ownPagesAllowed(guest),
  };
}

/** Pure: whether `url` can be added to an account watching `watchedUrls`. */
export function canAddWatch(watchedUrls: string[], url: string, guest = false) {
  const { full, ownFull } = watchRoom(watchedUrls, guest);
  return !full && !(ownFull && isOwnPage(url));
}
