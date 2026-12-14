import { OFFICIAL_SOURCES, SUGGESTED_SOURCES } from "./suggested-sources";

/**
 * Pages one account can watch, paused ones included. Official sources are
 * shared (one scrape or API read for everyone), so an account can follow all
 * of them; a page of one's own is a new URL to scrape, so those stay few.
 */
export const MAX_WATCHES = SUGGESTED_SOURCES.length;
export const MAX_OWN_PAGES = 5;

export const WATCH_LIMIT_MESSAGE = `You already watch ${MAX_WATCHES} pages (paused ones count too). Remove one to add another.`;
export const OWN_PAGES_LIMIT_MESSAGE = `You already watch ${MAX_OWN_PAGES} pages of your own (paused ones count too). Remove one to add another, or add an official source below.`;

/** A page that is not one of SolWatch's official sources. */
export const isOwnPage = (url: string) => !OFFICIAL_SOURCES.some((s) => s.url === url);

/** Pure: how full an account is, from the URLs it watches. */
export function watchRoom(watchedUrls: string[]) {
  return {
    full: watchedUrls.length >= MAX_WATCHES,
    ownFull: watchedUrls.filter(isOwnPage).length >= MAX_OWN_PAGES,
  };
}

/** Pure: whether `url` can be added to an account watching `watchedUrls`. */
export function canAddWatch(watchedUrls: string[], url: string) {
  const { full, ownFull } = watchRoom(watchedUrls);
  return !full && !(ownFull && isOwnPage(url));
}
