import { createRouter, createWebHistory } from 'vue-router'
import { auth, loadMe } from './lib/auth'
import { isPlatformHost } from './lib/tenant'

const PublicBox = () => import('./views/PublicBox.vue')
const Thanks = () => import('./views/Thanks.vue')
const NotFound = () => import('./views/NotFound.vue')

// En el subdominio / dominio de una institución solo existe la alcancía pública.
const tenantRoutes = [
  { path: '/', component: PublicBox },
  { path: '/a/:campaign', component: PublicBox },
  { path: '/gracias', component: Thanks },
  { path: '/:pathMatch(.*)*', component: NotFound },
]

const platformRoutes = [
  { path: '/', component: () => import('./views/Landing.vue') },
  { path: '/registro', component: () => import('./views/Register.vue'), meta: { guest: true } },
  { path: '/ingresar', component: () => import('./views/Login.vue'), meta: { guest: true } },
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

export const router = createRouter({
  history: createWebHistory(),
  routes: isPlatformHost() ? platformRoutes : tenantRoutes,
  scrollBehavior: () => ({ top: 0 }),
})

router.beforeEach(async (to) => {
  if (to.meta.auth || to.meta.guest) await loadMe()
  if (to.meta.auth && !auth.user) return { path: '/ingresar', query: { next: to.fullPath } }
  if (to.meta.guest && auth.user) return '/panel'
})
