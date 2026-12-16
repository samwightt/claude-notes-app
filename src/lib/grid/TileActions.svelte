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
  <span class="tools">
    <button type="button" tabindex="-1" onclick={ontag} title="Add a tag" aria-label={`Tag ${name}`}>
      <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 2h6l6 6-6 6-6-6zM5.5 5.5h.01" /></svg>
    </button>
    {#if groupable}
      <button type="button" tabindex="-1" onclick={ongroup} title="Add to a group" aria-label={`Group ${name}`}>
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4h9v9H4zM2 11V2h9" /></svg>
      </button>
    {/if}
    <button type="button" tabindex="-1" onclick={ontrash} title="Move to trash" aria-label={`Trash ${name}`}>
      <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 4h10M6 4V2h4v2M4.5 4l.5 9h6l.5-9" /></svg>
    </button>
  </span>
</div>

<style>
  .bar {
    position: absolute;
    top: 0;
    right: 0;
    left: 0;
    z-index: 2;
    display: flex;
    flex-wrap: nowrap;
    align-items: center;
    justify-content: space-between;
    box-sizing: border-box;
    padding: 2px;
    background: var(--gradient-tile-scrim);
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

  .tools {
    display: flex;
    gap: 2px;
  }

  .check,
  button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: var(--space-4);
    height: var(--space-4);
    min-height: 0;
    padding: 0;
    color: var(--color-tile-control);
    background: transparent;
    border: 0;
    box-shadow: none;
  }

  button:hover,
  button:focus-visible {
    color: var(--color-accent);
    background: transparent;
  }

  button:focus-visible {
    outline: 2px solid var(--color-accent);
    outline-offset: -2px;
  }

  svg {
    filter: drop-shadow(0 0 2px rgb(0 0 0 / 0.8));
    width: 14px;
    height: 14px;
    fill: none;
    stroke: currentcolor;
    stroke-width: 1.5;
    stroke-linejoin: round;
    stroke-linecap: round;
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
    .bar {
      pointer-events: none;
    }

    :global(li) > .bar .check {
      pointer-events: auto;
    }

    :global(li) > .bar {
      opacity: 1;
      background: none;
    }

    .check input {
      filter: drop-shadow(0 0 2px rgb(0 0 0 / 0.7));
    }

    :global(li) > .bar .tools {
      opacity: 0;
    }

    :global(li.pressed) > .bar .tools,
    :global(li:focus-within) > .bar .tools {
      opacity: 1;
    }

    :global(li.pressed) > .bar,
    :global(li:focus-within) > .bar {
      background: var(--gradient-tile-scrim);
      pointer-events: auto;
    }

    .check,
    button {
      width: var(--touch-target);
      height: var(--touch-target);
    }
  }
</style>
