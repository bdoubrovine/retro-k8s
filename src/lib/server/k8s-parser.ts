import type { K8sResource, PodMetrics, NodeMetrics, K8sNode } from '$lib/types/k8s.js';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type KList = { items?: any[] };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type KItem = any;

function meta(item: KItem): { name: string; namespace: string; labels: Record<string, string>; ownerRefs: { kind: string; name: string }[] } {
	const m = item.metadata ?? {};
	return {
		name: m.name ?? '',
		namespace: m.namespace ?? '',
		labels: m.labels ?? {},
		ownerRefs: (m.ownerReferences ?? []).map((r: KItem) => ({ kind: r.kind, name: r.name }))
	};
}

function age(timestamp: string): string {
	if (!timestamp) return '?';
	const ms = Date.now() - new Date(timestamp).getTime();
	const d = Math.floor(ms / 86400000);
	if (d > 0) return `${d}d`;
	const h = Math.floor(ms / 3600000);
	if (h > 0) return `${h}h`;
	const min = Math.floor(ms / 60000);
	return `${min}m`;
}

export function parsePods(list: KList, ns: string): K8sResource[] {
	return (list.items ?? []).map((item: KItem) => {
		const m = meta(item);
		const spec = item.spec ?? {};
		const status = item.status ?? {};
		const containerStatuses = status.containerStatuses ?? [];
		const restarts = containerStatuses.reduce((a: number, c: KItem) => a + (c.restartCount ?? 0), 0);

		let phase = status.phase ?? 'Unknown';
		const waiting = containerStatuses.find((c: KItem) => c.state?.waiting?.reason);
		if (waiting) {
			const reason = waiting.state.waiting.reason;
			if (reason === 'CrashLoopBackOff') phase = 'CrashLoop';
			else if (reason !== 'ContainerCreating') phase = reason;
		}

		// Extract resource requests/limits from first container
		const container = (spec.containers ?? [])[0] ?? {};
		const resources = container.resources ?? {};
		const requests = resources.requests ?? {};
		const limits = resources.limits ?? {};

		return {
			id: `pod-${m.name}`,
			type: 'pod' as const,
			name: m.name,
			namespace: ns,
			node: spec.nodeName ?? '',
			status: phase,
			labels: m.labels,
			ownerRefs: m.ownerRefs,
			meta: {
				cpu: 0,
				cpuLim: parseCpuMillis(limits.cpu) || parseCpuMillis(requests.cpu) || 250,
				ram: 0,
				ramLim: parseMemMi(limits.memory) || parseMemMi(requests.memory) || 512,
				restarts,
				age: age(m.labels['app.kubernetes.io/created-at'] || (item.metadata?.creationTimestamp ?? '')),
				image: container.image ?? ''
			},
			_spec: spec
		} as K8sResource;
	});
}

export function parseServices(list: KList, ns: string): K8sResource[] {
	return (list.items ?? []).map((item: KItem) => {
		const m = meta(item);
		const spec = item.spec ?? {};
		const ports = (spec.ports ?? []).map((p: KItem) =>
			p.targetPort ? `${p.port}->${p.targetPort}` : `${p.port}`
		).join(', ');
		return {
			id: `svc-${m.name}`,
			type: 'service' as const,
			name: m.name,
			namespace: ns,
			labels: m.labels,
			selector: spec.selector ?? {},
			meta: {
				type: spec.type ?? 'ClusterIP',
				port: ports,
				selector: Object.entries(spec.selector ?? {}).map(([k, v]) => `${k}=${v}`).join(', ')
			}
		};
	});
}

export function parseDeployments(list: KList, ns: string): K8sResource[] {
	return (list.items ?? []).map((item: KItem) => {
		const m = meta(item);
		const spec = item.spec ?? {};
		const status = item.status ?? {};
		const container = (spec.template?.spec?.containers ?? [])[0] ?? {};
		return {
			id: `dep-${m.name}`,
			type: 'deployment' as const,
			name: m.name,
			namespace: ns,
			labels: m.labels,
			selector: spec.selector?.matchLabels ?? {},
			meta: {
				replicas: `${status.readyReplicas ?? 0}/${spec.replicas ?? 0}`,
				strategy: spec.strategy?.type ?? 'RollingUpdate',
				image: container.image ?? ''
			},
			// Store volumes/envFrom for connection building
			_spec: spec.template?.spec
		} as K8sResource;
	});
}

