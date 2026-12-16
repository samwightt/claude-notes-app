<script lang="ts">
  import { enhance } from "$app/forms";
  import SettingsSection from "../../routes/settings/SettingsSection.svelte";

  type Counts = {
    task: string;
    label: string;
    queued: number;
    running: number;
    failed: number;
    exhausted: number;
  };
  type Run = {
    task: string;
    label: string;
    ranAt: string | null;
    ok: boolean | null;
    summary: string | null;
    error: string | null;
  };
  type Failure = {
    itemId: string;
    kind: "thumbnail" | "ocr" | "link" | "hash";
    name: string | null;
    error: string;
    at: string | null;
  };
  type Props = {
    counts: Counts[];
    runs: Run[];
    failures: Failure[];
    retried?: number | null;
    workerStarted?: boolean;
  };

  let { counts, runs, failures, retried = null, workerStarted = true }: Props = $props();

  const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });
  const kindLabel = {
    thumbnail: "Thumbnail",
    ocr: "Text recognition",
    link: "Link fetch",
    hash: "Duplicate hashing",
  } as const;
  const when = (iso: string | null) => (iso ? dateFormat.format(new Date(iso)) : "Never");
</script>

<h1>Job status</h1>
<p class="back"><a href="/settings">Back to settings</a></p>

<div class="sections">
  <SettingsSection id="queue" title="Background jobs">
    {#if !workerStarted}
      <p class="hint" role="status">
        The background worker has not started yet, so job counts are unavailable.
      </p>
    {:else}
    <table>
      <thead>
        <tr>
          <th scope="col">Task</th>
          <th scope="col">Queued</th>
          <th scope="col">Running</th>
          <th scope="col">Failed</th>
          <th scope="col">Exhausted</th>
        </tr>
      </thead>
      <tbody>
        {#each counts as row (row.task)}
          <tr>
            <th scope="row">{row.label}</th>
            <td>{row.queued}</td>
            <td>{row.running}</td>
            <td class:bad={row.failed > 0}>{row.failed}</td>
            <td class:bad={row.exhausted > 0}>{row.exhausted}</td>
          </tr>
        {/each}
      </tbody>
    </table>
    <p class="hint">
      Failed jobs are waiting to retry on their own. Exhausted jobs ran out of attempts.
    </p>
    {/if}
  </SettingsSection>

  <SettingsSection id="sweeps" title="Periodic sweeps">
    <table>
      <thead>
        <tr>
          <th scope="col">Sweep</th>
          <th scope="col">Last run</th>
          <th scope="col">Outcome</th>
        </tr>
      </thead>
      <tbody>
        {#each runs as run (run.task)}
          <tr>
            <th scope="row">{run.label}</th>
            <td>{when(run.ranAt)}</td>
            <td class:bad={run.ok === false}>
              {#if run.ok === null}
                Not run yet
              {:else if run.ok}
                {run.summary ?? "Done"}
              {:else}
                Failed: {run.error}
              {/if}
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
  </SettingsSection>

  <SettingsSection id="failures" title="Failed items">
    {#if retried !== null}
      <p class="notice" role="status">
        {retried === 1 ? "Queued 1 item for retry." : `Queued ${retried} items for retry.`}
      </p>
    {/if}
    {#if failures.length === 0}
      <p class="empty">No failed items.</p>
    {:else}
      <form method="POST" action="?/retryAll" use:enhance>
        <button type="submit">Retry all failed</button>
      </form>
      <ul>
        {#each failures as failure (`${failure.kind}:${failure.itemId}`)}
          <li>
            <div class="what">
              {#if failure.kind === "link"}
                <span class="name">{failure.name ?? "Untitled link"}</span>
              {:else}
                <a href="/items/{failure.itemId}">{failure.name ?? "Untitled item"}</a>
              {/if}
              <span class="kind">{kindLabel[failure.kind]}</span>
              <span class="when">{when(failure.at)}</span>
              <p class="error">{failure.error}</p>
            </div>
            <form method="POST" action="?/retry" use:enhance>
              <input type="hidden" name="itemId" value={failure.itemId} />
              <input type="hidden" name="kind" value={failure.kind} />
              <button type="submit" class="secondary">Retry</button>
            </form>
          </li>
        {/each}
      </ul>
    {/if}
  </SettingsSection>
</div>

<style>
  h1 {
    margin: 0 0 var(--space-2);
    font-size: var(--font-size-large);
  }

  .back {
    margin: 0 0 var(--space-2);
  }

  .sections {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }

  table {
    width: 100%;
    border-collapse: collapse;
  }

  th,
  td {
    padding: var(--space-1) var(--space-2);
    border-bottom: 1px solid var(--color-border);
    text-align: left;
  }

  thead th {
    color: var(--color-text-muted);
    font-size: var(--font-size-small);
    font-weight: normal;
  }

  tbody th {
    font-weight: normal;
  }

  .bad {
    color: var(--color-error);
  }

  .hint,
  .empty,
  .when {
    color: var(--color-text-muted);
  }

  .hint {
    margin: var(--space-2) 0 0;
    font-size: var(--font-size-small);
  }

  .notice {
    margin: 0 0 var(--space-2);
  }

  ul {
    margin: var(--space-2) 0 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: var(--space-3);
    padding: var(--space-2) 0;
    border-bottom: 1px solid var(--color-border);
  }

  .what {
    min-width: 0;
  }

  .kind {
    margin: 0 var(--space-2);
  }

  .error {
    margin: var(--space-1) 0 0;
    overflow-wrap: anywhere;
    color: var(--color-error);
    font-size: var(--font-size-small);
  }
</style>
