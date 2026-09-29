const fs = require('fs');

let html = fs.readFileSync('public/index.html', 'utf8');

// 1. Update wAssetModal HTML
const modalStart = '<!-- Modal: Asset Replacement / AI Regeneration (Kie.ai Engine) -->';
const modalEnd = '<!-- Modal: Create New Website -->';

const idxModalStart = html.indexOf(modalStart);
const idxModalEnd = html.indexOf(modalEnd);

if (idxModalStart === -1 || idxModalEnd === -1) {
  console.error('Modal markers not found in public/index.html');
  process.exit(1);
}

const newModalHtml = `<!-- Modal: Asset Replacement / AI Regeneration (Kie.ai & Higgsfield Engine) -->
        <div id="wAssetModal" class="hidden fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">

          <div class="card w-full max-w-lg p-5 border-edge space-y-4 bg-[#0d1214]">
            <div class="flex items-center justify-between border-b border-edge pb-3">
              <div>
                <h3 id="wAssetModalTitle" class="font-bold text-white text-base">Generate Asset</h3>
                <span id="wAssetEngineBadge" class="text-[10px] font-mono text-amber-400 bg-amber-400/10 px-2 py-0.5 rounded border border-amber-400/30">Kie.ai Engine</span>
              </div>
              <button onclick="closeAssetModal()" class="text-slate-400 hover:text-white">✕</button>
            </div>

            <!-- Provider Selection Pills (Kie.ai & Higgsfield) -->
            <div class="flex items-center gap-2.5 flex-wrap pb-3 border-b border-white/5">
              <!-- Kie.ai Pill -->
              <button id="wAssetProvBtn-kie" type="button" onclick="setAssetModalProvider('kie')"
                class="pillbtn on !bg-blue-500/20 !border-blue-500 !text-blue-300 flex items-center gap-2 font-bold text-xs px-3.5 py-1.5 shadow-sm transition">
                <span class="text-blue-400 font-bold">⚡</span>
                <span>Kie.ai</span>
              </button>

              <!-- Higgsfield Pill -->
              <button id="wAssetProvBtn-higgsfield" type="button" onclick="setAssetModalProvider('higgsfield')"
                class="pillbtn flex items-center gap-2 text-xs text-slate-400 hover:text-white hover:bg-white/5 px-3.5 py-1.5 transition">
                <svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"/></svg>
                <span>Higgsfield</span>
              </button>
            </div>

            <!-- Model Selection -->
            <div>
              <div class="flex items-center justify-between mb-1">
                <label id="wAssetModelLabel" class="text-xs text-slate-300 font-bold block">Kie.ai Model</label>
                <span id="wAssetModelCount" class="text-[10px] text-slate-500 font-mono"></span>
              </div>
              <select id="wAssetKieModel" class="w-full bg-[#141b1d] border border-edge rounded p-2 text-white text-xs font-mono focus:outline-none focus:border-gold">
                <!-- Dynamically populated -->
              </select>
            </div>

            <!-- Target Product (for Tuiglo Store) -->
            <div id="wAssetTargetProductRow" class="hidden">
              <label class="text-xs text-slate-300 font-bold block mb-1">Target Product (Saves to public/products/)</label>
              <select id="wAssetTargetProduct" class="w-full bg-[#141b1d] border border-edge rounded p-2 text-white text-xs font-mono">
                <option value="">General Asset / Hero</option>
                <option value="backpack-nike">backpack-nike</option>
                <option value="backpack-floral-pink">backpack-floral-pink</option>
                <option value="backpack-dog-badge">backpack-dog-badge</option>
                <option value="backpack-bone-gray">backpack-bone-gray</option>
                <option value="backpack-eastpak-purple">backpack-eastpak-purple</option>
                <option value="backpack-s-sport-black">backpack-s-sport-black</option>
                <option value="lunchbox-pink-dual">lunchbox-pink-dual</option>
                <option value="lunchbox-gray-dual">lunchbox-gray-dual</option>
                <option value="crossbody-nike-fanny">crossbody-nike-fanny</option>
              </select>
            </div>

            <div>
              <label class="text-xs text-slate-400 block mb-1">Visual Prompt</label>
              <textarea id="wAssetPromptInput" rows="2" class="w-full bg-[#141b1d] border border-edge rounded p-2 text-white text-xs focus:outline-none focus:border-gold"></textarea>
            </div>

            <!-- Style Presets -->
            <div>
              <label class="text-xs text-slate-400 block mb-1">Visual Style Preset</label>
              <div class="grid grid-cols-2 gap-2 text-xs">
                <button type="button" onclick="setAssetStylePreset('3d-orb')" class="pillbtn on text-left p-2">3D Iridescent Core</button>
                <button type="button" onclick="setAssetStylePreset('chrome-fluid')" class="pillbtn text-left p-2">Chrome Fluid Sculpture</button>
                <button type="button" onclick="setAssetStylePreset('hardware')" class="pillbtn text-left p-2">Robotic Hardware Design</button>
                <button type="button" onclick="setAssetStylePreset('portrait')" class="pillbtn text-left p-2">Studio Founder Portrait</button>
              </div>
            </div>

            <div>
              <label class="text-xs text-slate-400 block mb-1">Or Paste Custom Image/Video URL</label>
              <input type="text" id="wAssetCustomUrl" placeholder="https://..." class="w-full bg-[#141b1d] border border-edge rounded p-2 text-white text-xs font-mono">
            </div>

            <!-- Status Indicator -->
            <div id="wAssetGenStatus" class="hidden p-2 rounded bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs font-mono"></div>

            <div class="flex justify-end gap-2 pt-2 border-t border-edge">
              <button type="button" onclick="closeAssetModal()" class="pillbtn">Cancel</button>
              <button id="btnGenerateAsset" type="button" onclick="applyAssetGeneration()" class="goldbtn px-4 py-2 text-xs rounded-md flex items-center gap-1.5">
                <span>🪄</span> <span id="wAssetGenBtnText">Generate with Kie.ai</span>
              </button>
            </div>
          </div>
        </div>

        `;

