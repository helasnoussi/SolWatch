/** Groups items by URL, keeping the order of first appearance. */
export function groupByUrl<W extends { url: string }>(items: W[]): W[][] {
  const groups = new Map<string, W[]>();
  for (const item of items) groups.set(item.url, [...(groups.get(item.url) ?? []), item]);
  return [...groups.values()];
}
