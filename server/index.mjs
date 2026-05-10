import { createServer } from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'

loadDotEnv()

const PORT = Number(process.env.AGENT_PORT ?? 8787)
const OPENAI_API_KEY = process.env.OPENAI_API_KEY
const OPENAI_BASE_URL = trimTrailingSlash(process.env.OPENAI_BASE_URL ?? 'https://api.openai.com/v1')
const OPENAI_MODEL = process.env.OPENAI_MODEL ?? 'gpt-4.1-mini'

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
      const payload = await readJsonBody(request)
      const result = OPENAI_API_KEY ? await runLlmAgent(payload) : runLocalFallbackAgent(payload)
      sendJson(response, 200, result)
    } catch (error) {
      sendJson(response, 500, {
        reply: 'Agent 服务暂时不可用，请稍后重试。',
        plan: [],
        toolCalls: [],
        suggestedConfig: null,
        report: null,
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
  const latestUserMessage = [...(payload.messages ?? [])].reverse().find((message) => message.role === 'user')
  const prompt = buildUserPrompt(latestUserMessage?.content ?? '', payload.context)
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
            '你是一个数据分析 Agent。只能基于用户提供的数据上下文和透视结果回答，不要编造未提供的数值。你需要返回严格 JSON，不要使用 Markdown 包裹。',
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

  return normalizeAgentResponse(JSON.parse(content))
}

function runLocalFallbackAgent(payload) {
  const context = payload.context ?? {}
  const fields = Array.isArray(context.fields) ? context.fields : []
  const latestUserMessage = [...(payload.messages ?? [])].reverse().find((message) => message.role === 'user')
  const goal = latestUserMessage?.content ?? '分析当前数据'
  const dimension = pickDimensionField(fields, goal)
  const secondaryDimension = pickSecondaryDimensionField(fields, dimension?.key)
  const measure = pickMeasureField(fields, goal)
  const values = measure
    ? [
        {
          field: measure.key,
          aggregator: measure.type === 'number' ? 'sum' : 'count',
          alias: `${measure.label || measure.key}分析`,
        },
      ]
    : []
  const suggestedConfig = {
    rows: dimension ? [dimension.key] : [],
    columns: secondaryDimension ? [secondaryDimension.key] : [],
    values,
    filters: [],
    sort: {
      target: values.length > 0 ? 'total' : 'row',
      direction: 'desc',
    },
  }

  return normalizeAgentResponse({
    reply: OPENAI_API_KEY
      ? '已生成分析方案。'
      : '当前未配置 OPENAI_API_KEY，已使用本地启发式 Agent 生成一个可执行的分析方案。配置模型密钥后会切换到真实大模型 Agent。',
    plan: [
      '读取当前数据集字段和样例值。',
      '选择一个适合作为分组的维度字段。',
      '选择一个适合作为指标的数值字段。',
      '生成透视配置并等待前端执行真实计算。',
    ],
    toolCalls: [
      {
        name: 'suggestPivotConfig',
        status: 'suggested',
        arguments: suggestedConfig,
        result: '已生成可应用的透视配置。',
      },
    ],
    suggestedConfig,
    report: buildLocalReport(context, suggestedConfig),
  })
}

function buildUserPrompt(goal, context) {
  return JSON.stringify({
    task:
      '根据用户问题和数据上下文，规划分析步骤。需要时返回 suggestedConfig，字段名必须使用 context.fields[].key。返回 JSON 格式：{ reply, plan, toolCalls, suggestedConfig, report }。',
    rules: [
      '不要编造数据中没有出现的字段。',
      '不要编造未提供的业务数值。',
      '如果需要透视分析，suggestedConfig 必须包含 rows、columns、values、filters、sort。',
      'values[].aggregator 只能是 sum、count、avg、min、max。',
      '如果当前 pivotSummary 存在，结论必须基于 pivotSummary。',
      'report 可以为 null；如果生成报告，使用 Markdown 字符串。',
    ],
    userGoal: goal,
    context,
  })
}

function normalizeAgentResponse(value) {
  const response = value && typeof value === 'object' ? value : {}
  return {
    reply: typeof response.reply === 'string' ? response.reply : '已完成分析。',
    plan: Array.isArray(response.plan) ? response.plan.filter((item) => typeof item === 'string') : [],
    toolCalls: Array.isArray(response.toolCalls)
      ? response.toolCalls.filter((item) => item && typeof item === 'object')
      : [],
    suggestedConfig: response.suggestedConfig && typeof response.suggestedConfig === 'object' ? response.suggestedConfig : null,
    report: typeof response.report === 'string' ? response.report : null,
  }
}

function pickDimensionField(fields, goal) {
  const dimensionFields = fields.filter((field) => field.type !== 'number')
  return (
    findFieldByKeywords(dimensionFields, goal, ['地区', '区域', '省份', '城市', 'region', 'area', 'city']) ??
    findFieldByKeywords(dimensionFields, goal, ['月份', '日期', '时间', 'month', 'date', 'time']) ??
    dimensionFields[0] ??
    fields[0]
  )
}

function pickSecondaryDimensionField(fields, primaryKey) {
  const dimensionFields = fields.filter((field) => field.type !== 'number' && field.key !== primaryKey)
  return (
    findFieldByKeywords(dimensionFields, '', ['月份', '日期', '时间', 'month', 'date', 'time']) ??
    findFieldByKeywords(dimensionFields, '', ['渠道', '品类', '分类', 'channel', 'category']) ??
    null
  )
}

function pickMeasureField(fields, goal) {
  const numberFields = fields.filter((field) => field.type === 'number')
  return (
    findFieldByKeywords(numberFields, goal, ['销售', '金额', '收入', '营收', 'sales', 'amount', 'revenue']) ??
    findFieldByKeywords(numberFields, goal, ['利润', 'profit']) ??
    numberFields[0] ??
    fields[0]
  )
}

function findFieldByKeywords(fields, goal, keywords) {
  const normalizedGoal = String(goal).toLowerCase()
  return fields.find((field) => {
    const text = `${field.key} ${field.label} ${normalizedGoal}`.toLowerCase()
    return keywords.some((keyword) => text.includes(keyword.toLowerCase()))
  })
}

function buildLocalReport(context, config) {
  const rowCount = typeof context.rowCount === 'number' ? context.rowCount : 0
  const fields = Array.isArray(context.fields) ? context.fields : []
  const rowField = config.rows?.[0]
  const valueField = config.values?.[0]?.field
  return [
    '## 分析报告',
    '',
    `当前数据集包含 ${rowCount} 行、${fields.length} 个字段。`,
    rowField && valueField
      ? `建议先按「${fieldLabel(fields, rowField)}」分组，分析「${fieldLabel(fields, valueField)}」指标。`
      : '建议先补充可用于分组和聚合的字段后再进行分析。',
    '',
    '应用推荐配置后，系统会使用前端透视引擎执行真实计算，再由 Agent 继续解释结果。',
  ].join('\n')
}

function fieldLabel(fields, key) {
  return fields.find((field) => field.key === key)?.label ?? key
}

function readJsonBody(request) {
  return new Promise((resolveBody, rejectBody) => {
    let body = ''
    request.on('data', (chunk) => {
      body += chunk
      if (body.length > 2 * 1024 * 1024) {
        request.destroy()
        rejectBody(new Error('Request body is too large.'))
      }
    })
    request.on('end', () => {
      try {
        resolveBody(body ? JSON.parse(body) : {})
      } catch (error) {
        rejectBody(error)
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
  response.setHeader('Access-Control-Allow-Origin', 'http://127.0.0.1:5173')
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
