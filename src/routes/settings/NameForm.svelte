<script lang="ts">
  import { defaults, superForm } from "sveltekit-superforms";
  import { valibot } from "sveltekit-superforms/adapters";
  import * as v from "valibot";

  type Props = {
    label: string;
    submitLabel: string;
    initial?: string;
    busy?: boolean;
    onsubmit: (name: string) => unknown;
    oncancel: () => void;
  };
  let { label, submitLabel, initial = "", busy = false, onsubmit, oncancel }: Props = $props();

  const schema = v.object({
    name: v.pipe(v.string(), v.trim(), v.minLength(1, "Enter a name"), v.maxLength(100, "Too long")),
  });

  // svelte-ignore state_referenced_locally
  const { form, errors, enhance } = superForm(defaults({ name: initial }, valibot(schema)), {
    SPA: true,
    applyAction: false,
    validators: valibot(schema),
    async onUpdate({ form }) {
      if (form.valid) await onsubmit(form.data.name);
    },
  });
</script>

<form method="POST" use:enhance>
  <label>
    {label}
    <!-- svelte-ignore a11y_autofocus -->
    <input
      name="name"
      onkeydown={(event) => {
        if (event.key === "Escape") oncancel();
      }}
      autocomplete="off"
      autofocus
      bind:value={$form.name}
    />
  </label>
  <button disabled={busy} aria-busy={busy}>{submitLabel}</button>
  <button type="button" class="secondary" onclick={oncancel}>Cancel</button>
  {#if $errors.name}<p class="error" role="alert">{$errors.name}</p>{/if}
</form>

<style>
  form {
    display: flex;
    flex-wrap: wrap;
    align-items: end;
    gap: var(--space-2);
  }

  label {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
  }

  input {
    min-height: var(--touch-target);
    box-sizing: border-box;
  }

  button {
    min-height: var(--touch-target);
    padding: 0 var(--space-3);
  }

  .error {
    flex-basis: 100%;
    margin: 0;
    color: var(--color-error);
  }
</style>
