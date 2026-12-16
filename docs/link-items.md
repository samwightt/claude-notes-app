# Link items

A link is an `items` row with `kind = 'link'`. Notes, images and sets keep every link column null (enforced by `items_link_columns_only_on_links`).

| Column                    | Meaning                                                                                                                                                                                                                 |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `url`                     | The URL as the user saved it. Must be http or https (`items_link_has_url`).                                                                                                                                             |
| `normalizedUrl`           | `normalizeLinkUrl(url)` from `src/lib/link-url.ts`: lowercase host, no fragment or credentials, default port dropped, tracking parameters removed, query sorted. Used to flag duplicates; duplicates are still allowed. |
| `title`, `body`           | Page title and description, so edit, tags and search work as for other items.                                                                                                                                           |
| `siteName`                | Site name from the page metadata.                                                                                                                                                                                       |
| `fetchStatus`             | `pending`, `ready` or `failed`. Required on links.                                                                                                                                                                      |
| `fetchError`, `fetchedAt` | Why the last fetch failed and when it last finished.                                                                                                                                                                    |
| `imageKey`, `faviconKey`  | Storage keys of the preview image and favicon.                                                                                                                                                                          |

## Preview image and favicon storage

The fetch job downloads the preview image and favicon through the SSRF-safe fetcher (`kind: "image"`), decodes them with the same `sharp` pipeline as uploads and stores only the re-encoded WebP, never the remote bytes. The preview is capped at 1280px and the favicon at 64px.

Keys are derived from the item id (`linkImageKey`, `linkFaviconKey` in `src/lib/server/jobs/keys.ts`), so a refetch overwrites in place and a purge can delete both without reading the row. The columns hold the key only once the file exists. Files are served through authenticated item routes, never public URLs. Grid cards reuse the stored preview and do not need a separate thumbnail copy.
