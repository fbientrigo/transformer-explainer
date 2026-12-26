<script>
	import katex from 'katex';

	export let math;
	export let displayMode = false;

	const options = {
		displayMode,
		throwOnError: false,
	};

	$: katexString = katex.renderToString(math, options);
</script>

{@html katexString}
