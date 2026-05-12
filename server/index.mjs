import { createServer } from 'node:http'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

loadDotEnv()

const PORT = Number(process.env.AGENT_PORT ?? 8787)
const OPENAI_API_KEY = process.env.OPENAI_API_KEY
const OPENAI_BASE_URL = trimTrailingSlash(process.env.OPENAI_BASE_URL ?? 'https://api.openai.com/v1')
const OPENAI_MODEL = process.env.OPENAI_MODEL ?? 'gpt-4.1-mini'
const ACTION_TYPES = new Set(['inspectDataset', 'suggestPivotConfig', 'runPivot', 'readPivotResult', 'generateReport'])
const MAX_BODY_BYTES = 2 * 1024 * 1024

const server = createServer(async (request, response) => {
  setCorsHeaders(response)

  if (request.method === 'OPTIONS') {
    response.writeHead(204)
    response.end()
    return
  }

  if (request.method === 'GET' && request.url === '/api/agent/health') {
    sendJson(response, 200, {
      ok: true,
      model: OPENAI_MODEL,
      mode: OPENAI_API_KEY ? 'llm' : 'local-fallback',
    })
    return
  }

  if (request.method === 'POST' && request.url === '/api/agent/chat') {
    try {
      const payload = validatePayload(await readJsonBody(request))
      const result = OPENAI_API_KEY ? await runLlmAgent(payload) : runLocalFallbackAgent(payload)
      sendJson(response, 200, result)
    } catch (error) {
      sendJson(response, error.statusCode ?? 500, {
        reply: 'Agent service is temporarily unavailable.',
        plan: [],
        actions: [],
        toolCalls: [],
        suggestedConfig: null,
        report: null,
        finalReport: null,
        done: true,
        error: error instanceof Error ? error.message : String(error),
      })
    }
    return
  }

  sendJson(response, 404, { error: 'Not found' })
})

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Agent API server listening at http://127.0.0.1:${PORT}`)
  console.log(`Agent mode: ${OPENAI_API_KEY ? `llm (${OPENAI_MODEL})` : 'local-fallback'}`)
})

