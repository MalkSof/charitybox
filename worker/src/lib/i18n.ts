export type Lang = 'es' | 'en'

/** Países donde el sitio se abre en español: América Latina, y España porque también se habla español. En el resto, en inglés. */
const SPANISH = new Set('AR BO BR CL CO CR CU DO EC ES GT HN HT MX NI PA PE PR PY SV UY VE'.split(' '))

export const isLang = (v: unknown): v is Lang => v === 'es' || v === 'en'

/** Lo que la persona eligió; si no eligió, según el país; si no se sabe el país, según el navegador. */
export function visitorLang(req: Request): Lang {
  const chosen = req.headers.get('cookie')?.match(/(?:^|;\s*)cb_lang=(es|en)(?:;|$)/)?.[1]
  if (isLang(chosen)) return chosen
  const country = (req.headers.get('cf-ipcountry') ?? (req.cf?.country as string | undefined) ?? '').toUpperCase()
  if (/^[A-Z]{2}$/.test(country) && country !== 'XX') return SPANISH.has(country) ? 'es' : 'en'
  return /^\s*en\b/i.test(req.headers.get('accept-language') ?? '') ? 'en' : 'es'
}

/** Idioma de las respuestas de la API: el que manda la aplicación en Accept-Language. */
export const apiLang = (req: Request): Lang => (req.headers.get('accept-language') === 'en' ? 'en' : 'es')

/**
 * Mensajes de la API en inglés. En el código se escriben en español y se traducen recién al responder.
 * test/i18n.test.ts avisa si falta alguno.
 */
