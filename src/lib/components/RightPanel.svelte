<script lang="ts">
	import type { K8sResource } from '$lib/types/k8s.js';
	import PodMetricCard from './PodMetricCard.svelte';

	interface Props {
		resources: K8sResource[];
		highlightedId: string;
		sparkHistory: Record<string, number[]>;
		podSearch: string;
		onpodsearchchange?: (val: string) => void;
		onpodhover?: (podId: string) => void;
		onpodleave?: (podId: string) => void;
		onnodeclick?: (nodeId: string) => void;
	}

	let { resources, highlightedId, sparkHistory, podSearch, onpodsearchchange, onpodhover, onpodleave, onnodeclick }: Props =
		$props();

	let allPods = $derived(resources.filter((r) => r.type === 'pod'));
	let pods = $derived(
		podSearch
			? allPods.filter((p) => p.name.toLowerCase().includes(podSearch.toLowerCase()))
			: allPods
	);
</script>

<div class="right-panel">
	<div class="panel-title">
		&#x25B6; POD METRICS <span class="blink green-dot">&#x25CF;</span>
	</div>
	<div class="pod-search-row">
		<input
			class="pod-search"
			type="text"
			placeholder="&#x1F50D; filter pods..."
			value={podSearch}
			oninput={(e) => onpodsearchchange?.(e.currentTarget.value)}
		/>
		<span class="pod-count">{pods.length}/{allPods.length}</span>
	</div>
	{#each pods as pod (pod.id)}
		<PodMetricCard
			{pod}
			selected={highlightedId === pod.id}
			sparkHistory={sparkHistory[pod.id] ?? []}
			onhover={onpodhover}
			onleave={onpodleave}
			{onnodeclick}
		/>
	{/each}
</div>

<style>
	.right-panel {
		background: var(--bg-panel);
		border-left: var(--pixel) solid var(--border);
		padding: 10px;
		overflow-y: auto;
		display: flex;
		flex-direction: column;
		gap: 8px;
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
	.pod-search-row {
		display: flex;
		align-items: center;
		gap: 6px;
	}
	.pod-search {
		flex: 1;
		background: rgba(0, 229, 255, 0.05);
		border: 1px solid var(--cyan-dim);
		color: var(--white);
		font-family: 'Share Tech Mono', monospace;
		font-size: 10px;
		padding: 4px 6px;
		outline: none;
		transition: border-color 0.15s;
	}
	.pod-search:focus {
		border-color: var(--cyan);
	}
	.pod-search::placeholder {
		color: #445;
	}
	.pod-count {
		font-family: 'Press Start 2P', monospace;
		font-size: 6px;
		color: var(--cyan);
		white-space: nowrap;
	}
	.green-dot {
		color: var(--green);
	}
	.blink {
		animation: blink 1s step-end infinite;
	}
	@keyframes blink {
		50% {
			opacity: 0;
		}
	}
</style>
