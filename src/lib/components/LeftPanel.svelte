<script lang="ts">
	import type { K8sResource, K8sNode } from '$lib/types/k8s.js';
	import { RES_TYPES, CONN_TYPES } from '$lib/constants/resource-types.js';
	import NodeCard from './NodeCard.svelte';
	import NamespaceSelector from './NamespaceSelector.svelte';

	interface Props {
		resources: K8sResource[];
		nodes: K8sNode[];
		namespaces: string[];
		selectedNs: string;
		highlightedNodeId: string;
		connFilters: Record<string, boolean>;
		onconnfiltertoggle?: (type: string) => void;
		onpodhover?: (podId: string) => void;
		onpodleave?: (podId: string) => void;
	}

	let { resources, nodes, namespaces, selectedNs, highlightedNodeId, connFilters, onconnfiltertoggle, onpodhover, onpodleave }: Props = $props();

	let typeCounts = $derived(
		Object.entries(RES_TYPES).map(([type, info]) => ({
			type,
			...info,
			count: resources.filter((r) => r.type === type).length
		})).filter(t => t.count > 0)
	);
</script>

<div class="left-panel">
	<div>
		<div class="panel-title">&#x25B6; NAMESPACE</div>
		<NamespaceSelector {namespaces} selected={selectedNs} />
	</div>
	<div>
		<div class="panel-title">&#x25B6; LEGEND</div>
		{#each typeCounts as t (t.type)}
			<div class="legend-item">
				<span style="color:{t.color};font-size:14px">{t.icon}</span>
				<span>{t.label}</span>
				<span class="legend-count" style="color:{t.color}">{t.count}</span>
			</div>
		{/each}
	</div>
	<div>
		<div class="panel-title">&#x25B6; CONNECTIONS</div>
		{#each CONN_TYPES as ct (ct.type)}
			<button
				class="conn-toggle"
				class:conn-off={!connFilters[ct.type]}
				onclick={() => onconnfiltertoggle?.(ct.type)}
			>
				<svg width="24" height="8">
					<line
						x1="0"
						y1="4"
						x2="24"
						y2="4"
						stroke={ct.color}
						stroke-width="1.5"
						stroke-dasharray={ct.dash}
						opacity={connFilters[ct.type] ? 0.7 : 0.2}
					/>
				</svg>
				<span class="conn-label">{ct.label}</span>
				<span class="conn-indicator" style="color:{ct.color}">{connFilters[ct.type] ? 'ON' : 'OFF'}</span>
			</button>
		{/each}
	</div>
	<div>
		<div class="panel-title">&#x25B6; NODES ALLOCATION</div>
		{#each nodes as node (node.id)}
			<NodeCard {node} highlighted={highlightedNodeId === node.id} {onpodhover} {onpodleave} />
		{/each}
	</div>
</div>

<style>
	.left-panel {
		background: var(--bg-panel);
		border-right: var(--pixel) solid var(--border);
		padding: 10px;
		overflow-y: auto;
		display: flex;
		flex-direction: column;
		gap: 12px;
	}
	.panel-title {
		font-family: 'Press Start 2P', monospace;
		font-size: 7px;
		color: var(--cyan);
		margin-bottom: 6px;
		padding-bottom: 4px;
		border-bottom: 1px solid var(--cyan-dim);
		text-shadow: 0 0 6px rgba(0, 229, 255, 0.2);
		letter-spacing: 1px;
	}
	.legend-item {
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 4px 0;
		font-size: 10px;
	}
	.legend-count {
		margin-left: auto;
		font-family: 'Press Start 2P', monospace;
		font-size: 7px;
	}
	.conn-toggle {
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 4px 4px;
		font-size: 10px;
		background: none;
		border: 1px solid transparent;
		color: var(--white);
		cursor: pointer;
		width: 100%;
		font-family: inherit;
		transition: opacity 0.15s;
	}
	.conn-toggle:hover {
		border-color: var(--cyan-dim);
		background: rgba(0, 229, 255, 0.04);
	}
	.conn-toggle.conn-off {
		opacity: 0.4;
	}
	.conn-label {
		font-size: 9px;
	}
	.conn-indicator {
		margin-left: auto;
		font-family: 'Press Start 2P', monospace;
		font-size: 5px;
		opacity: 0.7;
	}
</style>
