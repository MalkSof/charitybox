export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** Llama a cb una sola vez, cuando el elemento entra en pantalla. Devuelve cómo cancelar. */
export function onVisible(el, cb) {
  const io = new IntersectionObserver((entries) => {
    if (!entries.some((e) => e.isIntersecting)) return
    io.disconnect()
    cb()
  }, { threshold: 0.15 })
  io.observe(el)
  return () => io.disconnect()
}

/** v-reveal="ms": el elemento sube y aparece al entrar en pantalla, con esa demora. */
export const vReveal = {
  mounted(el, { value = 0 }) {
    if (reducedMotion()) return
    el.style.setProperty('--reveal-delay', `${value}ms`)
    el.classList.add('reveal')
    el._stopReveal = onVisible(el, () => el.classList.add('reveal-in'))
  },
  unmounted: (el) => el._stopReveal?.(),
}