export function parseStatefulSets(list: KList, ns: string): K8sResource[] {
	return (list.items ?? []).map((item: KItem) => {
		const m = meta(item);
		const spec = item.spec ?? {};
		const status = item.status ?? {};
		const container = (spec.template?.spec?.containers ?? [])[0] ?? {};
		return {
			id: `ss-${m.name}`,
			type: 'statefulset' as const,
			name: m.name,
			namespace: ns,
			labels: m.labels,
			selector: spec.selector?.matchLabels ?? {},
			meta: {
				replicas: `${status.readyReplicas ?? 0}/${spec.replicas ?? 0}`,
				image: container.image ?? ''
			},
			_spec: spec.template?.spec
		} as K8sResource;
	});
}

export function parseConfigMaps(list: KList, ns: string): K8sResource[] {
	return (list.items ?? []).map((item: KItem) => {
		const m = meta(item);
		const keys = Object.keys(item.data ?? {});
		const size = JSON.stringify(item.data ?? {}).length;
		return {
			id: `cm-${m.name}`,
			type: 'configmap' as const,
			name: m.name,
			namespace: ns,
			labels: m.labels,
			meta: {
				keys: keys.join(', '),
				count: keys.length,
				size: size > 1024 ? `${(size / 1024).toFixed(1)} KB` : `${size} B`
			}
		};
	});
}

export function parseSecrets(list: KList, ns: string): K8sResource[] {
	return (list.items ?? [])
		.filter((item: KItem) => {
			const type = item.type ?? '';
			// Skip service account tokens
			return type !== 'kubernetes.io/service-account-token';
		})
		.map((item: KItem) => {
			const m = meta(item);
			const keys = Object.keys(item.data ?? {});
			return {
				id: `sec-${m.name}`,
				type: 'secret' as const,
				name: m.name,
				namespace: ns,
				labels: m.labels,
				meta: {
					type: item.type ?? 'Opaque',
					keys: keys.join(', '),
					count: keys.length
				}
			};
		});
}

export function parsePVCs(list: KList, ns: string): K8sResource[] {
	return (list.items ?? []).map((item: KItem) => {
		const m = meta(item);
		const spec = item.spec ?? {};
		const status = item.status ?? {};
		return {
			id: `pvc-${m.name}`,
			type: 'pvc' as const,
			name: m.name,
			namespace: ns,
			labels: m.labels,
			meta: {
				size: spec.resources?.requests?.storage ?? '?',
				storageClass: spec.storageClassName ?? 'default',
				access: (spec.accessModes ?? []).join(', '),
				phase: status.phase ?? 'Unknown'
			}
		};
	});
}

export function parseHPAs(list: KList, ns: string): K8sResource[] {
	return (list.items ?? []).map((item: KItem) => {
		const m = meta(item);
		const spec = item.spec ?? {};
		const status = item.status ?? {};
		const metrics = (spec.metrics ?? []).find((m: KItem) => m.type === 'Resource' && m.resource?.name === 'cpu');
		const currentMetrics = (status.currentMetrics ?? []).find((m: KItem) => m.type === 'Resource' && m.resource?.name === 'cpu');
		return {
			id: `hpa-${m.name}`,
			type: 'hpa' as const,
			name: m.name,
			namespace: ns,
			labels: m.labels,
			meta: {
				min: spec.minReplicas ?? 1,
				max: spec.maxReplicas ?? 10,
				current: status.currentReplicas ?? 0,
				cpuTarget: metrics?.resource?.target?.averageUtilization ? `${metrics.resource.target.averageUtilization}%` : '?',
				cpuCurrent: currentMetrics?.resource?.current?.averageUtilization ? `${currentMetrics.resource.current.averageUtilization}%` : '?',
				targetKind: spec.scaleTargetRef?.kind ?? '',
				targetName: spec.scaleTargetRef?.name ?? ''
			}
		};
	});
}

