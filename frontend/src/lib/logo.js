const MAX = 512

/**
 * Deja el logo listo para la alcancía: le saca los márgenes lisos (blancos o transparentes) y lo
 * achica a 512 px. Si el navegador no puede procesarlo, se sube el archivo original.
 */
export async function prepareLogo(file) {
  try {
    const bitmap = await createImageBitmap(file)
    const fit = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height))
    const w = Math.max(1, Math.round(bitmap.width * fit))
    const h = Math.max(1, Math.round(bitmap.height * fit))
    const source = draw(bitmap, 0, 0, bitmap.width, bitmap.height, w, h)
    const box = contentBox(source.getContext('2d').getImageData(0, 0, w, h).data, w, h)
    const scale = Math.min(1, MAX / Math.max(box.w, box.h))
    const out = draw(source, box.x, box.y, box.w, box.h, Math.round(box.w * scale), Math.round(box.h * scale))
    const blob = await new Promise((resolve) => out.toBlob(resolve, 'image/webp', 0.9))
    return blob ? new File([blob], 'logo', { type: blob.type }) : file
  } catch {
    return file
  }
}

function draw(image, x, y, w, h, outW, outH) {
  const canvas = Object.assign(document.createElement('canvas'), { width: outW, height: outH })
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(image, x, y, w, h, 0, 0, outW, outH)
  return canvas
}

/** Rectángulo que ocupa el dibujo: todo lo que no es igual al color de la esquina. */
function contentBox(px, w, h) {
  let left = w, top = h, right = -1, bottom = -1
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4
      const different = px[3] < 10 ? px[i + 3] > 10 : [0, 1, 2, 3].some((c) => Math.abs(px[i + c] - px[c]) > 6)
      if (!different) continue
      if (x < left) left = x
      if (x > right) right = x
      if (y < top) top = y
      if (y > bottom) bottom = y
    }
  }
  if (right < 0) return { x: 0, y: 0, w, h }
  return { x: left, y: top, w: right - left + 1, h: bottom - top + 1 }
}

/**
 * Ícono para la pantalla de inicio del celular: el logo centrado en un cuadrado blanco de 512 px, en
 * PNG (iOS no acepta otro formato). Devuelve null si el navegador no puede armarlo.
 */
export async function makeIcon(file) {
  try {
    const bitmap = await createImageBitmap(file)
    const N = 512
    const canvas = Object.assign(document.createElement('canvas'), { width: N, height: N })
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, N, N)
    const fit = (N * 0.78) / Math.max(bitmap.width, bitmap.height)
    const w = bitmap.width * fit, h = bitmap.height * fit
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(bitmap, (N - w) / 2, (N - h) / 2, w, h)
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'))
    return blob ? new File([blob], 'icon.png', { type: 'image/png' }) : null
  } catch {
    return null
  }
}
