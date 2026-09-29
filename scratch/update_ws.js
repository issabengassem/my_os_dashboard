const fs = require('fs');

let code = fs.readFileSync('websites_service.js', 'utf8');

const target = 'module.exports = {\r\n  getWebsite,\r\n  listWebsites,\r\n  saveWebsite,\r\n  scanSlop,\r\n  renderSiteHtml,\r\n  getTuigloProducts,\r\n  updateTuigloProduct,\r\n  publishTuigloGit,\r\n  generateKieAsset\r\n};';

const addition = `async function generateHiggsfieldAsset({ prompt, model = 'higgsfield-ai/marketing-studio', productSlug = null, keyId = null, keySecret = null }) {
  if (productSlug && !/^[a-z0-9-]+$/.test(productSlug)) throw new Error('Invalid product slug.');
  const result = await higgsfieldService.generateMedia({ prompt, model, keyId, keySecret });
  const requestId = result.requestId;
  if (!requestId) throw new Error('Higgsfield accepted no task.');

  let attempts = 0;
  const maxAttempts = 30;
  let finalMediaUrl = null;
  while (attempts < maxAttempts) {
    attempts++;
    await new Promise(r => setTimeout(r, 3000));
    const status = await higgsfieldService.getStatus(requestId, keyId, keySecret);
    const state = String(status.status || status.state || '').toLowerCase();
    if (['completed', 'success', 'finished'].includes(state)) {
      finalMediaUrl = status.images?.[0]?.url || status.videos?.[0]?.url || status.resultUrl || status.output?.[0];
      break;
    }
    if (['failed', 'fail', 'error', 'canceled', 'cancelled', 'nsfw'].includes(state)) {
      throw new Error(status.error || status.message || \`Higgsfield reported task \${state}\`);
    }
  }

  if (!finalMediaUrl) throw new Error('Higgsfield generation timed out or returned no media URL.');

  let localPath = null;
  let publicUrl = finalMediaUrl;

  if (productSlug && finalMediaUrl) {
    try {
      const ext = /\\.mp4(?:\\?|$)/i.test(finalMediaUrl) ? '.mp4' : '.png';
      const filename = \`hf_\${Date.now()}\${ext}\`;
      const destDir = path.join(TUIGLO_DIR, 'public', 'products', productSlug);
      const destFile = path.join(destDir, filename);
      await kieService.downloadMedia(finalMediaUrl, destFile);
      localPath = destFile;
      publicUrl = \`/tuiglo-assets/products/\${productSlug}/\${filename}\`;
    } catch (dlErr) {
      console.warn('Could not save media locally, using Higgsfield remote URL:', dlErr.message);
    }
  } else {
    try {
      const entry = await higgsfieldService.saveMediaLocally({
        requestId,
        url: finalMediaUrl,
        prompt,
        provider: 'higgsfield',
        model,
        type: /\\.mp4(?:\\?|$)/i.test(finalMediaUrl) ? 'video' : 'image'
      });
      if (entry && entry.localPath) {
        publicUrl = entry.localPath;
        localPath = entry.localPath;
      }
    } catch (e) {
      console.warn('Could not save media to media library:', e.message);
    }
  }

  return {
    success: true,
    taskId: requestId,
    mediaUrl: publicUrl,
    localPath,
    model,
    provider: 'higgsfield'
  };
}

module.exports = {
  getWebsite,
  listWebsites,
  saveWebsite,
  scanSlop,
  renderSiteHtml,
  getTuigloProducts,
  updateTuigloProduct,
  publishTuigloGit,
  generateKieAsset,
  generateHiggsfieldAsset
};`;

if (!code.includes(target)) {
  console.error('Target not found in websites_service.js');
  process.exit(1);
}

code = code.replace(target, addition.replace(/\n/g, '\r\n'));
fs.writeFileSync('websites_service.js', code, 'utf8');
console.log('Successfully updated websites_service.js');
