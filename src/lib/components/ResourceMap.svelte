<script lang="ts">
	import { SvelteSet } from 'svelte/reactivity';
	import type { K8sResource, K8sConnection, LayoutResult, K8sNode } from '$lib/types/k8s.js';
	import { RES_TYPES } from '$lib/constants/resource-types.js';

	interface Props {
		resources: K8sResource[];
		connections: K8sConnection[];
		layout: LayoutResult;
		nodes: K8sNode[];
		highlightedId: string;
		namespace: string;
		onresourceenter?: (e: MouseEvent, resId: string) => void;
		onresourceleave?: () => void;
	}

	let {
		resources,
		connections,
		layout,
		nodes,
		highlightedId,
		namespace,
		onresourceenter,
		onresourceleave
	}: Props = $props();

	let containerEl: HTMLDivElement | undefined = $state(undefined);

	// Space+click panning state
	let spaceHeld: boolean = $state(false);
	let isPanning: boolean = $state(false);
	let panStartX: number = $state(0);
	let panStartY: number = $state(0);
	let scrollStartX: number = $state(0);
	let scrollStartY: number = $state(0);

	function handleKeyDown(e: KeyboardEvent) {
		if (e.code === 'Space' && e.target === document.body) {
			e.preventDefault();
			spaceHeld = true;
		}
	}
	function handleKeyUp(e: KeyboardEvent) {
		if (e.code === 'Space') {
			spaceHeld = false;
			isPanning = false;
		}
	}

	$effect(() => {
		window.addEventListener('keydown', handleKeyDown);
		window.addEventListener('keyup', handleKeyUp);
		return () => {
			window.removeEventListener('keydown', handleKeyDown);
			window.removeEventListener('keyup', handleKeyUp);
		};
	});

	function handlePanStart(e: MouseEvent) {
		if (!spaceHeld || !containerEl) return;
		e.preventDefault();
		isPanning = true;
		panStartX = e.clientX;
		panStartY = e.clientY;
		scrollStartX = containerEl.scrollLeft;
		scrollStartY = containerEl.scrollTop;
	}

	function handlePanMove(e: MouseEvent) {
		if (!isPanning || !containerEl) return;
		e.preventDefault();
		containerEl.scrollLeft = scrollStartX - (e.clientX - panStartX);
		containerEl.scrollTop = scrollStartY - (e.clientY - panStartY);
	}

	function handlePanEnd() {
		isPanning = false;
	}

	// Zoom state
	let zoomLevel: number = $state(1);
	const ZOOM_MIN = 0.3;
	const ZOOM_MAX = 2.5;
	const ZOOM_STEP = 0.15;

	function zoomIn() {
		zoomLevel = Math.min(ZOOM_MAX, zoomLevel + ZOOM_STEP);
	}
	function zoomOut() {
		zoomLevel = Math.max(ZOOM_MIN, zoomLevel - ZOOM_STEP);
	}
	function zoomReset() {
		zoomLevel = 1;
	}
	function handleWheel(e: WheelEvent) {
		if (e.ctrlKey || e.metaKey) {
			e.preventDefault();
			if (e.deltaY < 0) zoomIn();
			else zoomOut();
		}
	}

	// SVG should never scale down — use at least 1:1 pixel ratio, or stretch to container
	let svgWidth = $derived.by(() => {
		const el = containerEl;
		return Math.max(layout.width, el ? el.clientWidth / zoomLevel : 0);
	});
	let svgHeight = $derived.by(() => {
		const el = containerEl;
		return Math.max(layout.height, el ? el.clientHeight / zoomLevel : 0);
	});

	// Auto-scroll to center only on namespace switch, not on polling refreshes
	$effect(() => {
		const _ns = namespace; // track namespace changes only
		if (containerEl) {
			requestAnimationFrame(() => {
				if (!containerEl) return;
				const overflow = containerEl.scrollWidth - containerEl.clientWidth;
				if (overflow > 0) {
					containerEl.scrollLeft = overflow / 2;
				}
			});
		}
	});

	// Determine which resource IDs are connected to the highlighted one
	let connectedIds = $derived.by(() => {
		if (!highlightedId) return new SvelteSet<string>();
		const ids = new SvelteSet<string>([highlightedId]);
		for (const c of connections) {
			if (c.from === highlightedId) ids.add(c.to);
			if (c.to === highlightedId) ids.add(c.from);
		}
		return ids;
	});

	function shadeColor(hex: string, amt: number): string {
		let r = parseInt(hex.slice(1, 3), 16) + amt;
		let g = parseInt(hex.slice(3, 5), 16) + amt;
		let b = parseInt(hex.slice(5, 7), 16) + amt;
		r = Math.max(0, Math.min(255, r));
		g = Math.max(0, Math.min(255, g));
		b = Math.max(0, Math.min(255, b));
		return '#' + [r, g, b].map((x) => x.toString(16).padStart(2, '0')).join('');
	}

	function barColor(pct: number): string {
		return pct < 50 ? '#39ff14' : pct < 70 ? '#ffd600' : pct < 85 ? '#ff6d00' : '#ff1744';
	}

	function connDash(type: string): string {
		switch (type) {
			case 'service':
				return '6 3';
			case 'ingress':
				return '4 4';
			case 'volume':
				return '2 4';
			case 'configmap':
				return '8 2';
			case 'secret':
				return '3 6';
			default:
				return '6 3';
		}
	}

	function connColor(type: string): string {
		switch (type) {
			case 'service':
				return '#00e5ff';
			case 'ingress':
				return '#e040fb';
			case 'volume':
				return '#ff6d00';
			case 'configmap':
				return '#ffd600';
			case 'secret':
				return '#ff1744';
			default:
				return '#00e5ff';
		}
	}

	function connBaseOpacity(type: string): number {
		return type === 'configmap' || type === 'secret' ? 0.35 : 0.6;
	}

	function connOpacity(conn: K8sConnection): number {
		if (!highlightedId) return connBaseOpacity(conn.type);
		if (conn.from === highlightedId || conn.to === highlightedId) return 1;
		return 0.1;
	}

	function connWidth(conn: K8sConnection): number {
		if (!highlightedId) return 1.5;
		if (conn.from === highlightedId || conn.to === highlightedId) return 2.5;
		return 1.5;
	}

	function nodeOpacity(resId: string): number {
		if (!highlightedId) return 1;
		return connectedIds.has(resId) ? 1 : 0.2;
	}

	// Build node zones for background
	let nodeZones = $derived(
		nodes.map((n, i) => {
			// Find pods on this node and compute a bounding zone
			const nodePods = resources.filter((r) => r.type === 'pod' && r.node === n.id);
			if (nodePods.length === 0) return null;

			let minX = Infinity,
				maxX = -Infinity,
				minY = Infinity,
				maxY = -Infinity;
			for (const pod of nodePods) {
				const pos = layout.positions[pod.id];
				if (!pos) continue;
				minX = Math.min(minX, pos.x);
				maxX = Math.max(maxX, pos.x);
				minY = Math.min(minY, pos.y);
				maxY = Math.max(maxY, pos.y);
			}

			if (minX === Infinity) return null;

			const padding = 20;
			return {
				id: n.id,
				x: minX - padding,
				y: minY - padding,
				w: maxX - minX + 24 + padding * 2,
				h: maxY - minY + 40 + padding * 2,
				color: n.role === 'control-plane' ? '#b388ff' : '#448aff'
			};
		}).filter(Boolean) as { id: string; x: number; y: number; w: number; h: number; color: string }[]
	);

	// Grid dots
	let gridDots = $derived.by(() => {
		const dots: { x: number; y: number }[] = [];
		for (let gx = 0; gx < layout.width; gx += 20) {
			for (let gy = 0; gy < layout.height; gy += 20) {
				dots.push({ x: gx, y: gy });
			}
		}
		return dots;
	});

	// Connection paths — bundled to reduce overlapping spaghetti
	let connPaths = $derived.by(() => {
		// Group connections by source to spread offsets at the origin
		const fromGroups: Record<string, K8sConnection[]> = {};
		const toGroups: Record<string, K8sConnection[]> = {};
		for (const conn of connections) {
			(fromGroups[conn.from] ??= []).push(conn);
			(toGroups[conn.to] ??= []).push(conn);
		}

		return connections.map((conn) => {
			const from = layout.positions[conn.from];
			const to = layout.positions[conn.to];
			if (!from || !to) return null;

			// Compute index-based offset so connections from the same node fan out
			const siblings = fromGroups[conn.from];
			const idx = siblings.indexOf(conn);
			const count = siblings.length;
			const spread = Math.min(count * 3, 20); // max spread 20px
			const offsetX = count > 1 ? (idx - (count - 1) / 2) * (spread / count) : 0;

			// Same for the "to" side
			const toSiblings = toGroups[conn.to];
			const toIdx = toSiblings.indexOf(conn);
			const toCount = toSiblings.length;
			const toSpread = Math.min(toCount * 3, 20);
			const toOffsetX = toCount > 1 ? (toIdx - (toCount - 1) / 2) * (toSpread / toCount) : 0;

			const fx = from.x + 14 + offsetX,
				fy = from.y + 14;
			const tx = to.x + 14 + toOffsetX,
				ty = to.y + 14;

			// Use a cubic bezier for smoother bundled curves
			const dy = ty - fy;
			const cy1 = fy + dy * 0.35;
			const cy2 = fy + dy * 0.65;
			return { conn, path: `M${fx},${fy} C${fx},${cy1} ${tx},${cy2} ${tx},${ty}` };
		}).filter(Boolean) as { conn: K8sConnection; path: string }[];
	});
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
	class="map-container"
	class:grab-cursor={spaceHeld && !isPanning}
	class:grabbing-cursor={isPanning}
	bind:this={containerEl}
	onwheel={handleWheel}
	onmousedown={handlePanStart}
	onmousemove={handlePanMove}
	onmouseup={handlePanEnd}
	onmouseleave={handlePanEnd}
