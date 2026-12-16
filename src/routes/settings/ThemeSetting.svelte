<script lang="ts">
  import { useActions } from "#lib/actions/use-actions.svelte.js";
  import { superForm, type SuperValidated } from "sveltekit-superforms";
  import { valibot } from "sveltekit-superforms/adapters";
  import { applyTheme, nextTheme, themeSchema, THEMES, THEME_LABELS, type Theme } from "../../lib/theme";

  type Props = { data: SuperValidated<{ theme: Theme }>; apply?: (theme: Theme) => void };
  let { data, apply = (theme) => applyTheme(document, theme) }: Props = $props();

  let formElement: HTMLFormElement;

  // svelte-ignore state_referenced_locally
  const { form, enhance, errors, message } = superForm(data, {
    validators: valibot(themeSchema),
    resetForm: false,
  });

  function choose(theme: Theme) {
    $form.theme = theme;
    apply(theme);
    formElement.requestSubmit();
  }

  useActions(() => [
    {
      id: "settings.theme.cycle",
      label: "Cycle theme (Device, Light, Dark)",
      keys: ["t"],
      run: () => choose(nextTheme($form.theme)),
    },
  ]);
</script>

<form method="POST" action="?/theme" use:enhance bind:this={formElement}>
  <fieldset>
    <legend>Theme</legend>
    {#each THEMES as theme (theme)}
      <label>
        <input
          type="radio"
          name="theme"
          value={theme}
          checked={$form.theme === theme}
          onchange={() => choose(theme)}
        />
        {THEME_LABELS[theme]}
      </label>
    {/each}
  </fieldset>
  {#if $errors.theme}<p class="error" role="alert">{$errors.theme}</p>{/if}
  <p class="status" role="status">{$message ?? ""}</p>
  <noscript><button>Save</button></noscript>
</form>

<style>
  fieldset {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    margin: 0;
    padding: 0;
    border: 0;
  }

  legend {
    margin-bottom: var(--space-2);
    color: var(--color-text-muted);
  }

  label {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    box-sizing: border-box;
    min-height: 28px;
    padding: 0 var(--space-3);
    line-height: 1;
    border: 1px solid var(--color-control-border);
    border-radius: var(--radius);
    background: var(--color-surface-raised);
    cursor: pointer;
  }

  input {
    flex: none;
    margin: 0;
    accent-color: var(--color-accent);
  }

  label:has(input:checked) {
    border-color: var(--color-accent);
  }

  label:has(input:focus-visible) {
    outline: 2px solid var(--color-accent);
  }

  .status {
    margin: 0;
    color: var(--color-text-muted);
  }

  .status:not(:empty) {
    margin-top: var(--space-2);
  }

  .error {
    color: var(--color-error);
  }
</style>
