import type { ResourceType } from '$lib/types/k8s.js';

export interface ResTypeInfo {
	label: string;
	color: string;
	icon: string;
	shape: string;
}

export const RES_TYPES: Record<ResourceType, ResTypeInfo> = {
	ingress: { label: 'Ingress', color: '#e040fb', icon: '\u{1F310}', shape: 'diamond' },
	ingressroute: { label: 'IngressRoute', color: '#e040fb', icon: '\u{1F310}', shape: 'diamond' },
	middleware: { label: 'Middleware', color: '#e040fb', icon: '\u{1F6E1}', shape: 'diamond' },
	service: { label: 'Service', color: '#00e5ff', icon: '\u{1F517}', shape: 'hexagon' },
	deployment: { label: 'Deployment', color: '#448aff', icon: '\u{1F4E6}', shape: 'rect' },
	statefulset: { label: 'StatefulSet', color: '#448aff', icon: '\u{1F4E6}', shape: 'rect' },
	pod: { label: 'Pod', color: '#39ff14', icon: '\u{1F7E2}', shape: 'square' },
	configmap: { label: 'ConfigMap', color: '#ffd600', icon: '\u{1F4C4}', shape: 'file' },
	secret: { label: 'Secret', color: '#ff1744', icon: '\u{1F512}', shape: 'lock' },
	pvc: { label: 'PVC', color: '#ff6d00', icon: '\u{1F4BE}', shape: 'disk' },
	hpa: { label: 'HPA', color: '#b388ff', icon: '\u{2696}', shape: 'scale' }
};

export const CONN_TYPES = [
	{ type: 'service' as const, label: 'Service Link', color: '#00e5ff', dash: '6 3' },
	{ type: 'ingress' as const, label: 'Ingress Route', color: '#e040fb', dash: '4 4' },
	{ type: 'volume' as const, label: 'Volume Mount', color: '#ff6d00', dash: '2 4' },
	{ type: 'configmap' as const, label: 'ConfigMap Ref', color: '#ffd600', dash: '8 2' },
	{ type: 'secret' as const, label: 'Secret Ref', color: '#ff1744', dash: '3 6' }
];
