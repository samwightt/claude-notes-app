<script lang="ts">
  type Props = {
    name: string;
    selected: boolean;
    groupable: boolean;
    ontoggle: () => void;
    ontrash: () => void;
    ontag: () => void;
    ongroup: () => void;
  };
  let { name, selected, groupable, ontoggle, ontrash, ontag, ongroup }: Props = $props();
</script>

<div class="bar" role="group" aria-label={`Actions for ${name}`}>
  <label class="check">
    <input type="checkbox" tabindex="-1" checked={selected} onchange={ontoggle} />
    <span class="visually-hidden">Select {name}</span>
  </label>
  <button type="button" tabindex="-1" class="secondary" onclick={ontag} title="Add a tag" aria-label={`Tag ${name}`}>Tag</button>
  {#if groupable}
    <button type="button" tabindex="-1" class="secondary" onclick={ongroup} title="Add to a group" aria-label={`Group ${name}`}>
      Group
    </button>
  {/if}
  <button
    type="button"
    tabindex="-1"
    class="danger"
    onclick={ontrash}
    title="Move to trash"
    aria-label={`Trash ${name}`}>Trash</button
  >
</div>

<style>
  .bar {
    position: absolute;
    right: 0;
    bottom: 0;
    left: 0;
    z-index: 2;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    box-sizing: border-box;
    gap: var(--space-1);
    padding: var(--space-1);
    overflow: hidden;
    border-radius: 0 0 var(--radius) var(--radius);
    background: var(--gradient-bar);
    border-top: 1px solid var(--color-border);
    opacity: 0;
    pointer-events: none;
    transition: opacity var(--duration-fast) var(--ease);
  }

  :global(li:hover) > .bar,
  :global(li:focus-within) > .bar,
  :global(li.pressed) > .bar {
    opacity: 1;
    pointer-events: auto;
  }

  .check {
    display: inline-flex;
    align-items: center;
    min-width: var(--space-4);
    min-height: var(--space-4);
  }

  button {
    min-height: var(--space-4);
    padding: 0 var(--space-1);
    font-size: var(--font-size-small);
  }

  .danger {
    margin-left: auto;
  }

  .visually-hidden {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  @media (pointer: coarse) {
    .check,
    button {
      min-width: var(--touch-target);
      min-height: var(--touch-target);
    }
  }
</style>
