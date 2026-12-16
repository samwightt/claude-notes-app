<script lang="ts">
  import { enhance } from "$app/forms";

  let { form } = $props();
</script>

<section class="panel">
  <h2>Invite a user</h2>
  <div class="body">
    <p>An invite link lets one person create an account. It works once and expires in 7 days.</p>
    <form method="POST" use:enhance>
      <button>Create invite link</button>
    </form>
    {#if form?.link}
      <p>Copy this link now. It is not shown again.</p>
      <input readonly value={form.link} onfocus={(e) => e.currentTarget.select()} />
    {/if}
  </div>
</section>

<style>
  .panel {
    max-width: 480px;
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
    background: var(--color-surface);
  }

  h2 {
    margin: 0;
    padding: var(--space-1) var(--space-2);
    background: var(--gradient-bar);
    border-bottom: 1px solid var(--color-border);
    border-radius: var(--radius) var(--radius) 0 0;
    font-size: var(--font-size);
  }

  .body {
    padding: var(--space-3);
  }

  input {
    display: block;
    width: 100%;
    box-sizing: border-box;
    padding: var(--space-1);
  }
</style>
