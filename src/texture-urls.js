// Native modules resolve the maps relative to the installed source.
export function textureURLs() {
  return [
    new URL('../textures/gravel.webp', import.meta.url).href,
    new URL('../textures/gravel-normal.webp', import.meta.url).href,
    new URL('../textures/lawn.webp', import.meta.url).href,
  // Older Vite optimizers move the module under .vite/deps without moving the maps.
  ].map(url => url.replace('/node_modules/.vite/textures/', '/node_modules/groundsjs/textures/'))
}
