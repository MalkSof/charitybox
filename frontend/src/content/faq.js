// Preguntas de la portada. También van como datos estructurados para los buscadores (scripts/prerender.mjs).
export const faq = {
  es: [
    ['¿CharityBox se queda con algo de lo que donan?', 'No. La plataforma no cobra comisión. La única que se descuenta es la de MercadoPago o Stripe por procesar el pago.'],
    ['¿A dónde llega la plata?', 'Directo a la cuenta de MercadoPago o Stripe de tu institución. CharityBox nunca la recibe ni la retiene.'],
    ['¿El donante tiene que registrarse?', 'No en CharityBox. Elige el monto, desliza la moneda y paga. Puede dejar su nombre y una dedicatoria, o donar de forma anónima.'],
    ['¿Puedo recibir donaciones de otros países?', 'Sí, con Stripe, que acepta tarjetas de todo el mundo. Hace falta una cuenta de Stripe de la institución. Stripe no abre cuentas en Argentina, así que tiene que estar a nombre de una entidad en un país habilitado.'],
    ['¿Cómo puede ser gratis?', 'Las alcancías muestran publicidad de productos de Malka Digital, que es quien hace CharityBox. Con eso se sostiene.'],
    ['¿Puedo usar mi propio dominio?', 'Sí, es lo único pago. Tu alcancía pasa a estar en una dirección como donar.tuinstitucion.org.'],
  ],
  en: [
    ['Does CharityBox keep any of the donations?', 'No. The platform takes no fee. The only deduction is Stripe’s fee for processing the payment.'],
    ['Where does the money go?', 'Straight to your organization’s own Stripe account. CharityBox never receives or holds it.'],
    ['Do donors need an account?', 'Not with CharityBox. They choose an amount, slide the coin in and pay. They can leave their name and a dedication, or give anonymously.'],
    ['Which countries can use it?', 'You need a Stripe account for your organization, and Stripe is available in more than 40 countries, including the United States, Canada, the United Kingdom and Australia. It doesn’t open accounts in Israel or Argentina yet. Organizations in Argentina can use MercadoPago.'],
    ['How can it be free?', 'The boxes show ads for products from Malka Digital, the company behind CharityBox. That’s what pays for it.'],
    ['Can I use my own domain?', 'Yes, and it’s the only paid option. Your box can live at an address like give.yourorganization.org.'],
  ],
}