async function runLlmAgent(payload) {
  const prompt = payload.phase === 'finalize' ? buildFinalizePrompt(payload) : buildPlanPrompt(payload)
  const upstreamResponse = await fetch(`${OPENAI_BASE_URL}/chat/completions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${OPENAI_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: OPENAI_MODEL,
      temperature: 0.2,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content:
            'You are a data analysis Agent. Return strict JSON only. Never invent fields or business values. Use only whitelisted actions: inspectDataset, suggestPivotConfig, runPivot, readPivotResult, generateReport. If real aggregation is needed, return a runPivot action. Final reports must be based only on observations and pivotSummary.',
        },
        {
          role: 'user',
          content: prompt,
        },
      ],
    }),
  })

  if (!upstreamResponse.ok) {
    const body = await upstreamResponse.text()
    throw new Error(`LLM request failed: ${upstreamResponse.status} ${body.slice(0, 500)}`)
  }

  const completion = await upstreamResponse.json()
  const content = completion.choices?.[0]?.message?.content
  if (typeof content !== 'string') {
    throw new Error('LLM response has no message content.')
  }

  return normalizeAgentResponse(JSON.parse(content), payload)
}

function runLocalFallbackAgent(payload) {
  if (payload.phase === 'finalize') {
    const report = buildFinalReport(payload)
    return normalizeAgentResponse(
      {
        reply: report,
        plan: [],
        actions: [],
        toolCalls: [],
        suggestedConfig: null,
        report,
        finalReport: report,
        done: true,
      },
      payload,
    )
  }

  const context = payload.context ?? {}
  const fields = Array.isArray(context.fields) ? context.fields : []
  const goal = getGoal(payload)
  const failedObservation = getLatestFailedObservation(payload)
  const avoidFieldKeys = failedObservation ? getReferencedFieldKeys(failedObservation, fields) : new Set()
  const dimension = pickDimensionField(fields, goal)
  const measure = pickMeasureField(fields, goal, avoidFieldKeys)
  const values = measure
    ? [
        {
          field: measure.key,
          aggregator: measure.type === 'number' ? 'sum' : 'count',
          alias: `${measure.label || measure.key} analysis`,
        },
      ]
    : []
  const suggestedConfig = {
    rows: dimension ? [dimension.key] : [],
    columns: [],
    values,
    filters: [],
    sort: {
      target: values.length > 0 ? 'total' : 'row',
      direction: 'desc',
    },
  }
  const actions = [
    {
      id: 'inspect-dataset',
      type: 'inspectDataset',
      reason: 'Inspect available fields before choosing a pivot configuration.',
      arguments: {},
    },
    {
      id: 'run-pivot',
      type: 'runPivot',
      reason: failedObservation
        ? `Recover from the failed action and aggregate ${measure?.key ?? 'available values'} by ${dimension?.key ?? 'the first field'}.`
        : `Group by ${dimension?.key ?? 'the first field'} and aggregate ${measure?.key ?? 'available values'}.`,
      arguments: {
        config: suggestedConfig,
      },
    },
    {
      id: 'read-pivot-result',
      type: 'readPivotResult',
      reason: 'Read the calculated pivot result summary.',
      arguments: {
        maxRows: 8,
      },
    },
  ]

  return normalizeAgentResponse(
    {
      reply: '我会先检查字段，再自动执行透视计算，并基于真实结果生成结论。',
      plan: [
        '读取当前数据集字段结构。',
        '生成可校验的透视配置。',
        '调用前端 Worker 执行真实聚合计算。',
        '读取透视结果并生成报告。',
      ],
      actions,
      toolCalls: actions.map((action) => ({
        name: action.type === 'runPivot' ? 'applyPivotConfig' : action.type,
        status: 'suggested',
        arguments: action.arguments,
      })),
      suggestedConfig,
      report: null,
      done: false,
    },
    payload,
  )
}

function buildPlanPrompt(payload) {
  return JSON.stringify({
    task:
      'Plan a local spreadsheet analysis. Return JSON: { reply, plan, actions, suggestedConfig, report, done }. actions must use only whitelisted action types. Use context.fields[].key exactly.',
    rules: [
      'Do not invent fields.',
      'Do not invent numeric conclusions.',
      'Use runPivot when aggregation is needed.',
      'The config must include rows, columns, values, filters, sort.',
      'values[].aggregator can only be sum, count, avg, min, max.',
      'Set done=false when actions need to be executed.',
    ],
    userGoal: getGoal(payload),
    context: payload.context,
    messages: payload.messages,
    previousObservations: payload.observations,
    previousSteps: payload.steps,
  })
}

function buildFinalizePrompt(payload) {
  return JSON.stringify({
    task:
      'Generate the final Markdown analysis report. Return JSON: { reply, plan, actions: [], suggestedConfig: null, report, finalReport, done: true }.',
    rules: [
      'Base conclusions only on observations and context.pivotSummary.',
      'Mention limitations if the available summary is insufficient.',
      'Do not request new tools in this phase.',
    ],
    userGoal: getGoal(payload),
    context: payload.context,
    observations: payload.observations,
    steps: payload.steps,
  })
}

function normalizeAgentResponse(value, payload) {
  const response = value && typeof value === 'object' ? value : {}
  const actions = normalizeActions(response.actions)
  const suggestedConfig =
    response.suggestedConfig && typeof response.suggestedConfig === 'object'
      ? response.suggestedConfig
      : getConfigFromActions(actions)
  const report = typeof response.report === 'string' ? response.report : null
  const finalReport = typeof response.finalReport === 'string' ? response.finalReport : report

  return {
    reply:
      typeof response.reply === 'string'
        ? response.reply
        : payload.phase === 'finalize'
          ? finalReport ?? '分析完成。'
          : '已生成分析计划。',
    plan: Array.isArray(response.plan) ? response.plan.filter((item) => typeof item === 'string') : [],
    actions,
    toolCalls: normalizeToolCalls(response.toolCalls, actions),
    suggestedConfig,
    report,
    finalReport,
    done: typeof response.done === 'boolean' ? response.done : actions.length === 0,
  }
}

function normalizeActions(actions) {
  if (!Array.isArray(actions)) {
    return []
  }

  return actions
    .filter((action) => action && typeof action === 'object' && ACTION_TYPES.has(action.type))
    .map((action, index) => ({
      id: typeof action.id === 'string' && action.id ? action.id : `action-${index + 1}`,
      type: action.type,
      reason: typeof action.reason === 'string' ? action.reason : action.type,
      arguments: action.arguments,
      requiresConfirmation: action.requiresConfirmation === true,
    }))
}

function normalizeToolCalls(toolCalls, actions) {
  if (Array.isArray(toolCalls)) {
    return toolCalls.filter((item) => item && typeof item === 'object')
  }

  return actions.map((action) => ({
    name: action.type,
    status: 'suggested',
    arguments: action.arguments,
  }))
}

function getConfigFromActions(actions) {
  for (const action of actions) {
    const args = action.arguments
    if (args && typeof args === 'object' && args.config && typeof args.config === 'object') {
      return args.config
    }
  }

  return null
}

function buildFinalReport(payload) {
  const goal = getGoal(payload)
  const context = payload.context ?? {}
  const pivotSummary = context.pivotSummary
  const observations = Array.isArray(payload.observations) ? payload.observations : []
  const failed = observations.find((observation) => observation && observation.ok === false)

  if (failed) {
    return [`## 分析报告`, '', `目标：${goal}`, '', `执行失败：${failed.summary || failed.error}`].join('\n')
  }

  const topRow = pivotSummary?.topRows?.[0]
  const topName = Array.isArray(topRow?.headers) && topRow.headers.length > 0 ? topRow.headers.join(' / ') : '暂无分组'
  const topValue = Array.isArray(topRow?.totals) && topRow.totals.length > 0 ? topRow.totals.join(', ') : '暂无数值'
  const grandTotal =
    Array.isArray(pivotSummary?.grandTotalValues) && pivotSummary.grandTotalValues.length > 0
      ? pivotSummary.grandTotalValues.join(', ')
      : '暂无总计'
  const groupCount = typeof pivotSummary?.rowCount === 'number' ? pivotSummary.rowCount : 0
  const sourceRows = typeof pivotSummary?.sourceRows === 'number' ? pivotSummary.sourceRows : context.rowCount ?? 0

  return [
    '## 分析报告',
    '',
    `目标：${goal}`,
    '',
    '### 核心结论',
    '',
    `本次分析基于 ${sourceRows} 行数据完成透视计算，共得到 ${groupCount} 个分组。`,
    `当前结果中排名最高的分组是 ${topName}，对应指标为 ${topValue}。`,
    `透视结果总计为 ${grandTotal}。`,
    '',
    '### 执行依据',
    '',
    ...observations.map((observation) => `- ${observation.summary}`),
    '',
    '### 局限性',
    '',
    '结论仅基于当前导入数据、字段摘要和前端 Worker 计算得到的透视结果。',
  ].join('\n')
}

