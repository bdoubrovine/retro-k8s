export type ResourceType =
	| 'ingress'
	| 'ingressroute'
	| 'middleware'
	| 'service'
	| 'deployment'
	| 'statefulset'
	| 'pod'
	| 'configmap'
	| 'secret'
	| 'pvc'
	| 'hpa';

export interface K8sResource {
	id: string;
	type: ResourceType;
	name: string;
	namespace: string;
	node?: string;
	status?: string;
	meta: Record<string, string | number | boolean>;
	ownerRefs?: { kind: string; name: string }[];
	labels?: Record<string, string>;
	selector?: Record<string, string>;
}

export interface K8sConnection {
	from: string;
	to: string;
	type: 'service' | 'ingress' | 'volume' | 'configmap' | 'secret';
}

export interface K8sNode {
	id: string;
	role: string;
	cpu: number;
	ram: number;
	pods: { id: string; name: string; status: string }[];
}

export interface LayoutPosition {
	x: number;
	y: number;
}

export interface LayoutResult {
	positions: Record<string, LayoutPosition>;
	width: number;
	height: number;
}

export interface PodMetrics {
	name: string;
	namespace: string;
	cpu: string;
	ram: string;
}

export interface NodeMetrics {
	name: string;
	cpuPercent: number;
	ramPercent: number;
}

export interface NamespaceData {
	namespace: string;
	resources: K8sResource[];
	connections: K8sConnection[];
	nodes: K8sNode[];
	layout: LayoutResult;
	podMetrics: PodMetrics[];
	nodeMetrics: NodeMetrics[];
}
