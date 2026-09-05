<template>
  <section class="agent-panel panel">
    <div class="panel-header agent-header">
      <div>
        <h2>AI 分析 Agent</h2>
        <p>{{ rows.length > 0 ? `${rows.length} 行 / ${fields.length} 字段` : '请先导入数据' }}</p>
      </div>
      <ElButton
        v-if="loading"
        size="small"
        type="danger"
        plain
        @click="cancelRun()"
      >
        终止
      </ElButton>
      <ElButton
        size="small"
        @click="clearConversation"
      >
        清空
      </ElButton>
    </div>

    <div class="agent-body">
      <div class="agent-messages">
        <article
          v-for="message in messages"
          :key="message.id"
          class="agent-message"
          :class="message.role"
        >
          <div class="agent-message-meta">
            <span>{{ message.role === 'user' ? '我' : 'Agent' }}</span>
            <time>{{ formatTime(message.createdAt) }}</time>
          </div>
          <p>{{ message.content }}</p>
        </article>
      </div>

      <div
        v-if="lastResponse || currentRun"
        class="agent-result"
      >
        <div
          v-if="currentRun"
          class="agent-block agent-run-block"
        >
          <div class="agent-block-title">
            <h3>任务执行</h3>
            <span
              class="agent-run-status"
              :class="currentRun.status"
            >
              {{ runStatusLabel }}
            </span>
          </div>
          <ol class="agent-steps">
            <li
              v-for="step in currentRun.steps"
              :key="step.id"
              class="agent-step"
              :class="step.status"
            >
              <div class="agent-step-head">
                <span>{{ step.action?.type ?? step.title }}</span>
                <small>{{ stepDuration(step) }}</small>
              </div>
              <p>{{ step.title }}</p>
              <pre v-if="step.action?.arguments">{{ summarizeArguments(step.action.arguments) }}</pre>
              <p
                v-if="step.observation"
                class="agent-observation"
              >
                {{ step.observation.summary }}
              </p>
            </li>
          </ol>
          <div
            v-if="failedStep"
            class="agent-recovery"
          >
            <div>
              <strong>失败原因</strong>
              <p>{{ failedStep.observation?.error || failedStep.observation?.summary }}</p>
            </div>
            <ElButton
              size="small"
              :loading="loading"
              @click="retryLastRun"
            >
              重新执行
            </ElButton>
          </div>
        </div>

        <div
          v-if="lastResponse?.plan.length"
          class="agent-block"
        >
          <h3>分析计划</h3>
          <ol>
            <li
              v-for="item in lastResponse.plan"
              :key="item"
            >
              {{ item }}
            </li>
          </ol>
        </div>

        <div
          v-if="lastSuggestedConfig"
          class="agent-block"
        >
          <div class="agent-block-title">
            <h3>透视配置</h3>
            <ElButton
              size="small"
              @click="handleApplyConfig"
            >
              重新应用
            </ElButton>
          </div>
          <pre>{{ stringifyConfig(lastSuggestedConfig) }}</pre>
        </div>

        <div
          v-if="lastReport"
          class="agent-block"
        >
          <div class="agent-block-title">
            <h3>分析报告</h3>
            <ElButton
              size="small"
              @click="downloadReport"
            >
              导出 MD
            </ElButton>
          </div>
          <pre>{{ lastReport }}</pre>
        </div>
      </div>

      <p
        v-if="statusMessage"
        class="agent-status"
      >
        {{ statusMessage }}
      </p>
      <p
        v-if="error"
        class="agent-error"
      >
        {{ error }}
      </p>

      <form
        class="agent-input"
        @submit.prevent="handleSubmit"
      >
        <ElInput
          v-model="draft"
          type="textarea"
          :rows="3"
          resize="none"
          placeholder="例如：帮我分析不同地区的销售额表现，并生成结论报告"
          :disabled="loading"
        />
        <ElButton
          class="primary-button"
          native-type="submit"
          :loading="loading"
          :disabled="!canSend || draft.trim().length === 0"
        >
          发送
        </ElButton>
      </form>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, toRef } from 'vue'
import { useAnalysisAgent } from '../../composables/useAnalysisAgent'
import type { AgentStep } from '../../types/agent'
import type { DataRow, FieldMeta, PivotConfig, PivotMatrixResult } from '../../types/pivot'

const props = defineProps<{
  datasetId: string
  datasetName: string
  rows: DataRow[]
  fields: FieldMeta[]
  pivotConfig: PivotConfig
  pivotResult: PivotMatrixResult | null
  isResultFor: (config: PivotConfig) => boolean
}>()

const emit = defineEmits<{
  applyConfig: [config: PivotConfig]
}>()

const draft = ref('')
const statusMessage = ref('')

const {
  messages,
  loading,
  error,
  lastResponse,
  lastSuggestedConfig,
  lastReport,
  failedStep,
  currentRun,
  canSend,
  sendMessage,
  retryLastRun,
  applySuggestedConfig,
  clearConversation,
  cancelRun,
} = useAnalysisAgent({
  datasetId: toRef(props, 'datasetId'),
  datasetName: toRef(props, 'datasetName'),
  rows: toRef(props, 'rows'),
  fields: toRef(props, 'fields'),
  pivotConfig: toRef(props, 'pivotConfig'),
  pivotResult: toRef(props, 'pivotResult'),
  isResultFor: (config) => props.isResultFor(config),
  applyConfig: (config) => emit('applyConfig', config),
})

const runStatusLabel = computed(() => {
  switch (currentRun.value?.status) {
    case 'planning':
      return '规划中'
    case 'executing':
      return '执行中'
    case 'completed':
      return '已完成'
    case 'failed':
      return '失败'
    case 'waiting':
      return '等待中'
    default:
      return '空闲'
  }
})

async function handleSubmit(): Promise<void> {
  const content = draft.value
  draft.value = ''
  statusMessage.value = ''
  await sendMessage(content)
}

function handleApplyConfig(): void {
  const result = applySuggestedConfig()
  statusMessage.value = result.message
}

function downloadReport(): void {
  if (!lastReport.value) {
    return
  }

  const blob = new Blob([lastReport.value], { type: 'text/markdown;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = 'agent-analysis-report.md'
  link.click()
  URL.revokeObjectURL(url)
}

function stringifyConfig(config: PivotConfig): string {
  return JSON.stringify(config, null, 2)
}

function summarizeArguments(args: unknown): string {
  return JSON.stringify(args, null, 2)
}

function stepDuration(step: AgentStep): string {
  if (!step.startedAt) {
    return step.status
  }

  const end = step.finishedAt ?? Date.now()
  return `${Math.max(0, end - step.startedAt)}ms`
}

function formatTime(timestamp: number): string {
  return new Intl.DateTimeFormat('zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(timestamp)
}
</script>