>
	<!-- Zoom controls -->
	<div class="zoom-controls">
		<button class="zoom-btn" onclick={zoomIn} title="Zoom in">+</button>
		<button class="zoom-btn zoom-level" onclick={zoomReset} title="Reset zoom">{Math.round(zoomLevel * 100)}%</button>
		<button class="zoom-btn" onclick={zoomOut} title="Zoom out">&minus;</button>
	</div>
	<div class="zoom-wrapper" style="transform:scale({zoomLevel});transform-origin:0 0;width:{100/zoomLevel}%;height:{100/zoomLevel}%">
	<svg
		viewBox="0 0 {layout.width} {layout.height}"
		width={svgWidth}
		height={svgHeight}
		xmlns="http://www.w3.org/2000/svg"
	>
		<!-- Glow filter -->
		<defs>
			<filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
				<feGaussianBlur stdDeviation="4" result="blur" />
				<feMerge>
					<feMergeNode in="blur" />
					<feMergeNode in="SourceGraphic" />
				</feMerge>
			</filter>
		</defs>

		<!-- Grid dots -->
		<g class="grid-pattern" opacity="0.15">
			{#each gridDots as dot (dot.x + '-' + dot.y)}
				<rect x={dot.x} y={dot.y} width="1" height="1" fill="#1a2a3a" />
			{/each}
		</g>

		<!-- Node zones -->
		<g>
			{#each nodeZones as nz (nz.id)}
				<rect
					x={nz.x}
					y={nz.y}
					width={nz.w}
					height={nz.h}
					rx="2"
					fill={nz.color}
					fill-opacity="0.04"
					stroke={nz.color}
					stroke-opacity="0.15"
					stroke-width="1"
					stroke-dasharray="4 2"
				/>
				<text
					x={nz.x + 4}
					y={nz.y + 10}
					fill={nz.color}
					fill-opacity="0.4"
					font-family="'Press Start 2P',monospace"
					font-size="5">{nz.id}</text
				>
			{/each}
		</g>

		<!-- Connection lines -->
		<g>
			{#each connPaths as cp (cp.conn.from + cp.conn.to + cp.conn.type)}
				<path
					d={cp.path}
					fill="none"
					stroke={connColor(cp.conn.type)}
					stroke-width={connWidth(cp.conn)}
					stroke-dasharray={connDash(cp.conn.type)}
					opacity={connOpacity(cp.conn)}
					class="conn-line {cp.conn.type}"
				/>
			{/each}
		</g>

		<!-- Resource nodes -->
		<g>
			{#each resources as res (res.id)}
				{@const pos = layout.positions[res.id]}
				{@const rt = RES_TYPES[res.type]}
				{@const size = res.type === 'pod' ? 24 : 28}
				{@const dark = shadeColor(rt.color, -60)}
				{@const light = shadeColor(rt.color, 50)}
				{#if pos}
					<g
						class="res-node"
						transform="translate({pos.x}, {pos.y})"
						opacity={nodeOpacity(res.id)}
						role="button"
						tabindex="0"
						onmouseenter={(e) => onresourceenter?.(e, res.id)}
						onmouseleave={() => onresourceleave?.()}
					>
						<!-- Glow circle -->
						<circle
							class="res-glow"
							cx={size / 2}
							cy={size / 2}
							r={size}
							fill={rt.color}
							opacity="0"
							filter="url(#glow)"
						/>

						<!-- Shape -->
						{#if rt.shape === 'diamond'}
							<polygon
								points="{size / 2},0 {size},{size / 2} {size / 2},{size} 0,{size / 2}"
								fill={dark}
								stroke={rt.color}
								stroke-width="1.5"
							/>
							<polygon
								points="{size / 2},3 {size - 3},{size / 2} {size / 2},{size - 3} 3,{size /
									2}"
								fill={rt.color}
								opacity="0.2"
							/>
						{:else if rt.shape === 'hexagon'}
							{@const hs = size / 2}
							{@const pts = Array.from({ length: 6 }, (_, i) => {
								const a = (Math.PI / 3) * i - Math.PI / 6;
								return `${hs + hs * Math.cos(a)},${hs + hs * Math.sin(a)}`;
							}).join(' ')}
							<polygon
								points={pts}
								fill={dark}
								stroke={rt.color}
								stroke-width="1.5"
							/>
							<circle cx={hs} cy={hs} r={hs * 0.35} fill={rt.color} opacity="0.3" />
						{:else if rt.shape === 'rect'}
							<rect
								x="1"
								y="3"
								width={size - 2}
								height={size - 6}
								rx="1"
								fill={dark}
								stroke={rt.color}
								stroke-width="1.5"
							/>
							<rect x="3" y="5" width={size - 6} height="3" fill={rt.color} opacity="0.25" />
							<rect
								x="3"
								y={size - 11}
								width={size - 6}
								height="3"
								fill={rt.color}
								opacity="0.15"
							/>
						{:else if rt.shape === 'square'}
							<rect
								x="2"
								y="2"
								width={size - 4}
								height={size - 4}
								fill={dark}
								stroke={rt.color}
								stroke-width="1.5"
							/>
							<rect x="4" y="4" width="4" height="3" fill={light} opacity="0.3" />
						{:else if rt.shape === 'file'}
							<path
								d="M3,2 L{size - 8},2 L{size - 3},7 L{size - 3},{size - 2} L3,{size - 2} Z"
								fill={dark}
								stroke={rt.color}
								stroke-width="1.5"
							/>
							<path
								d="M{size - 8},2 L{size - 8},7 L{size - 3},7"
								fill="none"
								stroke={rt.color}
								stroke-width="1"
							/>
						{:else if rt.shape === 'lock'}
							{@const hs = size / 2}
							<rect
								x="5"
								y={hs - 2}
								width={size - 10}
								height={hs}
								rx="1"
								fill={dark}
								stroke={rt.color}
								stroke-width="1.5"
							/>
							<path
								d="M9,{hs - 2} L9,{hs - 7} Q{hs},2 {size - 9},{hs - 7} L{size - 9},{hs -
									2}"
								fill="none"
								stroke={rt.color}
								stroke-width="1.5"
							/>
							<rect
								x={hs - 2}
								y={hs + 2}
								width="4"
								height="4"
								fill={rt.color}
								opacity="0.5"
							/>
						{:else if rt.shape === 'disk'}
							{@const hs = size / 2}
							<ellipse
								cx={hs}
								cy={hs - 3}
								rx={hs - 3}
								ry={hs * 0.45}
								fill="none"
								stroke={rt.color}
								stroke-width="1.5"
							/>
							<rect
								x="3"
								y={hs - 3}
								width={size - 6}
								height={hs - 1}
								fill={dark}
								stroke={rt.color}
								stroke-width="1.5"
							/>
							<ellipse
								cx={hs}
								cy={size - 4}
								rx={hs - 3}
								ry={hs * 0.45}
								fill={dark}
								stroke={rt.color}
								stroke-width="1.5"
							/>
						{:else if rt.shape === 'scale'}
							{@const hs = size / 2}
							<line
								x1={hs}
								y1="3"
								x2={hs}
								y2={size - 4}
								stroke={rt.color}
								stroke-width="1.5"
							/>
							<line x1="4" y1="8" x2={size - 4} y2="8" stroke={rt.color} stroke-width="1.5" />
							<circle cx="4" cy="12" r="3" fill={dark} stroke={rt.color} stroke-width="1" />
							<circle
								cx={size - 4}
								cy="12"
								r="3"
								fill={dark}
								stroke={rt.color}
								stroke-width="1"
							/>
							<rect
								x={hs - 4}
								y={size - 6}
								width="8"
								height="3"
								fill={rt.color}
								opacity="0.3"
							/>
						{:else}
							<rect
								x="2"
								y="2"
								width={size - 4}
								height={size - 4}
								fill={dark}
								stroke={rt.color}
								stroke-width="1.5"
							/>
						{/if}

						<!-- Label -->
						<text
							x={size / 2}
							y={size + 10}
							fill={rt.color}
							font-family="'Press Start 2P',monospace"
							font-size="4.5"
							text-anchor="middle"
							opacity="0.8"
						>
							{res.name.length > 16 ? res.name.slice(0, 15) + '\u2026' : res.name}
						</text>

						<!-- Pod status indicator -->
						{#if res.type === 'pod' && res.status === 'Pending'}
							<circle cx={size - 2} cy="2" r="3" fill="#ffd600" opacity="0.8">
								<animate
									attributeName="opacity"
									values="0.3;1;0.3"
									dur="1.5s"
									repeatCount="indefinite"
								/>
							</circle>
						{:else if res.type === 'pod' && res.status === 'CrashLoop'}
							<circle cx={size - 2} cy="2" r="3" fill="#ff1744">
								<animate
									attributeName="opacity"
									values="0;1;0"
									dur="0.6s"
									repeatCount="indefinite"
								/>
							</circle>
							<text
								x={size - 2}
								y="4"
								fill="#fff"
								font-size="4"
								text-anchor="middle">!</text
							>
						{:else if res.type === 'pod' && res.meta.cpuLim}
							{@const cpuPct = Math.min(Math.round(
								((res.meta.cpu as number) / (res.meta.cpuLim as number)) * 100
							), 100)}
							{@const ramPct = res.meta.ramLim ? Math.min(Math.round(
								((res.meta.ram as number) / (res.meta.ramLim as number)) * 100
							), 100) : 0}
							{@const blockW = 4}
							{@const gapW = 1.5}
							{@const blocksW = blockW * 5 + gapW * 4}
							{@const barStartX = size / 2 - blocksW / 2}
							{@const barY = size + 24}
							<!-- CPU label -->
							<text
								x={barStartX - 2}
								y={barY + 3.5}
								fill="#556"
								font-family="'Press Start 2P',monospace"
								font-size="3.5"
								text-anchor="end"
							>CPU</text>
							<!-- CPU blocks -->
							{#each [0, 1, 2, 3, 4] as b}
								<rect
									x={barStartX + b * (blockW + gapW)}
									y={barY}
									width={blockW}
									height="4"
									fill={cpuPct > b * 20 ? barColor(cpuPct) : '#1a1a1a'}
								/>
							{/each}
							<!-- CPU value -->
							<text
								x={barStartX + blocksW + 2}
								y={barY + 3.5}
								fill={barColor(cpuPct)}
								font-family="'Share Tech Mono',monospace"
								font-size="3.5"
							>{res.meta.cpu}m/{res.meta.cpuLim}m</text>
							<!-- RAM label -->
							<text
								x={barStartX - 2}
								y={barY + 11.5}
								fill="#556"
								font-family="'Press Start 2P',monospace"
								font-size="3.5"
								text-anchor="end"
							>RAM</text>
							<!-- RAM blocks -->
							{#each [0, 1, 2, 3, 4] as b}
								<rect
									x={barStartX + b * (blockW + gapW)}
									y={barY + 8}
									width={blockW}
									height="4"
									fill={ramPct > b * 20 ? barColor(ramPct) : '#1a1a1a'}
								/>
							{/each}
							<!-- RAM value -->
							<text
								x={barStartX + blocksW + 2}
								y={barY + 11.5}
								fill={barColor(ramPct)}
								font-family="'Share Tech Mono',monospace"
								font-size="3.5"
							>{res.meta.ram}Mi/{res.meta.ramLim}Mi</text>
						{/if}

						<!-- Node tag for pods -->
						{#if res.node}
							<text
								x={size / 2}
								y={size + 17}
								fill="#448aff"
								font-family="'Press Start 2P',monospace"
								font-size="3.5"
								text-anchor="middle"
								opacity="0.5"
							>
								&#x229E; {res.node}
							</text>
						{/if}
					</g>
				{/if}
			{/each}
		</g>
	</svg>
	</div>
</div>

<style>
	.map-container {
		position: relative;
		overflow: auto;
		background:
			radial-gradient(ellipse at 30% 40%, rgba(0, 229, 255, 0.02) 0%, transparent 60%),
			radial-gradient(ellipse at 70% 60%, rgba(57, 255, 20, 0.02) 0%, transparent 60%),
			var(--bg);
	}
	.map-container.grab-cursor {
		cursor: grab;
	}
	.map-container.grabbing-cursor {
		cursor: grabbing;
		user-select: none;
	}
	.zoom-wrapper {
		min-width: 100%;
		min-height: 100%;
	}
	.map-container svg {
		min-width: 100%;
		min-height: 100%;
		display: block;
	}
	.zoom-controls {
		position: sticky;
		top: 8px;
		left: 8px;
		z-index: 20;
		display: flex;
		flex-direction: column;
		gap: 2px;
		width: 38px;
		float: left;
		margin: 8px;
	}
	.zoom-btn {
		width: 38px;
		height: 26px;
		background: rgba(10, 14, 23, 0.9);
		border: 1px solid var(--cyan-dim);
		color: var(--cyan);
		font-family: 'Press Start 2P', monospace;
		font-size: 10px;
		cursor: pointer;
		display: flex;
		align-items: center;
		justify-content: center;
		transition: background 0.15s, border-color 0.15s;
	}
	.zoom-btn:hover {
		background: rgba(0, 229, 255, 0.1);
		border-color: var(--cyan);
	}
	.zoom-level {
		font-size: 6px;
		color: var(--white);
	}
	.res-node {
		cursor: pointer;
	}
	.res-node:hover .res-glow {
		opacity: 0.5 !important;
	}
	.conn-line.service {
		animation: dash-flow 2s linear infinite;
	}
	.conn-line.ingress {
		animation: dash-flow 3s linear infinite;
	}
	@keyframes dash-flow {
		to {
			stroke-dashoffset: -20;
		}
	}
</style>
