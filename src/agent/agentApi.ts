import type { AgentChatRequest, AgentChatResponse } from '../types/agent'

export async function requestAgentChat(request: AgentChatRequest): Promise<AgentChatResponse> {
  const response = await fetch('/api/agent/chat', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(request),
  })

  const body = (await response.json()) as Partial<AgentChatResponse> & { error?: string }
  if (!response.ok) {
    throw new Error(body.error || body.reply || 'Agent 请求失败。')
  }

  return {
    reply: body.reply ?? '已完成分析。',
    plan: body.plan ?? [],
    toolCalls: body.toolCalls ?? [],
    suggestedConfig: body.suggestedConfig ?? null,
    report: body.report ?? null,
  }
}
