export function thumbnailKey(storageKey: string) {
  return `${storageKey}.thumb.webp`;
}

export function displayKey(storageKey: string) {
  return `${storageKey}.display.webp`;
}
