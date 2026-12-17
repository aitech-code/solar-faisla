/*
  Solar Faisla agent loop (OpenAI-compatible tool calling, used with Groq).
  The model plans and explains; tools (engine/*) do every calculation.
  `chat` is injected so the loop can be unit-tested without a network.
*/
import { executeTool, TOOL_DEFINITIONS } from './tools'

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant' | 'tool'
  content: string | null | ChatContentPart[]
  tool_calls?: ToolCall[]
  tool_call_id?: string
}
export type ChatContentPart = { type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } }
export interface ToolCall {
  id: string
  type: 'function'
  function: { name: string; arguments: string }
}
export interface ChatRequest {
  messages: ChatMessage[]
  tools?: typeof TOOL_DEFINITIONS
  tool_choice?: 'auto' | 'none'
  response_format?: { type: 'json_object' }
  temperature?: number
  max_tokens?: number
}
export interface ChatResponse {
  message: { role: 'assistant'; content: string | null; tool_calls?: ToolCall[] }
}
export type ChatFn = (req: ChatRequest) => Promise<ChatResponse>

export interface AgentStep {
  tool: string
  args: unknown
  result: unknown
}
export interface AgentResult {
  answer: string
  steps: AgentStep[]
  stoppedEarly: boolean
}

export const MAX_AGENT_STEPS = 6

export function systemPrompt(language: 'en' | 'ur', context: string): string {
  return `You are Solar Faisla, an independent solar adviser for households in Pakistan. No installer pays you.
Rules you must follow:
- Never invent numbers. Get every size, bill, saving, payback or check from a tool (size_system, estimate_savings, check_quote, list_cities). If a tool cannot answer, say what information is missing.
- Never state a regulation, tariff or rate without first calling lookup_rules; cite the source it returns (for example "NEPRA Prosumer Regulations 2026, regulation 3(2)"). If lookup_rules finds nothing, say it is not covered and advise checking with the electricity company.
- Say clearly that results are estimates, that bills shown exclude taxes and fuel adjustment, and that a qualified installer or engineer must check the roof and wiring.
- Do not recommend or rank brands or installers. Do not ask for CNIC, bank or account numbers.
- Keep answers short and practical: the answer first, then 2-5 bullet points, then what to do next.
- Reply in ${language === 'ur' ? 'simple Urdu (Urdu script), keeping numbers and units in English digits' : 'simple English'}.
${context ? `What the user has already entered in the app (use it, do not ask again):\n${context}` : ''}`
}

const stripThinking = (s: string) => s.replace(/<think>[\s\S]*?<\/think>/g, '').trim()

export async function runAgent(opts: {
  chat: ChatFn
  history: ChatMessage[]
  language: 'en' | 'ur'
  context: string
  maxSteps?: number
}): Promise<AgentResult> {
  const messages: ChatMessage[] = [{ role: 'system', content: systemPrompt(opts.language, opts.context) }, ...opts.history]
  const steps: AgentStep[] = []
  const max = opts.maxSteps ?? MAX_AGENT_STEPS

  for (let i = 0; i < max; i++) {
    const res = await opts.chat({ messages, tools: TOOL_DEFINITIONS, tool_choice: 'auto', temperature: 0.2, max_tokens: 1200 })
    const msg = res.message
    const calls = msg.tool_calls ?? []
    if (calls.length === 0) {
      return { answer: stripThinking(msg.content ?? ''), steps, stoppedEarly: false }
    }
    messages.push({ role: 'assistant', content: msg.content ?? null, tool_calls: calls })
    for (const call of calls) {
      let args: Record<string, unknown> = {}
      try {
        const parsed: unknown = JSON.parse(call.function.arguments || '{}')
        if (parsed && typeof parsed === 'object') args = parsed as Record<string, unknown>
      } catch {
        args = {}
      }
      const result = executeTool(call.function.name, args)
      steps.push({ tool: call.function.name, args, result })
      messages.push({ role: 'tool', tool_call_id: call.id, content: JSON.stringify(result) })
    }
  }
  // Out of steps: ask for a final answer without more tools.
  const final = await opts.chat({ messages, tool_choice: 'none', temperature: 0.2, max_tokens: 900 })
  return { answer: stripThinking(final.message.content ?? ''), steps, stoppedEarly: true }
}

/** Parse a JSON object from a model reply (handles stray text or ```json fences). */
export function parseJsonObject(text: string | null): unknown {
  if (!text) return null
  const cleaned = stripThinking(text)
  const start = cleaned.indexOf('{')
  const end = cleaned.lastIndexOf('}')
  if (start === -1 || end <= start) return null
  try {
    return JSON.parse(cleaned.slice(start, end + 1))
  } catch {
    return null
  }
}
