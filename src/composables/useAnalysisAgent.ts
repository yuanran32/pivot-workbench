import { computed, onBeforeUnmount, ref, watch, type Ref } from 'vue'
import { buildAgentContext } from '../agent/buildAgentContext'
import { requestAgentChat } from '../agent/agentApi'
import { executeAgentAction } from '../agent/agentToolExecutor'
import { validateAgentConfig } from '../agent/validateAgentConfig'
import type { AgentAction, AgentChatResponse, AgentMessage, AgentObservation, AgentRun, AgentStep } from '../types/agent'
import type { DataRow, FieldMeta, PivotConfig, PivotMatrixResult } from '../types/pivot'

const MAX_REPLAN_ATTEMPTS = 1

interface UseAnalysisAgentOptions {
  datasetId: Ref<string>
  datasetName: Ref<string>
  rows: Ref<DataRow[]>
  fields: Ref<FieldMeta[]>
  pivotConfig: Ref<PivotConfig>
  pivotResult: Ref<PivotMatrixResult | null>
  isResultFor: (config: PivotConfig) => boolean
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
  const failedStep = computed(() =>
    currentRun.value?.status === 'failed' ? (currentRun.value.steps.find((step) => step.status === 'failed') ?? null) : null,
  )
  const canSend = computed(() => options.rows.value.length > 0 && !loading.value)
  let activeController: AbortController | null = null
  let runCancelled = false
  let cancelReason = ''

  function cancelRun(reason = '分析已终止'): void {
    if (!loading.value) {
      return
    }

    runCancelled = true
    cancelReason = reason
    activeController?.abort()
  }

  watch(
    () => options.datasetId.value,
    (current, previous) => {
      if (previous && current !== previous) {
        cancelRun('数据集已切换，本次分析已终止')
      }
    },
  )

  onBeforeUnmount(() => cancelRun())

  async function sendMessage(content: string): Promise<void> {
    const text = content.trim()
    if (!text || loading.value) {
      return
    }

    if (options.rows.value.length === 0) {
      error.value = '请先导入 CSV 或 Excel 数据。'
      return
    }

    await runGoal(text, true)
  }

  async function retryLastRun(): Promise<void> {
    const goal = currentRun.value?.goal.trim()
    if (!goal || loading.value) {
      return
    }

    await runGoal(goal, false)
  }

  async function runGoal(text: string, appendUser: boolean): Promise<void> {
    error.value = ''
    observations.value = []
    const now = Date.now()
    const startedDatasetId = options.datasetId.value
    if (appendUser) {
      const userMessage: AgentMessage = {
        id: crypto.randomUUID(),
        role: 'user',
        content: text,
        createdAt: now,
      }
      messages.value = [...messages.value, userMessage]
    }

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
    runCancelled = false
    cancelReason = ''
    activeController = new AbortController()

    try {
      const planResponse = await requestPlan(text, activeController.signal)
      lastResponse.value = planResponse
      appendAssistantMessage(planResponse.reply)

      const actions = normalizeActions(planResponse)
      currentRun.value.steps = actions.map(createStepFromAction)
      currentRun.value.status = actions.length > 0 ? 'executing' : 'completed'
      touchRun()

      await executeRunWithRecovery(text, startedDatasetId)
      if (!currentRun.value || isFailedRun(currentRun.value)) {
        return
      }

      const finalResponse = await requestAgentChat(
        {
          messages: messages.value,
          context: buildContext(),
          goal: text,
          phase: 'finalize',
          observations: observations.value,
          steps: currentRun.value.steps,
        },
        activeController.signal,
      )
      lastResponse.value = finalResponse
      currentRun.value.report = finalResponse.finalReport ?? finalResponse.report
      currentRun.value.status = 'completed'
      touchRun()
      appendAssistantMessage(finalResponse.reply)
    } catch (caughtError) {
      error.value = runCancelled
        ? cancelReason
        : caughtError instanceof Error
          ? caughtError.message
          : 'Agent 请求失败。'
      if (currentRun.value) {
        currentRun.value.status = 'failed'
        touchRun()
      }
    } finally {
      loading.value = false
      activeController = null
    }
  }

  async function requestPlan(goal: string, signal?: AbortSignal): Promise<AgentChatResponse> {
    return requestAgentChat(
      {
        messages: messages.value,
        context: buildContext(),
        goal,
        phase: 'plan',
        observations: observations.value,
        steps: currentRun.value?.steps ?? [],
      },
      signal,
    )
  }

  async function executeRunWithRecovery(goal: string, startedDatasetId: string): Promise<void> {
    if (!currentRun.value) {
      return
    }

    let replanAttempts = 0
    let stepIndex = 0

    while (currentRun.value && stepIndex < currentRun.value.steps.length) {
      if (runCancelled || options.datasetId.value !== startedDatasetId) {
        failRun(cancelReason || '数据集已切换，本次分析已终止')
        return
      }

      const step = currentRun.value.steps[stepIndex]
      await executeStep(step, activeController?.signal)

      if (runCancelled || options.datasetId.value !== startedDatasetId) {
        failRun(cancelReason || '数据集已切换，本次分析已终止')
        return
      }

      if (step.status !== 'failed') {
        stepIndex += 1
        continue
      }

      if (replanAttempts >= MAX_REPLAN_ATTEMPTS) {
        error.value = step.observation?.error || step.observation?.summary || 'Agent action failed.'
        currentRun.value.status = 'failed'
        touchRun()
        return
      }

      replanAttempts += 1
      currentRun.value.status = 'planning'
      touchRun()

      const recoveryResponse = await requestPlan(goal)
      lastResponse.value = recoveryResponse
      appendAssistantMessage(recoveryResponse.reply)

      const recoveryActions = normalizeActions(recoveryResponse)
      if (recoveryActions.length === 0) {
        error.value = step.observation?.summary || 'Agent failed and did not return a recovery action.'
        currentRun.value.status = 'failed'
        touchRun()
        return
      }

      currentRun.value.steps = [...currentRun.value.steps, ...recoveryActions.map(createStepFromAction)]
      currentRun.value.status = 'executing'
      touchRun()
      stepIndex += 1
    }
  }

  async function executeStep(step: AgentStep, signal?: AbortSignal): Promise<void> {
    if (!step.action || !currentRun.value) {
      return
    }

    step.status = 'running'
    step.startedAt = Date.now()
    touchRun()

    const observation = await executeAgentAction(step.action, options, signal)
    observations.value = [...observations.value, observation]
    step.observation = observation
    step.status = observation.ok ? 'success' : 'failed'
    step.finishedAt = Date.now()
    touchRun()
  }

  function failRun(reason: string): void {
    error.value = reason
    if (currentRun.value) {
      currentRun.value.status = 'failed'
      touchRun()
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
    failedStep,
    currentRun,
    observations,
    canSend,
    sendMessage,
    retryLastRun,
    applySuggestedConfig,
    clearConversation,
    cancelRun,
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

function isFailedRun(run: AgentRun): boolean {
  return run.status === 'failed'
}
