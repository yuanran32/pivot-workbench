import { computed, ref, type Ref } from 'vue'
import { buildAgentContext } from '../agent/buildAgentContext'
import { requestAgentChat } from '../agent/agentApi'
import { validateAgentConfig } from '../agent/validateAgentConfig'
import type { AgentChatResponse, AgentMessage } from '../types/agent'
import type { DataRow, FieldMeta, PivotConfig, PivotMatrixResult } from '../types/pivot'

interface UseAnalysisAgentOptions {
  datasetName: Ref<string>
  rows: Ref<DataRow[]>
  fields: Ref<FieldMeta[]>
  pivotConfig: Ref<PivotConfig>
  pivotResult: Ref<PivotMatrixResult | null>
  applyConfig: (config: PivotConfig) => void
}

export function useAnalysisAgent(options: UseAnalysisAgentOptions) {
  const messages = ref<AgentMessage[]>([
    {
      id: crypto.randomUUID(),
      role: 'assistant',
      content: '上传数据后，可以让我推荐分析维度、生成透视表、解释结果或输出报告。',
      createdAt: Date.now(),
    },
  ])
  const loading = ref(false)
  const error = ref('')
  const lastResponse = ref<AgentChatResponse | null>(null)
  const lastSuggestedConfig = computed(() => lastResponse.value?.suggestedConfig ?? null)
  const lastReport = computed(() => lastResponse.value?.report ?? null)
  const canSend = computed(() => options.rows.value.length > 0 && !loading.value)

  async function sendMessage(content: string): Promise<void> {
    const text = content.trim()
    if (!text || loading.value) {
      return
    }

    if (options.rows.value.length === 0) {
      error.value = '请先导入 CSV 或 Excel 数据。'
      return
    }

    error.value = ''
    const userMessage: AgentMessage = {
      id: crypto.randomUUID(),
      role: 'user',
      content: text,
      createdAt: Date.now(),
    }
    messages.value = [...messages.value, userMessage]
    loading.value = true

    try {
      const context = buildAgentContext({
        datasetName: options.datasetName.value,
        rows: options.rows.value,
        fields: options.fields.value,
        currentConfig: options.pivotConfig.value,
        pivotResult: options.pivotResult.value,
      })
      const response = await requestAgentChat({
        messages: messages.value,
        context,
      })
      lastResponse.value = response
      messages.value = [
        ...messages.value,
        {
          id: crypto.randomUUID(),
          role: 'assistant',
          content: response.reply,
          createdAt: Date.now(),
        },
      ]
    } catch (caughtError) {
      error.value = caughtError instanceof Error ? caughtError.message : 'Agent 请求失败。'
    } finally {
      loading.value = false
    }
  }

  function applySuggestedConfig(): { ok: boolean; message: string } {
    if (!lastSuggestedConfig.value) {
      return { ok: false, message: '当前没有可应用的推荐配置。' }
    }

    const validation = validateAgentConfig(lastSuggestedConfig.value, options.fields.value)
    if (!validation.valid || !validation.config) {
      return { ok: false, message: validation.errors.join('；') || '推荐配置校验失败。' }
    }

    options.applyConfig(validation.config)
    const warningText = validation.warnings.length > 0 ? `（${validation.warnings.join('；')}）` : ''
    return { ok: true, message: `已应用 Agent 推荐配置${warningText}` }
  }

  function clearConversation(): void {
    messages.value = [
      {
        id: crypto.randomUUID(),
        role: 'assistant',
        content: '对话已清空。可以继续告诉我你想分析什么。',
        createdAt: Date.now(),
      },
    ]
    error.value = ''
    lastResponse.value = null
  }

  return {
    messages,
    loading,
    error,
    lastResponse,
    lastSuggestedConfig,
    lastReport,
    canSend,
    sendMessage,
    applySuggestedConfig,
    clearConversation,
  }
}
