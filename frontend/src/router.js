import { createRouter, createWebHistory } from 'vue-router'
import { GUIDES, LANGS, pageAt } from './content/pages'
import { auth, loadMe } from './lib/auth'
import { lang, LOGIN, t } from './lib/i18n'
import { isPlatformHost } from './lib/tenant'

const Landing = () => import('./views/Landing.vue')
const PublicBox = () => import('./views/PublicBox.vue')
const Thanks = () => import('./views/Thanks.vue')
const NotFound = () => import('./views/NotFound.vue')
const Register = () => import('./views/Register.vue')
const Login = () => import('./views/Login.vue')

// En el subdominio / dominio de una institución solo existe la alcancía pública. Con /es o /en adelante el
// idioma es fijo; sin eso depende de quién entra.
const tenantRoutes = [
  { path: '/:lang(es|en)?', component: PublicBox },
  { path: '/:lang(es|en)?/a/:campaign', component: PublicBox },
  { path: '/gracias', component: Thanks },
  { path: '/:pathMatch(.*)*', component: NotFound },
]

const platformRoutes = [
  { path: '/', component: Landing },
  { path: '/:lang(es|en)', component: Landing },
  ...GUIDES.flatMap((g) => LANGS.filter((l) => g[l]).map((l) => ({ path: g[l].path, component: () => import('./views/Guide.vue') }))),
  ...['/registro', '/signup'].map((path) => ({ path, component: Register, meta: { guest: true } })),
  ...['/ingresar', '/login'].map((path) => ({ path, component: Login, meta: { guest: true } })),
  // Vista previa / acceso desde la app a cualquier alcancía
  { path: '/i/:slug', component: PublicBox },
  { path: '/i/:slug/a/:campaign', component: PublicBox },
  { path: '/i/:slug/gracias', component: Thanks },
  { path: '/panel', component: () => import('./views/panel/PanelHome.vue'), meta: { auth: true } },
  {
    path: '/panel/:slug',
    component: () => import('./components/PanelLayout.vue'),
    meta: { auth: true },
    children: [
      { path: '', component: () => import('./views/panel/Dashboard.vue') },
      { path: 'alcancias', component: () => import('./views/panel/Campaigns.vue') },
      { path: 'donaciones', component: () => import('./views/panel/Donations.vue') },
      { path: 'cobros', component: () => import('./views/panel/Payments.vue') },
      { path: 'mercadopago', redirect: (to) => ({ path: `/panel/${to.params.slug}/cobros`, query: to.query }) },
      { path: 'dominio', component: () => import('./views/panel/Domain.vue') },
      { path: 'equipo', component: () => import('./views/panel/Team.vue') },
      { path: 'configuracion', component: () => import('./views/panel/Settings.vue') },
    ],
  },
  { path: '/admin', component: () => import('./views/Admin.vue'), meta: { auth: true } },
  { path: '/:pathMatch(.*)*', component: NotFound },
]

const platform = isPlatformHost()
export const router = createRouter({
  history: createWebHistory(),
  routes: platform ? platformRoutes : tenantRoutes,
  scrollBehavior: () => ({ top: 0 }),
})

router.beforeEach(async (to) => {
  if (to.meta.auth || to.meta.guest) await loadMe()
  if (to.meta.auth && !auth.user) return { path: LOGIN, query: { next: to.fullPath } }
  if (to.meta.guest && auth.user) return '/panel'
})

// El primer título ya viene en el HTML; al navegar adentro de la aplicación hay que actualizarlo.
router.afterEach((to, from) => {
  if (!platform || !from.matched.length) return
  const page = to.path === '/' ? pageAt(`/${lang}`) : pageAt(to.path)
  document.title = page ? page.page[page.lang].title : to.path.startsWith('/panel') ? t('Panel | CharityBox', 'Dashboard | CharityBox') : 'CharityBox'
})
