<template>
  <section class="page-grid report-page">
    <article class="page-card hero-card">
      <div>
        <span class="eyebrow">Reports</span>
        <h2>分析报告</h2>
        <p>AI Agent 生成的 Markdown 报告和图表导出结果会作为后续沉淀入口。</p>
      </div>
      <RouterLink
        class="page-primary-link"
        to="/workspace"
      >
        前往 Agent
      </RouterLink>
    </article>

    <article class="page-card page-card-wide page-empty">
      当前版本报告由工作台内的 AI Agent 即时生成并导出。
    </article>
  </section>
</template>

<script setup lang="ts">
import { RouterLink } from 'vue-router'
</script>