export function parseIngresses(list: KList, ns: string): K8sResource[] {
	return (list.items ?? []).map((item: KItem) => {
		const m = meta(item);
		const spec = item.spec ?? {};
		const rules = spec.rules ?? [];
		const hosts = rules.map((r: KItem) => r.host).filter(Boolean);
		const tls = (spec.tls ?? []).length > 0;
		return {
			id: `ing-${m.name}`,
			type: 'ingress' as const,
			name: m.name,
			namespace: ns,
			labels: m.labels,
			meta: {
				host: hosts.join(', '),
				tls,
				class: spec.ingressClassName ?? m.labels['kubernetes.io/ingress.class'] ?? ''
			},
			_spec: spec
		} as K8sResource;
	});
}

export function parseIngressRoutes(list: KList, ns: string): K8sResource[] {
	return (list.items ?? []).map((item: KItem) => {
		const m = meta(item);
		const spec = item.spec ?? {};
		const routes = spec.routes ?? [];
		const matches = routes.map((r: KItem) => r.match).filter(Boolean);
		return {
			id: `ir-${m.name}`,
			type: 'ingressroute' as const,
			name: m.name,
			namespace: ns,
			labels: m.labels,
			meta: {
				entryPoints: (spec.entryPoints ?? []).join(', '),
				routes: matches.join('; ')
			},
			_spec: spec
		} as K8sResource;
	});
}

export function parseMiddlewares(list: KList, ns: string): K8sResource[] {
	return (list.items ?? []).map((item: KItem) => {
		const m = meta(item);
		const spec = item.spec ?? {};
		const types = Object.keys(spec).filter(k => k !== 'apiVersion' && k !== 'kind');
		return {
			id: `mw-${m.name}`,
			type: 'middleware' as const,
			name: m.name,
			namespace: ns,
			labels: m.labels,
			meta: {
				types: types.join(', ')
			}
		};
	});
}

export function parseNodes(list: KList): K8sNode[] {
	return (list.items ?? []).map((item: KItem) => {
		const m = item.metadata ?? {};
		const labels = m.labels ?? {};
		const isControl = labels['node-role.kubernetes.io/control-plane'] !== undefined ||
			labels['node-role.kubernetes.io/master'] !== undefined;
		return {
			id: m.name ?? '',
			role: isControl ? 'control-plane' : 'worker',
			cpu: 0,
			ram: 0,
			pods: []
		};
	});
}

export function parsePodMetricsText(text: string, ns: string): PodMetrics[] {
	return text.trim().split('\n').filter(Boolean).map(line => {
		const parts = line.trim().split(/\s+/);
		return {
			name: parts[0] ?? '',
			namespace: ns,
			cpu: parts[1] ?? '0m',
			ram: parts[2] ?? '0Mi'
		};
	});
}

export function parseNodeMetricsText(text: string): NodeMetrics[] {
	return text.trim().split('\n').filter(Boolean).map(line => {
		const parts = line.trim().split(/\s+/);
		return {
			name: parts[0] ?? '',
			cpuPercent: parseInt(parts[2] ?? '0', 10),
			ramPercent: parseInt(parts[4] ?? '0', 10)
		};
	});
}

function parseCpuMillis(val: string | undefined): number {
	if (!val) return 0;
	if (val.endsWith('m')) return parseInt(val, 10);
	return Math.round(parseFloat(val) * 1000);
}

function parseMemMi(val: string | undefined): number {
	if (!val) return 0;
	if (val.endsWith('Mi')) return parseInt(val, 10);
	if (val.endsWith('Gi')) return Math.round(parseFloat(val) * 1024);
	if (val.endsWith('Ki')) return Math.round(parseInt(val, 10) / 1024);
	return Math.round(parseInt(val, 10) / (1024 * 1024));
}
