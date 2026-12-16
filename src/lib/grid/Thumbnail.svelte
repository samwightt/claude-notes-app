<script lang="ts">
  import type { Attachment } from "svelte/attachments";

  let { id, name }: { id: string; name: string | null } = $props();
  let failed = $state(false);

  const checkFailed: Attachment<HTMLImageElement> = (img) => {
    if (img.complete && img.naturalWidth === 0) failed = true;
  };
</script>

{#if failed}
  <span class="placeholder" role="img" aria-label={name ?? "Image without thumbnail"}>
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M3 5h18v14H3z M6 16l4-5 3 3 2-2 3 4z" fill="currentColor" />
    </svg>
  </span>
{:else}
  <img
    src={`/items/${id}/thumbnail`}
    alt={name ?? ""}
    loading="lazy"
    decoding="async"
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
