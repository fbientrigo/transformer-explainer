const CACHE_PREFIX = 'onnx-model-cache';
const CACHE_NAME = `${CACHE_PREFIX}-v2`;

/** @param {string[]} chunkUrls @returns {Promise<{hasCache: boolean, modelBuffers: ArrayBuffer[]}>} */
async function fetchModelChunks(chunkUrls) {
	/** @type {Cache | null} */
	let cache = null;
	if (typeof caches !== 'undefined') {
		try {
			await clearOldCaches();
			cache = await caches.open(CACHE_NAME);
		} catch {
			cache = null;
		}
	}

	let hasCache = false;
	const cachedResponses = cache
		? await Promise.all(chunkUrls.map((url) => cache.match(url)))
		: [];

	// add cache
	const fetchPromises = chunkUrls.map((url, index) => {
		if (!cachedResponses[index]) {
			// console.log(`Fetching and caching: ${url}`);
			return fetch(url).then((response) => {
				if (response.ok) {
					if (cache) {
						void cache.put(url, response.clone()).catch(() => {});
					}
					return response.arrayBuffer();
				} else {
					throw new Error(`Failed to fetch ${url}`);
				}
			});
		} else {
			hasCache = true;
			// console.log(`Using cached version: ${url}`);
			return cachedResponses[index].arrayBuffer();
		}
	});

	const modelBuffers = await Promise.all(fetchPromises);
	return { hasCache, modelBuffers };
}

/** @param {string[]} urls @returns {Promise<{hasCache: boolean, mergedArray: ArrayBuffer}>} */
export async function fetchAndMergeChunks(urls) {
	const { hasCache, modelBuffers: chunks } = await fetchModelChunks(urls);
	const totalSize = chunks.reduce((acc, chunk) => acc + chunk.byteLength, 0);
	const mergedArray = new Uint8Array(totalSize);
	let offset = 0;
	for (const chunk of chunks) {
		mergedArray.set(new Uint8Array(chunk), offset);
		offset += chunk.byteLength;
	}
	return { hasCache, mergedArray: mergedArray.buffer };
}

async function clearOldCaches() {
	const cacheNames = await caches.keys();
	await Promise.all(
		cacheNames.map((name) => {
			if (name !== CACHE_NAME && name.includes(CACHE_PREFIX)) {
				console.log(`Deleting old cache: ${name}`);
				return caches.delete(name);
			}
		})
	);
}
