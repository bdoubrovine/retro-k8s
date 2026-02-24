<script lang="ts">
	import type { K8sNode } from '$lib/types/k8s.js';

	interface Props {
		node: K8sNode;
		highlighted: boolean;
		onpodhover?: (podId: string) => void;
		onpodleave?: (podId: string) => void;
	}

	let { node, highlighted, onpodhover, onpodleave }: Props = $props();

	function barColor(pct: number): string {
		return pct < 50 ? '#39ff14' : pct < 70 ? '#ffd600' : pct < 85 ? '#ff6d00' : '#ff1744';
	}

	function podColor(status: string): string {
		if (status === 'Running') return 'var(--green)';
		if (status === 'Pending') return 'var(--yellow)';
		return 'var(--red)';
	}
</script>

<div class="node-card" class:highlight={highlighted} id="nc-{node.id}">
	<div class="node-card-header">
		<span class="node-card-name">{node.id}</span>
		<span
			class="node-card-role"
			style="color:{node.role === 'control-plane'
				? 'var(--purple)'
				: 'var(--blue)'};background:{node.role === 'control-plane'
				? 'rgba(179,136,255,0.1)'
				: 'rgba(68,138,255,0.1)'}"
		>
			{node.role.toUpperCase()}
		</span>
	</div>
	<div class="bar-mini-row">
		<span class="bar-mini-label">CPU</span>
		<div class="bar-mini">
			<div class="bar-mini-fill" style="width:{node.cpu}%;background:{barColor(node.cpu)}"></div>
		</div>
		<span class="bar-mini-pct" style="color:{barColor(node.cpu)}">{node.cpu}%</span>
	</div>
	<div class="bar-mini-row">
		<span class="bar-mini-label">RAM</span>
		<div class="bar-mini">
			<div class="bar-mini-fill" style="width:{node.ram}%;background:{barColor(node.ram)}"></div>
		</div>
		<span class="bar-mini-pct" style="color:{barColor(node.ram)}">{node.ram}%</span>
	</div>
	<div class="node-pods-strip">
		{#each node.pods as pod (pod.id)}
			<div
				class="node-pod-dot"
				style="background:{podColor(pod.status)};box-shadow:0 0 3px {podColor(pod.status)}"
				title={pod.name}
				role="button"
				tabindex="0"
				onmouseenter={() => onpodhover?.(pod.id)}
				onmouseleave={() => onpodleave?.(pod.id)}
			></div>
		{/each}
	</div>
</div>

<style>
	.node-card {
		background: #080c12;
		border: 1px solid var(--border);
		padding: 8px;
		margin-bottom: 6px;
	}
	.node-card.highlight {
		border-color: var(--cyan-dim);
		box-shadow: 0 0 8px rgba(0, 229, 255, 0.1);
	}
	.node-card-header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		margin-bottom: 6px;
	}
	.node-card-name {
		font-family: 'Press Start 2P', monospace;
		font-size: 6px;
		color: var(--cyan);
	}
	.node-card-role {
		font-family: 'Press Start 2P', monospace;
		font-size: 5px;
		padding: 1px 4px;
	}
	.bar-mini-row {
		display: flex;
		align-items: center;
		gap: 4px;
		font-size: 8px;
		margin-bottom: 2px;
	}
	.bar-mini-label {
		width: 20px;
		font-family: 'Press Start 2P', monospace;
		font-size: 5px;
		color: #556;
	}
	.bar-mini {
		flex: 1;
		height: 4px;
		background: #111;
	}
	.bar-mini-fill {
		height: 100%;
		transition: width 1s;
	}
	.bar-mini-pct {
		width: 22px;
		text-align: right;
		font-family: 'Press Start 2P', monospace;
		font-size: 5px;
	}
	.node-pods-strip {
		display: flex;
		flex-wrap: wrap;
		gap: 2px;
		margin-top: 4px;
	}
	.node-pod-dot {
		width: 8px;
		height: 8px;
		cursor: pointer;
		transition: transform 0.1s;
	}
	.node-pod-dot:hover {
		transform: scale(1.8);
		z-index: 5;
	}
</style>
