<script lang="ts">
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import OnThisDay from "#lib/memories/OnThisDay.svelte";
  import type { MemoryField } from "#lib/memories/on-this-day.js";

  let { data } = $props();

  const tzNow = () => -new Date().getTimezoneOffset();

  function hrefFor(field: MemoryField, tz = data.hasTz ? data.tz : tzNow()) {
    const params = new URLSearchParams(page.url.search);
    params.set("tz", String(tz));
    if (field === "uploaded") params.delete("field");
    else params.set("field", field);
    return `?${params}`;
  }

  onMount(() => {
    if (!data.hasTz) void goto(hrefFor(data.field, tzNow()), { replaceState: true });
  });
</script>

<svelte:head><title>On this day</title></svelte:head>

<OnThisDay groups={data.groups} field={data.field} fieldHref={(field) => hrefFor(field)} />
