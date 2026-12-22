// Productos de Malka Digital que CharityBox promociona. Los links llevan UTM para medir de dónde vienen las visitas.
const utm = (url, place) => `${url}?utm_source=charitybox&utm_medium=referral&utm_campaign=${place}`

export const PROMOS = {
  parnasa: {
    key: 'parnasa',
    brand: 'Parnasá',
    mark: 'P',
    headline: 'Llevá la cuenta de tu maaser sin esfuerzo',
    text: 'Anotá tus ingresos y donaciones y Parnasá calcula tu maaser solo. Se prueba gratis.',
    cta: 'Probar Parnasá',
    url: 'https://getparnasa.com/',
  },
  malka: {
    key: 'malka',
    brand: 'Malka Digital',
    mark: 'M',
    headline: '¿Necesitás una web, una app o automatizar tu negocio?',
    text: 'Software, aplicaciones y sitios web a medida, con trato cercano.',
    cta: 'Hablá con Malka Digital',
    url: 'https://malkadigital.com/',
  },
}

export const promoUrl = (promo, place) => utm(promo.url, place)
