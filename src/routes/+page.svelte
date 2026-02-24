<script lang="ts">
	import { navigating } from '$app/stores';
	import Header from '$lib/components/Header.svelte';
	import LeftPanel from '$lib/components/LeftPanel.svelte';
	import ResourceMap from '$lib/components/ResourceMap.svelte';
	import RightPanel from '$lib/components/RightPanel.svelte';
	import Tooltip from '$lib/components/Tooltip.svelte';
	import KubectlStats from '$lib/components/KubectlStats.svelte';
	import type { K8sResource, NamespaceData } from '$lib/types/k8s.js';

	let { data } = $props();

	// Mutable live state — synced from SSR `data` via $effect, then updated by polling
	let resources: NamespaceData['resources'] = $state([]);
	let connections: NamespaceData['connections'] = $state([]);
	let nodes: NamespaceData['nodes'] = $state([]);
	let layoutResult: NamespaceData['layout'] = $state({ positions: {}, width: 900, height: 700 });
	let podMetrics: NamespaceData['podMetrics'] = $state([]);
	let nodeMetrics: NamespaceData['nodeMetrics'] = $state([]);
	let currentNs: string = $state('');

	let highlightedId: string = $state('');
	let highlightedNodeId: string = $state('');
	let tooltipResource: K8sResource | null = $state(null);
	let tooltipX: number = $state(0);
	let tooltipY: number = $state(0);
	let sparkHistory: Record<string, number[]> = $state({});

	// Connection type filter — configmap & secret OFF by default to reduce clutter
	let connFilters: Record<string, boolean> = $state({
		service: true,
		ingress: true,
		volume: true,
		configmap: false,
		secret: false
	});

	let filteredConnections = $derived(
		connections.filter((c) => connFilters[c.type])
	);

	// Pod search filter
	let podSearch: string = $state('');

	// Navigation loading state — subscribe to store for proper null detection
	let isNavigating = $state(false);
	let targetNs = $state('');

	$effect(() => {
		const unsub = navigating.subscribe((nav) => {
			isNavigating = !!nav;
			targetNs = nav?.to?.url.searchParams.get('ns') ?? '';
		});
		return unsub;
	});

	// Sync from SSR data when namespace changes via navigation
	$effect(() => {
		const incoming = data.nsData;
		resources = incoming.resources;
		connections = incoming.connections;
		nodes = incoming.nodes;
		layoutResult = incoming.layout;
		podMetrics = incoming.podMetrics;
		nodeMetrics = incoming.nodeMetrics;
		currentNs = incoming.namespace;
		sparkHistory = {};
	});

	// Initialize sparkHistory from initial data
	$effect(() => {
		for (const pod of resources.filter((r) => r.type === 'pod')) {
			if (!sparkHistory[pod.id]) {
				const cpuPct = pod.meta.cpuLim
					? Math.round(((pod.meta.cpu as number) / (pod.meta.cpuLim as number)) * 100)
					: 0;
				sparkHistory[pod.id] = [cpuPct];
			}
		}
	});

	// Metrics polling (3s) — immediate first poll then interval
	$effect(() => {
		const ns = currentNs;

		async function pollMetrics() {
			try {
				const res = await fetch(`/api/namespaces/${ns}/metrics`);
				if (!res.ok) return;
				const metricsData = await res.json();

				for (const pm of metricsData.podMetrics) {
					const pod = resources.find((r) => r.type === 'pod' && r.name === pm.name);
					if (!pod) continue;
					const cpuVal = parseCpuValue(pm.cpu);
					const ramVal = parseMemValue(pm.ram);
					pod.meta.cpu = cpuVal;
					pod.meta.ram = ramVal;

					const cpuPct = pod.meta.cpuLim
						? Math.round((cpuVal / (pod.meta.cpuLim as number)) * 100)
						: 0;
					if (!sparkHistory[pod.id]) sparkHistory[pod.id] = [];
					sparkHistory[pod.id] = [...sparkHistory[pod.id].slice(-19), cpuPct];
				}

				for (const nm of metricsData.nodeMetrics) {
					const node = nodes.find((n) => n.id === nm.name);
					if (node) {
						node.cpu = nm.cpuPercent;
						node.ram = nm.ramPercent;
					}
				}
			} catch {
				// Silently ignore polling errors
			}
		}

		pollMetrics();
		const interval = setInterval(pollMetrics, 3000);
		return () => clearInterval(interval);
	});

	// Full data refresh (30s) — intentional side-effect
	$effect(() => {
		const ns = currentNs;
		const interval = setInterval(async () => {
			try {
				const res = await fetch(`/api/namespaces/${ns}`);
				if (!res.ok) return;
				const newData: NamespaceData = await res.json();
				resources = newData.resources;
				connections = newData.connections;
				nodes = newData.nodes;
				layoutResult = newData.layout;
			} catch {
				// Silently ignore
			}
		}, 30000);

		return () => clearInterval(interval);
	});

	function handleResourceEnter(e: MouseEvent, resId: string) {
		highlightedId = resId;
		const res = resources.find((r) => r.id === resId);
		if (res) {
			tooltipResource = res;
			tooltipX = e.clientX;
			tooltipY = e.clientY;
			if (res.node) highlightedNodeId = res.node;
		}
	}

	function handleResourceLeave() {
		highlightedId = '';
		tooltipResource = null;
		highlightedNodeId = '';
	}

	function handlePodHover(podId: string) {
		highlightedId = podId;
		const pod = resources.find((r) => r.id === podId);
		if (pod?.node) highlightedNodeId = pod.node;
	}

	function handlePodLeave() {
		highlightedId = '';
		highlightedNodeId = '';
	}

	function handleNodeClick(nodeId: string) {
		const nc = document.getElementById(`nc-${nodeId}`);
		if (nc) {
			highlightedNodeId = nodeId;
			nc.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
			setTimeout(() => {
				highlightedNodeId = '';
			}, 2000);
		}
	}

	function parseCpuValue(val: string): number {
		if (val.endsWith('m')) return parseInt(val, 10);
		if (val.endsWith('n')) return Math.round(parseInt(val, 10) / 1_000_000);
		return Math.round(parseFloat(val) * 1000);
	}

	function parseMemValue(val: string): number {
		if (val.endsWith('Mi')) return parseInt(val, 10);
		if (val.endsWith('Gi')) return Math.round(parseFloat(val) * 1024);
		if (val.endsWith('Ki')) return Math.round(parseInt(val, 10) / 1024);
		return Math.round(parseInt(val, 10) / (1024 * 1024));
	}
