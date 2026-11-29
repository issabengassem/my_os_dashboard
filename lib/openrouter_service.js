// lib/openrouter_service.js - OpenRouter Client for Multi-LLM Chat (Sync + SSE Streaming)
const fs = require('fs');
const path = require('path');
const { consumeOpenAiSse } = require('./deepseek_service');

const OPENROUTER_BASE = 'https://openrouter.ai/api/v1';

const POPULAR_MODELS = [
  // Daily & Next-Gen Models
  { id: 'deepseek/deepseek-v4-flash-0731', name: 'DeepSeek: DeepSeek V4 Flash 0731', provider: 'DeepSeek', badge: 'Fast · Fallback 1' },
  { id: 'google/gemini-2.5-flash', name: 'Gemini 2.5 Flash', provider: 'Google', badge: 'Fast · Fallback 2' },
  { id: 'openai/gpt-5.6-luna', name: 'OpenAI: GPT-5.6 Luna', provider: 'OpenAI', badge: 'Agentic Workflows' },
  { id: 'z-ai/glm-5.3-flash', name: 'Z.ai: GLM 5.3 Flash', provider: 'Z.ai', badge: '50% off · Fast' },
  { id: 'stealth/space-bunny-alpha', name: 'Space Bunny Alpha', provider: 'Stealth', badge: '1M Context · Logic' },
  { id: 'tencent/hy4-preview', name: 'Tencent: Hy4 preview', provider: 'Tencent', badge: 'MoE 49B/770B' },
  { id: 'xiaomi/mimo-v2.6-flash', name: 'Xiaomi: MiMo-V2.6-Flash', provider: 'Xiaomi', badge: '309B/15B MoE' },
  { id: 'nvidia/nemotron-3-ultra-550b-a55b:free', name: 'NVIDIA: Nemotron 3 Ultra (free)', provider: 'NVIDIA', badge: 'Free Tier' },

  // Flagships & Fast Models
  { id: 'anthropic/claude-sonnet-5', name: 'Claude Sonnet 5', provider: 'Anthropic', badge: 'Flagship' },
  { id: 'anthropic/claude-3.5-sonnet', name: 'Claude 3.5 Sonnet', provider: 'Anthropic', badge: 'Coding' },
  { id: 'openai/gpt-4o', name: 'GPT-4o', provider: 'OpenAI', badge: 'Flagship' },
  { id: 'openai/o3-mini', name: 'o3-mini', provider: 'OpenAI', badge: 'Reasoning' },
  { id: 'deepseek/deepseek-r1', name: 'DeepSeek R1', provider: 'DeepSeek', badge: 'High Logic' },
  { id: 'deepseek/deepseek-chat', name: 'DeepSeek V3', provider: 'DeepSeek', badge: 'Code & Chat' },
  { id: 'google/gemini-2.0-flash-001', name: 'Gemini 2.0 Flash', provider: 'Google', badge: 'High Speed' },
  { id: 'meta-llama/llama-3.3-70b-instruct', name: 'Llama 3.3 70B', provider: 'Meta', badge: 'Open Weights' },
  { id: 'qwen/qwen-2.5-72b-instruct', name: 'Qwen 2.5 72B', provider: 'Qwen', badge: 'Code & Math' }
];

function getApiKey(overrideKey) {
  if (overrideKey) return overrideKey;
  if (process.env.OPENROUTER_API_KEY) return process.env.OPENROUTER_API_KEY;
  try {
    const envPath = path.join(__dirname, '..', '.env');
    if (fs.existsSync(envPath)) {
      const match = fs.readFileSync(envPath, 'utf8').match(/^OPENROUTER_API_KEY\s*=\s*(.*)$/m);
      if (match) {
        const val = match[1].replace(/["']/g, '').trim();
        process.env.OPENROUTER_API_KEY = val;
        return val;
      }
    }
  } catch {}
  return '';
}

async function streamChatCompletion({
  messages,
  model = 'deepseek/deepseek-v4-flash-0731',
  temperature = 0.7,
  max_tokens = 4000,
  timeoutMs = 35000,
  apiKey,
  signal,
  onToken,
}) {
  const key = getApiKey(apiKey);
  if (!key) {
    throw new Error('OPENROUTER_API_KEY is not configured in .env or settings');
  }
  return await consumeOpenAiSse({
    url: `${OPENROUTER_BASE}/chat/completions`,
    headers: {
      Authorization: `Bearer ${key}`,
      'HTTP-Referer': 'http://localhost:7777',
      'X-Title': 'Agentic OS',
    },
    bodyObj: { model, messages, temperature, max_tokens },
    timeoutMs,
    signal,
    onToken,
  });
}

async function chatCompletion({
  messages,
  model = 'deepseek/deepseek-v4-flash-0731',
  temperature = 0.7,
  max_tokens = 4000,
  timeoutMs = 35000,
  apiKey
}) {
  return await streamChatCompletion({ messages, model, temperature, max_tokens, timeoutMs, apiKey });
}

module.exports = {
  chatCompletion,
  streamChatCompletion,
  POPULAR_MODELS,
  getApiKey
};
