let designGenerating=false, referenceUploading=false, referenceUploadVersion=0;
function previewTargetOrigin() { return activeSiteId==='tuiglo-store' && currentTuigloSource==='local' ? window.storePreviewOrigin : location.origin; }
function previewAssetDisplayUrl(url) {
  if (window.previewAssetMap?.[url]) return window.previewAssetMap[url];
  if (url?.startsWith('https://assets.mixkit.co/videos/preview/mixkit-digital-animation-of-screens-with-code-31910-large.mp4')) return '/vendor/site-preview/unavailable.svg';
  if (url?.startsWith('http://127.0.0.1:3001/products/')) return url.replace('http://127.0.0.1:3001/products/','/tuiglo-assets/products/');
  return url || '/vendor/site-preview/unavailable.svg';
}
function updateDesignSourceVideo() {
  const isGenjutsu=currentDesignProvider==='higgsfield' && currentDesignMode==='video' && /genjutsu/i.test($('dModelSelect')?.value||'');
  $('dSourceVideoRow')?.classList.toggle('hidden',!isGenjutsu);
}
function updateLocalWebsiteControls() {
  const local=activeSiteId==='tuiglo-store' && currentTuigloSource==='local';
  $('wLocalCopyNotice')?.classList.toggle('hidden',!local);
  $('wLiveCtaRow')?.classList.toggle('hidden',!local);
  for(const id of ['inp-hero-line2','inp-hero-line3','inp-hero-subtext','inp-footer-headline','inp-footer-copyright'])
    $(id)?.parentElement?.classList.toggle('hidden',local);
  for(const id of ['accAbout','accWork','accMethod']) $(id)?.parentElement?.classList.toggle('hidden',local);
  $('subtabBtn-seo')?.classList.toggle('hidden',local);
  document.querySelector('[data-wtab="design"]')?.classList.toggle('hidden',local);
}
function syncStoreOverrides() {
  if(activeSiteData?.id !== 'tuiglo-store' || currentTuigloSource !== 'local') return;
  const frame=$('wPreviewIframe');
  if(!frame?.contentWindow) return;
  const changes=activeSiteData.previewOverrides || {};
  for(const [key,value] of Object.entries(changes.copy||{})) frame.contentWindow.postMessage({type:'SYNC_COPY',payload:{key,value}},window.storePreviewOrigin);
  for(const [assetId,url] of Object.entries(changes.graphics||{})) frame.contentWindow.postMessage({type:'SYNC_GRAPHIC',payload:{assetId,url}},window.storePreviewOrigin);
  frame.contentWindow.postMessage({type:'TOGGLE_EDIT_MODE',payload:{enabled:canvasEditMode}},window.storePreviewOrigin);
}
function toggleWebsiteInspector() {
  const panel = $('wInspectorPanel') || $('wWorkspaceContainer')?.lastElementChild;
  if (!panel) return;
  panel.classList.toggle('inspector-collapsed');
  const isCollapsed = panel.classList.contains('inspector-collapsed');
  toast(isCollapsed ? 'Inspector collapsed. Choose Copy, Graphics, Design or AI Assistant to reopen.' : 'Inspector opened.');
}
function designCreditEstimate() {
  const item=DESIGN_MODELS[currentDesignProvider]?.[currentDesignMode]?.flatMap(g=>g.items).find(i=>i.val===$('dModelSelect')?.value);
  const base=parseFloat(item?.credits)||1.5;
  const factor=currentDesignMode==='video' ? ({'4s':.9,'5s':1,'8s':1.4,'10s':1.8,'15s':2.5}[currentDesignDuration]||1) : 1;
  return '~'+(base*factor).toFixed(1)+' credits';
}
function updateDesignEstimate() {
  const cost=designCreditEstimate();
  if($('dCreditEstimate')) { $('dCreditEstimate').textContent=cost; $('dCreditEstimate').title='Estimate only. Final charges and supported settings depend on the provider and model.'; }
  if($('dGenBtnText') && !designGenerating) $('dGenBtnText').textContent='Generate · '+cost;
}
function designCredentialHeaders() {
  return {'x-kie-api-key':localStorage.getItem('kie_api_key')||'','x-hf-key-id':localStorage.getItem('higgsfield_key_id')||'','x-hf-key-secret':localStorage.getItem('higgsfield_secret')||''};
}
function openConnectionsModal() { openSettings(); }
async function toggleDesignFullscreen() {
  try { if(document.fullscreenElement) await document.exitFullscreen(); else await $('view-design').requestFullscreen(); }
  catch(e) {toast('Fullscreen unavailable: '+e.message);}
}
// Escape first. A small Markdown subset never accepts raw HTML or unsafe URL schemes.
function renderMarkdown(value) {
  const code=[];
  let text=String(value).replace(/```([^\n]*)\n([\s\S]*?)```/g,(_,lang,body)=>`\u0000${code.push('<pre><code>'+esc(body)+'</code></pre>')-1}\u0000`);
  text=esc(text).replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,'<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>')
    .replace(/`([^`\n]+)`/g,'<code>$1</code>').replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>')
    .replace(/^### (.+)$/gm,'<h4>$1</h4>').replace(/^## (.+)$/gm,'<h3>$1</h3>').replace(/^# (.+)$/gm,'<h2>$1</h2>');
  return text.replace(/\u0000(\d+)\u0000/g,(_,n)=>code[Number(n)]||'');
}
window.addEventListener('popstate',()=>{
  const v=location.pathname.slice(1)||'home'; show(['websites','design'].includes(v)?v:'home');
});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape') { toggleDesignModelMenu(false); $('modelDrop')?.classList.add('hidden'); if(!$('confirmModal')?.classList.contains('hidden')) settleConfirm(false); }
});
document.querySelectorAll('iframe').forEach(el=>{if(!el.title) el.title=el.id==='wPreviewIframe'?'Website live preview':'Second Brain knowledge map';});
const pIframe = document.querySelector('#wPreviewIframe'); if (pIframe) pIframe.name = location.origin;
document.querySelectorAll('input,textarea,select').forEach(el=>{
  if(!el.getAttribute('aria-label') && !el.labels?.length) el.setAttribute('aria-label',el.placeholder||el.id.replace(/[-_]/g,' ')||'Input');
});
const modelTrigger=$('dCustomModelPicker')?.querySelector('button');
if(modelTrigger) {modelTrigger.setAttribute('aria-haspopup','true');modelTrigger.setAttribute('aria-label','Choose generation model');}
new MutationObserver(()=>{const t=$('toast');if(t){t.setAttribute('role','status');t.setAttribute('aria-live','polite');}}).observe(document.body,{childList:true});
