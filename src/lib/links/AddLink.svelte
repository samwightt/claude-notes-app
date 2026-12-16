<script lang="ts">
  import { defaults, superForm } from "sveltekit-superforms";
  import { valibot } from "sveltekit-superforms/adapters";
  import { useActions } from "#lib/actions/use-actions.svelte.js";
  import { addLinkSchema } from "#lib/link-url.js";
  import { toasts as sharedToasts } from "#lib/toast/toasts.svelte.js";
  import { saveLinkRequest, type SaveLinkResult } from "./client.js";

  type Props = {
    save?: (url: string) => Promise<SaveLinkResult>;
    onsaved?: () => unknown;
    toasts?: Pick<typeof sharedToasts, "success" | "error">;
  };
  let { save = saveLinkRequest, onsaved, toasts = sharedToasts }: Props = $props();

  let open = $state(false);
  let busy = $state(false);
  let serverError = $state<string | null>(null);

  const { form, errors, enhance, reset } = superForm(defaults({ url: "" }, valibot(addLinkSchema)), {
    SPA: true,
    applyAction: false,
    resetForm: false,
    validators: valibot(addLinkSchema),
    async onUpdate({ form }) {
      if (!form.valid) return;
      busy = true;
      serverError = null;
      const result = await save(form.data.url);
      busy = false;
      if (!result.ok) {
        serverError = result.error;
        toasts.error(result.error);
        return;
      }
      toasts.success(result.message ?? "Link saved");
      close();
      await onsaved?.();
    },
  });

  function show() {
    serverError = null;
    open = true;
  }

  function close() {
    open = false;
    serverError = null;
    reset();
  }

  useActions(() => [
    {
      id: "link.add",
      label: "Add a link",
      keys: ["a"],
      run: show,
      enabled: () => !open,
    },
    {
      id: "link.cancel",
      label: "Close the add link form",
      keys: ["Escape"],
      layer: "form",
      allowInInputs: true,
      run: close,
      enabled: () => open,
    },
  ]);

  const message = $derived(serverError ?? $errors.url?.[0] ?? null);
</script>

{#if open}
  <form class="add-link" method="POST" action="?/addLink" use:enhance aria-label="Add a link">
    <label>
      Link
      <!-- svelte-ignore a11y_autofocus -->
      <input
        name="url"
        type="text"
        inputmode="url"
        autocomplete="off"
        autocapitalize="off"
        spellcheck="false"
        placeholder="example.com/article"
        autofocus
        aria-invalid={message ? "true" : undefined}
        aria-describedby={message ? "add-link-error" : undefined}
        bind:value={$form.url}
        oninput={() => (serverError = null)}
      />
    </label>
    <button disabled={busy} aria-busy={busy}>Save link</button>
    <button type="button" class="secondary" onclick={close}>Cancel</button>
    {#if message}<p class="error" id="add-link-error" role="alert">{message}</p>{/if}
  </form>
{:else}
  <button type="button" class="secondary" onclick={show}>Add link</button>
{/if}

<style>
  .add-link {
    display: flex;
    flex-wrap: wrap;
    align-items: end;
    gap: var(--space-2);
    flex: 1 1 100%;
  }

  label {
    display: flex;
    flex: 1 1 12em;
    flex-direction: column;
    text-align: left;
    gap: var(--space-1);
  }

  input {
    box-sizing: border-box;
  }

  @media (max-width: 640px), (pointer: coarse) {
    input,
    button {
      min-height: var(--touch-target);
    }
  }

  .error {
    flex-basis: 100%;
    margin: 0;
    color: var(--color-error);
  }
</style>
