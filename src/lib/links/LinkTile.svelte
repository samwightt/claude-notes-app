<script lang="ts">
  import { onBroken } from "#lib/links/broken-image.js";
  import type { LinkTileItem } from "./tile.js";

  let { item }: { item: LinkTileItem } = $props();
  let imageFailed = $state(false);
  let faviconFailed = $state(false);

  const showImage = $derived(item.hasImage && !imageFailed);
  const showFavicon = $derived(item.hasFavicon && !faviconFailed);
  const heading = $derived(item.title ?? item.host);
  const sourceLine = $derived(
    item.status === "pending"
      ? "Fetching…"
      : item.status === "failed"
        ? heading === item.host
          ? "Preview unavailable"
          : `Unavailable · ${item.host}`
        : (item.siteName ?? item.host),
  );
</script>

<span class="media" class:pending={item.status === "pending"}>
  {#if showImage}
    <img
      src={`/items/${item.id}/preview`}
      alt=""
      loading="lazy"
      decoding="async"
      onerror={() => (imageFailed = true)}
      {@attach onBroken(() => (imageFailed = true))}
    />
  {:else}
    <span class="fallback" aria-hidden="true">
      {#if item.status === "failed"}
        <span class="marker" data-testid="link-failed">!</span>
      {:else if showFavicon}
        <img
          class="large-favicon"
          src={`/items/${item.id}/favicon`}
          alt=""
          onerror={() => (faviconFailed = true)}
          {@attach onBroken(() => (faviconFailed = true))}
        />
      {:else}
        <span class="initial">{item.host.charAt(0).toUpperCase()}</span>
      {/if}
    </span>
  {/if}
</span>
<span class="caption">
  <span class="title">{heading}</span>
  <span class="source">
    {#if showFavicon}
      <img
        class="favicon"
        src={`/items/${item.id}/favicon`}
        alt=""
        loading="lazy"
        onerror={() => (faviconFailed = true)}
        {@attach onBroken(() => (faviconFailed = true))}
      />
    {/if}
    <span class="site">{sourceLine}</span>
  </span>
</span>

<style>
  .media {
    position: relative;
    display: block;
    flex: 1;
    min-height: 0;
    overflow: hidden;
    background: var(--color-surface-raised);
  }

  .media img:not(.large-favicon) {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .fallback {
    display: flex;
    width: 100%;
    height: 100%;
    align-items: center;
    justify-content: center;
    background: var(--gradient-bar);
    color: var(--color-text-muted);
  }

  .large-favicon {
    width: 32px;
    height: 32px;
    object-fit: contain;
  }

  .initial {
    font-size: var(--font-size-display);
    font-weight: bold;
  }

  .marker {
    display: grid;
    width: var(--space-4);
    height: var(--space-4);
    place-items: center;
    border: 1px solid currentColor;
    border-radius: 50%;
    font-weight: bold;
  }

  .pending::after {
    content: "";
    position: absolute;
    inset: 0;
    background: linear-gradient(
      90deg,
      transparent,
      color-mix(in srgb, var(--color-text) 10%, transparent),
      transparent
    );
    background-size: 200% 100%;
    animation: sweep 1.4s linear infinite;
  }

  @keyframes sweep {
    from {
      background-position: 200% 0;
    }
    to {
      background-position: -200% 0;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .pending::after {
      animation: none;
    }
  }

  .caption {
    display: block;
    padding: var(--space-1);
    border-top: 1px solid var(--color-border);
    background: var(--color-surface-raised);
    color: var(--color-text);
    font-size: var(--font-size-small);
    line-height: 1.3;
  }

  .title {
    display: -webkit-box;
    overflow: hidden;
    font-weight: bold;
    overflow-wrap: anywhere;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
  }

  .source {
    display: flex;
    min-width: 0;
    align-items: center;
    gap: var(--space-1);
    color: var(--color-text-muted);
  }

  .favicon {
    flex: none;
    width: 10px;
    height: 10px;
  }

  .site {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
