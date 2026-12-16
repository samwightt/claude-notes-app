<script lang="ts">
	import '../app.css';
	let { children } = $props();
</script>

<header class="bg-brand px-4 py-2 text-sm font-bold text-white">notes-app</header>
<main class="mx-auto max-w-5xl p-3">
	{@render children()}
</main>
