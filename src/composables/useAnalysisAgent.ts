import { computed, ref, type Ref } from 'vue'
import { buildAgentContext } from '../agent/buildAgentContext'
import { requestAgentChat } from '../agent/agentApi'
import { executeAgentAction } from '../agent/agentToolExecutor'
import { validateAgentConfig } from '../agent/validateAgentConfig'
import type { AgentAction, AgentChatResponse, AgentMessage, AgentObservation, AgentRun, AgentStep } from '../types/agent'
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
      content: '导入数据后，可以让我自动生成透视配置、执行计算并基于真实结果输出报告。',
      createdAt: Date.now(),
    },
  ])
  const loading = ref(false)
  const error = ref('')
  const lastResponse = ref<AgentChatResponse | null>(null)
  const currentRun = ref<AgentRun | null>(null)
  const observations = ref<AgentObservation[]>([])
  const lastSuggestedConfig = computed(() => {
    if (lastResponse.value?.suggestedConfig) {
      return lastResponse.value.suggestedConfig
    }

    const action = lastResponse.value?.actions.find((item) => item.type === 'runPivot' || item.type === 'suggestPivotConfig')
    return getActionConfig(action)
  })
  const lastReport = computed(() => currentRun.value?.report ?? lastResponse.value?.finalReport ?? lastResponse.value?.report ?? null)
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
    observations.value = []
    const now = Date.now()
    const userMessage: AgentMessage = {
      id: crypto.randomUUID(),
      role: 'user',
      content: text,
      createdAt: now,
    }
    messages.value = [...messages.value, userMessage]
    currentRun.value = {
      id: crypto.randomUUID(),
      goal: text,
      status: 'planning',
      steps: [],
      report: null,
      createdAt: now,
      updatedAt: now,
    }
    loading.value = true

    try {
      const planResponse = await requestAgentChat({
        messages: messages.value,
        context: buildContext(),
        goal: text,
        phase: 'plan',
      })
      lastResponse.value = planResponse
      appendAssistantMessage(planResponse.reply)

      const actions = normalizeActions(planResponse)
      currentRun.value.steps = actions.map(createStepFromAction)
      currentRun.value.status = actions.length > 0 ? 'executing' : 'completed'
      touchRun()

      for (const step of currentRun.value.steps) {
        await executeStep(step)
        if (step.status === 'failed') {
          currentRun.value.status = 'failed'
          touchRun()
          return
        }
      }

      const finalResponse = await requestAgentChat({
        messages: messages.value,
        context: buildContext(),
        goal: text,
        phase: 'finalize',
        observations: observations.value,
        steps: currentRun.value.steps,
      })
      lastResponse.value = finalResponse
      currentRun.value.report = finalResponse.finalReport ?? finalResponse.report
      currentRun.value.status = 'completed'
      touchRun()
      appendAssistantMessage(finalResponse.reply)
    } catch (caughtError) {
      error.value = caughtError instanceof Error ? caughtError.message : 'Agent 请求失败。'
      if (currentRun.value) {
        currentRun.value.status = 'failed'
        touchRun()
      }
    } finally {
      loading.value = false
    }
  }

  async function executeStep(step: AgentStep): Promise<void> {
    if (!step.action || !currentRun.value) {
      return
    }

    step.status = 'running'
    step.startedAt = Date.now()
    touchRun()

    const observation = await executeAgentAction(step.action, options)
    observations.value = [...observations.value, observation]
    step.observation = observation
    step.status = observation.ok ? 'success' : 'failed'
    step.finishedAt = Date.now()
    touchRun()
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
    currentRun.value = null
    observations.value = []
  }

  function buildContext() {
    return buildAgentContext({
      datasetName: options.datasetName.value,
      rows: options.rows.value,
      fields: options.fields.value,
      currentConfig: options.pivotConfig.value,
      pivotResult: options.pivotResult.value,
    })
  }

  function appendAssistantMessage(content: string): void {
    messages.value = [
      ...messages.value,
      {
        id: crypto.randomUUID(),
        role: 'assistant',
        content,
        createdAt: Date.now(),
      },
    ]
  }

  function touchRun(): void {
    if (currentRun.value) {
      currentRun.value.updatedAt = Date.now()
    }
  }

  return {
    messages,
    loading,
    error,
    lastResponse,
    lastSuggestedConfig,
    lastReport,
    currentRun,
    observations,
    canSend,
    sendMessage,
    applySuggestedConfig,
    clearConversation,
  }
}

function normalizeActions(response: AgentChatResponse): AgentAction[] {
  if (response.actions.length > 0) {
    return response.actions
  }

  if (response.suggestedConfig) {
    return [
      {
        id: crypto.randomUUID(),
        type: 'runPivot',
        reason: 'Apply the recommended pivot config and calculate the result.',
        arguments: {
          config: response.suggestedConfig,
        },
      },
    ]
  }

  return []
}

function createStepFromAction(action: AgentAction): AgentStep {
  return {
    id: crypto.randomUUID(),
    title: action.reason || action.type,
    status: 'pending',
    action,
  }
}

function getActionConfig(action: AgentAction | undefined): PivotConfig | null {
  const args = action?.arguments
  if (!isRecord(args) || !isRecord(args.config)) {
    return null
  }

  return args.config as unknown as PivotConfig
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
