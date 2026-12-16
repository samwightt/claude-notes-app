export function thumbnailKey(storageKey: string) {
  return `${storageKey}.thumb.webp`;
}

export function displayKey(storageKey: string) {
  return `${storageKey}.display.webp`;
}

export function linkImageKey(itemId: string) {
  return `links/${itemId}/image.webp`;
}

export function linkFaviconKey(itemId: string) {
  return `links/${itemId}/favicon.webp`;
}

export function storageKeysOf(item: {
  storageKey: string | null;
  imageKey: string | null;
  faviconKey: string | null;
}) {
  const files = item.storageKey
    ? [item.storageKey, thumbnailKey(item.storageKey), displayKey(item.storageKey)]
    : [];
  return [...files, item.imageKey, item.faviconKey].filter((key): key is string => Boolean(key));
}
