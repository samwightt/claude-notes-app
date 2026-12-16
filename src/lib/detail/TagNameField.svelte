<script lang="ts">
  import type { HTMLInputAttributes } from "svelte/elements";

  type Props = {
    value: string;
    suggestions: string[];
    label: string;
    placeholder?: string;
    field?: HTMLInputElement;
  } & Omit<HTMLInputAttributes, "value" | "list" | "aria-label" | "placeholder">;

  let {
    value = $bindable(),
    suggestions,
    label,
    placeholder = label,
    field = $bindable(),
    ...rest
  }: Props = $props();

  const id = $props.id();
  const listId = `tag-names-${id}`;
</script>

<input
  bind:this={field}
  bind:value
  aria-label={label}
  {placeholder}
  list={listId}
  autocomplete="off"
  {...rest}
/>
<datalist id={listId}>
  {#each suggestions as name (name)}<option value={name}></option>{/each}
</datalist>
