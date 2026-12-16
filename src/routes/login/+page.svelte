<script lang="ts">
	import { goto } from '$app/navigation';
	import { authClient } from '../../lib/auth-client';

	let error = $state('');

	async function signIn() {
		const res = await authClient.signIn.passkey();
		if (res?.error) error = res.error.message ?? 'Sign in failed';
		else await goto('/', { invalidateAll: true });
	}
</script>

<div class="mx-auto mt-16 max-w-xs border border-neutral-300 bg-white p-4">
	<h1 class="mb-3 text-sm font-bold">Log in</h1>
	<button class="bg-brand px-3 py-1 text-white" onclick={signIn}>Sign in with passkey</button>
	{#if error}<p class="mt-2 text-red-700">{error}</p>{/if}
	<p class="mt-3"><a class="text-brand underline" href="/setup">First time setup</a></p>
</div>
