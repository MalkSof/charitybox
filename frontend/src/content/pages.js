// Páginas públicas de la plataforma, con su dirección, título y descripción en cada idioma.
// De acá salen las rutas, los títulos, el sitemap y lo que ven los buscadores (scripts/prerender.mjs).
export const LANGS = ['es', 'en']

export const PAGES = [
  {
    key: 'landing',
    es: {
      path: '/es',
      title: 'CharityBox: alcancía digital gratis para recibir donaciones',
      description: 'Creá gratis la alcancía digital de tu shul, escuela, comedor o fundación. Recibí donaciones con MercadoPago o Stripe directo en tu cuenta, sin comisión de CharityBox.',
    },
    en: {
      path: '/en',
      title: 'CharityBox: free online donation box for nonprofits',
      description: 'Create a free digital donation box for your synagogue, school or nonprofit. Card donations go straight to your own Stripe account, with no CharityBox fees.',
    },
  },
  {
    key: 'signup',
    es: {
      path: '/registro',
      title: 'Crear una alcancía digital gratis | CharityBox',
      description: 'Registrá tu institución y tené tu alcancía digital publicada en dos minutos, con dirección propia. Gratis y sin comisión de CharityBox.',
    },
    en: {
      path: '/signup',
      title: 'Create a free online donation box | CharityBox',
      description: 'Sign up your organization and get a donation page with its own web address in two minutes. Free, with no CharityBox fees.',
    },
  },
  {
    key: 'tzedakah',
    guide: true,
    es: {
      path: '/es/pushke-digital',
      nav: 'Pushke digital para tu shul',
      title: 'Pushke digital: tzedaká online para tu shul | CharityBox',
      description: 'Cómo tener una pushke digital para tu shul o comunidad: los socios dan tzedaká desde el celular y la plata llega directo a la institución. Gratis.',
    },
    en: {
      path: '/en/digital-tzedakah-box',
      nav: 'Digital tzedakah box',
      title: 'Digital tzedakah box for your synagogue | CharityBox',
      description: 'Set up a digital tzedakah box (pushke) for your synagogue or community. People give from their phones and the money goes straight to you. Free to use.',
    },
  },
  {
    key: 'schools',
    guide: true,
    es: {
      path: '/es/donaciones-para-escuelas',
      nav: 'Donaciones para escuelas',
      title: 'Cómo recibir donaciones en tu escuela | CharityBox',
      description: 'Becas, útiles, viajes y obras: cómo juntar donaciones de familias y egresados con una alcancía digital gratuita, con metas a la vista de todos.',
    },
    en: {
      path: '/en/school-fundraising',
      nav: 'Fundraising for schools',
      title: 'Free online fundraising for schools | CharityBox',
      description: 'Scholarships, supplies, trips and repairs: raise money from families and alumni with a free online donation box and goals everyone can see.',
    },
  },
  {
    key: 'nonprofits',
    guide: true,
    es: {
      path: '/es/donaciones-para-fundaciones-y-comedores',
      nav: 'Donaciones para fundaciones y comedores',
      title: 'Donaciones online para fundaciones y comedores | CharityBox',
      description: 'Una página de donaciones gratis para tu fundación, ONG o comedor: campañas con meta, donación anónima y la plata directo en tu cuenta.',
    },
    en: {
      path: '/en/nonprofit-donation-page',
      nav: 'Donation page for nonprofits',
      title: 'Free donation page for small nonprofits | CharityBox',
      description: 'A free donation page for your nonprofit, food pantry or community group: campaigns with goals, anonymous giving and money paid straight to you.',
    },
  },
  {
    key: 'mercadopago',
    guide: true,
    es: {
      path: '/es/donaciones-con-mercadopago',
      nav: 'Donaciones con MercadoPago',
      title: 'Cómo recibir donaciones con MercadoPago | CharityBox',
      description: 'Link de pago, alias o alcancía digital: qué conviene para recibir donaciones con MercadoPago en tu institución y cómo empezar paso a paso.',
    },
  },
]

export const GUIDES = PAGES.filter((p) => p.guide)
export const pageAt = (path) => {
  for (const page of PAGES) for (const lang of LANGS) if (page[lang]?.path === path) return { page, lang }
  return null
}
