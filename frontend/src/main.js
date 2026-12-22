import { createApp } from 'vue'
import { movedUrl } from './lib/moved'
import App from './App.vue'
import { router } from './router'
import './style.css'

const moved = movedUrl()
if (moved) location.replace(moved)
else createApp(App).use(router).mount('#app')
