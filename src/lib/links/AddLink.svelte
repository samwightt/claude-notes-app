<script lang="ts">
  import { defaults, superForm } from "sveltekit-superforms";
  import { valibot } from "sveltekit-superforms/adapters";
  import { usePasteHandlers } from "#lib/actions/use-actions.svelte.js";
  import { classifyPaste } from "#lib/capture/classify.js";
  import { attachAction } from "#lib/capture/attach-action.js";
  import InlinePanel from "#lib/capture/InlinePanel.svelte";
  import PanelOpener from "#lib/capture/PanelOpener.svelte";
  import { useCapturePanel } from "#lib/capture/use-capture-panel.svelte.js";
  import { reportSave, type SaveResult } from "#lib/http/save-result.js";
  import { addLinkSchema } from "#lib/link-url.js";
  import { toasts as sharedToasts } from "#lib/toast/toasts.svelte.js";
  import { saveLinkRequest } from "./client.js";

  type Props = {
    save?: (url: string) => Promise<SaveResult>;
    onsaved?: () => unknown;
    toasts?: Pick<typeof sharedToasts, "success" | "error">;
  };
  let { save = saveLinkRequest, onsaved, toasts = sharedToasts }: Props = $props();

  const panel = useCapturePanel({
    id: "link",
    open: { id: "link.add", label: "Add a link", keys: ["a"] },
    cancel: { id: "link.cancel", label: "Close the add link form", keys: ["Escape"], layer: "form" },
    isDirty: () => $form.url.trim() !== "",
    onshow: () => (serverError = null),
    onclose: () => {
      serverError = null;
      reset();
    },
  });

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
      reportSave(result, toasts);
      if (!result.ok) {
        serverError = result.error;
        return;
      }
      await panel.close();
      await onsaved?.();
    },
  });

  usePasteHandlers(() => [
    {
      id: "link.paste",
      description: "Paste a URL to add a link",
      run: (data) => {
        const captured = classifyPaste(data);
        if (captured?.kind !== "url" || !panel.acceptsPaste) return false;
        $form.url = captured.url;
        void panel.show();
        return true;
      },
    },
  ]);

  const message = $derived(serverError ?? $errors.url?.[0] ?? null);
</script>

<PanelOpener {panel} label="Add link" />
{#if panel.open}
  <InlinePanel
    ariaLabel="Add a link"
    label="Link"
    saveLabel="Save link"
    {busy}
    error={message}
    errorId="add-link-error"
    oncancel={() => void panel.close()}
    method="POST"
    action="?/addLink"
    attach={attachAction(enhance)}
  >
    <input
      name="url"
      type="text"
      inputmode="url"
      autocomplete="off"
      autocapitalize="off"
      spellcheck="false"
      placeholder="example.com/article"
      {@attach panel.field}
      aria-invalid={message ? "true" : undefined}
      aria-describedby={message ? "add-link-error" : undefined}
      bind:value={$form.url}
      oninput={() => (serverError = null)}
    />
  </InlinePanel>
{/if}
