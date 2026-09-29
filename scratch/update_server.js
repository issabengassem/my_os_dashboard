const fs = require('fs');

let code = fs.readFileSync('server.js', 'utf8');

const startMarker = "app.post('/api/websites/:id/generate-asset'";
const endMarker = "// AI Website Design & Copy Assistant";

const startIndex = code.indexOf(startMarker);
const endIndex = code.indexOf(endMarker);

if (startIndex === -1 || endIndex === -1) {
  console.error('Markers not found');
  process.exit(1);
}

const replacement = `app.post('/api/websites/:id/generate-asset', async (req, res) => {
  try {
    const {provider = 'kie', prompt, model, productSlug, apiKey, keyId, keySecret} = req.body;
    if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > 10000) return res.status(400).json({ok:false,error:'Prompt must contain 1–10,000 characters.'});
    if (model != null && (typeof model !== 'string' || !/^[\\w./:-]{1,150}$/.test(model))) return res.status(400).json({ok:false,error:'Invalid model.'});
    if (apiKey != null && (typeof apiKey !== 'string' || apiKey.length > 2000 || /[\\r\\n]/.test(apiKey))) return res.status(400).json({ok:false,error:'Invalid API key parameter.'});
    if (keyId != null && (typeof keyId !== 'string' || keyId.length > 2000 || /[\\r\\n]/.test(keyId))) return res.status(400).json({ok:false,error:'Invalid key ID parameter.'});
    if (keySecret != null && (typeof keySecret !== 'string' || keySecret.length > 2000 || /[\\r\\n]/.test(keySecret))) return res.status(400).json({ok:false,error:'Invalid key secret parameter.'});
    if (productSlug && (typeof productSlug !== 'string' || !/^[a-z0-9-]+$/.test(productSlug))) return res.status(400).json({ok:false,error:'Invalid product slug.'});

    const prov = String(provider || 'kie').toLowerCase();
    if (prov === 'higgsfield') {
      const result = await websitesService.generateHiggsfieldAsset({
        prompt,
        model: model || 'higgsfield-ai/marketing-studio',
        productSlug,
        keyId: keyId || req.get('x-hf-key-id') || process.env.HIGGSFIELD_API_KEY_ID,
        keySecret: keySecret || req.get('x-hf-key-secret') || process.env.HIGGSFIELD_API_SECRET
      });
      return res.json({ok:true, url:result.mediaUrl, ...result, provider:'higgsfield'});
    } else {
      const result = await websitesService.generateKieAsset({
        prompt,
        model: model || 'flux-schnell',
        productSlug,
        apiKey: apiKey || req.get('x-kie-api-key') || process.env.KIE_AI_API_KEY
      });
      return res.json({ok:true, url:result.mediaUrl, ...result, provider:'kie.ai'});
    }
  } catch (error) { res.status(502).json({ok:false,error:error.message}); }
});

`;

const isCrlf = code.includes('\r\n');
const normalizedReplacement = isCrlf ? replacement.replace(/\n/g, '\r\n') : replacement;

code = code.substring(0, startIndex) + normalizedReplacement + code.substring(endIndex);
fs.writeFileSync('server.js', code, 'utf8');
console.log('Successfully updated server.js');
