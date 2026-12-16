<script lang="ts">
	import { goto } from '$app/navigation';
	import { authClient } from '../../lib/auth-client';

	let email = $state('');
	let password = $state('');
	let error = $state('');

	async function setup(e: SubmitEvent) {
		e.preventDefault();
		const up = await authClient.signUp.email({ email, password, name: email });
		if (up.error) return (error = up.error.message ?? 'Sign up failed');
		const pk = await authClient.passkey.addPasskey({ name: 'Magpie' });
		if (pk?.error) return (error = pk.error.message ?? 'Passkey registration failed');
		await goto('/', { invalidateAll: true });
	}
</script>

<form class="mx-auto mt-16 max-w-xs border border-neutral-300 bg-white p-4" onsubmit={setup}>
	<h1 class="mb-3 text-sm font-bold">Create your account</h1>
	<p class="mb-2">Only the first account can be created. A passkey is registered next.</p>
	<input class="mb-2 block w-full border p-1" type="email" placeholder="Email" bind:value={email} required />
	<input class="mb-2 block w-full border p-1" type="password" placeholder="Password" minlength="8" bind:value={password} required />
	<button class="bg-brand px-3 py-1 text-white">Create and add passkey</button>
	{#if error}<p class="mt-2 text-red-700">{error}</p>{/if}
</form>