function pickDimensionField(fields, goal) {
  const dimensionFields = fields.filter((field) => field.type !== 'number')
  return (
    findFieldByKeywords(dimensionFields, goal, ['渠道', 'channel']) ??
    findFieldByKeywords(dimensionFields, goal, ['地区', '区域', '省份', '城市', 'region', 'area', 'city']) ??
    findFieldByKeywords(dimensionFields, goal, ['月份', '日期', '时间', 'month', 'date', 'time']) ??
    dimensionFields[0] ??
    fields[0] ??
    null
  )
}

function pickMeasureField(fields, goal, avoidFieldKeys = new Set()) {
  const numberFields = fields.filter((field) => field.type === 'number' && !avoidFieldKeys.has(field.key))
  return (
    findFieldByKeywords(numberFields, goal, ['利润', 'profit']) ??
    findFieldByKeywords(numberFields, goal, ['销售', '金额', '收入', '营收', 'sales', 'amount', 'revenue']) ??
    numberFields[0] ??
    fields[0] ??
    null
  )
}

function findFieldByKeywords(fields, goal, keywords) {
  const normalizedGoal = String(goal).toLowerCase()
  const goalKeywords = keywords.filter((keyword) => normalizedGoal.includes(keyword.toLowerCase()))
  if (goalKeywords.length === 0) {
    return undefined
  }

  return fields.find((field) => {
    const text = `${field.key} ${field.label}`.toLowerCase()
    return goalKeywords.some((keyword) => text.includes(keyword.toLowerCase()))
  })
}

