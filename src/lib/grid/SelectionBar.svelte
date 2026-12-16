<script lang="ts">
  type Props = {
    count: number;
    groupable: boolean;
    knownTags: string[];
    tagging: boolean;
    ontag: (name: string) => void;
    ontrash: () => void;
    ongroup: () => void;
    onclear: () => void;
  };
  let {
    count,
    groupable,
    knownTags,
    tagging = $bindable(),
    ontag,
    ontrash,
    ongroup,
    onclear,
  }: Props = $props();

  let name = $state("");
  let field = $state<HTMLInputElement>();

  $effect(() => {
    if (tagging) field?.focus();
  });

  function submit(event: SubmitEvent) {
    event.preventDefault();
    const value = name.trim();
    if (!value) return;
    ontag(value);
    name = "";
    tagging = false;
  }
</script>

{#if count > 0}
  <div class="bar" role="toolbar" aria-label="Selection">
    <span class="count" role="status">{count} selected</span>
    {#if tagging}
      <form onsubmit={submit}>
        <input
          bind:this={field}
          bind:value={name}
          aria-label="Tag name"
          placeholder="Tag name"
          list="selection-tags"
          autocomplete="off"
          maxlength="100"
          onkeydown={(event) => {
            if (event.key === "Escape") {
              event.stopPropagation();
              tagging = false;
            }
          }}
        />
        <datalist id="selection-tags">
          {#each knownTags as tag (tag)}<option value={tag}></option>{/each}
        </datalist>
        <button>Apply</button>
        <button type="button" class="plain" onclick={() => (tagging = false)}>Cancel</button>
      </form>
    {:else}
      <button type="button" class="secondary" onclick={() => (tagging = true)}>Tag…</button>
    {/if}
    {#if groupable}<button type="button" class="secondary" onclick={ongroup}>Group</button>{/if}
    <button type="button" class="danger" onclick={ontrash}>Move to trash</button>
    <button type="button" class="plain clear" onclick={onclear}>Clear selection</button>
  </div>
{/if}

<style>
  .bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2);
    padding: var(--space-1) var(--space-2);
    border-bottom: 1px solid var(--color-border);
    background: var(--gradient-bar);
  }

  .count {
    font-weight: bold;
  }

  form {
    display: flex;
    gap: var(--space-1);
  }

  input {
    min-height: var(--space-4);
    box-sizing: border-box;
  }

  button {
    min-height: var(--space-4);
  }

  .plain {
    background: none;
    border: none;
    color: inherit;
    font-weight: normal;
    text-decoration: underline;
  }

  .clear {
    margin-left: auto;
  }

  @media (pointer: coarse) {
    button,
    input {
      min-height: var(--touch-target);
    }
  }
</style>
