# retro-k8s

**Your Kubernetes cluster deserves to be monitored like it's 1989.**

A completely unnecessary -- yet absolutely essential -- Kubernetes dashboard that visualizes your cluster resources with a glorious retro CRT aesthetic. Because `kubectl get pods` is fine, but have you tried watching your pods as glowing neon diamonds on a scanline-ridden screen while a pixel-art old man shuffles across during loading?

No? Then you haven't lived.

<p align="center">
  <img src="screenshot.png" alt="retro-k8s screenshot" width="800">
  <br>
  <em>Yes, this is a real Kubernetes dashboard. No, your monitor is not broken. Yes, the CRT glow is intentional. No, we will not add a light mode.</em>
</p>

## What is this?

retro-k8s is a real-time Kubernetes cluster visualizer built with SvelteKit. It maps your namespaces, pods, services, ingresses, volumes, configmaps, and secrets as an interactive node graph -- like the world's most over-engineered network diagram, except it glows cyan and makes you feel like you're hacking into NORAD.

### Features nobody asked for (but everyone needs)

- **Interactive resource map** -- SVG-based visualization with zoom, pan, and hover tooltips. Pods are diamonds. Services are hexagons. Why? Because rectangles are for spreadsheets.
- **Live metrics** -- CPU and RAM usage updated every 3 seconds with sparkline history, so you can watch your memory leak in real-time with style.
- **Animated connections** -- Dashed lines with different patterns per resource type. It's like a screensaver that also tells you which Service talks to which Pod.
- **Multi-namespace support** -- Switch namespaces with smooth transitions and enjoy the pixel-art old man walking across the screen while data loads. He's not fast. Neither is your cluster.
- **Node zones** -- Pods grouped by their host nodes, because even chaos deserves some structure.
- **Connection filtering** -- Toggle visibility of services, ingress, volumes, configmaps, and secrets. Hide the mess. Pretend it's fine.
- **CRT aesthetic** -- Press Start 2P font, neon glow effects, scanlines, and a dark background. Your SRE on-call rotation just got 300% more atmospheric.

## Quick start

### Run locally

```sh
npm install
npm run dev
```

> Note: Without a Kubernetes cluster, you'll get a very pretty empty screen. Still worth it.

### Docker

```sh
# Build for your platform
docker build -t retro-k8s .

# Build multi-arch (because your cluster has opinions about CPU architectures)
docker buildx build --platform linux/amd64,linux/arm64 -t retro-k8s .

# Run it
docker run -p 3000:3000 retro-k8s
```

### Deploy to Kubernetes

```sh
kubectl apply -f k8s/
```

This creates:
- Namespace `retro-k8s`
- ServiceAccount with a read-only ClusterRole (we look, we don't touch)
- Deployment on port 3000 (non-root, read-only filesystem, because we're responsible adults)
- ClusterIP Service (port 80 -> 3000)

Verify RBAC:

```sh
kubectl auth can-i --as=system:serviceaccount:retro-k8s:retro-k8s --list
```

## Tech stack

| Layer | Choice | Justification |
|-------|--------|---------------|
| Frontend | SvelteKit | Because React was too mainstream for a retro project |
| Styling | Pure CSS | Hand-crafted glow effects. No Tailwind. We suffer with purpose. |
| Font | Press Start 2P | The only acceptable font for monitoring infrastructure |
| Backend | SvelteKit + kubectl | Server-side API routes that shell out to kubectl. Enterprise-grade. |
| Container | Node.js + kubectl binary | Baked into the image like it's 2015 |
| K8s | Standard manifests | No Helm chart. We write YAML by hand like our ancestors. |

## Why does this exist?

Look, sometimes you're sitting in front of Grafana at 2 AM during an incident, and you think: *"What if this dashboard looked like it ran on a Commodore 64?"*

And then instead of going to sleep like a normal person, you build it.

retro-k8s won't replace your monitoring stack. It won't page you when things break. It won't even help you fix anything. But it **will** make your colleagues stop by your desk and say *"wait, what is THAT?"* -- and honestly, isn't that what engineering is all about?

## Contributing

Found a bug? That's a feature -- it adds to the retro authenticity.

But seriously, PRs are welcome. Bonus points if your contribution includes more pixel art or additional unnecessary visual effects.

## License

MIT -- Use it, fork it, deploy it to production. We dare you.
