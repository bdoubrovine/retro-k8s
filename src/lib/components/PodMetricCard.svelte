<script lang="ts">
	import type { K8sResource } from '$lib/types/k8s.js';

	interface Props {
		pod: K8sResource;
		selected: boolean;
		sparkHistory: number[];
		onhover?: (podId: string) => void;
		onleave?: (podId: string) => void;
		onnodeclick?: (nodeId: string) => void;
	}

	let { pod, selected, sparkHistory, onhover, onleave, onnodeclick }: Props = $props();

	function barColor(pct: number): string {
		return pct < 50 ? '#39ff14' : pct < 70 ? '#ffd600' : pct < 85 ? '#ff6d00' : '#ff1744';
	}

	// 5 blocks, each represents 20%
	const BLOCKS = [0, 1, 2, 3, 4];

	function blockActive(pct: number, blockIdx: number): boolean {
		return pct > blockIdx * 20;
	}

	let cpuPct = $derived(
		pod.meta.cpuLim ? Math.round(((pod.meta.cpu as number) / (pod.meta.cpuLim as number)) * 100) : 0
	);
	let ramPct = $derived(
		pod.meta.ramLim ? Math.round(((pod.meta.ram as number) / (pod.meta.ramLim as number)) * 100) : 0
	);

	let statusCls = $derived(
		pod.status === 'Running' ? 'running' : pod.status === 'Pending' ? 'pending' : 'error'
	);
	let statusLabel = $derived(
		pod.status === 'CrashLoop'
			? '\u2715 CRASH'
			: pod.status === 'Pending'
				? '\u25CC WAIT'
				: '\u25CF RUN'
	);

	let maxSpark = $derived(Math.max(...sparkHistory, 1));
</script>

<div
	class="pod-metric-card"
	class:selected
	id="pmc-{pod.id}"
	role="button"
	tabindex="0"
	onmouseenter={() => onhover?.(pod.id)}
	onmouseleave={() => onleave?.(pod.id)}
>
	<div class="pmc-header">
		<span class="pmc-name">{pod.name}</span>
		<span class="pmc-status {statusCls}">{statusLabel}</span>
	</div>
	<div class="pmc-row">
		<span class="pmc-label">CPU</span>
		<div class="pmc-blocks">
			{#each BLOCKS as b}
				<div class="pmc-block" style="background:{blockActive(cpuPct, b) ? barColor(cpuPct) : '#111'}"></div>
			{/each}
		</div>
		<span class="pmc-val" style="color:{barColor(cpuPct)}">{pod.meta.cpu}m/{pod.meta.cpuLim}m</span>
	</div>
	<div class="pmc-row">
		<span class="pmc-label">RAM</span>
		<div class="pmc-blocks">
			{#each BLOCKS as b}
				<div class="pmc-block" style="background:{blockActive(ramPct, b) ? barColor(ramPct) : '#111'}"></div>
			{/each}
		</div>
		<span class="pmc-val" style="color:{barColor(ramPct)}">{pod.meta.ram}Mi/{pod.meta.ramLim}Mi</span>
	</div>
	<div class="sparkline">
		{#each sparkHistory as v, i (i)}
			<div
				class="spark-bar"
				style="height:{Math.max(2, (v / maxSpark) * 18)}px;background:{barColor(v)}"
			></div>
		{/each}
	</div>
	<div class="pmc-meta">
		<span>&#x21BB; {pod.meta.restarts}{(pod.meta.restarts as number) > 3 ? ' \u26A0' : ''}</span>
		<span>&#x23F1; {pod.meta.age}</span>
		{#if pod.node}
			<button class="pmc-node-tag" onclick={() => onnodeclick?.(pod.node ?? '')}>
				&#x229E; {pod.node}
			</button>
		{/if}
	</div>
</div>

<style>
	.pod-metric-card {
		background: #080c12;
		border: 1px solid var(--border);
		padding: 8px;
		transition: border-color 0.2s;
	}
	.pod-metric-card:hover {
		border-color: var(--green-dim);
	}
	.pod-metric-card.selected {
		border-color: var(--cyan);
		box-shadow: 0 0 10px rgba(0, 229, 255, 0.1);
	}
	.pmc-header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		margin-bottom: 6px;
	}
	.pmc-name {
		font-family: 'Press Start 2P', monospace;
		font-size: 6px;
		color: var(--green);
		max-width: 140px;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.pmc-status {
		font-family: 'Press Start 2P', monospace;
		font-size: 5px;
		padding: 1px 4px;
	}
	.pmc-status.running {
		color: var(--green);
		background: rgba(57, 255, 20, 0.1);
	}
	.pmc-status.pending {
		color: var(--yellow);
		background: rgba(255, 214, 0, 0.1);
	}
	.pmc-status.error {
		color: var(--red);
		background: rgba(255, 23, 68, 0.1);
	}
	.pmc-row {
		display: flex;
		align-items: center;
		gap: 4px;
		margin-bottom: 3px;
	}
	.pmc-label {
		width: 24px;
		font-family: 'Press Start 2P', monospace;
		font-size: 5px;
		color: #556;
	}
	.pmc-blocks {
		flex: 1;
		display: flex;
		gap: 2px;
		height: 6px;
	}
	.pmc-block {
		flex: 1;
		transition: background 0.5s;
	}
	.pmc-val {
		width: 48px;
		text-align: right;
		font-size: 8px;
		font-family: 'Share Tech Mono', monospace;
	}
	.sparkline {
		margin-top: 4px;
		height: 20px;
		display: flex;
		align-items: flex-end;
		gap: 1px;
	}
	.spark-bar {
		flex: 1;
		opacity: 0.5;
		min-width: 2px;
		transition: height 0.3s;
	}
	.pmc-meta {
		display: flex;
		justify-content: space-between;
		font-size: 8px;
		color: #445;
		margin-top: 4px;
		padding-top: 4px;
		border-top: 1px solid rgba(255, 255, 255, 0.04);
	}
	.pmc-node-tag {
		font-family: 'Press Start 2P', monospace;
		font-size: 5px;
		color: var(--blue);
		background: rgba(68, 138, 255, 0.1);
		padding: 1px 4px;
		cursor: pointer;
		border: none;
	}
	.pmc-node-tag:hover {
		background: rgba(68, 138, 255, 0.2);
	}
</style>
