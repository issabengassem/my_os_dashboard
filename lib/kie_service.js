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

function extractResultUrl(data) {
  if (!data) return '';
  if (data.response && Array.isArray(data.response.resultUrls) && data.response.resultUrls[0]) {
    return data.response.resultUrls[0];
  }
  if (Array.isArray(data.resultUrls) && data.resultUrls[0]) {
    return data.resultUrls[0];
  }
  if (typeof data.resultJson === 'string') {
    try {
      const parsed = JSON.parse(data.resultJson);
      if (Array.isArray(parsed.resultUrls) && parsed.resultUrls[0]) {
        return parsed.resultUrls[0];
      }
    } catch {}
  }
  const output = data.output || data.result || data.images || data.videos;
  if (typeof output === 'string') return output;
  if (Array.isArray(output) && output.length > 0) {
    return typeof output[0] === 'string' ? output[0] : (output[0].url || output[0].image_url || '');
  }
  if (typeof output === 'object' && output) {
    return output.url || output.image_url || output.video_url || '';
  }
  if (data.resultUrl) return data.resultUrl;
  return '';
}

/**
 * Create a new generation task on Kie.ai
 * @param {Object} params
 * @param {string} params.model - Model name (e.g. 'qwen/text-to-image', 'flux-schnell', 'kling')
 * @param {string} params.prompt - Visual prompt description
 * @param {Object} [params.input] - Additional model-specific params
 * @param {string} [params.apiKey] - Optional override key
 */
async function createTask({ model = 'qwen/text-to-image', prompt, input = {}, apiKey }) {
  const key = getApiKey(apiKey);
  if (!key) {
    throw new Error('KIE_AI_API_KEY is not configured. Please provide an API key in Settings or .env');
  }

  // Pass through exact Kie.ai market identifiers (from Pictures 1 & 2)
  let cleanModel = (model || '').trim();
  if (!cleanModel) {
    cleanModel = 'qwen/image-2.1';
  }

  const payload = require('./kie_contracts').buildInput(cleanModel,prompt,input);
  cleanModel = payload.model;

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
  if (!taskId) throw new Error('Kie.ai returned no task ID.');
  return {
    taskId,
    model: cleanModel,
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

  if (res.status >= 400 || (res.data?.code && ![0,200].includes(res.data.code))) throw new Error(res.data.msg || res.data.message || `Kie.ai status error: HTTP ${res.status}`);
  return res.data;
}

/**
 * Poll task until completed or timeout
 */
async function pollTask(taskId, apiKey, maxWaitMs = 90000, intervalMs = 2500) {
  const startTime = Date.now();
  while (Date.now() - startTime < maxWaitMs) {
    const info = await getTaskInfo(taskId, apiKey);
    const data = info.data || info;
    const status = String(data.status || data.state || '').toLowerCase();

    if (status === 'success' || status === 'completed' || status === 'finished') {
      const resultUrl = extractResultUrl(data);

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
const downloadMedia = require('./download_media');
async function uploadReference({buffer,type,filename},apiKey) {
  const key=getApiKey(apiKey);
  if(!key) throw new Error('Kie.ai API key is missing.');
  const res=await requestJson('https://kieai.redpandaai.co/api/file-base64-upload',{method:'POST',headers:{Authorization:`Bearer ${key}`,'Content-Type':'application/json'}},{base64Data:`data:image/${type};base64,${buffer.toString('base64')}`,uploadPath:'images/dashboard',fileName:filename || `reference-${Date.now()}.${type}`});
  if(res.status>=400 || !res.data?.data?.downloadUrl) throw new Error(res.data?.msg || 'Reference upload to Kie.ai failed.');
  return res.data.data.downloadUrl;
}

module.exports = {
  createTask,
  uploadReference,
  getTaskInfo,
  pollTask,
  downloadMedia,
  extractResultUrl,
  getApiKey
};
