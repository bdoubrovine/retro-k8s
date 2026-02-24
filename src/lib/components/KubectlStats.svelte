<script lang="ts">
	let callsPerMinute: number = $state(0);
	let cacheHits: number = $state(0);

	$effect(() => {
		async function poll() {
			try {
				const res = await fetch('/api/kubectl-stats');
				if (res.ok) {
					const data = await res.json();
					callsPerMinute = data.callsPerMinute;
					cacheHits = data.cacheHits;
				}
			} catch {
				// ignore
			}
		}

		poll();
		const interval = setInterval(poll, 5000);
		return () => clearInterval(interval);
	});
</script>

<div class="kubectl-stats">
	<span class="label">KUBECTL/MIN</span>
	<span class="value">{callsPerMinute}</span>
	<span class="label">CACHE</span>
	<span class="value cache">{cacheHits}</span>
</div>

<style>
	.kubectl-stats {
		position: fixed;
		bottom: 8px;
		right: 12px;
		font-family: 'Press Start 2P', monospace;
		font-size: 7px;
		display: flex;
		align-items: center;
		gap: 6px;
		background: rgba(8, 14, 26, 0.8);
		padding: 4px 8px;
		pointer-events: none;
		z-index: 100;
	}
	.label {
		color: #445;
	}
	.value {
		color: var(--cyan);
		text-shadow: 0 0 8px rgba(0, 229, 255, 0.4);
	}
	.value.cache {
		color: var(--green);
		text-shadow: 0 0 8px rgba(57, 255, 20, 0.4);
	}
</style>
