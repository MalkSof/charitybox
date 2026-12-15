import { HTTPException } from 'hono/http-exception'
import type { ContentfulStatusCode } from 'hono/utils/http-status'

/** Error de validación con el mismo formato que usa el frontend: { message, errors: { campo: [msg] } } */
export class ValidationError extends Error {
  constructor(public errors: Record<string, string[]>) {
    super(Object.values(errors)[0]?.[0] ?? 'Los datos no son válidos.')
  }
}

export const fail = (status: ContentfulStatusCode, message: string): never => {
  throw new HTTPException(status, { message })
}

export const invalid = (field: string, message: string): never => {
  throw new ValidationError({ [field]: [message] })
}
