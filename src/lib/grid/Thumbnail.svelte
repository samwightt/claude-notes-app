<script lang="ts">
  import type { Attachment } from "svelte/attachments";

  let { id, retry, failed: knownFailed = false }: { id: string; retry?: unknown; failed?: boolean } = $props();
  let missing = $state(false);
  let loaded = $state(false);

  $effect.pre(() => {
    void [id, retry];
    missing = false;
    loaded = false;
  });

  const checkFailed: Attachment<HTMLImageElement> = (img) => {
    if (!img.complete) return;
    if (img.naturalWidth === 0) missing = true;
    else loaded = true;
  };
</script>

{#if missing && knownFailed}
  <span
    class="placeholder failed"
    data-testid="thumbnail-placeholder"
    role="img"
    aria-label="Thumbnail unavailable"
    title="Thumbnail unavailable"
  >
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M3 5h18v14H3z M6 16l4-5 3 3 2-2 3 4z" fill="currentColor" />
    </svg>
    <span class="warning" aria-hidden="true">!</span>
  </span>
{:else if missing}
  <span
    class="placeholder pending"
    data-testid="thumbnail-pending"
    role="img"
    aria-label="Thumbnail processing"
    title="Thumbnail processing"
  ></span>
{:else}
  <img
    src={`/items/${id}/thumbnail`}
    alt=""
    loading="lazy"
    decoding="async"
    class:loaded
    onload={() => (loaded = true)}
    onerror={() => (missing = true)}
    {@attach checkFailed}
  />
{/if}

<style>
  img,
  .placeholder {
    display: block;
    width: 100%;
    height: 100%;
  }

  img {
    object-fit: cover;
    opacity: 0;
    transition: opacity var(--duration-base) var(--ease);
  }

  img.loaded {
    opacity: 1;
  }

  .placeholder {
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--color-text-muted);
    background: var(--color-surface-raised);
  }

  .placeholder {
    position: relative;
  }

  .pending {
    background: linear-gradient(
      100deg,
      var(--color-surface-raised) 30%,
      var(--color-surface) 50%,
      var(--color-surface-raised) 70%
    );
    background-size: 200% 100%;
    animation: shimmer var(--duration-shimmer) linear infinite;
  }

  @keyframes shimmer {
    from {
      background-position: 100% 0;
    }
    to {
      background-position: -100% 0;
    }
  }

  svg {
    width: 40%;
    opacity: 0.5;
  }

  .warning {
    position: absolute;
    right: var(--space-1);
    bottom: var(--space-1);
    display: grid;
    width: var(--space-3);
    height: var(--space-3);
    place-items: center;
    border-radius: 50%;
    background: var(--color-warning);
    color: var(--color-accent-contrast);
    font-size: var(--font-size-small);
    font-weight: bold;
    line-height: 1;
  }
</style>
