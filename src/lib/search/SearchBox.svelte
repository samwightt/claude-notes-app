<script lang="ts">
  import { untrack } from "svelte";
  import { useActions } from "#lib/actions/use-actions.svelte.js";

  type Props = { query?: string; navigate: (href: string) => unknown };
  let { query = "", navigate }: Props = $props();

  let text = $state(untrack(() => query));
  let field = $state<HTMLInputElement>();
  let focused = $state(false);

  $effect(() => {
    text = query;
  });

  function href(value: string) {
    const trimmed = value.trim();
    return trimmed ? `/?${new URLSearchParams({ q: trimmed })}` : "/";
  }

  function submit(event: SubmitEvent) {
    event.preventDefault();
    void navigate(href(text));
  }

  function leave() {
    text = "";
    field?.blur();
    if (query) void navigate("/");
  }

  useActions(() => [
    {
      id: "search.focus",
      label: "Search",
      keys: ["/"],
      run: () => {
        field?.focus();
        field?.select();
      },
    },
    {
      id: "search.clear",
      label: "Clear the search and leave the box",
      keys: ["Escape"],
      layer: "form",
      allowInInputs: true,
      enabled: () => focused,
      run: leave,
    },
  ]);
</script>

<form role="search" onsubmit={submit}>
  <input
    bind:this={field}
    bind:value={text}
    type="search"
    name="q"
    aria-label="Search"
    placeholder="Search ( / )"
    autocomplete="off"
    onfocus={() => (focused = true)}
    onblur={() => (focused = false)}
  />
</form>

<style>
  form {
    flex: 1 1 auto;
    max-width: 24rem;
    margin: 0 auto;
    padding: var(--space-1) 0;
  }

  input {
    box-sizing: border-box;
    width: 100%;
    font-size: var(--font-size);
    font-weight: normal;
    letter-spacing: normal;
  }
</style>
