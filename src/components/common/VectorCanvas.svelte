<script lang="ts">
	import { onMount } from 'svelte';
	import * as d3 from 'd3';
	import { theme } from '~/constants/theme';
	import { vectorHeight } from '~/store';

	let visibleDimension = Math.floor($vectorHeight * 3.5) * 4;
	export let active: boolean = false;
	export let data: number[] = new Array(visibleDimension).fill(0).map((d) => Math.random());
	export let colorScale: string | ((t: number, i: number) => string) | undefined = undefined;

	let canvas: HTMLCanvasElement;
	let hovered = false;

	const lineHeight = 1;

	$: colorKey =
		typeof colorScale === 'string' && colorScale in theme.colors
			? (colorScale as keyof typeof theme.colors)
			: 'gray';
	$: color =
		typeof colorScale === 'function'
			? colorScale
			: d3.interpolate(theme.colors[colorKey][100], theme.colors[colorKey][400]);

	function drawCanvas(colorForValue: (value: number, index: number) => string) {
		if (!canvas || (!active && !hovered)) return;
		const ctx = canvas.getContext('2d');
		if (!ctx) return;

		const parent = canvas.parentElement;
		if (!parent) return;
		const width = parent.clientWidth;
		const height = parent.clientHeight;
		if (!width || !height) return;

		const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
		const targetWidth = Math.max(1, Math.round(width * pixelRatio));
		const targetHeight = Math.max(1, Math.round(height * pixelRatio));
		if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
			canvas.width = targetWidth;
			canvas.height = targetHeight;
		} else {
			ctx.clearRect(0, 0, targetWidth, targetHeight);
		}
		canvas.style.width = `${width}px`;
		canvas.style.height = `${height}px`;

		const rowStep = lineHeight * pixelRatio;
		for (let i = 0; i < height / lineHeight; i++) {
			const value = data[i];
			ctx.fillStyle = colorForValue(value, i);
			ctx.fillRect(0, i * rowStep, targetWidth, rowStep);
		}
	}

	onMount(() => {
		const unsubscribe = vectorHeight.subscribe(() => drawCanvas(color));
		return () => {
			unsubscribe();
		};
	});

	$: if (data && canvas) {
		drawCanvas(color);
	}

	$: if (active && canvas) {
		drawCanvas(color);
	}
</script>

<canvas
	width="0"
	height="0"
	class:active
	bind:this={canvas}
	on:mouseenter={() => {
		if (!hovered) {
			hovered = true;
			drawCanvas(color);
		}
	}}
	on:mouseleave={() => {
		hovered = false;
	}}
></canvas>

<style lang="scss">
	canvas {
		position: absolute;
		top: 0;
		left: 0;
		opacity: 0;
		display: block;
		width: 100%;
		height: 100%;
		overflow: hidden;
		transition: opacity 0.2s;

		&.active {
			opacity: 1;
		}

		&:hover {
			opacity: 1;
		}
	}
</style>