function getGoal(payload) {
  if (typeof payload.goal === 'string' && payload.goal.trim()) {
    return payload.goal.trim()
  }

  const latestUserMessage = [...(payload.messages ?? [])].reverse().find((message) => message.role === 'user')
  return latestUserMessage?.content ?? '分析当前数据'
}

function getLatestFailedObservation(payload) {
  const observations = Array.isArray(payload.observations) ? payload.observations : []
  return [...observations].reverse().find((observation) => observation && observation.ok === false) ?? null
}

function getReferencedFieldKeys(observation, fields) {
  const text = `${observation.summary ?? ''} ${observation.error ?? ''}`
  const fieldKeys = new Set()
  for (const field of fields) {
    if (field?.key && text.includes(field.key)) {
      fieldKeys.add(field.key)
    }
  }

  return fieldKeys
}

function validatePayload(payload) {
  if (!payload || typeof payload !== 'object') {
    throw Object.assign(new Error('Request body must be a JSON object.'), { statusCode: 400 })
  }

  if (!Array.isArray(payload.messages)) {
    throw Object.assign(new Error('messages must be an array.'), { statusCode: 400 })
  }

  if (!payload.context || !Array.isArray(payload.context.fields)) {
    throw Object.assign(new Error('context.fields must be an array.'), { statusCode: 400 })
  }

  if (payload.phase && payload.phase !== 'plan' && payload.phase !== 'finalize') {
    throw Object.assign(new Error('phase must be plan or finalize.'), { statusCode: 400 })
  }

  return payload
}

function readJsonBody(request) {
  return new Promise((resolveBody, rejectBody) => {
    let body = ''
    request.on('data', (chunk) => {
      body += chunk
      if (body.length > MAX_BODY_BYTES) {
        rejectBody(Object.assign(new Error('Request body is too large.'), { statusCode: 413 }))
        request.destroy()
      }
    })
    request.on('end', () => {
      try {
        resolveBody(body ? JSON.parse(body) : {})
      } catch (error) {
        rejectBody(Object.assign(error, { statusCode: 400 }))
      }
    })
    request.on('error', rejectBody)
  })
}

function sendJson(response, statusCode, body) {
  response.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' })
  response.end(JSON.stringify(body))
}

function setCorsHeaders(response) {
  response.setHeader('Access-Control-Allow-Origin', '*')
  response.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS')
  response.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization')
}

function loadDotEnv() {
  const envPath = resolve(process.cwd(), '.env')
  if (!existsSync(envPath)) {
    return
  }

  const lines = readFileSync(envPath, 'utf8').split(/\r?\n/)
  for (const line of lines) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) {
      continue
    }

    const equalIndex = trimmed.indexOf('=')
    if (equalIndex === -1) {
      continue
    }

    const key = trimmed.slice(0, equalIndex).trim()
    const value = trimmed.slice(equalIndex + 1).trim().replace(/^["']|["']$/g, '')
    if (!process.env[key]) {
      process.env[key] = value
    }
  }
}

function trimTrailingSlash(value) {
  return value.endsWith('/') ? value.slice(0, -1) : value
}
