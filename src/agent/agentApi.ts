import type { AgentChatRequest, AgentChatResponse } from '../types/agent'

export async function requestAgentChat(request: AgentChatRequest, signal?: AbortSignal): Promise<AgentChatResponse> {
  const response = await fetch('/api/agent/chat', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(request),
    signal,
  })

  const body = (await response.json()) as Partial<AgentChatResponse> & { error?: string }
  if (!response.ok) {
    throw new Error(body.error || body.reply || 'Agent request failed.')
  }

  return {
    reply: body.reply ?? 'Analysis completed.',
    plan: body.plan ?? [],
    actions: body.actions ?? [],
    toolCalls: body.toolCalls ?? [],
    suggestedConfig: body.suggestedConfig ?? null,
    report: body.report ?? null,
    finalReport: body.finalReport ?? body.report ?? null,
    done: body.done ?? false,
  }
}
