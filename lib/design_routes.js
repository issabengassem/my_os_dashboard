const fs = require('fs');
const path = require('path');
const { randomUUID } = require('crypto');
const { decodeImage, localReference, invalid } = require('./media_validation');

module.exports = function mountDesignRoutes(app, { kie, hf, root, storePublic, log }) {
  const jobs = new Map();
  const saving = new Map();
  async function referenceForProvider(url, provider, credentials) {
    if (/^https:\/\//.test(url)) return url;
    const image = url.startsWith('data:') ? decodeImage(url) : localReference(url, root, storePublic);
    if (provider === 'kie') return kie.uploadReference(image, credentials.apiKey);
    return hf.uploadReference(image, credentials.keyId, credentials.keySecret);
  }
  app.post('/api/design/generate', async (req, res) => {
    const b = req.body;
    try {
      if (!['kie','higgsfield'].includes(b.provider)) throw invalid('Choose a supported provider.');
      if (typeof b.prompt !== 'string' || !b.prompt.trim() || b.prompt.length > 10000) throw invalid('Prompt must contain 1–10000 characters.');
      if (b.model != null && (typeof b.model !== 'string' || !/^[\w./-]{1,150}$/.test(b.model) || b.model.includes('..'))) throw invalid('Invalid model identifier.');
      if (b.aspect_ratio != null && !['1:1','16:9','9:16'].includes(b.aspect_ratio)) throw invalid('Unsupported aspect ratio.');
      if (b.duration != null && !['4s','5s','8s','10s','15s'].includes(b.duration)) throw invalid('Unsupported duration.');
      if (b.resolution != null && !['1k','2k','4k'].includes(b.resolution)) throw invalid('Unsupported resolution.');
      if (b.reference_images != null && (!Array.isArray(b.reference_images) || b.reference_images.length > 4 || b.reference_images.some(x => typeof x !== 'string'))) throw invalid('Provide at most four image references.');
      if (b.image_url != null && typeof b.image_url !== 'string') throw invalid('image_url must be a string.');
      if (b.video_url != null && b.video_url !== '' && (typeof b.video_url !== 'string' || !/^https:\/\/[^\s]{1,2000}$/i.test(b.video_url))) throw invalid('video_url must be an HTTPS URL.');
      const credentials = { apiKey: b.apiKey, keyId: b.keyId, keySecret: b.keySecret };
      for (const value of Object.values(credentials)) if (value != null && (typeof value !== 'string' || /[\r\n]/.test(value))) throw invalid('Invalid credential parameter.');
      if (b.provider === 'kie' && !kie.getApiKey(b.apiKey)) return res.status(503).json({ok:false,error:'Configure your Kie.ai API key in Settings.'});
      if (b.provider === 'higgsfield') {
        const c = hf.getCredentials(b.keyId,b.keySecret);
        if (!c.id || !c.secret) return res.status(503).json({ok:false,error:'Configure your Higgsfield credentials in Settings.'});
      }
      const references = [...new Set([b.image_url, ...(b.reference_images || [])].filter(Boolean))];
      const uploaded = [];
      for (const reference of references) uploaded.push(await referenceForProvider(reference, b.provider, credentials));
      const opts = { ...b, ...credentials, image_url: uploaded[0] || '', reference_images: uploaded };
      const result = b.provider === 'kie'
        ? await kie.createTask({ model:b.model, prompt:b.prompt.trim(), apiKey:b.apiKey, input:{ aspect_ratio:b.aspect_ratio, resolution:b.resolution, ...(b.mode === 'video' ? {duration:b.duration} : {}), image_url:opts.image_url, reference_images:uploaded, negative_prompt:b.negative_prompt } })
        : await hf.generateMedia(opts);
      const id = result.taskId || result.requestId;
      if (!id) throw new Error('Provider accepted no task. Check the model and parameters.');
      for (const [key, job] of jobs) if (Date.now() - job.at > 86400000) jobs.delete(key);
      jobs.set(`${b.provider}:${id}`, { prompt:b.prompt, model:b.model, type:b.mode === 'video' ? 'video' : 'image', at:Date.now() });
      log({skill:'design_generate',model:`${b.provider}:${b.model}`,status:'running',detail:`Task ${id}`});
      res.json({ok:true,provider:b.provider,...result,status:'queued'});
    } catch (error) {
      log({skill:'design_generate',model:b.provider || '',status:'failed',detail:error.message});
      res.status(error.status || 502).json({ok:false,error:error.message});
    }
  });
  app.post('/api/design/upload-reference', (req,res) => {
    try {
      const {buffer, ext} = decodeImage(req.body.image || req.body.dataUrl || req.body.base64);
      const dir = path.join(root,'data','media','references');
      fs.mkdirSync(dir,{recursive:true});
      const filename = `ref_${randomUUID()}.${ext}`;
      fs.writeFileSync(path.join(dir,filename),buffer);
      res.json({ok:true,url:`/media/references/${filename}`,filename,size:buffer.length});
    } catch (error) { res.status(error.status || 500).json({ok:false,error:error.message}); }
  });
  app.get('/api/design/status/:provider/:id', async (req,res) => {
    const {provider,id} = req.params;
    try {
      if (!['kie','higgsfield'].includes(provider) || !/^[\w-]{1,200}$/.test(id)) throw invalid('Invalid provider or task ID.');
      const raw = provider === 'kie' ? await kie.getTaskInfo(id,req.get('x-kie-api-key')) : await hf.getStatus(id,req.get('x-hf-key-id'),req.get('x-hf-key-secret'));
      const data = raw.data || raw;
      const state = String(data.state || data.status || '').toLowerCase();
      if (['fail','failed','error','canceled','cancelled','nsfw'].includes(state)) return res.json({ok:true,status:'failed',error:data.failMsg || data.failReason || data.error || data.message || `Provider reported ${state}.`});
      const url = provider === 'kie' ? kie.extractResultUrl(data) : data.videos?.[0]?.url || data.images?.[0]?.url;
      const done = ['success','completed','finished'].includes(state);
      if (done && !url) throw new Error('Provider completed without an output URL.');
      if (done && (typeof url !== 'string' || !/^https:\/\/[^\s]{1,2000}$/i.test(url))) {
        throw new Error('Provider returned an unsafe output URL.');
      }
      let localAsset = null, warning;
      if (done) {
        const key = `${provider}:${id}`;
        const meta = jobs.get(key) || {prompt:'Generated media',model: data.model || '',type:data.videos?.length || /\.mp4(?:\?|$)/i.test(url) ? 'video' : 'image'};
        localAsset = hf.getMediaLibrary().find(x => x.id === id && x.provider === provider);
        if (!localAsset) {
          if (!saving.has(key)) saving.set(key,hf.saveMediaLocally({requestId:id,url,provider,...meta}).finally(() => saving.delete(key)));
          try { localAsset = await saving.get(key); } catch (e) { warning = 'Generated successfully, but the local download failed: ' + e.message; }
        }
      }
      res.json({ok:true,provider,status:done ? 'completed' : state || 'queued',resultUrl:done ? url : null,localAsset,warning});
    } catch (error) { res.status(error.status || 502).json({ok:false,error:error.message}); }
  });
};