</script>

<Header
	namespace={currentNs}
	{resources}
	{nodeMetrics}
/>

<div class="layout">
	<LeftPanel
		{resources}
		{nodes}
		namespaces={data.namespaces}
		selectedNs={data.selectedNs}
		{highlightedNodeId}
		{connFilters}
		onconnfiltertoggle={(type) => connFilters[type] = !connFilters[type]}
		onpodhover={handlePodHover}
		onpodleave={handlePodLeave}
	/>

	<ResourceMap
		{resources}
		connections={filteredConnections}
		layout={layoutResult}
		{nodes}
		{highlightedId}
		namespace={currentNs}
		onresourceenter={handleResourceEnter}
		onresourceleave={handleResourceLeave}
	/>

	<RightPanel
		{resources}
		{highlightedId}
		{sparkHistory}
		{podSearch}
		onpodsearchchange={(val) => podSearch = val}
		onpodhover={handlePodHover}
		onpodleave={handlePodLeave}
		onnodeclick={handleNodeClick}
	/>
</div>

<Tooltip resource={tooltipResource} {connections} x={tooltipX} y={tooltipY} />
<KubectlStats />

{#if isNavigating}
<div class="loading-overlay">
	<div class="loading-card">
		<div class="walk-scene">
			<svg class="old-man" viewBox="0 0 14 22" width="42" height="66" shape-rendering="crispEdges">
				<!-- Bald head -->
				<rect x="2" y="0" width="4" height="1" fill="#e8a060"/>
				<rect x="1" y="1" width="6" height="1" fill="#e8a060"/>
				<rect x="0" y="2" width="8" height="1" fill="#e8a060"/>
				<rect x="2" y="3" width="6" height="1" fill="#e8a060"/>
				<!-- Gray side hair -->
				<rect x="0" y="3" width="1" height="2" fill="#b0b0b0"/>
				<rect x="1" y="3" width="1" height="1" fill="#b0b0b0"/>
				<!-- Glasses -->
				<rect x="2" y="4" width="2" height="2" fill="#222"/>
				<rect x="5" y="4" width="2" height="2" fill="#222"/>
				<!-- Face skin around glasses -->
				<rect x="1" y="4" width="1" height="2" fill="#e8a060"/>
				<rect x="4" y="4" width="1" height="2" fill="#e8a060"/>
				<rect x="7" y="4" width="1" height="2" fill="#e8a060"/>
				<!-- Under glasses -->
				<rect x="1" y="6" width="7" height="1" fill="#e8a060"/>
				<!-- Mouth -->
				<rect x="2" y="7" width="1" height="1" fill="#e8a060"/>
				<rect x="3" y="7" width="1" height="1" fill="#333"/>
				<rect x="4" y="7" width="2" height="1" fill="#fff"/>
				<rect x="6" y="7" width="1" height="1" fill="#e8a060"/>
				<!-- Chin & neck -->
				<rect x="3" y="8" width="3" height="1" fill="#e8a060"/>
				<rect x="4" y="9" width="2" height="1" fill="#e8a060"/>
				<!-- Sweater -->
				<rect x="4" y="10" width="3" height="1" fill="#d4b040"/>
				<rect x="4" y="11" width="4" height="2" fill="#d4b040"/>
				<rect x="5" y="13" width="3" height="1" fill="#d4b040"/>
				<rect x="5" y="14" width="2" height="1" fill="#d4b040"/>
				<rect x="6" y="15" width="2" height="1" fill="#d4b040"/>
				<!-- Sweater arm (lighter) -->
				<rect x="8" y="12" width="1" height="1" fill="#e0c860"/>
				<rect x="8" y="13" width="2" height="1" fill="#e0c860"/>
				<rect x="7" y="14" width="2" height="1" fill="#e0c860"/>
				<!-- Hand on walker -->
				<rect x="9" y="14" width="1" height="1" fill="#e8a060"/>
				<!-- Pants -->
				<rect x="6" y="16" width="3" height="3" fill="#7a2828"/>
				<rect x="6" y="19" width="2" height="1" fill="#7a2828"/>
				<rect x="9" y="19" width="1" height="1" fill="#7a2828"/>
				<rect x="6" y="20" width="1" height="1" fill="#7a2828"/>
				<rect x="9" y="20" width="1" height="1" fill="#7a2828"/>
				<!-- Shoes -->
				<rect x="5" y="21" width="2" height="1" fill="#5a1818"/>
				<rect x="9" y="21" width="1" height="1" fill="#5a1818"/>
				<!-- Walker frame -->
				<rect x="10" y="14" width="1" height="8" fill="#a0a0a8"/>
				<rect x="12" y="14" width="1" height="8" fill="#a0a0a8"/>
				<rect x="11" y="14" width="1" height="1" fill="#a0a0a8"/>
				<rect x="11" y="17" width="1" height="1" fill="#a0a0a8"/>
			</svg>
		</div>

		<p class="loading-title">LOADING</p>

		{#if targetNs}
			<p class="loading-ns">&gt; {targetNs.toUpperCase()}</p>
		{/if}

		<div class="loading-bar">
			{#each Array(10) as _, i}
				<span style="animation-delay: {i * 0.12}s"></span>
			{/each}
		</div>

		<p class="loading-sub">SWITCHING NAMESPACE</p>
	</div>
</div>
{/if}

<style>
	.layout {
		display: grid;
		grid-template-columns: 220px 1fr 240px;
		height: calc(100vh - 44px);
	}

	/* ── Loading overlay ────────────────────────────── */
	.loading-overlay {
		position: fixed;
		top: 44px;
		left: 0;
		right: 0;
		bottom: 0;
		background: rgba(6, 8, 14, 0.88);
		display: flex;
		align-items: center;
		justify-content: center;
		z-index: 200;
		animation: overlay-in 0.15s ease-out;
	}

	@keyframes overlay-in {
		from { opacity: 0; }
		to   { opacity: 1; }
	}

	.loading-card {
		background: var(--bg-panel);
		border: var(--pixel) solid var(--cyan);
		box-shadow:
			0 0 24px rgba(0, 229, 255, 0.25),
			0 0 60px rgba(0, 229, 255, 0.08),
			inset 0 0 24px rgba(0, 229, 255, 0.04);
		padding: 36px 52px;
		text-align: center;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 20px;
	}

	/* ── Old man walking scene ──────────────────────── */
	.walk-scene {
		width: 200px;
		height: 70px;
		position: relative;
		overflow: hidden;
		margin-bottom: 4px;
		border-bottom: 1px solid var(--border);
	}

	.old-man {
		position: absolute;
		bottom: 2px;
		image-rendering: pixelated;
		animation:
			walk-x 5s linear infinite,
			walk-bob 0.6s ease-in-out infinite;
	}

	@keyframes walk-x {
		0%   { left: -42px; }
		100% { left: 200px; }
	}

	@keyframes walk-bob {
		0%, 100% { transform: translateY(0) rotate(0deg); }
		25%      { transform: translateY(-1px) rotate(-1deg); }
		50%      { transform: translateY(0) rotate(0deg); }
		75%      { transform: translateY(-1px) rotate(1deg); }
	}

	/* ── Title ──────────────────────────────────────── */
	.loading-title {
		font-family: 'Press Start 2P', monospace;
		font-size: 14px;
		color: var(--cyan);
		letter-spacing: 4px;
		animation: blink-text 1s step-end infinite;
	}

	@keyframes blink-text {
		0%, 100% { opacity: 1; }
		50%      { opacity: 0.3; }
	}

	/* ── Target namespace name ──────────────────────── */
	.loading-ns {
		font-family: 'Press Start 2P', monospace;
		font-size: 10px;
		color: var(--green);
		letter-spacing: 2px;
		text-shadow: 0 0 8px rgba(57, 255, 20, 0.4);
	}

	/* ── Segmented progress bar ─────────────────────── */
	.loading-bar {
		display: flex;
		gap: 3px;
	}

	.loading-bar span {
		display: block;
		width: 10px;
		height: 14px;
		background: var(--cyan-dim);
		animation: bar-fill 1.2s ease-in-out infinite;
	}

	@keyframes bar-fill {
		0%, 100% { background: var(--cyan-dim); box-shadow: none; }
		50%      { background: var(--cyan); box-shadow: 0 0 6px var(--cyan); }
	}

	/* ── Subtitle ───────────────────────────────────── */
	.loading-sub {
		font-family: 'Press Start 2P', monospace;
		font-size: 7px;
		color: var(--green-dim);
		letter-spacing: 2px;
	}
</style>
