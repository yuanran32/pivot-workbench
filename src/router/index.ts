import { createRouter, createWebHashHistory } from 'vue-router'
import AppLayout from '../layouts/AppLayout.vue'

export const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    {
      path: '/',
      component: AppLayout,
      redirect: '/dashboard',
      children: [
        {
          path: 'dashboard',
          name: 'dashboard',
          component: () => import('../pages/DashboardPage.vue'),
          meta: {
            title: '数据概览',
            subtitle: '查看最近导入、字段规模和分析入口',
          },
        },
        {
          path: 'workspace',
          name: 'workspace',
          component: () => import('../pages/WorkspacePage.vue'),
          meta: {
            title: '分析工作台',
            subtitle: '配置透视表、图表、性能测试和 AI 分析',
          },
        },
        {
          path: 'datasets',
          name: 'datasets',
          component: () => import('../pages/DatasetPage.vue'),
          meta: {
            title: '数据集',
            subtitle: '管理最近导入的数据、字段和原始数据预览',
          },
        },
        {
          path: 'templates',
          name: 'templates',
          component: () => import('../pages/TemplatePage.vue'),
          meta: {
            title: '模板',
            subtitle: '查看和复用已保存的透视配置',
          },
        },
        {
          path: 'reports',
          name: 'reports',
          component: () => import('../pages/ReportPage.vue'),
          meta: {
            title: '报告',
            subtitle: '沉淀 AI 分析报告和导出材料',
          },
        },
        {
          path: 'settings',
          name: 'settings',
          component: () => import('../pages/SettingsPage.vue'),
          meta: {
            title: '设置',
            subtitle: '管理 Agent、缓存和导出偏好',
          },
        },
      ],
    },
    {
      path: '/:pathMatch(.*)*',
      redirect: '/dashboard',
    },
  ],
})

