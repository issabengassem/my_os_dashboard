// lib/higgsfield_service.js - Higgsfield AI API Client for Image & Video Generation
const https = require('https');
const http = require('http');
const fs = require('fs');
const path = require('path');

const HIGGSFIELD_BASE = 'https://api.higgsfield.ai';
const MEDIA_DIR = path.join(__dirname, '..', 'data', 'media');
const MEDIA_INDEX_FILE = path.join(MEDIA_DIR, 'media_index.json');

function ensureMediaDir() {
  if (!fs.existsSync(MEDIA_DIR)) {
    fs.mkdirSync(MEDIA_DIR, { recursive: true });
  }
  if (!fs.existsSync(MEDIA_INDEX_FILE)) {
    fs.writeFileSync(MEDIA_INDEX_FILE, JSON.stringify([], null, 2), 'utf8');
  }
}

function getCredentials(overrideId, overrideSecret) {
  let id = overrideId || process.env.HIGGSFIELD_API_KEY_ID || '';
  let secret = overrideSecret || process.env.HIGGSFIELD_API_SECRET || '';
  let combined = process.env.HIGGSFIELD_API_KEY || '';

  if ((!id || !secret) && combined) {
    const parts = combined.replace(/["']/g, '').trim().split(':');
    if (parts.length >= 2) {
      id = parts[0];
      secret = parts.slice(1).join(':');
    }
  }

  id = id ? String(id).replace(/["']/g, '').trim() : '';
  secret = secret ? String(secret).replace(/["']/g, '').trim() : '';



  return { id, secret };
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
    req.setTimeout(45000, () => {
      req.destroy();
      reject(new Error('Higgsfield request timeout'));
    });
    if (body) {
      req.write(typeof body === 'string' ? body : JSON.stringify(body));
    }
    req.end();
  });
}

/**
 * Submit an image/video generation job to Higgsfield
 * @param {Object} opts
 * @param {string} opts.prompt - Text prompt
 * @param {string} [opts.model='higgsfield-ai/soul/v2/standard'] - Target model path
 * @param {string} [opts.aspect_ratio='16:9'] - Aspect ratio
 * @param {string} [opts.resolution='1k'] - Resolution
 * @param {string} [opts.keyId]
 * @param {string} [opts.keySecret]
 */
async function generateMedia({
  prompt,
  model = 'higgsfield-ai/soul/v2/standard',
  aspect_ratio = '16:9',
  resolution = '1k',
  duration = '5s',
  image_url = '',
  reference_images = [],
  negative_prompt = '',
  keyId,
  keySecret,
  mode = 'still',
  video_url = ''
}) {
  const creds = getCredentials(keyId, keySecret);
  if (!creds.id || !creds.secret) {
    throw new Error('Higgsfield credentials missing. Set HIGGSFIELD_API_KEY_ID and HIGGSFIELD_API_SECRET in .env or Settings');
  }

  // Model path mapping & aliases as verified in official Higgsfield catalog
  let cleanModel = model.replace(/^\//, '').trim();
  if (/genjutsu/i.test(cleanModel)) {
    cleanModel = 'higgsfield/genjutsu/motion-transfer/v1.0';
    if (!video_url) throw new Error('Genjutsu requires a source video and reference image. Choose a text-to-video model for prompt-only generation.');
  } else if (/minimax.*h3.*max/i.test(cleanModel)) {
    cleanModel = 'minimax/h3-max';
  } else if (/minimax.*h3/i.test(cleanModel)) {
    cleanModel = 'minimax/h3';
  } else if (/gemini.*flash.*extend/i.test(cleanModel)) {
    cleanModel = 'google/gemini-omni-flash-1.1-extend';
  } else if (/gemini.*flash/i.test(cleanModel)) {
    cleanModel = 'google/gemini-omni-flash-1.1';
  } else if (/seedance.*2\.5/i.test(cleanModel)) {
    cleanModel = 'bytedance/seedance-2.5/text-to-video';
  } else if (/seedance.*2(\.0)?.*mini/i.test(cleanModel)) {
    cleanModel = 'bytedance/seedance-2.0-mini';
  } else if (/seedance.*2(\.0)?/i.test(cleanModel)) {
    cleanModel = 'bytedance/seedance-2/text-to-video';
  } else if (/kling.*3/i.test(cleanModel)) {
    cleanModel = 'kwaivgi/kling-v3.0/text-to-video';
  } else if (/marketing.*studio/i.test(cleanModel)) {
    cleanModel = 'higgsfield-ai/soul/v2/standard';
  } else if (/soul.*cinema/i.test(cleanModel)) {
    cleanModel = 'higgsfield-ai/cinema-studio/v4';
  } else if (/grok/i.test(cleanModel)) {
    cleanModel = 'xai/grok-2-image';
  } else if (/soul/i.test(cleanModel)) {
    cleanModel = 'higgsfield-ai/soul/v2/standard';
  }

  if (!/^[a-zA-Z0-9_./-]+$/.test(cleanModel) || cleanModel.includes('..')) throw new Error('Invalid Higgsfield model path.');
  if (image_url && cleanModel.endsWith('/text-to-video')) cleanModel = cleanModel.replace('/text-to-video','/image-to-video');
  let modelEndpoint = cleanModel;
  if (!modelEndpoint.startsWith('http')) {
    modelEndpoint = `${HIGGSFIELD_BASE}/${cleanModel}`;
  }

  const durSec = parseInt(String(duration).replace(/[^0-9]/g, '') || '5', 10);
  const payload = {
    prompt,
    aspect_ratio: aspect_ratio || '16:9',
    ...(mode === 'video' ? {resolution:resolution === '4k' ? '2160p' : resolution === '2k' ? '1080p' : '720p',duration:durSec} : {})
  };
  if (video_url) payload.video_url = video_url;
  if (negative_prompt) payload.negative_prompt = negative_prompt;
  const refImg = image_url || (Array.isArray(reference_images) && reference_images[0]);
  if (refImg) {
    payload.image_url = refImg;
    payload.images = Array.isArray(reference_images) && reference_images.length ? reference_images : [refImg];
  }
  if (cleanModel === 'higgsfield/genjutsu/motion-transfer/v1.0') {
    if (!refImg) throw new Error('Genjutsu requires an attached reference image.');
    for (const key of ['aspect_ratio','resolution','duration','image_url','images','negative_prompt']) delete payload[key];
    payload.video_url = video_url;
    payload.image_urls = [refImg];
  }

  const res = await requestJson(modelEndpoint, {
    method: 'POST',
    headers: {
      'Authorization': `Key ${creds.id}:${creds.secret}`,
      'Content-Type': 'application/json',
      'Accept': 'application/json'
    }
  }, payload);

  if (res.status >= 400) {
    const errDetail = res.data?.detail || res.data?.message || JSON.stringify(res.data);
    throw new Error(`Higgsfield generation failed (${res.status}): ${errDetail}`);
  }

  if (!res.data.request_id) throw new Error('Higgsfield returned no request ID.');
  return {
    success: true,
    status: res.data.status || 'queued',
    requestId: res.data.request_id,
    statusUrl: res.data.status_url,
    cancelUrl: res.data.cancel_url,
    model,
    prompt,
    createdAt: new Date().toISOString()
  };
}

/**
 * Check request status on Higgsfield
 */
async function getStatus(requestId, keyId, keySecret) {
  const creds = getCredentials(keyId, keySecret);
  if (!creds.id || !creds.secret) {
    throw new Error('Higgsfield credentials missing');
  }

  const statusUrl = `${HIGGSFIELD_BASE}/requests/${encodeURIComponent(requestId)}/status`;
  const res = await requestJson(statusUrl, {
    method: 'GET',
    headers: {
      'Authorization': `Key ${creds.id}:${creds.secret}`,
      'Accept': 'application/json'
    }
  });

  if (res.status >= 400) throw new Error(res.data?.message || res.data?.detail || `Higgsfield status error: HTTP ${res.status}`);
  return {
    statusCode: res.status,
    ...res.data
  };
}

/**
 * Download a remote media URL to local media folder and register it
 */
const downloadFile = require('./download_media');
async function uploadReference({buffer,type},keyId,keySecret) {
  const c=getCredentials(keyId,keySecret);
  const res=await requestJson(`${HIGGSFIELD_BASE}/files/generate-upload-url`,{method:'POST',headers:{Authorization:`Key ${c.id}:${c.secret}`,'Content-Type':'application/json'}},{content_type:`image/${type}`});
  const data=res.data;
  if(res.status>=400 || !data.upload_url || !data.public_url) throw new Error('Higgsfield reference upload could not be initialized.');
  if(!data.upload_url.startsWith('https://')) throw new Error('Invalid storage upload URL.');
  const upload=await fetch(data.upload_url,{method:'PUT',headers:data.upload_headers || {'Content-Type':`image/${type}`},body:buffer,signal:AbortSignal.timeout(60000)});
  if(!upload.ok) throw new Error(`Reference storage upload failed: HTTP ${upload.status}`);
  return data.public_url;
}

async function saveMediaLocally({ requestId, url, prompt, provider = 'higgsfield', model = 'soul-v2', type = 'image' }) {
  ensureMediaDir();
  const ext = type === 'video' || /\.mp4(?:\?|$)/i.test(url) ? '.mp4' : '.jpg';
  const filename = `${Date.now()}_${requestId ? String(requestId).replace(/[^a-zA-Z0-9_-]/g, '').substring(0, 40) : 'media'}${ext}`;
  const localFilePath = path.join(MEDIA_DIR, filename);

  await downloadFile(url, localFilePath, { provider });

  // Update media index safely without overwriting an unreadable index file.
  let index = [];
  if (fs.existsSync(MEDIA_INDEX_FILE)) {
    const raw = fs.readFileSync(MEDIA_INDEX_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      throw new Error('Existing media_index.json is invalid; refusing to overwrite.');
    }
    index = parsed;
  }

  const entry = {
    id: requestId || String(Date.now()),
    filename,
    localPath: `/media/${filename}`,
    url: `/media/${filename}`,
    originalUrl: url,
    prompt,
    provider,
    model,
    type: ext === '.mp4' ? 'video' : 'image',
    createdAt: new Date().toISOString()
  };

  index = index.filter(item => !(item.id === entry.id && item.provider === entry.provider));
  index.unshift(entry);
  const tmpIndex = `${MEDIA_INDEX_FILE}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpIndex, JSON.stringify(index, null, 2), 'utf8');
  fs.renameSync(tmpIndex, MEDIA_INDEX_FILE);
  return entry;
}

function getMediaLibrary() {
  ensureMediaDir();
  try {
    const raw = fs.readFileSync(MEDIA_INDEX_FILE, 'utf8');
    const items = JSON.parse(raw);
    if (!Array.isArray(items)) return [];
    return items.map(item => ({
      ...item,
      url: item.localPath || (item.filename ? `/media/${item.filename}` : '') || item.originalUrl || ''
    }));
  } catch {
    return [];
  }
}

function deleteMediaItem(id) {
  ensureMediaDir();
  try {
    const raw = fs.readFileSync(MEDIA_INDEX_FILE, 'utf8');
    const items = JSON.parse(raw);
    if (!Array.isArray(items)) return false;
    const target = items.find(i => i.id === id || i.filename === id);
    if (!target) return false;
    if (target && target.filename && path.basename(target.filename) === target.filename) {
      const filePath = path.join(MEDIA_DIR, target.filename);
      if (fs.existsSync(filePath)) {
        try { fs.unlinkSync(filePath); } catch {}
      }
    }
    const filtered = items.filter(i => i.id !== id && i.filename !== id);
    fs.writeFileSync(MEDIA_INDEX_FILE, JSON.stringify(filtered, null, 2), 'utf8');
    return true;
  } catch (err) {
    console.error('Failed to delete media item:', err.message);
    return false;
  }
}

module.exports = {
  generateMedia,
  getCredentials,
  uploadReference,
  getStatus,
  saveMediaLocally,
  getMediaLibrary,
  deleteMediaItem,
  MEDIA_DIR
};
