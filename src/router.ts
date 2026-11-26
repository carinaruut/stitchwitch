import { createRouter, createWebHashHistory } from 'vue-router'
import EditorView from './views/EditorView.vue'

export const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/', name: 'editor', component: EditorView },
    { path: '/live', name: 'live-pattern', component: () => import('./views/LivePatternView.vue') },
    { path: '/share', name: 'share', component: () => import('./views/ShareView.vue') },
    { path: '/tracker', redirect: '/' },
  ],
})
