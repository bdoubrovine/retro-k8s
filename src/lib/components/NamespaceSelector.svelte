<script lang="ts">
	import { goto } from '$app/navigation';

	interface Props {
		namespaces: string[];
		selected: string;
	}

	let { namespaces, selected }: Props = $props();

	function onChange(e: Event) {
		const target = e.target as HTMLSelectElement;
		goto(`?ns=${target.value}`);
	}
</script>

<select class="ns-select" value={selected} onchange={onChange}>
	{#each namespaces as ns}
		<option value={ns}>{ns}</option>
	{/each}
</select>

<style>
	.ns-select {
		width: 100%;
		max-width: 100%;
		font-family: 'Press Start 2P', monospace;
		font-size: 7px;
		background: var(--bg);
		color: var(--cyan);
		border: 1px solid var(--cyan-dim);
		padding: 4px 8px;
		cursor: pointer;
		outline: none;
		text-overflow: ellipsis;
		overflow: hidden;
	}
	.ns-select:hover {
		border-color: var(--cyan);
		box-shadow: 0 0 6px rgba(0, 229, 255, 0.2);
	}
	.ns-select option {
		background: var(--bg);
		color: var(--white);
	}
</style>
