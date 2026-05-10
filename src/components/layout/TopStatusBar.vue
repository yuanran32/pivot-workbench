<template>
  <header class="top-status-bar">
    <div>
      <h1>{{ title }}</h1>
      <p>{{ subtitle }}</p>
    </div>
    <RouterLink
      class="status-action"
      to="/workspace"
    >
      打开工作台
    </RouterLink>
  </header>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, useRoute } from 'vue-router'

const route = useRoute()
const title = computed(() => String(route.meta.title ?? '前端透视分析工作台'))
const subtitle = computed(() => String(route.meta.subtitle ?? '数据导入、透视配置、图表分析和报告输出'))
</script>

