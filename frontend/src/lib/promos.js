import { t } from './i18n'

// Productos de Malka Digital que CharityBox promociona. Los links llevan UTM para medir de dónde vienen las visitas.
const utm = (url, place) => `${url}?utm_source=charitybox&utm_medium=referral&utm_campaign=${place}`

export const PROMOS = {
  parnasa: {
    key: 'parnasa',
    brand: 'Parnasá',
    mark: 'P',
    headline: t('Llevá la cuenta de tu maaser sin esfuerzo', 'Keep track of your maaser with ease'),
    text: t('Anotá tus ingresos y donaciones y Parnasá calcula tu maaser solo. Se prueba gratis.', 'Log your income and donations and Parnasá works out your maaser for you. Free to try.'),
    cta: t('Probar Parnasá', 'Try Parnasá'),
    url: 'https://getparnasa.com/',
  },
  malka: {
    key: 'malka',
    brand: 'Malka Digital',
    mark: 'M',
    headline: t('¿Necesitás una web, una app o automatizar tu negocio?', 'Need a website, an app or business automation?'),
    text: t('Software, aplicaciones y sitios web a medida, con trato cercano.', 'Custom software, apps and websites, with a personal touch.'),
    cta: t('Hablá con Malka Digital', 'Talk to Malka Digital'),
    url: 'https://malkadigital.com/',
  },
}

export const promoUrl = (promo, place) => utm(promo.url, place)