const EN: Record<string, string> = {
  'Alcancía no encontrada.': 'Donation box not found.',
  'Color inválido.': 'Invalid color.',
  'Credenciales inválidas.': 'Wrong email or password.',
  'Demasiados intentos. Esperá un minuto y probá de nuevo.': 'Too many attempts. Wait a minute and try again.',
  'El cobro de la plataforma no está configurado.': 'Platform payments are not set up.',
  'El monto es demasiado alto.': 'The amount is too high.',
  'El subdominio solo puede tener letras minúsculas, números y guiones, y no puede ser una palabra reservada.': 'The address can only have lowercase letters, numbers and hyphens, and can’t be a reserved word.',
  'El ícono no puede pesar más de 512 KB.': 'The icon can’t be larger than 512 KB.',
  'El ícono tiene que ser PNG.': 'The icon must be a PNG.',
  'A la clave le falta el permiso "Checkout Sessions" en Write.': 'The key is missing the "Checkout Sessions" permission set to Write.',
  'A la clave le falta el permiso "Webhook Endpoints" en Write.': 'The key is missing the "Webhook Endpoints" permission set to Write.',
  'MercadoPago es solo para instituciones de Argentina. Conectá Stripe.': 'MercadoPago is only for organizations in Argentina. Connect Stripe.',
  'Primero desconectá MercadoPago: es solo para instituciones de Argentina.': 'Disconnect MercadoPago first: it’s only for organizations in Argentina.',
  'El país no se puede cambiar porque la alcancía ya tiene donaciones.': 'The country can’t be changed because the box already has donations.',
  'Esa clave da acceso total a tu cuenta. Creá una con permisos limitados: empieza con rk_.': 'That key gives full access to your account. Create one with limited permissions: it starts with rk_.',
  'Esa no parece una clave de Stripe. Tiene que empezar con rk_live_.': 'That doesn’t look like a Stripe key. It has to start with rk_live_.',
  'Elegí una moneda de la lista.': 'Choose a currency from the list.',
  'Esta institución no recibe donaciones con ese medio de pago.': 'This organization doesn’t accept donations with that payment method.',
  'Elegí un país de la lista.': 'Choose a country from the list.',
  'Esa cuenta de Stripe todavía no puede cobrar en esa moneda. Revisá en Stripe que esté activada.': 'That Stripe account can’t accept payments in that currency yet. Check in Stripe that it’s activated.',
  'Esta institución todavía no puede recibir pagos por Stripe. Avisale para que revise su cuenta.': 'This organization can’t receive payments through Stripe yet. Please let them know so they can check their account.',
  'No se pudo iniciar el pago con Stripe.': 'We couldn’t start the Stripe payment.',
  'No se pudo terminar la conexión con Stripe. Probá de nuevo.': 'We couldn’t finish connecting to Stripe. Please try again.',
  'Stripe no aceptó esa clave.': 'Stripe didn’t accept that key.',
  'Stripe no responde. Probá de nuevo en unos minutos.': 'Stripe isn’t responding. Please try again in a few minutes.',
  'Elegí una imagen.': 'Choose an image.',
  'Esa contraseña apareció en filtraciones de datos. Elegí otra.': 'That password has appeared in data breaches. Choose another one.',
  'Esa persona tiene que crear su cuenta en CharityBox primero.': 'That person needs to create a CharityBox account first.',
  'Ese dominio no es válido.': 'That domain isn’t valid.',
  'Ese dominio pertenece a la plataforma.': 'That domain belongs to the platform.',
  'Ese dominio ya está en uso.': 'That domain is already in use.',
  'Ese no parece un Access Token de MercadoPago.': 'That doesn’t look like a MercadoPago Access Token.',
  'Ese subdominio ya está en uso.': 'That address is already taken.',
  'Esta institución todavía no puede recibir pagos por MercadoPago. Avisale para que revise su cuenta.': 'This organization can’t receive payments through MercadoPago yet. Please let them know so they can check their account.',
  'Esta institución todavía no recibe donaciones online.': 'This organization isn’t accepting online donations yet.',
  'Falta configurar BASE_DOMAIN.': 'BASE_DOMAIN is not set.',
  'Falta configurar ENCRYPTION_KEY en Cloudflare (mínimo 32 caracteres).': 'ENCRYPTION_KEY is not set in Cloudflare (at least 32 characters).',
  'Fecha inválida.': 'Invalid date.',
  'Ingresá un email válido.': 'Enter a valid email.',
  'Ingresá una URL válida.': 'Enter a valid URL.',
  'Institución no encontrada.': 'Organization not found.',
  'La URL tiene que empezar con http o https.': 'The URL must start with http or https.',
  'La alcancía no está disponible.': 'This donation box isn’t available.',
  'La conexión automática no está configurada. Cargá el Access Token a mano.': 'Automatic connection isn’t set up. Enter the Access Token by hand.',
  'La contraseña tiene que tener al menos 12 caracteres.': 'The password must have at least 12 characters.',
  'La contraseña tiene que tener al menos un número.': 'The password must have at least one number.',
  'La contraseña tiene que tener mayúsculas y minúsculas.': 'The password must have uppercase and lowercase letters.',
  'La imagen no puede pesar más de 1 MB.': 'The image can’t be larger than 1 MB.',
  'La imagen tiene que ser PNG, JPG o WEBP.': 'The image must be PNG, JPG or WEBP.',
  'La meta no puede ser negativa.': 'The goal can’t be negative.',
  'Las contraseñas no coinciden.': 'The passwords don’t match.',
  'Los datos no son válidos.': 'The data isn’t valid.',
  'MercadoPago no aceptó ese Access Token.': 'MercadoPago didn’t accept that Access Token.',
  'No autenticado.': 'Not signed in.',
  'No encontrada.': 'Not found.',
  'No encontrado.': 'Not found.',
  'No encontramos esta alcancía.': 'We couldn’t find this donation box.',
  'No es parte del equipo.': 'Not a member of the team.',
  'No se pudo iniciar el pago con MercadoPago.': 'We couldn’t start the MercadoPago payment.',
  'No se puede quitar al dueño de la institución.': 'The organization’s owner can’t be removed.',
  'No tenés permiso para esta acción.': 'You don’t have permission to do this.',
  'Ocurrió un error. Probá de nuevo en unos minutos.': 'Something went wrong. Please try again in a few minutes.',
  'Primero indicá el dominio.': 'Enter the domain first.',
  'Public key inválida.': 'Invalid public key.',
  'Rol inválido.': 'Invalid role.',
  'Solo minúsculas, números y guiones.': 'Only lowercase letters, numbers and hyphens.',
  'Ya es parte del equipo.': 'Already a member of the team.',
  'Ya existe una cuenta con ese email.': 'An account with that email already exists.',
  'Ya hay una alcancía con esa dirección.': 'There’s already a box with that address.',
}

const FIELDS: Record<string, string> = {
  'El nombre': 'The name', 'El nombre de la institución': 'The organization name', 'El título': 'The title',
}

/** Mensajes con una parte variable. */
const EN_PATTERNS: [RegExp, (...m: string[]) => string][] = [
  [/^Máximo (\d+) caracteres\.$/, (_, n) => `Maximum ${n} characters.`],
  [/^El monto mínimo es (.+)\.$/, (_, n) => `The minimum amount is ${n}.`],
  [/^Cada monto tiene que ser de al menos (.+)\.$/, (_, n) => `Each amount must be at least ${n}.`],
  [/^(.+) es obligatorio(?: \(mínimo (\d+) caracteres\))?\.$/, (_, f, n) => `${FIELDS[f] ?? 'This field'} is required${n ? ` (at least ${n} characters)` : ''}.`],
]

export function translate(message: string, lang: Lang): string {
  if (lang === 'es') return message
  if (EN[message]) return EN[message]
  for (const [re, en] of EN_PATTERNS) if (re.test(message)) return message.replace(re, en)
  return message
}
