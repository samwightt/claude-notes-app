<script lang="ts">
  import { formatDate } from "#lib/format-date.js";
  import type { DetailItem } from "./types.js";
  import {
    dateSourceLabel,
    formatBytes,
    formatCamera,
    formatLocation,
    resolveDate,
  } from "./metadata.js";

  let { item }: { item: DetailItem } = $props();

  const when = $derived(resolveDate(item));
  const camera = $derived(formatCamera(item.cameraMake, item.cameraModel));
  const location = $derived(formatLocation(item.latitude, item.longitude));
</script>

<dl>
  <dt class="field-label">Date</dt>
  <dd>
    <time datetime={when.date.toISOString()}>{formatDate("long", when.date)}</time>
    <span class="source">{dateSourceLabel[when.source]}</span>
  </dd>
  {#if location}
    <dt class="field-label">Location</dt>
    <dd>{location}</dd>
  {/if}
  {#if camera}
    <dt class="field-label">Camera</dt>
    <dd>{camera}</dd>
  {/if}
  {#if item.originalName}
    <dt class="field-label">File name</dt>
    <dd class="file">{item.originalName}</dd>
  {/if}
  {#if item.mimeType}
    <dt class="field-label">Type</dt>
    <dd>{item.mimeType}</dd>
  {/if}
  {#if item.sizeBytes !== null}
    <dt class="field-label">Size</dt>
    <dd>{formatBytes(item.sizeBytes)}</dd>
  {/if}
</dl>

<style>
  dl {
    margin: 0;
  }

  dt {
    margin-top: var(--space-2);
  }

  dt:first-child {
    margin-top: 0;
  }

  dd {
    margin: 0;
  }

  .source {
    display: block;
    color: var(--color-text-muted);
  }

  .file {
    overflow-wrap: anywhere;
  }
</style>
