// lib/deepseek_service.js — Direct DeepSeek Official API + Shared OpenAI-compatible SSE Streamer
const fs = require('fs');
const path = require('path');
const dns = require('dns');
try { if (typeof dns.setDefaultResultOrder === 'function') dns.setDefaultResultOrder('ipv4first'); } catch {}

const DEEPSEEK_BASE = 'https://api.deepseek.com/v1';

function getApiKey(overrideKey) {
  if (overrideKey && typeof overrideKey === 'string' && overrideKey.trim()) return overrideKey.trim();
  if (process.env.DEEPSEEK_API_KEY && process.env.DEEPSEEK_API_KEY.trim()) return process.env.DEEPSEEK_API_KEY.trim();
  try {
    const envPath = path.join(__dirname, '..', '.env');
    if (fs.existsSync(envPath)) {
      const match = fs.readFileSync(envPath, 'utf8').match(/^DEEPSEEK_API_KEY\s*=\s*(.*)$/m);
      if (match) {
        const val = match[1].replace(/["']/g, '').trim();
        if (val) process.env.DEEPSEEK_API_KEY = val;
        return val;
      }
    }
  } catch { /* ignore */ }
  return '';
}

async function consumeOpenAiSse({
  url,
  headers,
  bodyObj,
  timeoutMs = 35000,
  signal,
  onToken,
}) {
  const controller = new AbortController();
  const connectMs = Math.min(5500, Math.max(2500, Number(timeoutMs) || 35000));
  const timer = setTimeout(() => controller.abort(new Error('Stream request timed out')), Math.max(5000, Number(timeoutMs) || 35000));
  const upstreamSignal = signal ? AbortSignal.any([signal, controller.signal]) : controller.signal;

  let resp;
  let lastNetErr;
  for (let attempt = 0; attempt < 2; attempt++) {
    const connectTimer = setTimeout(() => controller.abort(new Error(`Connect timeout after ${connectMs}ms`)), connectMs);
    try {
      resp = await fetch(url, {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...bodyObj, stream: true }),
        signal: upstreamSignal,
      });
      clearTimeout(connectTimer);
      lastNetErr = null;
      break;
    } catch (err) {
      clearTimeout(connectTimer);
      if (upstreamSignal.aborted) {
        clearTimeout(timer);
        throw new Error(upstreamSignal.reason?.message || 'Request timed out or aborted');
      }
      const cause = err?.cause?.message ? ` (${err.cause.message})` : '';
      lastNetErr = new Error(`${err.message || 'Network error'}${cause}`);
      if (attempt === 0) await new Promise(r => setTimeout(r, 150));
    }
  }
  if (lastNetErr) {
    clearTimeout(timer);
    throw lastNetErr;
  }

  if (resp.status >= 400) {
    const rawErr = await resp.text().finally(() => clearTimeout(timer));
    let detail = rawErr.slice(0, 200);
    try {
      const parsed = JSON.parse(rawErr);
      detail = parsed.error?.message || parsed.message || detail;
    } catch { /* ignore */ }
    throw new Error(`HTTP ${resp.status}: ${detail}`);
  }

  const reader = resp.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let content = '';
  let resolvedModel = bodyObj.model || '';
  let usage = {};
  let completed = false;

  try {
    stream: while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let nl;
      while ((nl = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, nl).trim();
        buffer = buffer.slice(nl + 1);
        if (!line.startsWith('data:')) continue;
        const payload = line.slice(5).trim();
        if (payload === '[DONE]') { completed = true; break stream; }
        if (!payload) continue;
        let parsed;
        try { parsed = JSON.parse(payload); } catch { continue; }
        if (parsed.error) {
          throw new Error(parsed.error.message || JSON.stringify(parsed.error));
        }
        if (parsed.model) resolvedModel = parsed.model;
        if (parsed.usage) usage = parsed.usage;
        const choice = parsed.choices?.[0];
        if (choice?.finish_reason) completed = true;
        const delta = choice?.delta?.content;
        if (typeof delta === 'string' && delta.length > 0) {
          content += delta;
          if (typeof onToken === 'function') onToken(delta);
        }
      }
    }
  } finally {
    clearTimeout(timer);
    reader.cancel().catch(() => {});
    reader.releaseLock();
  }

  if (!completed || !content.trim()) throw new Error('The provider closed the stream before completing the reply.');
  return { ok: true, model: resolvedModel, content, usage };
}

async function streamChatCompletion({
  messages,
  model = 'deepseek-v4-flash',
  temperature = 0.7,
  max_tokens = 4000,
  timeoutMs = 30000,
  apiKey,
  signal,
  onToken,
  thinking,
}) {
  const key = getApiKey(apiKey);
  if (!key) throw new Error('DEEPSEEK_API_KEY is not configured in .env or settings');

  return await consumeOpenAiSse({
    url: `${DEEPSEEK_BASE}/chat/completions`,
    headers: { Authorization: `Bearer ${key}` },
    bodyObj: { model, messages, temperature, max_tokens, ...(thinking ? { thinking: { type: thinking } } : {}) },
    timeoutMs,
    signal,
    onToken,
  });
}

async function chatCompletion(opts) {
  return await streamChatCompletion(opts);
}

module.exports = {
  getApiKey,
  consumeOpenAiSse,
  streamChatCompletion,
  chatCompletion,
};
