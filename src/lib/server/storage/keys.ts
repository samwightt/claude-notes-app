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
