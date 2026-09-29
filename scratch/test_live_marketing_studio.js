const path = require('path');
const higgsfieldService = require('../lib/higgsfield_service.js');

async function testMarketingStudio() {
  console.log('--- 🚀 Testing Marketing Studio Image Live Generation ---');
  const prompt = 'A futuristic obsidian luxury smartwatch on a sleek volcanic slate, warm amber backlight, ultra-sharp studio product photography, 8k resolution';
  
  console.log('Submitting task with model: Marketing Studio Image...');
  const genResult = await higgsfieldService.generateMedia({
    prompt,
    model: 'higgsfield-ai/marketing-studio',
    aspect_ratio: '16:9'
  });
  console.log('Submission result:', genResult);

  if (!genResult.requestId) {
    throw new Error('No requestId returned');
  }

  const requestId = genResult.requestId;
  console.log(`Polling status for request ID: ${requestId}...`);

  let attempts = 0;
  while (attempts < 30) {
    attempts++;
    await new Promise(r => setTimeout(r, 3000));
    const status = await higgsfieldService.getStatus(requestId);
    console.log(`Attempt ${attempts}: status = ${status.status}`);

    if (status.status === 'completed') {
      const imgUrl = status.images?.[0]?.url;
      console.log('✅ Generation SUCCESS! Image URL:', imgUrl);
      
      const localAsset = await higgsfieldService.saveMediaLocally({
        requestId,
        url: imgUrl,
        prompt,
        provider: 'higgsfield',
        model: 'higgsfield-ai/marketing-studio',
        type: 'image'
      });
      console.log('✅ Downloaded and registered in local media library:', localAsset);
      return localAsset;
    } else if (status.status === 'failed' || status.status === 'error') {
      throw new Error(`Generation failed: ${JSON.stringify(status)}`);
    }
  }
  throw new Error('Timeout polling status');
}

testMarketingStudio().catch(err => {
  console.error('❌ Test failed:', err);
  process.exit(1);
});