const isCrlf = html.includes('\r\n');
const normalizedModal = isCrlf ? newModalHtml.replace(/\n/g, '\r\n') : newModalHtml;
html = html.substring(0, idxModalStart) + normalizedModal + html.substring(idxModalEnd);

// 2. Update Script functions for Asset Modal
const jsStart = '// Asset modal & regeneration (Kie.ai Engine)';
const jsEnd = 'function applyGraphicUrl(targetUrl) {';

const idxJsStart = html.indexOf(jsStart);
const idxJsEnd = html.indexOf(jsEnd);

if (idxJsStart === -1 || idxJsEnd === -1) {
  console.error('JS markers not found in public/index.html');
  process.exit(1);
}

const newJsCode = `// Asset modal & regeneration (Kie.ai & Higgsfield Engine)
    let currentAssetModalProvider = 'kie';

    function setAssetModalProvider(provider) {
      if (provider !== 'higgsfield' && provider !== 'kie') {
        provider = 'kie';
      }
      currentAssetModalProvider = provider;
      const isHf = provider === 'higgsfield';
      const hfBtn = $('wAssetProvBtn-higgsfield');
      const kieBtn = $('wAssetProvBtn-kie');
      const badge = $('wAssetEngineBadge');
      const lbl = $('wAssetModelLabel');
      const btnText = $('wAssetGenBtnText');

      if (hfBtn && kieBtn) {
        if (isHf) {
          hfBtn.className = 'pillbtn on !bg-white !text-black !border-transparent flex items-center gap-2 font-bold text-xs px-3.5 py-1.5 shadow-sm transition';
          kieBtn.className = 'pillbtn flex items-center gap-2 text-xs text-slate-300 hover:text-white hover:bg-white/5 px-3.5 py-1.5 transition';
        } else {
          kieBtn.className = 'pillbtn on !bg-blue-500/20 !border-blue-500 !text-blue-300 flex items-center gap-2 font-bold text-xs px-3.5 py-1.5 shadow-sm transition';
          hfBtn.className = 'pillbtn flex items-center gap-2 text-xs text-slate-400 hover:text-white hover:bg-white/5 px-3.5 py-1.5 transition';
        }
      }

      if (badge) {
        if (isHf) {
          badge.textContent = 'Higgsfield Engine';
          badge.className = 'text-[10px] font-mono text-purple-300 bg-purple-500/20 px-2 py-0.5 rounded border border-purple-500/40';
        } else {
          badge.textContent = 'Kie.ai Engine';
          badge.className = 'text-[10px] font-mono text-amber-400 bg-amber-400/10 px-2 py-0.5 rounded border border-amber-400/30';
        }
      }

      if (lbl) {
        lbl.textContent = isHf ? 'Higgsfield Model' : 'Kie.ai Model';
      }

      if (btnText) {
        btnText.textContent = isHf ? 'Generate with Higgsfield' : 'Generate with Kie.ai';
      }

      populateAssetModalModels(provider);
    }

    function populateAssetModalModels(provider) {
      const select = $('wAssetKieModel');
      if (!select) return;

      select.innerHTML = '';

      if (provider === 'higgsfield') {
        const hfCatalog = (typeof DESIGN_MODELS !== 'undefined' ? DESIGN_MODELS.higgsfield : null);
        let totalCount = 0;
        if (hfCatalog) {
          if (Array.isArray(hfCatalog.still) && hfCatalog.still.length) {
            const grp = document.createElement('optgroup');
            grp.label = '🖼 Higgsfield Studio Image Models';
            hfCatalog.still.forEach(g => {
              (g.items || []).forEach(m => {
                totalCount++;
                const opt = document.createElement('option');
                opt.value = m.val;
                opt.textContent = \`\${m.name} (\${m.badge || m.val})\`;
                grp.appendChild(opt);
              });
            });
            select.appendChild(grp);
          }
          if (Array.isArray(hfCatalog.video) && hfCatalog.video.length) {
            const grp = document.createElement('optgroup');
            grp.label = '🎬 Higgsfield Studio Video Models';
            hfCatalog.video.forEach(g => {
              (g.items || []).forEach(m => {
                totalCount++;
                const opt = document.createElement('option');
                opt.value = m.val;
                opt.textContent = \`\${m.name} (\${m.badge || m.val})\`;
                grp.appendChild(opt);
              });
            });
            select.appendChild(grp);
          }
        }
        if ($('wAssetModelCount')) $('wAssetModelCount').textContent = \`\${totalCount} models\`;
        select.value = 'higgsfield-ai/marketing-studio';
      } else {
        // Kie.ai
        let totalCount = 4;
        const quickGrp = document.createElement('optgroup');
        quickGrp.label = '⚡ Quick Select / Recommended';
        const quickModels = [
          { val: 'flux-schnell', name: 'flux-schnell (Ultra-Fast Product Photo)' },
          { val: 'flux-dev', name: 'flux-dev (Studio High-Fidelity Render)' },
          { val: 'midjourney', name: 'midjourney (Creative & Editorial)' },
          { val: 'kling', name: 'kling (AI Motion Video Loop)' }
        ];
        quickModels.forEach(m => {
          const opt = document.createElement('option');
          opt.value = m.val;
          opt.textContent = m.name;
          quickGrp.appendChild(opt);
        });
        select.appendChild(quickGrp);

        const kieCatalog = (typeof DESIGN_MODELS !== 'undefined' ? DESIGN_MODELS.kie : null);
        if (kieCatalog) {
          if (Array.isArray(kieCatalog.still) && kieCatalog.still.length) {
            const grp = document.createElement('optgroup');
            grp.label = '🖼 Kie.ai Studio Image Models';
            kieCatalog.still.forEach(g => {
              (g.items || []).forEach(m => {
                totalCount++;
                const opt = document.createElement('option');
                opt.value = m.val;
                opt.textContent = \`\${m.name} (\${m.badge || m.val})\`;
                grp.appendChild(opt);
              });
            });
            select.appendChild(grp);
          }
          if (Array.isArray(kieCatalog.video) && kieCatalog.video.length) {
            const grp = document.createElement('optgroup');
            grp.label = '🎬 Kie.ai Studio Video Models';
            kieCatalog.video.forEach(g => {
              (g.items || []).forEach(m => {
                totalCount++;
                const opt = document.createElement('option');
                opt.value = m.val;
                opt.textContent = \`\${m.name} (\${m.badge || m.val})\`;
                grp.appendChild(opt);
              });
            });
            select.appendChild(grp);
          }
        }
        if ($('wAssetModelCount')) $('wAssetModelCount').textContent = \`\${totalCount} models\`;
        select.value = 'flux-schnell';
      }
    }

    function openAssetModal(assetId, mode) {
      activeAssetForModal = assetId;
      const g = (activeSiteData?.graphics || []).find(x => x.id === assetId);
      $('wAssetModalTitle').textContent = mode === 'replace' ? \`Replace Asset (\${g?.title || assetId})\` : \`Regenerate Asset (\${g?.title || assetId})\`;
      $('wAssetPromptInput').value = \`Professional Moroccan lifestyle studio photoshoot of \${g?.title || 'product'}, natural sunlight, 8k render\`;
      $('wAssetCustomUrl').value = '';
      if ($('wAssetGenStatus')) $('wAssetGenStatus').classList.add('hidden');
      if ($('wAssetTargetProductRow')) $('wAssetTargetProductRow').classList.toggle('hidden', activeSiteId !== 'tuiglo-store');
      setAssetModalProvider(currentAssetModalProvider || 'kie');
      $('wAssetModal').classList.remove('hidden');
    }

    function openKieModalForProduct(slug, nameAr) {
      activeAssetForModal = slug;
      $('wAssetModalTitle').textContent = \`Generate Asset for \${nameAr || slug}\`;
      $('wAssetPromptInput').value = \`Cinematic product photoshoot of Moroccan \${nameAr || 'backpack'}, studio lighting, clean background, sharp details\`;
      $('wAssetCustomUrl').value = '';
      if ($('wAssetTargetProduct')) $('wAssetTargetProduct').value = slug;
      if ($('wAssetTargetProductRow')) $('wAssetTargetProductRow').classList.remove('hidden');
      if ($('wAssetGenStatus')) $('wAssetGenStatus').classList.add('hidden');
      setAssetModalProvider(currentAssetModalProvider || 'kie');
      $('wAssetModal').classList.remove('hidden');
    }

    function closeAssetModal() {
      $('wAssetModal').classList.add('hidden');
    }

    function setAssetStylePreset(style) {
      activeAssetStylePreset = style;
      const modal = $('wAssetModal');
      if (modal) {
        modal.querySelectorAll('.grid button').forEach(b => {
          b.classList.toggle('on', b.getAttribute('onclick')?.includes(\`'\${style}'\`));
        });
      }
      toast('Selected style preset: ' + style);
    }

    async function applyAssetGeneration() {
      const customUrl = ($('wAssetCustomUrl')?.value || '').trim();
      const prompt = ($('wAssetPromptInput')?.value || '').trim();
      const model = $('wAssetKieModel')?.value || (currentAssetModalProvider === 'higgsfield' ? 'higgsfield-ai/marketing-studio' : 'flux-schnell');
      const productSlug = (activeSiteId === 'tuiglo-store') ? ($('wAssetTargetProduct')?.value || null) : null;
      const apiKey = localStorage.getItem('kie_api_key') || '';
      const keyId = localStorage.getItem('higgsfield_key_id') || '';
      const keySecret = localStorage.getItem('higgsfield_secret') || '';

      const statusEl = $('wAssetGenStatus');
      const btn = $('btnGenerateAsset');

      if (customUrl) {
        applyGraphicUrl(customUrl);
        closeAssetModal();
        return;
      }

      const provLabel = currentAssetModalProvider === 'higgsfield' ? 'Higgsfield' : 'Kie.ai';
      if (!prompt) {
        toast(\`Please enter a visual prompt for \${provLabel}\`);
        return;
      }

      if (statusEl) {
        statusEl.classList.remove('hidden');
        statusEl.textContent = \`⏳ Task sent to \${provLabel} (\${model}). Generating & polling...\`;
      }
      if (btn) btn.disabled = true;

      try {
        const res = await api('/api/websites/' + activeSiteId + '/generate-asset', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-kie-api-key': apiKey,
            'x-hf-key-id': keyId,
            'x-hf-key-secret': keySecret
          },
          body: JSON.stringify({
            provider: currentAssetModalProvider,
            prompt,
            model,
            productSlug,
            style: activeAssetStylePreset,
            assetType: activeAssetForModal,
            apiKey,
            keyId,
            keySecret
          })
        }).then(r => r.json());

        if (!res.ok) throw new Error(res.error || 'Generation failed');
        const targetUrl = res.url || res.mediaUrl;
        applyGraphicUrl(targetUrl);
        closeAssetModal();
        const displayProv = res.provider === 'higgsfield' ? 'Higgsfield' : (res.provider === 'kie.ai' || res.provider === 'kie' ? 'Kie.ai' : 'AI Engine');
        toast(\`✓ Asset generated successfully with \${displayProv} (\${res.model || model})!\`);
      } catch (e) {
        console.error('Asset generation error:', e);
        toast('Asset error: ' + e.message);
        if (statusEl) statusEl.textContent = '❌ Error: ' + e.message;
      } finally {
        if (btn) btn.disabled = false;
      }
    }

    `;

const normalizedJs = isCrlf ? newJsCode.replace(/\n/g, '\r\n') : newJsCode;
html = html.substring(0, idxJsStart) + normalizedJs + html.substring(idxJsEnd);

fs.writeFileSync('public/index.html', html, 'utf8');
console.log('Successfully updated public/index.html');
