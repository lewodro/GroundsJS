// Only bundlers configured to emit WebP files select this entry.
export * from './index.js'
import { loadMaps } from './textures.js'
import gravel from '../textures/gravel.webp'
import normal from '../textures/gravel-normal.webp'
import lawn from '../textures/lawn.webp'

export function loadTextures(base, anisotropy) {
  return loadMaps(base, anisotropy, () => [gravel, normal, lawn].map(file => new URL(file, import.meta.url).href))
}
