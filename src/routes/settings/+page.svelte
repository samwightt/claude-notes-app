<script lang="ts">
  import SettingsSection from "./SettingsSection.svelte";

  const sections = [
    { id: "appearance", title: "Appearance" },
    { id: "passkeys", title: "Passkeys" },
  ];
</script>

<svelte:head><title>Settings · Magpie</title></svelte:head>

<h1>Settings</h1>

<nav aria-label="Settings sections">
  {#each sections as section (section.id)}
    <a href="#{section.id}">{section.title}</a>
  {/each}
</nav>

<div class="sections">
  {#each sections as section (section.id)}
    <SettingsSection id={section.id} title={section.title} />
  {/each}
</div>

<style>
  h1 {
    margin: 0 0 var(--space-2);
    font-size: var(--font-size-large);
  }

  nav {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    margin-bottom: var(--space-2);
  }

  nav a {
    display: inline-flex;
    align-items: center;
    min-height: var(--touch-target);
    padding: 0 var(--space-2);
  }

  .sections {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }
</style>
