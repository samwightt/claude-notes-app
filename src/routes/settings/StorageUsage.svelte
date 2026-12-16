<script lang="ts">
  import { formatBytes } from "#lib/detail/metadata.js";

  type Part = { count: number; bytes: number };
  type Usage = { originals: Part; displays: Part; thumbnails: Part; totalBytes: number };

  let { usage }: { usage: Usage } = $props();

  const rows = $derived([
    { label: "Originals", part: usage.originals },
    { label: "Display copies", part: usage.displays },
    { label: "Thumbnails", part: usage.thumbnails },
  ]);
  const files = (count: number) => `${count} ${count === 1 ? "file" : "files"}`;
</script>

<p class="total">
  <strong>{formatBytes(usage.totalBytes)}</strong> used by your library
</p>
<table>
  <thead>
    <tr>
      <th>Kind</th>
      <th>Files</th>
      <th>Size</th>
    </tr>
  </thead>
  <tbody>
    {#each rows as { label, part } (label)}
      <tr>
        <td>{label}</td>
        <td>{files(part.count)}</td>
        <td>{formatBytes(part.bytes)}</td>
      </tr>
    {/each}
  </tbody>
</table>

<style>
  .total {
    margin: 0 0 var(--space-2);
  }

  table {
    width: 100%;
    border-collapse: collapse;
  }

  th,
  td {
    padding: var(--space-1) var(--space-2);
    text-align: left;
    border-bottom: 1px solid var(--color-border);
  }
</style>
