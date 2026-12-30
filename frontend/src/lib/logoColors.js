/**
 * Colores distintivos del logo (hasta 3), para los detalles de la alcancía. Ignora blancos, grises y
 * bordes suavizados. Si el logo no se puede leer devuelve [] y la página queda solo con el color principal.
 */
export async function logoColors(url) {
  if (!url) return []
  try {
    const img = Object.assign(new Image(), { crossOrigin: 'anonymous', src: url })
    await img.decode()
    const scale = Math.min(1, 160 / Math.max(img.naturalWidth, img.naturalHeight))
    const w = Math.max(1, Math.round(img.naturalWidth * scale))
    const h = Math.max(1, Math.round(img.naturalHeight * scale))
    const ctx = Object.assign(document.createElement('canvas'), { width: w, height: h }).getContext('2d')
    ctx.drawImage(img, 0, 0, w, h)
    return distinctColors(ctx.getImageData(0, 0, w, h).data)
  } catch {
    return []
  }
}

/** Agrupa los píxeles por matiz (12 grupos) y devuelve el color más repetido de cada grupo importante. */
export function distinctColors(px, max = 3) {
  const groups = new Map()
  let total = 0
  for (let i = 0; i < px.length; i += 4) {
    const [r, g, b, a] = [px[i], px[i + 1], px[i + 2], px[i + 3]]
    const hi = Math.max(r, g, b)
    const d = hi - Math.min(r, g, b)
    if (a < 200 || d < 70) continue // transparente, blanco, negro o gris
    total++
    const hue = 60 * (hi === r ? ((g - b) / d + 6) % 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4)
    const key = Math.round(hue / 30) % 12
    const group = groups.get(key) ?? groups.set(key, { n: 0, tones: new Map() }).get(key)
    group.n++
    const tone = [r, g, b].map((v) => v >> 3).join()
    const t = group.tones.get(tone) ?? group.tones.set(tone, { n: 0, rgb: [r, g, b] }).get(tone)
    t.n++
  }
  return [...groups.values()]
    .filter((g) => g.n / total > 0.04)
    .sort((a, b) => b.n - a.n)
    .slice(0, max)
    .map((g) => [...g.tones.values()].sort((a, b) => b.n - a.n)[0].rgb)
    .map((rgb) => '#' + rgb.map((v) => v.toString(16).padStart(2, '0')).join(''))
}
