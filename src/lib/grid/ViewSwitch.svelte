<script lang="ts">
  import { BOARD_VIEWS, BOARD_VIEW_LABELS, type BoardView } from "./board-view.js";

  let { view, onchange }: { view: BoardView; onchange: (view: BoardView) => void } = $props();
</script>

<div class="switch" role="group" aria-label="Board view">
  {#each BOARD_VIEWS as option (option)}
    <button
      type="button"
      class:secondary={view !== option}
      aria-pressed={view === option}
      onclick={() => option !== view && onchange(option)}
    >
      {BOARD_VIEW_LABELS[option]}
    </button>
  {/each}
</div>

<style>
  .switch {
    display: inline-flex;
    font-weight: normal;
  }

  button {
    padding: 0 var(--space-2);
    border-radius: 0;
    font-size: var(--font-size-small);
  }

  button:first-child {
    border-radius: var(--radius) 0 0 var(--radius);
  }

  button:last-child {
    margin-left: -1px;
    border-radius: 0 var(--radius) var(--radius) 0;
  }

  button[aria-pressed="true"] {
    position: relative;
    box-shadow: var(--shadow-inset);
  }
</style>
