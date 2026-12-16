<script lang="ts">
  import { page } from "$app/state";
  import { invalidateAll } from "$app/navigation";
  import ErrorPanel from "#lib/layout/ErrorPanel.svelte";
</script>

<svelte:head><title>{page.status} · Magpie</title></svelte:head>

<ErrorPanel status={page.status} detail={page.error?.message} onretry={() => void invalidateAll()} />
