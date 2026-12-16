<script lang="ts">
  import { defaults, superForm } from "sveltekit-superforms";
  import { valibot } from "sveltekit-superforms/adapters";
  import { useActions } from "#lib/actions/use-actions.svelte.js";
  import InlinePanel from "#lib/capture/InlinePanel.svelte";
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
      toasts.success(result.message);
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

<button
  type="button"
  class="secondary"
  aria-expanded={open}
  onclick={show}
>
  Add link
</button>
{#if open}
  <InlinePanel
    ariaLabel="Add a link"
    label="Link"
    saveLabel="Save link"
    {busy}
    error={message}
    errorId="add-link-error"
    oncancel={close}
    method="POST"
    action="?/addLink"
    attach={(el) => {
      const action = enhance(el);
      return () => action?.destroy?.();
    }}
  >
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
  </InlinePanel>
{/if}

<style>
  @media (max-width: 640px), (pointer: coarse) {
    button {
      min-height: var(--touch-target);
    }
  }
</style>
