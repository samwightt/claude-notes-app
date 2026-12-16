<script lang="ts">
  import type { Attachment } from "svelte/attachments";

  let { id, retry }: { id: string; retry?: unknown } = $props();
  let failed = $state(false);
  let loaded = $state(false);

  $effect.pre(() => {
    void [id, retry];
    failed = false;
    loaded = false;
  });

  const checkFailed: Attachment<HTMLImageElement> = (img) => {
    if (!img.complete) return;
    if (img.naturalWidth === 0) failed = true;
    else loaded = true;
  };
</script>

{#if failed}
  <span class="placeholder" data-testid="thumbnail-placeholder" aria-hidden="true">
    <svg viewBox="0 0 24 24">
      <path d="M3 5h18v14H3z M6 16l4-5 3 3 2-2 3 4z" fill="currentColor" />
    </svg>
  </span>
{:else}
  <img
    src={`/items/${id}/thumbnail`}
    alt=""
    loading="lazy"
    decoding="async"
    class:loaded
    onload={() => (loaded = true)}
    onerror={() => (failed = true)}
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

  svg {
    width: 40%;
    opacity: 0.5;
  }
</style>
