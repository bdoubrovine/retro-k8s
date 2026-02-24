import type { K8sResource, K8sConnection } from '$lib/types/k8s.js';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyResource = K8sResource & { _spec?: any };

export function buildConnections(resources: K8sResource[]): K8sConnection[] {
	const conns: K8sConnection[] = [];
	const seen = new Set<string>();

	function add(from: string, to: string, type: K8sConnection['type']) {
		const key = `${from}|${to}|${type}`;
		if (seen.has(key)) return;
		// Verify both resources exist
		if (!resources.find(r => r.id === from) || !resources.find(r => r.id === to)) return;
		seen.add(key);
		conns.push({ from, to, type });
	}

	const byType = (t: string) => resources.filter(r => r.type === t) as AnyResource[];
	const byId = (id: string) => resources.find(r => r.id === id) as AnyResource | undefined;

	const ingresses = byType('ingress');
	const ingressRoutes = byType('ingressroute');
	const services = byType('service');
	const deployments = byType('deployment');
	const statefulsets = byType('statefulset');
	const pods = byType('pod');
	const hpas = byType('hpa');

	// Ingress -> Service (from spec.rules[].http.paths[].backend.service.name)
	for (const ing of ingresses) {
		const spec = ing._spec;
		if (!spec) continue;
		for (const rule of spec.rules ?? []) {
			for (const path of rule.http?.paths ?? []) {
				const svcName = path.backend?.service?.name;
				if (svcName) {
					const svc = services.find(s => s.name === svcName);
					if (svc) add(ing.id, svc.id, 'ingress');
				}
			}
		}
		// TLS secrets
		for (const tls of spec.tls ?? []) {
			if (tls.secretName) {
				const sec = resources.find(r => r.type === 'secret' && r.name === tls.secretName);
				if (sec) add(sec.id, ing.id, 'secret');
			}
		}
	}

	// IngressRoute -> Service (from spec.routes[].services[].name)
	for (const ir of ingressRoutes) {
		const spec = ir._spec;
		if (!spec) continue;
		for (const route of spec.routes ?? []) {
			for (const svc of route.services ?? []) {
				const target = services.find(s => s.name === svc.name);
				if (target) add(ir.id, target.id, 'ingress');
			}
		}
	}

	// Service -> Deployment/StatefulSet (match svc.selector against deploy.selector.matchLabels)
	for (const svc of services) {
		if (!svc.selector || Object.keys(svc.selector).length === 0) continue;

		for (const dep of [...deployments, ...statefulsets]) {
			if (labelsMatch(svc.selector, dep.selector)) {
				add(svc.id, dep.id, 'service');
			}
		}

		// Service -> Pods directly (for pods without a deployment, e.g. StatefulSet pods)
		for (const pod of pods) {
			if (labelsMatch(svc.selector, pod.labels)) {
				// Only connect directly if there's no deployment/ss in between
				const hasParent = [...deployments, ...statefulsets].some(
					d => labelsMatch(svc.selector, d.selector)
				);
				if (!hasParent) {
					add(svc.id, pod.id, 'service');
				}
			}
		}
	}

	// Deployment/StatefulSet -> Pods (via ownerReferences chain)
	for (const pod of pods) {
		if (!pod.ownerRefs?.length) continue;
		for (const ref of pod.ownerRefs) {
			if (ref.kind === 'ReplicaSet') {
				// Find the deployment that owns this ReplicaSet
				// RS name is typically <deployment-name>-<hash>
				for (const dep of deployments) {
					if (ref.name.startsWith(dep.name + '-')) {
						add(dep.id, pod.id, 'service');
						break;
					}
				}
			} else if (ref.kind === 'StatefulSet') {
				const ss = statefulsets.find(s => s.name === ref.name);
				if (ss) add(ss.id, pod.id, 'service');
			}
		}
	}

	// PVC -> Pod (from pod.spec.volumes[].persistentVolumeClaim.claimName)
	for (const pod of pods) {
		const volumes = pod._spec?.volumes ?? [];
		for (const vol of volumes) {
			if (vol.persistentVolumeClaim?.claimName) {
				const pvc = resources.find(r => r.type === 'pvc' && r.name === vol.persistentVolumeClaim.claimName);
				if (pvc) add(pvc.id, pod.id, 'volume');
			}
		}
	}

	// ConfigMap/Secret -> Deployment/StatefulSet (from envFrom, volumes, env valueFrom)
	for (const workload of [...deployments, ...statefulsets]) {
		const podSpec = workload._spec;
		if (!podSpec) continue;

		const containers = [...(podSpec.containers ?? []), ...(podSpec.initContainers ?? [])];

		for (const container of containers) {
			// envFrom
			for (const ef of container.envFrom ?? []) {
				if (ef.configMapRef?.name) {
					const cm = resources.find(r => r.type === 'configmap' && r.name === ef.configMapRef.name);
					if (cm) add(cm.id, workload.id, 'configmap');
				}
				if (ef.secretRef?.name) {
					const sec = resources.find(r => r.type === 'secret' && r.name === ef.secretRef.name);
					if (sec) add(sec.id, workload.id, 'secret');
				}
			}

			// env[].valueFrom
			for (const env of container.env ?? []) {
				if (env.valueFrom?.configMapKeyRef?.name) {
					const cm = resources.find(r => r.type === 'configmap' && r.name === env.valueFrom.configMapKeyRef.name);
					if (cm) add(cm.id, workload.id, 'configmap');
				}
				if (env.valueFrom?.secretKeyRef?.name) {
					const sec = resources.find(r => r.type === 'secret' && r.name === env.valueFrom.secretKeyRef.name);
					if (sec) add(sec.id, workload.id, 'secret');
				}
			}
		}

		// volumes
		for (const vol of podSpec.volumes ?? []) {
			if (vol.configMap?.name) {
				const cm = resources.find(r => r.type === 'configmap' && r.name === vol.configMap.name);
				if (cm) add(cm.id, workload.id, 'configmap');
			}
			if (vol.secret?.secretName) {
				const sec = resources.find(r => r.type === 'secret' && r.name === vol.secret.secretName);
				if (sec) add(sec.id, workload.id, 'secret');
			}
			if (vol.persistentVolumeClaim?.claimName) {
				const pvc = resources.find(r => r.type === 'pvc' && r.name === vol.persistentVolumeClaim.claimName);
				if (pvc) add(pvc.id, workload.id, 'volume');
			}
		}
	}

	// HPA -> Deployment/StatefulSet
	for (const hpa of hpas) {
		const targetName = hpa.meta.targetName as string;
		const targetKind = hpa.meta.targetKind as string;
		if (!targetName) continue;
		const targetType = targetKind === 'StatefulSet' ? 'statefulset' : 'deployment';
		const prefix = targetType === 'statefulset' ? 'ss' : 'dep';
		const target = byId(`${prefix}-${targetName}`);
		if (target) add(hpa.id, target.id, 'service');
	}

	return conns;
}

function labelsMatch(selector: Record<string, string> | undefined, labels: Record<string, string> | undefined): boolean {
	if (!selector || !labels) return false;
	return Object.entries(selector).every(([k, v]) => labels[k] === v);
}
