<script lang="ts">
	import type { K8sResource, NodeMetrics } from '$lib/types/k8s.js';

	interface Props {
		namespace: string;
		resources: K8sResource[];
		nodeMetrics: NodeMetrics[];
	}

	let { namespace, resources, nodeMetrics }: Props = $props();

	let podCount = $derived(resources.filter((r) => r.type === 'pod').length);
	let svcCount = $derived(resources.filter((r) => r.type === 'service').length);
	let ingCount = $derived(
		resources.filter((r) => r.type === 'ingress' || r.type === 'ingressroute').length
	);
	let pvcCount = $derived(resources.filter((r) => r.type === 'pvc').length);

	let totalCpu = $derived.by(() => {
		const pods = resources.filter((r) => r.type === 'pod');
		const total = pods.reduce((a, p) => a + ((p.meta.cpu as number) || 0), 0);
		return (total / 1000).toFixed(1) + 'c';
	});

	let totalRam = $derived.by(() => {
		const pods = resources.filter((r) => r.type === 'pod');
		const total = pods.reduce((a, p) => a + ((p.meta.ram as number) || 0), 0);
		return (total / 1024).toFixed(1) + 'Gi';
	});
</script>

<div class="header">
	<div class="header-left">
		<div class="header-title">&#x2B21; NAMESPACE MAP</div>
		<div class="ns-badge">&#x1F3ED; {namespace}</div>
	</div>
	<div class="header-metrics">
		<div class="hm"><div class="pulse-dot"></div><span class="live-text">LIVE</span></div>
		<div class="hm">
			<span class="hm-label">PODS</span><span class="hm-val green">{podCount}</span>
		</div>
		<div class="hm">
			<span class="hm-label">SVC</span><span class="hm-val cyan">{svcCount}</span>
		</div>
		<div class="hm">
			<span class="hm-label">ING</span><span class="hm-val magenta">{ingCount}</span>
		</div>
		<div class="hm">
			<span class="hm-label">PVC</span><span class="hm-val orange">{pvcCount}</span>
		</div>
		<div class="hm">
			<span class="hm-label">CPU</span><span class="hm-val yellow">{totalCpu}</span>
		</div>
		<div class="hm">
			<span class="hm-label">RAM</span><span class="hm-val yellow">{totalRam}</span>
		</div>
	</div>
</div>

<style>
	.header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 8px 16px;
		border-bottom: var(--pixel) solid var(--cyan-dim);
		background: linear-gradient(180deg, #080e1a 0%, var(--bg) 100%);
		height: 44px;
		z-index: 10;
		position: relative;
	}
	.header-left {
		display: flex;
		align-items: center;
		gap: 12px;
	}
	.header-title {
		font-family: 'Press Start 2P', monospace;
		font-size: 10px;
		color: var(--cyan);
		text-shadow: 0 0 10px rgba(0, 229, 255, 0.4);
		letter-spacing: 1px;
	}
	.ns-badge {
		font-family: 'Press Start 2P', monospace;
		font-size: 8px;
		color: var(--green);
		background: rgba(57, 255, 20, 0.1);
		border: 1px solid var(--green-dim);
		padding: 3px 8px;
		text-shadow: 0 0 6px rgba(57, 255, 20, 0.3);
	}
	.header-metrics {
		display: flex;
		gap: 16px;
		font-family: 'Press Start 2P', monospace;
		font-size: 7px;
	}
	.hm {
		display: flex;
		align-items: center;
		gap: 5px;
	}
	.hm-label {
		color: #445;
	}
	.hm-val.green {
		color: var(--green);
	}
	.hm-val.cyan {
		color: var(--cyan);
	}
	.hm-val.magenta {
		color: var(--magenta);
	}
	.hm-val.orange {
		color: var(--orange);
	}
	.hm-val.yellow {
		color: var(--yellow);
	}
	.live-text {
		color: var(--green);
	}
	.pulse-dot {
		width: 6px;
		height: 6px;
		background: var(--green);
		box-shadow: 0 0 6px var(--green);
		animation: pulse 2s ease-in-out infinite;
	}
	@keyframes pulse {
		0%,
		100% {
			opacity: 1;
		}
		50% {
			opacity: 0.3;
		}
	}
</style>
