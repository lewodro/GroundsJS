// Bundlers such as esbuild only emit files reached by an import.
import gravel from '../textures/gravel.webp'
import normal from '../textures/gravel-normal.webp'
import lawn from '../textures/lawn.webp'

export const textureURLs = () => [gravel, normal, lawn]
