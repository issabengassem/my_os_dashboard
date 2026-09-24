// lib/kie_service.js - Kie.ai API Client for Image & Video Generation
const https = require('https');
const http = require('http');
const fs = require('fs');
const path = require('path');

const KIE_API_BASE = 'https://api.kie.ai/api/v1/jobs';

function getApiKey(overrideKey) {
  return overrideKey || process.env.KIE_AI_API_KEY || '';
}

function requestJson(urlStr, options = {}, body = null) {
  return new Promise((resolve, reject) => {
    const url = new URL(urlStr);
    const client = url.protocol === 'https:' ? https : http;
    const req = client.request(url, options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          const parsed = JSON.parse(data);
          resolve({ status: res.statusCode, data: parsed });
        } catch (e) {
          resolve({ status: res.statusCode, data: { raw: data } });
        }
      });
    });
    req.on('error', reject);
    req.setTimeout(30000, () => {
      req.destroy();
      reject(new Error('Kie.ai request timeout'));
    });
    if (body) {
      req.write(typeof body === 'string' ? body : JSON.stringify(body));
    }
    req.end();
  });
}

/**
 * Create a new generation task on Kie.ai
 * @param {Object} params
 * @param {string} params.model - Model name (e.g. 'flux-schnell', 'flux-dev', 'midjourney', 'kling')
 * @param {string} params.prompt - Visual prompt description
 * @param {Object} [params.input] - Additional model-specific params
 * @param {string} [params.apiKey] - Optional override key
 */
async function createTask({ model = 'flux-schnell', prompt, input = {}, apiKey }) {
  const key = getApiKey(apiKey);
  if (!key) {
    throw new Error('KIE_AI_API_KEY is not configured. Please provide an API key in Settings or .env');
  }

  const payload = {
    model,
    input: {
      prompt,
      ...input
    }
  };

  const res = await requestJson(`${KIE_API_BASE}/createTask`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${key}`,
      'Content-Type': 'application/json'
    }
  }, payload);

  if (res.status >= 400 || (res.data && res.data.code && res.data.code !== 200 && res.data.code !== 0)) {
    const msg = res.data?.message || res.data?.msg || res.data?.error || `HTTP ${res.status}`;
    throw new Error(`Kie.ai createTask error: ${msg}`);
  }

  const taskId = res.data?.data?.taskId || res.data?.taskId || res.data?.id;
  return {
    taskId,
    raw: res.data
  };
}

/**
 * Poll recordInfo for a task
 */
async function getTaskInfo(taskId, apiKey) {
  const key = getApiKey(apiKey);
  if (!key) throw new Error('KIE_AI_API_KEY missing');

  const res = await requestJson(`${KIE_API_BASE}/recordInfo?taskId=${encodeURIComponent(taskId)}`, {
    method: 'GET',
    headers: {
      'Authorization': `Bearer ${key}`
    }
  });

  return res.data;
}

/**
 * Poll task until completed or timeout
 */
async function pollTask(taskId, apiKey, maxWaitMs = 90000, intervalMs = 3000) {
  const startTime = Date.now();
  while (Date.now() - startTime < maxWaitMs) {
    const info = await getTaskInfo(taskId, apiKey);
    const data = info.data || info;
    const status = String(data.status || data.state || '').toLowerCase();

    if (status === 'success' || status === 'completed' || status === 'finished') {
      const output = data.output || data.result || data.images || data.videos || [];
      let resultUrl = '';
      if (typeof output === 'string') resultUrl = output;
      else if (Array.isArray(output) && output.length > 0) resultUrl = typeof output[0] === 'string' ? output[0] : (output[0].url || output[0].image_url || '');
      else if (typeof output === 'object' && output) resultUrl = output.url || output.image_url || output.video_url || '';

      return {
        success: true,
        status: 'success',
        resultUrl,
        data
      };
    }

    if (status === 'fail' || status === 'failed' || status === 'error') {
      throw new Error(`Task failed on Kie.ai: ${data.failReason || data.message || 'Unknown error'}`);
    }

    await new Promise(r => setTimeout(r, intervalMs));
  }
  throw new Error(`Task timed out on Kie.ai after ${maxWaitMs / 1000}s (taskId: ${taskId})`);
}

/**
 * Download a remote media file to a local destination
 */
function downloadMedia(mediaUrl, destPath) {
  return new Promise((resolve, reject) => {
    const url = new URL(mediaUrl);
    const client = url.protocol === 'https:' ? https : http;
    const dir = path.dirname(destPath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

    const fileStream = fs.createWriteStream(destPath);
    client.get(url, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        return downloadMedia(res.headers.location, destPath).then(resolve).catch(reject);
      }
      if (res.statusCode !== 200) {
        return reject(new Error(`Failed to download media: HTTP ${res.statusCode}`));
      }
      res.pipe(fileStream);
      fileStream.on('finish', () => {
        fileStream.close(() => resolve(destPath));
      });
    }).on('error', (err) => {
      fs.unlink(destPath, () => {});
      reject(err);
    });
  });
}

module.exports = {
  createTask,
  getTaskInfo,
  pollTask,
  downloadMedia,
  getApiKey
};
