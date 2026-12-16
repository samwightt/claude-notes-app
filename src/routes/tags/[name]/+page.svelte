<script lang="ts">
  import { enhance as kitEnhance } from "$app/forms";
  import { superForm } from "sveltekit-superforms";
  import { valibot } from "sveltekit-superforms/adapters";
  import { useActions } from "#lib/actions/use-actions.svelte.js";
  import { addAliasSchema } from "#lib/tags/alias-schemas.js";
  import { tagHref } from "#lib/grid/tag-filter.js";
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();

  // svelte-ignore state_referenced_locally
  const { form, errors, message, enhance } = superForm(data.addAliasForm, {
    validators: valibot(addAliasSchema),
    resetForm: true,
    invalidateAll: "force",
    applyAction: false,
  });

  let field = $state<HTMLInputElement>();
  let list = $state<HTMLElement>();

  useActions(() => [
    { id: "tags.alias.add", label: "Add an alias", keys: ["a"], run: () => field?.focus() },
    {
      id: "tags.alias.remove",
      label: "Remove the focused alias",
      keys: ["Delete"],
      run: () => {
        const row = document.activeElement?.closest("li");
        if (list?.contains(row ?? null)) row?.querySelector<HTMLButtonElement>("button")?.click();
      },
    },
  ]);
</script>

<svelte:head><title>{data.tag.name} · Tags</title></svelte:head>

<section class="panel">
  <h2>{data.tag.name}</h2>
  <div class="panel-body">
    <p><a href={tagHref(data.tag.name)}>Show images tagged {data.tag.name}</a></p>
    {#if data.tag.description}<p>{data.tag.description}</p>{/if}
    <h3 class="field-label">Aliases</h3>
    {#if data.aliases.length}
      <ul bind:this={list}>
        {#each data.aliases as alias (alias.id)}
          <li>
            <span>{alias.alias}</span>
            <form method="POST" action="?/removeAlias" use:kitEnhance>
              <input type="hidden" name="aliasId" value={alias.id} />
              <button class="remove" aria-label={`Remove alias ${alias.alias}`}>×</button>
            </form>
          </li>
        {/each}
      </ul>
    {:else}
      <p class="empty-state">No aliases yet.</p>
    {/if}
    <form class="add" method="POST" action="?/addAlias" use:enhance>
      <input bind:this={field} bind:value={$form.alias} name="alias" aria-label="Add an alias" placeholder="Add an alias" autocomplete="off" />
      <button>Add</button>
      {#if $errors.alias}<p class="error" role="alert">{$errors.alias}</p>{/if}
      {#if $message && $message !== "Added"}<p class="error" role="alert">{$message}</p>{/if}
    </form>
  </div>
</section>

<style>
  .panel {
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
    background: var(--color-surface);
  }

  h2 {
    margin: 0;
    padding: var(--space-1) var(--space-2);
    font-size: var(--font-size);
    overflow-wrap: anywhere;
    background: var(--gradient-bar);
    border-bottom: 1px solid var(--color-border);
    border-radius: var(--radius) var(--radius) 0 0;
  }

  h3 {
    margin: 0 0 var(--space-1);
  }

  ul {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-1);
    margin: 0 0 var(--space-2);
    padding: 0;
    list-style: none;
  }

  li {
    display: inline-flex;
    align-items: center;
    gap: var(--space-1);
    box-sizing: border-box;
    max-width: 100%;
    min-height: var(--chip-height);
    padding: 0 0 0 var(--space-2);
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
    background: var(--color-page);
  }

  li form {
    display: flex;
  }

  .remove {
    min-width: var(--chip-height);
    min-height: var(--chip-height);
    padding: 0;
    background: none;
    border: none;
    color: var(--color-text-muted);
    font-size: var(--font-size-large);
  }

  .add {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-1);
  }

  .add input {
    flex: 1;
    min-width: 0;
    min-height: var(--touch-target);
    box-sizing: border-box;
  }

  .add button {
    min-height: var(--touch-target);
  }

  .error {
    flex-basis: 100%;
    margin: 0;
  }
</style>
