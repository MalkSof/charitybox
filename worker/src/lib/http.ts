// Punto único de salida HTTP hacia servicios externos (MercadoPago, Cloudflare, DNS).
// Los tests lo reemplazan con setFetcher().
type Fetcher = (input: string, init?: RequestInit) => Promise<Response>
let impl: Fetcher = (input, init) => fetch(input, init)

export const http: Fetcher = (input, init) => impl(input, init)
export function setFetcher(f: Fetcher | null) {
  impl = f ?? ((input, init) => fetch(input, init))
}
