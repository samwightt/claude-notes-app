<script lang="ts">
  import JobStatus from "#lib/status/JobStatus.svelte";

  let { data, form } = $props();
</script>

<svelte:head><title>Job status · Magpie</title></svelte:head>

<JobStatus
  workerStarted={data.workerStarted}
  counts={data.counts}
  runs={data.runs}
  failures={data.failures}
  retried={form && "retried" in form ? form.retried : null}
/>
