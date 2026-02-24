<script lang="ts">
	import type { K8sResource, K8sConnection } from '$lib/types/k8s.js';
	import { RES_TYPES } from '$lib/constants/resource-types.js';

	interface Props {
		resource: K8sResource | null;
		connections: K8sConnection[];
		x: number;
		y: number;
	}

	let { resource, connections, x, y }: Props = $props();

	let visible = $derived(resource !== null);

	let connCount = $derived(
		resource
			? connections.filter((c) => c.from === resource.id || c.to === resource.id).length
			: 0
	);

	let resType = $derived(resource ? RES_TYPES[resource.type] : null);

	let metaEntries = $derived(
		resource
			? Object.entries(resource.meta).filter(([k]) => !['cpu', 'cpuLim', 'ram', 'ramLim', 'targetKind', 'targetName'].includes(k))
			: []
	);
</script>

<div class="tooltip" class:visible style="left:{x + 15}px;top:{y - 10}px">
	{#if resource && resType}
		<div class="tt-title" style="color:{resType.color}">
			{resType.icon}
			{resource.name}
		</div>
		<div class="tt-row">
			<span class="tt-key">Type</span>
			<span class="tt-val">{resType.label}</span>
		</div>
		{#if resource.node}
			<div class="tt-row">
				<span class="tt-key">Node</span>
				<span class="tt-val" style="color:var(--blue)">{resource.node}</span>
			</div>
		{/if}
		{#if resource.status}
			<div class="tt-row">
				<span class="tt-key">Status</span>
				<span
					class="tt-val"
					style="color:{resource.status === 'Running'
						? 'var(--green)'
						: resource.status === 'Pending'
							? 'var(--yellow)'
							: 'var(--red)'}">{resource.status}</span
				>
			</div>
		{/if}
		{#each metaEntries as [key, val]}
			<div class="tt-row">
				<span class="tt-key">{key}</span>
				<span class="tt-val">{val}</span>
			</div>
		{/each}
		{#if connCount > 0}
			<div class="tt-conn">{connCount} connection{connCount > 1 ? 's' : ''}</div>
		{/if}
	{/if}
</div>

<style>
	.tooltip {
		display: none;
		position: fixed;
		background: #0d1320;
		border: var(--pixel) solid var(--cyan);
		padding: 10px;
		font-size: 9px;
		z-index: 1000;
		pointer-events: none;
		min-width: 180px;
		max-width: 260px;
		box-shadow: 0 0 20px rgba(0, 229, 255, 0.15);
	}
	.tooltip.visible {
		display: block;
	}
	.tt-title {
		font-family: 'Press Start 2P', monospace;
		font-size: 7px;
		margin-bottom: 6px;
	}
	.tt-row {
		display: flex;
		justify-content: space-between;
		padding: 2px 0;
	}
	.tt-key {
		color: #667;
	}
	.tt-val {
		color: var(--white);
	}
	.tt-conn {
		margin-top: 4px;
		padding-top: 4px;
		border-top: 1px solid #223;
		font-size: 8px;
		color: #556;
	}
</style>
