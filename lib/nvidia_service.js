// lib/nvidia_service.js — Direct NVIDIA NIM API client (OpenAI-compatible SSE)
const fs = require('fs');
const path = require('path');
const { consumeOpenAiSse } = require('./deepseek_service');

const NVIDIA_BASE = 'https://integrate.api.nvidia.com/v1';

const MODEL_ALIASES = {
  'nemotron-3-ultra-550b-a55b': 'nvidia/nemotron-3-ultra-550b-a55b',
  'nemotron-3.5-super-vl-120b-a12b': 'nvidia/nemotron-3.5-super-vl-120b-a12b',
  'nemotron-3-super-120b-a12b': 'nvidia/nemotron-3.5-super-vl-120b-a12b',
  'nemotron-3.5-lightning-30b-a3b': 'nvidia/nemotron-3.5-lightning-30b-a3b',
  'nemotron-3-nano-omni-30b-a3b-reasoning': 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning',
  'nemotron-3.5-bolt-e4b': 'nvidia/nemotron-3.5-bolt-e4b',
  'glm-5.3-flash': 'z-ai/glm-5.3-flash',
  'glm-5.3': 'z-ai/glm-5.3-flash',
  'kimi-k3.1-pro': 'moonshotai/kimi-k3.1-pro',
  'minimax-m3.1-flash': 'minimaxai/minimax-m3.1-flash',
  'mistral-large-4-1t-a52b': 'mistralai/mistral-large-4-1t-a52b',
  'gemma-3-12b-it': 'google/gemma-3-12b-it',
  'gemma-3-4b-it': 'google/gemma-3-4b-it',
  'step-5-preview': 'stepfun-ai/step-5-preview',
};

function getApiKey(overrideKey) {
  if (overrideKey && typeof overrideKey === 'string' && overrideKey.trim()) return overrideKey.trim();
  try {
    const envPath = path.join(__dirname, '..', '.env');
    if (fs.existsSync(envPath)) {
      const match = fs.readFileSync(envPath, 'utf8').match(/^\s*NVIDIA_API_KEY\s*=\s*(.*)$/m);
      if (match) {
        const val = match[1].replace(/^(['"])(.*)\1$/, '$2').trim();
        if (val) {
          process.env.NVIDIA_API_KEY = val;
          return val;
        }
      }
    }
  } catch { /* ignore */ }
  return (process.env.NVIDIA_API_KEY && process.env.NVIDIA_API_KEY.trim()) || '';
}

function resolveModel(model) {
  const raw = String(model || '').trim();
  if (!raw) return 'nvidia/nemotron-3.5-lightning-30b-a3b';
  if (MODEL_ALIASES[raw]) return MODEL_ALIASES[raw];
  if (raw.includes('/')) return raw;
  return null;
}

async function streamChatCompletion({
  messages,
  model = 'nvidia/nemotron-3-ultra-550b-a55b',
  temperature = 0.6,
  max_tokens = 4000,
  timeoutMs = 30000,
  apiKey,
  signal,
  onToken,
}) {
  const key = getApiKey(apiKey);
  if (!key) throw new Error('NVIDIA_API_KEY is not configured in .env');
  const resolved = resolveModel(model);
  if (!resolved) throw new Error(`Unsupported direct NVIDIA NIM model: ${model}`);

  return await consumeOpenAiSse({
    url: `${NVIDIA_BASE}/chat/completions`,
    headers: { Authorization: `Bearer ${key}` },
    bodyObj: { model: resolved, messages, temperature, max_tokens },
    timeoutMs,
    signal,
    onToken,
  });
}

module.exports = {
  getApiKey,
  resolveModel,
  streamChatCompletion,
  MODEL_ALIASES,
};
