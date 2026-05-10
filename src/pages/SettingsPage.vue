<template>
  <section class="page-grid settings-page">
    <article class="page-card page-card-wide">
      <div class="page-card-title">
        <div>
          <h3>Agent 服务</h3>
          <p>接口地址：/api/agent/chat</p>
        </div>
        <span class="settings-badge">本地代理</span>
      </div>
    </article>

    <article class="page-card page-card-wide">
      <div class="page-card-title">
        <div>
          <h3>本地缓存</h3>
          <p>清除最近数据集、透视配置和模板缓存。</p>
        </div>
        <ElButton
          type="danger"
          plain
          @click="handleClearCache"
        >
          清空缓存
        </ElButton>
      </div>
      <p
        v-if="status"
        class="settings-status"
      >
        {{ status }}
      </p>
    </article>

    <article class="page-card page-card-wide">
      <div class="page-card-title">
        <div>
          <h3>导出能力</h3>
          <p>CSV、Excel、PNG 和 Markdown 报告</p>
        </div>
      </div>
    </article>
  </section>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { clearAllCache } from '../db/pivotDb'

const status = ref('')

async function handleClearCache(): Promise<void> {
  if (!window.confirm('确认清空本地缓存？')) {
    return
  }

  await clearAllCache()
  status.value = '缓存已清空'
}
</script>

