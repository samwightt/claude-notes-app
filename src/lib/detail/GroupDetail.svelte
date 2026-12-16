<script lang="ts">
  import { goto, invalidateAll } from "$app/navigation";
  import { arrowAndVim, shiftArrowAndVim } from "#lib/actions/registry.js";
  import { useActions } from "#lib/actions/use-actions.svelte.js";
  import { useHints } from "#lib/actions/hints.svelte.js";
  import { pageHref } from "#lib/grid/pagination.js";
  import { swipe } from "#lib/gestures/swipe.js";
  import Thumbnail from "#lib/grid/Thumbnail.svelte";
  import { toasts } from "#lib/toast/toasts.svelte.js";
  import Filmstrip from "./Filmstrip.svelte";
  import { moveMember, moveTarget, nextSelection, removeMember, ungroup } from "./group-edit.js";
  import ImageMetadata from "./ImageMetadata.svelte";
  import type { GroupDetailData } from "./types.js";

  let { data }: { data: GroupDetailData } = $props();

  const hints = useHints();
  const count = $derived(data.memberIds.length);
  const name = $derived(data.group.title ?? "Untitled group");
  const imageName = $derived(data.item?.title ?? data.item?.originalName ?? "Image");
  const hasPrevious = $derived(data.position > 1);
  const hasNext = $derived(data.position < count);
  const hrefAt = (position: number) => `/items/${data.group.id}?n=${position}`;

  function step(delta: -1 | 1) {
    const target = data.position + delta;
    if (target < 1 || target > count) return;
    void goto(hrefAt(target), { reset: false });
  }

  let editing = $state(false);
  let selectedId = $state<string | null>(null);
  let confirmingUngroup = $state(false);
  let draggingId = $state<string | null>(null);
  let announcement = $state("");
  const selected = $derived(
    selectedId && data.memberIds.includes(selectedId) ? selectedId : null,
  );

  function toggleEditing() {
    editing = !editing;
    confirmingUngroup = false;
    selectedId = editing ? (data.item?.id ?? null) : null;
  }

  async function move(id: string, position: number | null) {
    if (position === null) return;
    if (await moveMember(id, position)) {
      announcement = `Moved to position ${position + 1} of ${count}`;
      await invalidateAll();
    } else toasts.error("Could not reorder the group");
  }

  async function remove(id: string) {
    const wasLast = count === 1;
    if (!(await removeMember(id))) return toasts.error("Could not remove the image");
    if (wasLast) return goto(pageHref(1));
    const index = data.memberIds.indexOf(id);
    selectedId = data.memberIds[index + 1] ?? data.memberIds[index - 1];
    announcement = "Removed from the group";
    await invalidateAll();
  }

  async function dissolve() {
    confirmingUngroup = false;
    if (await ungroup(data.group.id)) await goto(pageHref(1));
    else toasts.error("Could not ungroup");
  }

  function select(delta: -1 | 1) {
    selectedId = nextSelection(data.memberIds, selected, delta);
  }

  function drop(index: number) {
    const id = draggingId;
    draggingId = null;
    if (id) void move(id, index);
  }

  useActions(() => [
    {
      id: "group.edit",
      label: "Edit the group",
      keys: ["e"],
      enabled: () => count > 0,
      run: toggleEditing,
    },
    {
      id: "group.select-previous",
      label: "Select the previous image while editing the group",
      keys: arrowAndVim.up,
      enabled: () => editing,
      run: () => select(-1),
    },
    {
      id: "group.select-next",
      label: "Select the next image while editing the group",
      keys: arrowAndVim.down,
      enabled: () => editing,
      run: () => select(1),
    },
    {
      id: "group.move-earlier",
      label: "Move the selected image earlier",
      keys: shiftArrowAndVim.left,
      enabled: () => editing && selected !== null,
      run: () => void move(selected!, moveTarget(data.memberIds, selected!, -1)),
    },
    {
      id: "group.move-later",
      label: "Move the selected image later",
      keys: shiftArrowAndVim.right,
      enabled: () => editing && selected !== null,
      run: () => void move(selected!, moveTarget(data.memberIds, selected!, 1)),
    },
    {
      id: "group.remove",
      label: "Remove the selected image from the group",
      keys: ["x"],
      enabled: () => editing && selected !== null,
      run: () => void remove(selected!),
    },
    {
      id: "group.ungroup",
      label: "Ungroup (dissolve the group)",
      keys: ["U"],
      enabled: () => editing,
      run: () => (confirmingUngroup = true),
    },
    {
      id: "group.previous",
      label: "Previous image in group",
      keys: arrowAndVim.left,
      enabled: () => hasPrevious,
      run: () => step(-1),
    },
    {
      id: "group.next",
      label: "Next image in group",
      keys: arrowAndVim.right,
      enabled: () => hasNext,
      run: () => step(1),
    },
    {
      id: "detail.back",
      label: "Back to the board",
      keys: ["Escape"],
      run: () => void goto(pageHref(1)),
    },
  ]);
