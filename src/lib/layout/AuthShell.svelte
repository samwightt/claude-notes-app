<script lang="ts">
  import type { Snippet } from "svelte";

  type Props = {
    title: string;
    lead?: string;
    children: Snippet;
    footer?: Snippet;
  };

  let { title, lead, children, footer }: Props = $props();
</script>

<div class="shell">
  <div class="brand" aria-hidden="true">
    <svg viewBox="0 0 24 24" width="28" height="28">
      <rect width="24" height="24" rx="4" fill="var(--color-accent)" />
      <path d="M6 18V6l6 7 6-7v12" fill="none" stroke="var(--color-accent-contrast)" stroke-width="2.4" stroke-linejoin="round" />
    </svg>
    <span>Magpie</span>
  </div>
  <section class="panel">
    <h1>{title}</h1>
    <div class="body">
      {#if lead}<p class="lead">{lead}</p>{/if}
      {@render children()}
    </div>
    {#if footer}<div class="footer">{@render footer()}</div>{/if}
  </section>
</div>

<style>
  .shell {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: var(--space-3);
    min-height: 60dvh;
    padding-bottom: var(--space-4);
  }

  .brand {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    font-size: var(--font-size-large);
    font-weight: bold;
  }

  .panel {
    width: 100%;
    max-width: 340px;
    box-sizing: border-box;
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
    background: var(--color-surface);
    box-shadow: var(--shadow-popover);
  }

  h1 {
    margin: 0;
    padding: var(--space-1) var(--space-2);
    background: var(--gradient-bar);
    border-bottom: 1px solid var(--color-border);
    border-radius: var(--radius) var(--radius) 0 0;
    font-size: var(--font-size);
  }

  .body {
    padding: var(--space-3);
  }

  .lead {
    margin: 0 0 var(--space-3);
    color: var(--color-text-muted);
  }

  .footer {
    padding: var(--space-2) var(--space-3);
    border-top: 1px solid var(--color-border-light);
    color: var(--color-text-muted);
  }

  .body :global(input:not([type="checkbox"])) {
    display: block;
    width: 100%;
    box-sizing: border-box;
    margin-top: var(--space-1);
  }

  .body :global(label) {
    display: block;
    margin-bottom: var(--space-2);
  }

  .body :global(hr) {
    border: 0;
    border-top: 1px solid var(--color-border);
    margin: var(--space-3) 0;
  }

  .body :global(.error) {
    margin: var(--space-1) 0 var(--space-2);
    color: var(--color-error);
  }

  .body :global(button) {
    display: block;
    width: 100%;
    min-height: var(--touch-target);
  }

  @media (min-width: 481px) {
    .body :global(button) {
      min-height: 0;
    }
  }
</style>
