import type { K8sResource, K8sConnection, LayoutResult, LayoutPosition } from '$lib/types/k8s.js';

// Vertical tiers — the "flow" goes top to bottom
const TIER_Y: Record<string, number> = {
	ingress: 40,
	ingressroute: 40,
	middleware: 40,
	service: 160,
	hpa: 180,
	deployment: 300,
	statefulset: 300,
	pod: 440,
	configmap: 570,
	secret: 570,
	pvc: 680
};

const NODE_W = 28; // shape width
const LABEL_EXTRA = 50; // approximate label overflow each side
const MIN_H_GAP = 100; // minimum gap between resource centers
const POD_H_GAP = 70;
const MARGIN = 60; // canvas edge margin

export function computeLayout(resources: K8sResource[], connections: K8sConnection[]): LayoutResult {
	const positions: Record<string, LayoutPosition> = {};

	// Group resources by type
	const byType: Record<string, K8sResource[]> = {};
	for (const res of resources) {
		(byType[res.type] ??= []).push(res);
	}

	// Build pod→parent mapping from connections
	const podParent: Record<string, string> = {};
	for (const conn of connections) {
		if (conn.type === 'service') {
			const from = resources.find(r => r.id === conn.from);
			const to = resources.find(r => r.id === conn.to);
			if (from && to && (from.type === 'deployment' || from.type === 'statefulset') && to.type === 'pod') {
				podParent[to.id] = from.id;
			}
		}
	}

	// --- Determine canvas width based on the widest tier ---
	// Merge ingress + ingressroute + middleware into one top tier for counting
	const topTier = [...(byType['ingress'] ?? []), ...(byType['ingressroute'] ?? []), ...(byType['middleware'] ?? [])];
	const svcTier = [...(byType['service'] ?? []), ...(byType['hpa'] ?? [])];
	const workloadTier = [...(byType['deployment'] ?? []), ...(byType['statefulset'] ?? [])];
	const configTier = byType['configmap'] ?? [];
	const secretTier = byType['secret'] ?? [];
	const pvcTier = byType['pvc'] ?? [];
	const pods = byType['pod'] ?? [];

	// Count pods per workload group to estimate pod tier width
	const podGroups: Record<string, K8sResource[]> = {};
	const orphanPods: K8sResource[] = [];
	for (const pod of pods) {
		const parent = podParent[pod.id];
		if (parent) {
			(podGroups[parent] ??= []).push(pod);
		} else {
			orphanPods.push(pod);
		}
	}

	// Estimate width needed for pod tier: each workload group spans its pods, plus orphans
	const podTierWidth = (() => {
		let w = 0;
		for (const group of Object.values(podGroups)) {
			w += group.length * POD_H_GAP + MIN_H_GAP; // group width + gap between groups
		}
		w += orphanPods.length * POD_H_GAP;
		return w;
	})();

	// Use tighter gap for configmaps/secrets when there are many
	const CONFIG_GAP = Math.max(configTier.length, secretTier.length) > 5 ? 80 : MIN_H_GAP;
	const configSecretWidth = (Math.max(configTier.length, secretTier.length) * CONFIG_GAP) * 2 + 200;

	const widestTier = Math.max(
		topTier.length * MIN_H_GAP,
		svcTier.length * MIN_H_GAP,
		workloadTier.length * MIN_H_GAP,
		podTierWidth,
		configSecretWidth,
		pvcTier.length * MIN_H_GAP
	);

	const canvasWidth = Math.max(900, widestTier + MARGIN * 2);
	const centerX = canvasWidth / 2;

	// --- Layout helper: spread items evenly centered on centerX ---
	function layoutRow(items: K8sResource[], y: number, gap = MIN_H_GAP) {
		if (items.length === 0) return;
		const totalWidth = (items.length - 1) * gap;
		const startX = centerX - totalWidth / 2;
		for (let i = 0; i < items.length; i++) {
			positions[items[i].id] = { x: startX + i * gap, y };
		}
	}

	// --- Tier 0: Ingresses / IngressRoutes / Middlewares ---
	layoutRow(topTier, TIER_Y['ingress']);

	// --- Tier 1: Services + HPAs ---
	layoutRow(svcTier, TIER_Y['service']);

	// --- Tier 2: Deployments / StatefulSets ---
	layoutRow(workloadTier, TIER_Y['deployment']);

	// --- Tier 3: Pods (grouped under parents, then orphans) ---
	{
		// First pass: compute total pod tier width to center everything
		const groupOrder = workloadTier.filter(w => podGroups[w.id]?.length);
		let totalPodWidth = 0;
		const groupWidths: number[] = [];
		for (const w of groupOrder) {
			const gpods = podGroups[w.id];
			const gw = (gpods.length - 1) * POD_H_GAP;
			groupWidths.push(gw);
			totalPodWidth += gw;
		}
		if (orphanPods.length > 0) {
			const ow = (orphanPods.length - 1) * POD_H_GAP;
			totalPodWidth += ow;
			if (groupOrder.length > 0) totalPodWidth += MIN_H_GAP; // gap before orphans
		}
		// Add inter-group gaps
		if (groupOrder.length > 1) {
			totalPodWidth += (groupOrder.length - 1) * MIN_H_GAP;
		}

		// If parent workloads have positions, align pod groups under them
		if (groupOrder.length > 0 && groupOrder.every(w => positions[w.id])) {
			// Place pods centered under their parent workload
			for (const w of groupOrder) {
				const gpods = podGroups[w.id];
				const parentX = positions[w.id].x;
				const gw = (gpods.length - 1) * POD_H_GAP;
				const startX = parentX + NODE_W / 2 - gw / 2;
				for (let i = 0; i < gpods.length; i++) {
					positions[gpods[i].id] = {
						x: startX + i * POD_H_GAP,
						y: TIER_Y['pod'] + (i % 2 === 0 ? 0 : 18)
					};
				}
			}
		} else {
			// Fallback: just center all grouped pods
			const allGrouped = groupOrder.flatMap(w => podGroups[w.id]);
			layoutRow(allGrouped, TIER_Y['pod'], POD_H_GAP);
		}

		// Orphan pods: place to the right of grouped pods, or centered if no groups
		if (orphanPods.length > 0) {
			if (groupOrder.length === 0) {
				layoutRow(orphanPods, TIER_Y['pod'], POD_H_GAP);
			} else {
				// Find the rightmost grouped pod position
				let maxGroupX = 0;
				for (const w of groupOrder) {
					for (const p of podGroups[w.id]) {
						if (positions[p.id]) maxGroupX = Math.max(maxGroupX, positions[p.id].x);
					}
				}
				const startX = maxGroupX + MIN_H_GAP;
				for (let i = 0; i < orphanPods.length; i++) {
					positions[orphanPods[i].id] = {
						x: startX + i * POD_H_GAP,
						y: TIER_Y['pod'] + (i % 2 === 0 ? 0 : 18)
					};
				}
			}
		}
	}

	// --- Tier 4: ConfigMaps (left half) / Secrets (right half) ---
	{
		const y = TIER_Y['configmap'];

		// ConfigMaps: spread across left half of canvas
		if (configTier.length > 0) {
			const regionLeft = MARGIN;
			const regionRight = centerX - 40;
			const regionWidth = regionRight - regionLeft;
			const gap = configTier.length > 1
				? Math.min(CONFIG_GAP, regionWidth / (configTier.length - 1))
				: 0;
			const totalWidth = (configTier.length - 1) * gap;
			const startX = regionLeft + (regionWidth - totalWidth) / 2;
			for (let i = 0; i < configTier.length; i++) {
				positions[configTier[i].id] = { x: startX + i * gap, y };
			}
		}

		// Secrets: spread across right half of canvas
		if (secretTier.length > 0) {
			const regionLeft = centerX + 40;
			const regionRight = canvasWidth - MARGIN;
			const regionWidth = regionRight - regionLeft;
			const gap = secretTier.length > 1
				? Math.min(CONFIG_GAP, regionWidth / (secretTier.length - 1))
				: 0;
			const totalWidth = (secretTier.length - 1) * gap;
			const startX = regionLeft + (regionWidth - totalWidth) / 2;
			for (let i = 0; i < secretTier.length; i++) {
				positions[secretTier[i].id] = { x: startX + i * gap, y };
			}
		}
	}

	// --- Tier 5: PVCs (bottom center) ---
	layoutRow(pvcTier, TIER_Y['pvc']);

	// --- Compute final canvas bounds ---
	let finalMaxX = canvasWidth;
	let finalMaxY = 700;
	for (const pos of Object.values(positions)) {
		finalMaxX = Math.max(finalMaxX, pos.x + NODE_W + LABEL_EXTRA);
		finalMaxY = Math.max(finalMaxY, pos.y + 70);
	}

	return {
		positions,
		width: Math.max(900, finalMaxX + MARGIN),
		height: Math.max(700, finalMaxY + 40)
	};
}