</script>

<svelte:head><title>{name}</title></svelte:head>

<section class="panel" data-wide>
  <header>
    <h2>{name}</h2>
    <nav aria-label="Group navigation">
      <button
        type="button"
        class="secondary"
        disabled={!hasPrevious}
        title={hints.title("group.previous")}
        aria-keyshortcuts={hints.shortcuts("group.previous")}
        onclick={() => step(-1)}>← Previous</button
      >
      <span class="position" aria-live="polite">{data.item ? data.position : 0} / {count}</span>
      <button
        type="button"
        class="secondary"
        disabled={!hasNext}
        title={hints.title("group.next")}
        aria-keyshortcuts={hints.shortcuts("group.next")}
        onclick={() => step(1)}>Next →</button
      >
    </nav>
    {#if count > 0}
      <button
        type="button"
        class="secondary"
        aria-pressed={editing}
        title={hints.title("group.edit")}
        aria-keyshortcuts={hints.shortcuts("group.edit")}
        onclick={toggleEditing}>{editing ? "Done" : "Edit group"}</button
      >
    {/if}
    <a
      class="button secondary"
      href={pageHref(1)}
      title={hints.title("detail.back")}
      aria-keyshortcuts={hints.shortcuts("detail.back")}>Board</a
    >
  </header>
  <div class="body">
    <div class="main">
      {#if editing}
        <div class="edit-bar">
          {#if confirmingUngroup}
            <span>Ungroup {count} {count === 1 ? "image" : "images"}? They stay on the board.</span>
            <button type="button" class="danger" onclick={dissolve}>Ungroup</button>
            <button type="button" class="secondary" onclick={() => (confirmingUngroup = false)}
              >Cancel</button
            >
          {:else}
            <button
              type="button"
              class="secondary"
              title={hints.title("group.ungroup")}
              aria-keyshortcuts={hints.shortcuts("group.ungroup")}
              onclick={() => (confirmingUngroup = true)}>Ungroup</button
            >
          {/if}
        </div>
        <p class="visually-hidden" role="status">{announcement}</p>
        <ol class="edit" aria-label="Images in the group">
          {#each data.memberIds as id, i (id)}
            <li
              class:selected={id === selected}
              class:dragging={id === draggingId}
              draggable="true"
              ondragstart={() => (draggingId = id)}
              ondragend={() => (draggingId = null)}
              ondragover={(event) => event.preventDefault()}
              ondrop={(event) => {
                event.preventDefault();
                drop(i);
              }}
            >
              <button
                type="button"
                class="pick"
                aria-pressed={id === selected}
                onclick={() => (selectedId = id)}
              >
                <span class="thumb"><Thumbnail {id} /></span>
                <span>Image {i + 1}</span>
              </button>
              <button
                type="button"
                class="secondary"
                aria-label={`Move image ${i + 1} earlier`}
                disabled={i === 0}
                onclick={() => void move(id, moveTarget(data.memberIds, id, -1))}>↑</button
              >
              <button
                type="button"
                class="secondary"
                aria-label={`Move image ${i + 1} later`}
                disabled={i === count - 1}
                onclick={() => void move(id, moveTarget(data.memberIds, id, 1))}>↓</button
              >
              <button
                type="button"
                class="danger"
                aria-label={`Remove image ${i + 1} from the group`}
                onclick={() => void remove(id)}>Remove</button
              >
            </li>
          {/each}
        </ol>
      {:else if data.item}
        <div class="stage" {@attach swipe({ onleft: () => step(1), onright: () => step(-1) })}>
          <img src={`/items/${data.item.id}/display`} alt={imageName} />
        </div>
        <Filmstrip ids={data.memberIds} currentId={data.item.id} hrefFor={(_, i) => hrefAt(i + 1)} />
      {:else}
        <p class="empty">This group has no images yet.</p>
      {/if}
    </div>
    <aside aria-label="Group details">
      {#if data.group.description}
        <p class="description">{data.group.description}</p>
      {/if}
      {#if data.item}
        <h3>{imageName}</h3>
        <ImageMetadata item={data.item} />
      {/if}
    </aside>
  </div>
</section>

<style>
  .panel {
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
    background: var(--color-surface);
  }

  header {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: var(--space-2);
    padding: var(--space-1) var(--space-2);
    border-bottom: 1px solid var(--color-border);
  }

  h2 {
    flex: 1;
    margin: 0;
    font-size: var(--font-size-title);
  }

  nav {
    display: flex;
    align-items: center;
    gap: var(--space-1);
  }

  .position {
    min-width: 4ch;
    text-align: center;
    font-variant-numeric: tabular-nums;
    color: var(--color-text-muted);
  }

  .body {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 240px;
  }

  .main {
    min-width: 0;
  }

  .stage {
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 200px;
    padding: var(--space-2);
    background: var(--color-page);
    box-shadow: var(--shadow-inset);
    touch-action: pan-y;
  }

  img {
    display: block;
    max-width: 100%;
    max-height: calc(100vh - 160px);
    object-fit: contain;
  }

  .empty {
    margin: 0;
    padding: var(--space-3);
    color: var(--color-text-muted);
  }

  aside {
    padding: var(--space-2);
    border-left: 1px solid var(--color-border);
  }

  h3 {
    margin: 0 0 var(--space-1);
    font-size: var(--font-size-body);
    overflow-wrap: anywhere;
  }

  .description {
    margin: 0 0 var(--space-2);
    white-space: pre-wrap;
  }

  .edit-bar {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    padding: var(--space-1) var(--space-2);
    border-bottom: 1px solid var(--color-border);
  }

  .edit {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .edit li {
    display: flex;
    align-items: center;
    gap: var(--space-1);
    padding: var(--space-1) var(--space-2);
    border-bottom: 1px solid var(--color-border);
    cursor: grab;
  }

  .edit li.selected {
    background: var(--color-surface-raised);
    box-shadow: inset 2px 0 0 var(--color-accent);
  }

  .edit li.dragging {
    opacity: 0.5;
  }

  .pick {
    flex: 1;
    display: flex;
    align-items: center;
    justify-content: flex-start;
    gap: var(--space-2);
    border: 0;
    background: transparent;
    text-align: left;
  }

  .thumb {
    position: relative;
    flex: none;
    width: var(--filmstrip-size);
    height: var(--filmstrip-size);
    overflow: hidden;
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
  }

  @media (pointer: coarse) {
    .edit button {
      min-height: var(--touch-target);
      min-width: var(--touch-target);
    }

    nav button {
      min-width: var(--touch-target);
      min-height: var(--touch-target);
    }
  }

  @media (max-width: 640px) {
    .body {
      grid-template-columns: minmax(0, 1fr);
    }

    aside {
      border-left: 0;
      border-top: 1px solid var(--color-border);
    }

    img {
      max-height: 70vh;
    }
  }
</style>
