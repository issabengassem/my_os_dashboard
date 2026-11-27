(() => {
  if (window.parent === window) return;
  const parentOrigin = (() => {
    try {
      const referrer = new URL(document.referrer).origin;
      if (referrer !== location.origin) {
        sessionStorage.setItem('dashboardOrigin',referrer);
        return referrer;
      }
      return sessionStorage.getItem('dashboardOrigin') || '';
    } catch { return sessionStorage.getItem('dashboardOrigin') || ''; }
  })();
  if (!/^http:\/\/(?:127\.0\.0\.1|localhost):\d+$/.test(parentOrigin)) return;
  let editable = true;
  let selected;
  const copy = new Map();
  const graphics = new Map();
  const style = document.createElement('style');
  style.textContent = '[data-os-selected]{outline:2px solid #e8b73a!important;outline-offset:5px;border-radius:4px}html.os-edit [data-key]{cursor:text}html.os-edit [data-key]:hover{outline:1px dashed #e8b73a;outline-offset:4px}';
  function tellParent(type,payload) { parent.postMessage({type,payload},parentOrigin); }
  function discover() {
    const heading = document.querySelector('main h1') || document.querySelector('h1');
    if (heading) { heading.dataset.key = 'hero.line1'; heading.dataset.label = 'Hero headline'; }
    const section = heading?.closest('section');
    const cta = section?.querySelector('a');
    if (cta) { cta.dataset.key='hero.cta'; cta.dataset.label='Hero button'; }
    const media = section?.querySelector('video,img');
    if (media) media.dataset.assetId='hero-orb';
    const footer = document.querySelector('footer');
    const email = footer?.querySelector('a[href^="mailto:"]');
    if (email) email.dataset.key='footer.email';
    for (const [key,value] of copy) syncCopy(key,value);
    for (const [id,value] of graphics) syncGraphic(id,value);
  }
  function syncCopy(key,value) {
    const el = [...document.querySelectorAll('[data-key]')].find(x=>x.dataset.key===key);
    if (el && el.textContent !== value) el.textContent=value;
    if (el && key==='footer.email') el.href='mailto:'+value;
  }
  function syncGraphic(id,value) {
    const el = [...document.querySelectorAll('[data-asset-id]')].find(x=>x.dataset.assetId===id);
    if (!el || el.dataset.osUrl===value) return;
    let media=el;
    const video=/\.(mp4|webm)(?:\?|$)/i.test(value);
    if ((video ? 'VIDEO':'IMG') !== el.tagName) {
      media=document.createElement(video ? 'video':'img');
      media.className=el.className; media.dataset.assetId=id;
      if(video) { media.autoplay=true;media.muted=true;media.loop=true;media.playsInline=true; }
      else media.alt='Website hero';
      el.replaceWith(media);
    }
    media.dataset.osUrl=value;
    media.src=value.startsWith('/') ? parentOrigin+value : value;
    if(video) media.load();
  }
  document.addEventListener('click',e=>{
    const el=e.target.closest('[data-key]');
    if(editable && el) {
      e.preventDefault();e.stopImmediatePropagation();
      selected?.removeAttribute('data-os-selected');selected=el;el.setAttribute('data-os-selected','');
      tellParent('ELEMENT_SELECTED',{key:el.dataset.key,label:el.dataset.label||el.dataset.key,text:el.textContent,type:'text'});
      return;
    }
  },true);
  window.addEventListener('message',e=>{
    if(e.source!==parent || e.origin!==parentOrigin || !e.data?.payload) return;
    const {type,payload}=e.data;
    if(type==='SYNC_COPY' && typeof payload.key==='string' && typeof payload.value==='string') {copy.set(payload.key,payload.value);syncCopy(payload.key,payload.value);}
    if(type==='SYNC_GRAPHIC' && typeof payload.url==='string' && /^(\/[^/]|https:\/\/)/.test(payload.url)) {graphics.set(payload.assetId,payload.url);syncGraphic(payload.assetId,payload.url);}
    if(type==='TOGGLE_EDIT_MODE') {editable=!!payload.enabled;document.documentElement.classList.toggle('os-edit',editable);}
    if(type==='CHECK_STORE_PREVIEW_REVISION') {
      const applied = (payload.copyKeys || []).every(key => copy.has(key) &&
        [...document.querySelectorAll('[data-key]')].some(el => el.dataset.key === key && el.textContent === copy.get(key))) &&
        (payload.graphicIds || []).every(id => graphics.has(id) &&
          [...document.querySelectorAll('[data-asset-id]')].some(el => el.dataset.assetId === id && el.dataset.osUrl === graphics.get(id)));
      tellParent('STORE_PREVIEW_REVISION', { nonce: payload.nonce, applied });
    }
  });
  function start() {
    document.head.append(style);
    document.documentElement.classList.add('os-edit');
    let scheduled=false;
    new MutationObserver(()=>{if(!scheduled){scheduled=true;requestAnimationFrame(()=>{scheduled=false;discover();});}}).observe(document.body,{childList:true,subtree:true});
    discover();
    tellParent('PREVIEW_READY');
  }
  // The injected editor must wait until React attaches to the server markup.
  let tries=0;
  const hydration=setInterval(()=>{
    const heading=document.querySelector('main h1') || document.querySelector('h1');
    if (!heading || !Object.keys(heading).some(key=>key.startsWith('__reactFiber$'))) {
      if(++tries<200) return;
    }
    clearInterval(hydration);start();
  },100);
})();
