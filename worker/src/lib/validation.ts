import { z } from 'zod'
import { ValidationError } from './errors'

export { z }

/** Valida y devuelve los datos, o lanza un 422 con errores por campo. */
export function parse<T extends z.ZodType>(schema: T, data: unknown): z.infer<T> {
  const r = schema.safeParse(data)
  if (r.success) return r.data
  const errors: Record<string, string[]> = {}
  for (const issue of r.error.issues) {
    const key = issue.path.join('.') || '_'
    ;(errors[key] ??= []).push(issue.message)
  }
  throw new ValidationError(errors)
}

export async function body(req: { json: () => Promise<unknown> }): Promise<unknown> {
  try {
    return await req.json()
  } catch {
    return {}
  }
}

const trimmed = (max: number) => z.string().trim().max(max, `Máximo ${max} caracteres.`)
export const optionalText = (max: number) =>
  z.preprocess((v) => (v === '' ? null : v), trimmed(max).nullable().optional())
export const requiredText = (min: number, max: number, label = 'Este campo') =>
  trimmed(max).min(min, `${label} es obligatorio${min > 1 ? ` (mínimo ${min} caracteres)` : ''}.`)
export const email = () => z.string().trim().toLowerCase().max(190).email('Ingresá un email válido.')
export const optionalEmail = () => z.preprocess((v) => (v === '' ? null : v), email().nullable().optional())
export const httpUrl = () =>
  z.string().trim().max(500).url('Ingresá una URL válida.').refine((u) => /^https?:\/\//i.test(u), 'La URL tiene que empezar con http o https.')
export const optionalUrl = () => z.preprocess((v) => (v === '' ? null : v), httpUrl().nullable().optional())

export const password = () =>
  z
    .string()
    .min(12, 'La contraseña tiene que tener al menos 12 caracteres.')
    .max(255)
    .refine((p) => /[a-z]/.test(p) && /[A-Z]/.test(p), 'La contraseña tiene que tener mayúsculas y minúsculas.')
    .refine((p) => /\d/.test(p), 'La contraseña tiene que tener al menos un número.')
