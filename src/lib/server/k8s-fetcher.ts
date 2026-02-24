import { kubectl, kubectlJSON, kubectlSafe } from './kubectl.js';
import {
	parsePods, parseServices, parseDeployments, parseStatefulSets,
	parseConfigMaps, parseSecrets, parsePVCs, parseHPAs,
	parseIngresses, parseIngressRoutes, parseMiddlewares,
	parseNodes, parsePodMetricsText, parseNodeMetricsText
} from './k8s-parser.js';
import { buildConnections } from './connection-builder.js';
import { computeLayout } from './layout-engine.js';
import type { NamespaceData, K8sResource, K8sNode, PodMetrics, NodeMetrics } from '$lib/types/k8s.js';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type KList = { items?: any[] };
const EMPTY_LIST: KList = { items: [] };

// Cache TTL constants (ms)
const TTL_CLUSTER = 30_000;   // namespaces, nodes (30s)
const TTL_RESOURCES = 15_000; // namespace-scoped resources (15s)
const TTL_TRAEFIK = 15_000;   // Traefik CRDs (15s)
const TTL_METRICS = 5_000;    // kubectl top (5s)

export async function fetchNamespaces(): Promise<string[]> {
	const data = await kubectlJSON<KList>(['get', 'namespaces'], TTL_CLUSTER);
	return (data.items ?? []).map((ns) => ns.metadata?.name as string).filter(Boolean).sort();
}

// Split combined kubectl get result by resource kind
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function splitByKind(list: KList): Record<string, KList> {
	const byKind: Record<string, any[]> = {};
	for (const item of list.items ?? []) {
		const kind = item.kind ?? 'Unknown';
		if (!byKind[kind]) byKind[kind] = [];
		byKind[kind].push(item);
	}
	const result: Record<string, KList> = {};
	for (const [kind, items] of Object.entries(byKind)) {
		result[kind] = { items };
	}
	return result;
}

export async function fetchNamespaceData(ns: string): Promise<NamespaceData> {
	// 3 kubectl processes instead of 14:
	// 1) Combined standard k8s resources (pods,svc,deploy,sts,cm,secrets,pvc,hpa,ing)
	// 2) Combined Traefik CRDs (ingressroute,middleware) — safe fallback if not installed
	// 3) Nodes (cluster-scoped, cached with long TTL)
	const [combinedData, traefikData, nodesData] = await Promise.all([
		kubectlJSON<KList>(
			['get', 'pods,svc,deploy,sts,cm,secrets,pvc,hpa,ing', '-n', ns],
			TTL_RESOURCES
		),
		kubectlSafe<KList>(['get', 'ingressroute,middleware', '-n', ns], EMPTY_LIST, TTL_TRAEFIK),
		kubectlJSON<KList>(['get', 'nodes'], TTL_CLUSTER)
	]);

	// Split combined results by kind
	const byKind = splitByKind(combinedData);
	const traefikByKind = splitByKind(traefikData);

	// Parse all resources using existing parsers
	const resources: K8sResource[] = [
		...parsePods(byKind['Pod'] ?? EMPTY_LIST, ns),
		...parseServices(byKind['Service'] ?? EMPTY_LIST, ns),
		...parseDeployments(byKind['Deployment'] ?? EMPTY_LIST, ns),
		...parseStatefulSets(byKind['StatefulSet'] ?? EMPTY_LIST, ns),
		...parseConfigMaps(byKind['ConfigMap'] ?? EMPTY_LIST, ns),
		...parseSecrets(byKind['Secret'] ?? EMPTY_LIST, ns),
		...parsePVCs(byKind['PersistentVolumeClaim'] ?? EMPTY_LIST, ns),
		...parseHPAs(byKind['HorizontalPodAutoscaler'] ?? EMPTY_LIST, ns),
		...parseIngresses(byKind['Ingress'] ?? EMPTY_LIST, ns),
		...parseIngressRoutes(traefikByKind['IngressRoute'] ?? EMPTY_LIST, ns),
		...parseMiddlewares(traefikByKind['Middleware'] ?? EMPTY_LIST, ns)
	];

	// Parse nodes and assign pods (no metrics — client polls separately)
	const nodes = parseNodes(nodesData);
	assignPodsToNodes(nodes, resources);

	// Build connections and layout
	const connections = buildConnections(resources);
	const layout = computeLayout(resources, connections);

	// Strip internal _spec before sending to client
	const cleanResources = resources.map(({ ...r }) => {
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
		delete (r as any)._spec;
		return r;
	});

	return {
		namespace: ns,
		resources: cleanResources,
		connections,
		nodes,
		layout,
		podMetrics: [],
		nodeMetrics: []
	};
}

export async function fetchMetrics(ns: string): Promise<{ podMetrics: PodMetrics[]; nodeMetrics: NodeMetrics[] }> {
	const [podMetricsText, nodeMetricsText] = await Promise.all([
		kubectl(['top', 'pods', '-n', ns, '--no-headers'], 5000, TTL_METRICS).catch(() => ''),
		kubectl(['top', 'nodes', '--no-headers'], 5000, TTL_METRICS).catch(() => '')
	]);

	return {
		podMetrics: parsePodMetricsText(podMetricsText, ns),
		nodeMetrics: parseNodeMetricsText(nodeMetricsText)
	};
}

function assignPodsToNodes(nodes: K8sNode[], resources: K8sResource[]) {
	const pods = resources.filter(r => r.type === 'pod');
	for (const pod of pods) {
		if (!pod.node) continue;
		const node = nodes.find(n => n.id === pod.node);
		if (node) {
			node.pods.push({ id: pod.id, name: pod.name, status: pod.status ?? 'Unknown' });
		}
	}
}
