<template>
  <aside class="sidebar-nav">
    <div class="sidebar-brand">
      <span class="brand-mark">P</span>
      <div>
        <strong>透视分析平台</strong>
        <span>Pivot Analytics</span>
      </div>
    </div>

    <nav
      class="sidebar-links"
      aria-label="主导航"
    >
      <RouterLink
        v-for="item in navItems"
        :key="item.to"
        :to="item.to"
        class="sidebar-link"
      >
        <ElIcon>
          <component :is="item.icon" />
        </ElIcon>
        <span>{{ item.label }}</span>
      </RouterLink>
    </nav>
  </aside>
</template>

<script setup lang="ts">
import {
  DataAnalysis,
  Document,
  Files,
  Grid,
  Operation,
  Setting,
} from '@element-plus/icons-vue'
import { RouterLink } from 'vue-router'

const navItems = [
  { label: '数据概览', to: '/dashboard', icon: DataAnalysis },
  { label: '分析工作台', to: '/workspace', icon: Grid },
  { label: '数据集', to: '/datasets', icon: Files },
  { label: '模板', to: '/templates', icon: Operation },
  { label: '报告', to: '/reports', icon: Document },
  { label: '设置', to: '/settings', icon: Setting },
]
</script>

