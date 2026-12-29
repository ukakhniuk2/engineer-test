/**
 * The only place that knows how to reach a model.
 *
 * It speaks OpenAI chat-completions, which is what `stub-model/` serves and
 * what every vendor we might use also offers. Switching between the stand-in
 * and a live vendor is MODEL_BASE_URL and nothing else — that is how the client
 * keeps the choice of two vendors they asked to keep, and why `docker compose
 * up` needs no API key.
 */
export interface ToolDefinition {
  type: 'function';
  function: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
}

export interface ToolCall {
  id: string;
  type: 'function';
  function: { name: string; arguments: string };
}

export interface ModelMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | null;
  tool_calls?: ToolCall[];
  tool_call_id?: string;
  name?: string;
}

const BASE_URL = (process.env.MODEL_BASE_URL ?? 'http://stub-model:9090/v1').replace(/\/$/, '');
const MODEL_NAME = process.env.MODEL_NAME ?? 'stub';
const API_KEY = process.env.MODEL_API_KEY ?? '';

export async function complete(messages: ModelMessage[], tools: ToolDefinition[]): Promise<ModelMessage> {
  const response = await fetch(`${BASE_URL}/chat/completions`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      // Sent only when present: the stand-in needs no credentials.
      ...(API_KEY ? { authorization: `Bearer ${API_KEY}` } : {}),
    },
    body: JSON.stringify({ model: MODEL_NAME, messages, tools }),
  });

  if (!response.ok) {
    throw new Error(`model returned ${response.status}: ${(await response.text()).slice(0, 200)}`);
  }

  const payload = (await response.json()) as { choices?: Array<{ message?: ModelMessage }> };
  const message = payload.choices?.[0]?.message;
  if (!message) throw new Error('model returned no message');
  return message;
}
