<script lang="ts">
  import { enhance as kitEnhance } from "$app/forms";
  import { useActions } from "#lib/actions/use-actions.svelte.js";
  import { superForm } from "sveltekit-superforms";
  import { valibot } from "sveltekit-superforms/adapters";
  import type { SuperValidated } from "sveltekit-superforms";
  import { tagHref } from "#lib/grid/tag-filter.js";
  import { addTagSchema } from "./tag-schemas.js";
  import type { DetailTag } from "./types.js";

  type Props = {
    tags: DetailTag[];
    knownTags: string[];
    form: SuperValidated<{ name: string }>;
    query?: string;
  };
  let { tags, knownTags, form: initial, query = "" }: Props = $props();
  const actionUrl = (name: string) => `?${query ? `${query}&` : ""}/${name}`;

  // svelte-ignore state_referenced_locally
  const { form, errors, enhance } = superForm(initial, {
    validators: valibot(addTagSchema),
    resetForm: true,
    applyAction: false,
  });

  let field = $state<HTMLInputElement>();

  useActions(() => [
    { id: "tags.add", label: "Add a tag", keys: ["t"], run: () => field?.focus() },
  ]);

  const suggestions = $derived(
    knownTags.filter((name) => !tags.some((tag) => tag.name.toLowerCase() === name.toLowerCase())),
  );
</script>

<section aria-label="Tags">
  <h3 class="field-label">Tags</h3>
  {#if tags.length}
    <ul>
      {#each tags as tag (tag.id)}
        <li>
          <a href={tagHref(tag.name)} title={tag.name}>{tag.name}</a>
          <form method="POST" action={actionUrl("removeTag")} use:kitEnhance>
            <input type="hidden" name="tagId" value={tag.id} />
            <button class="remove" aria-label={`Remove tag ${tag.name}`}>×</button>
          </form>
        </li>
      {/each}
    </ul>
  {:else}
    <p class="empty-state">No tags yet.</p>
  {/if}
  <form class="add" method="POST" action={actionUrl("addTag")} use:enhance>
    <input
      bind:this={field}
      name="name"
      aria-label="Add a tag"
      placeholder="Add a tag"
      list="known-tags"
      autocomplete="off"
      bind:value={$form.name}
    />
    <datalist id="known-tags">
      {#each suggestions as name (name)}<option value={name}></option>{/each}
    </datalist>
    <button>Add</button>
    {#if $errors.name}<p class="error" role="alert">{$errors.name}</p>{/if}
  </form>
</section>

<style>
  section {
    margin-top: var(--space-3);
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

  li a {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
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

  .empty-state {
    margin: 0 0 var(--space-2);
  }

  .add {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-1);
  }

  input[name="name"] {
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
    color: var(--color-error);
  }
</style>
