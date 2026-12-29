// Keep the published Float32 image as the CPU field. Only a shader binding
// sees the filterable byte or half-float copy. Track distances stay float32.
import { DataTexture, DataUtils, FloatType, HalfFloatType, LinearFilter, RGBAFormat } from 'three'

const packed = Symbol('packed field')

export const fieldUpload = texture => texture?.[packed] ?? texture

export class FieldTexture extends DataTexture {
  constructor(data, width, height, type) {
    super(data, width, height, RGBAFormat, FloatType)
    if (type !== FloatType) {
      const Pixels = type === HalfFloatType ? Uint16Array : Uint8Array
      const t = this[packed] = new DataTexture(new Pixels(data.length), width, height, RGBAFormat, type)
      t.minFilter = t.magFilter = LinearFilter
    }
    this.needsUpdate = true
  }

  set needsUpdate(value) {
    const t = this[packed]
    if (value && t) {
      const data = this.image.data, pixels = t.image.data
      if (t.type === HalfFloatType) {
        for (let k = 0; k < data.length; k++) pixels[k] = DataUtils.toHalfFloat(data[k])
      } else {
        for (let k = 0; k < data.length; k++) pixels[k] = Math.round(255 * Math.max(0, Math.min(1, data[k])))
      }
      t.needsUpdate = true
    }
    super.needsUpdate = value
  }

  clone() {
    const { data, width, height } = this.image
    return new FieldTexture(data, width, height, fieldUpload(this).type).copy(this)
  }

  dispose() {
    this[packed]?.dispose()
    super.dispose()
  }
}

// A cover or a deposit can be replaced after the program was built.
export function shaderField(ref) {
  return ref?.value?.[packed] ? { get value() { return fieldUpload(ref.value) } } : ref
}

export function shaderFields(uniforms) {
  const result = {}
  for (const key of Object.keys(uniforms)) result[key] = shaderField(uniforms[key])
  return result
}
