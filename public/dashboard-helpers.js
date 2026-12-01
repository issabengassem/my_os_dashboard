let designGenerating=false, referenceUploading=false, referenceUploadVersion=0;
function previewTargetOrigin() { return activeSiteId==='tuiglo-store' && currentTuigloSource==='local' ? window.storePreviewOrigin : location.origin; }
function previewAssetDisplayUrl(url) {
  if (window.previewAssetMap?.[url]) return window.previewAssetMap[url];
  if (url?.startsWith('https://assets.mixkit.co/videos/preview/mixkit-digital-animation-of-screens-with-code-31910-large.mp4')) return '/vendor/site-preview/unavailable.svg';
  if (url?.startsWith('http://127.0.0.1:7778/products/')) return url.replace('http://127.0.0.1:7778/products/','/tuiglo-assets/products/');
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
// Escape-first GitHub-Flavored Markdown + Mermaid diagram renderer (no raw HTML or unsafe URLs).
const { renderMarkdown, hydrateMarkdownBlocks } = (() => {
  const HTML_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const MERMAID_START = /^(?:flowchart|graph\s+(?:TD|TB|BT|RL|LR)|sequenceDiagram|classDiagram(?:-v2)?|stateDiagram(?:-v2)?|erDiagram|gantt|pie(?:\s+showData)?|mindmap|timeline|gitGraph|journey|quadrantChart|requirementDiagram|C4Context|block-beta)\b/i;

  function escapeHtml(s) {
    return String(s ?? '').replace(/[&<>"']/g, ch => HTML_MAP[ch]);
  }

  function diagramTitle(body) {
    const first = String(body || '').trim().split(/\r?\n/).find(l => l.trim() && !l.trim().startsWith('%%')) || '';
    if (/^(?:flowchart|graph)\b/i.test(first)) return 'Flowchart';
    if (/^sequenceDiagram\b/i.test(first)) return 'Sequence Diagram';
    if (/^erDiagram\b/i.test(first)) return 'Entity Schema';
    if (/^classDiagram\b/i.test(first)) return 'Class Diagram';
    if (/^stateDiagram/i.test(first)) return 'State Diagram';
    if (/^mindmap\b/i.test(first)) return 'Mindmap';
    if (/^gantt\b/i.test(first)) return 'Timeline / Gantt';
    if (/^timeline\b/i.test(first)) return 'Timeline';
    if (/^pie\b/i.test(first)) return 'Chart';
    if (/^architecture|^C4/i.test(first)) return 'Architecture';
    return 'Diagram';
  }

  function extractFencedBlocks(input) {
    const lines = String(input ?? '').replace(/\r\n?/g, '\n').split('\n');
    const out = [];
    const blocks = [];
    let i = 0;

    while (i < lines.length) {
      const open = lines[i].match(/^\s*(```+|~~~+)\s*([a-zA-Z0-9_+-]*)(?:\s.*)?$/);
      if (!open) {
        out.push(lines[i++]);
        continue;
      }
      const fenceChar = open[1][0];
      const fenceLen = open[1].length;
      const rawLang = (open[2] || '').toLowerCase();
      const closeRe = new RegExp(`^\\s*${fenceChar === '~' ? '~' : '`'}{${fenceLen},}\\s*$`);
      const bodyLines = [];
      let closed = false;
      i++;
      while (i < lines.length) {
        if (closeRe.test(lines[i])) {
          closed = true;
          i++;
          break;
        }
        bodyLines.push(lines[i++]);
      }
      const body = bodyLines.join('\n');
      const trimmedBody = body.trim();
      const isMermaid = rawLang === 'mermaid' ||
        ((!rawLang || rawLang === 'diagram' || rawLang === 'schema') && MERMAID_START.test(trimmedBody));

      let html;
      if (isMermaid) {
        html = `<div class="md-diagram-card" data-mermaid-pending="1" data-mermaid-closed="${closed ? '1' : '0'}">` +
          `<div class="md-diagram-hdr">` +
          `<span class="md-diagram-title">◇ ${escapeHtml(diagramTitle(trimmedBody))}</span>` +
          `<div class="md-diagram-actions">` +
          `<button type="button" class="md-mini-btn" data-md-action="toggle-code">Code</button>` +
          `<button type="button" class="md-mini-btn" data-md-action="copy-code">Copy</button>` +
          `<button type="button" class="md-mini-btn" data-md-action="download-svg" hidden>SVG ↓</button>` +
          `</div></div>` +
          `<div class="md-diagram-stage"><div class="md-diagram-loading">${closed ? 'Rendering diagram…' : 'Building diagram…'}</div></div>` +
          `<pre class="md-diagram-source hidden"><code>${escapeHtml(trimmedBody)}</code></pre>` +
          `</div>`;
      } else {
        const langLabel = rawLang || 'code';
        html = `<div class="md-code-wrap">` +
          `<div class="md-code-hdr">` +
          `<span class="md-code-lang">${escapeHtml(langLabel)}</span>` +
          `<button type="button" class="md-mini-btn" data-md-action="copy-code">Copy</button>` +
          `</div>` +
          `<pre><code>${escapeHtml(body)}</code></pre>` +
          `</div>`;
      }
      const slotId = blocks.push(html) - 1;
      out.push(`\u0000B${slotId}\u0000`);
    }
    return { text: out.join('\n'), blocks };
  }

  function formatEmphasis(escaped) {
    return escaped
      .replace(/~~([^~\n]+?)~~/g, '<del>$1</del>')
      .replace(/\*\*\*([^\s*](?:[^*\n]*?[^\s*])?)\*\*\*/g, '<strong><em>$1</em></strong>')
      .replace(/___([^\s_](?:[^_\n]*?[^\s_])?)___/g, '<strong><em>$1</em></strong>')
      .replace(/\*\*([^\s*](?:[^*\n]*?[^\s*])?)\*\*/g, '<strong>$1</strong>')
      .replace(/(^|[^\w\\])__([^\s_](?:[^_\n]*?[^\s_])?)__(?=[^\w]|$)/g, '$1<strong>$2</strong>')
      .replace(/(^|[^\w\\*])\*([^\s*](?:[^*\n]*?[^\s*])?)\*(?=[^\w*]|$)/g, '$1<em>$2</em>')
      .replace(/(^|[^\w\\_])_([^\s_](?:[^_\n]*?[^\s_])?)_(?=[^\w_]|$)/g, '$1<em>$2</em>');
  }

  function renderInline(raw) {
    const slots = [];
    const put = (html) => `\u0001${slots.push(html) - 1}\u0001`;
    let work = String(raw ?? '');

    // Extract inline code spans first so asterisks/brackets inside code stay literal.
    work = work.replace(/(`+)([^`\n]*?)\1/g, (_, _ticks, code) => put(`<code>${escapeHtml(code)}</code>`));

    // Extract Markdown links [label](https://...) safely before escaping rest of text.
    work = work.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)<>"]+)\)/g, (_, label, url) => {
      const inner = formatEmphasis(escapeHtml(label)).replace(/\u0001(\d+)\u0001/g, (__, n) => slots[Number(n)] || '');
      return put(`<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${inner}</a>`);
    });

    // Escape remaining prose, then auto-link bare https?:// URLs and format emphasis.
    work = escapeHtml(work);
    work = work.replace(/(^|[\s(>])(https?:\/\/[^\s<>\u0001"')]+[^\s<>\u0001"',.;:!?)]?)/g, (m, pre, url) =>
      `${pre}${put(`<a href="${url}" target="_blank" rel="noopener noreferrer">${url}</a>`)}`);
    work = formatEmphasis(work);
    return work.replace(/\u0001(\d+)\u0001/g, (_, n) => slots[Number(n)] || '');
  }

  function splitTableRow(line) {
    const trimmed = String(line || '').trim();
    const hasOuter = trimmed.startsWith('|') && trimmed.endsWith('|');
    const core = trimmed.replace(/^\|/, '').replace(/(?<!\\)\|$/, '');
    const cells = core.split(/(?<!\\)\|/).map(c => c.replace(/\\\|/g, '|').trim());
    return hasOuter || trimmed.includes('|') ? cells : [];
  }

  function isTableSeparator(line) {
    if (!String(line || '').includes('|')) return null;
    const cells = splitTableRow(line);
    if (!cells.length) return null;
    const aligns = [];
    let dashCount = 0;
    for (const c of cells) {
      if (!/^:?-{1,}:?$/.test(c)) return null;
      if (/--/.test(c)) dashCount++;
      if (c.startsWith(':') && c.endsWith(':')) aligns.push('center');
      else if (c.endsWith(':')) aligns.push('right');
      else aligns.push('left');
    }
    return dashCount > 0 ? aligns : null;
  }

  function parseListMatch(line) {
    const m = String(line || '').match(/^(\s*)(?:([-*+])|(\d+)[.)])\s+(.*)$/);
    if (!m) return null;
    const indent = m[1].replace(/\t/g, '  ').length;
    const ordered = !!m[3];
    const start = ordered ? Number(m[3]) : 1;
    let body = m[4];
    let checked = null;
    const task = body.match(/^\[([ xX])\]\s+(.*)$/);
    if (!ordered && task) {
      checked = task[1].toLowerCase() === 'x';
      body = task[2];
    }
    return { indent, tag: ordered ? 'ol' : 'ul', ordered, start, body, checked };
  }

  function isBlockStarter(lines, idx) {
    const line = lines[idx];
    if (!line || !line.trim()) return true;
    if (/^\u0000B\d+\u0000$/.test(line.trim())) return true;
    if (/^\s*#{1,6}\s+/.test(line)) return true;
    if (/^\s*(?:[-*_])(?:\s*\1){2,}\s*$/.test(line)) return true;
    if (/^\s*>\s?/.test(line)) return true;
    if (parseListMatch(line)) return true;
    if (idx + 1 < lines.length && line.includes('|') && isTableSeparator(lines[idx + 1])) return true;
    return false;
  }

  function renderBlocks(lines, blocks) {
    const html = [];
    let i = 0;

    while (i < lines.length) {
      const line = lines[i];
      const trimmed = line.trim();
      if (!trimmed) { i++; continue; }

      const blockMatch = trimmed.match(/^\u0000B(\d+)\u0000$/);
      if (blockMatch) {
        html.push(blocks[Number(blockMatch[1])] || '');
        i++;
        continue;
      }

      const heading = line.match(/^\s*(#{1,6})\s+(.+?)\s*#*$/);
      if (heading) {
        const tag = 'h' + Math.min(5, Math.max(2, heading[1].length + 1));
        html.push(`<${tag}>${renderInline(heading[2])}</${tag}>`);
        i++;
        continue;
      }

      if (/^\s*(?:([-*_])\s*){3,}$/.test(line)) {
        html.push('<hr class="md-hr" />');
        i++;
        continue;
      }

      if (i + 1 < lines.length && line.includes('|')) {
        const aligns = isTableSeparator(lines[i + 1]);
        if (aligns) {
          const headers = splitTableRow(line);
          const colCount = Math.max(headers.length, aligns.length);
          const ths = Array.from({ length: colCount }, (_, c) => {
            const align = aligns[c] || 'left';
            return `<th style="text-align:${align}">${renderInline(headers[c] || '')}</th>`;
          }).join('');
          i += 2;
          const bodyRows = [];
          while (i < lines.length && lines[i].trim() && lines[i].includes('|') && !isTableSeparator(lines[i])) {
            if (/^\s*(?:#{1,6}\s|>\s?|```|~~~)/.test(lines[i])) break;
            const cells = splitTableRow(lines[i]);
            const tds = Array.from({ length: colCount }, (_, c) => {
              const align = aligns[c] || 'left';
              return `<td style="text-align:${align}">${renderInline(cells[c] || '')}</td>`;
            }).join('');
            bodyRows.push(`<tr>${tds}</tr>`);
            i++;
          }
          html.push(`<div class="md-table-wrap"><table class="md-table"><thead><tr>${ths}</tr></thead>` +
            (bodyRows.length ? `<tbody>${bodyRows.join('')}</tbody>` : '') + `</table></div>`);
          continue;
        }
      }

      if (/^\s*>\s?/.test(line)) {
        const quoteLines = [];
        while (i < lines.length && /^\s*>\s?/.test(lines[i])) {
          quoteLines.push(lines[i].replace(/^\s*>\s?/, ''));
          i++;
        }
        const callout = quoteLines[0]?.match(/^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*(.*)$/i);
        if (callout) {
          const kind = callout[1].toLowerCase();
          const rest = callout[2] ? [callout[2], ...quoteLines.slice(1)] : quoteLines.slice(1);
          const icons = { note: 'ℹ', tip: '✦', important: '◆', warning: '⚠', caution: '⛔' };
          html.push(`<div class="md-callout md-callout-${kind}">` +
            `<div class="md-callout-title">${icons[kind] || 'ℹ'} ${callout[1].toUpperCase()}</div>` +
            `<div class="md-callout-body">${renderBlocks(rest, blocks)}</div></div>`);
        } else {
          html.push(`<blockquote class="md-quote">${renderBlocks(quoteLines, blocks)}</blockquote>`);
        }
        continue;
      }

      if (parseListMatch(line)) {
        const stack = [];
        const chunks = [];
        const closeTo = (minDepth) => {
          while (stack.length > minDepth) {
            const top = stack.pop();
            if (top.liOpen) chunks.push('</li>');
            chunks.push(`</${top.tag}>`);
          }
        };
        while (i < lines.length) {
          if (!lines[i].trim()) {
            let look = i + 1;
            while (look < lines.length && !lines[look].trim()) look++;
            const nextItem = look < lines.length ? parseListMatch(lines[look]) : null;
            if (nextItem) { i = look; continue; }
            break;
          }
          const item = parseListMatch(lines[i]);
          if (!item) break;
          while (stack.length && item.indent < stack[stack.length - 1].indent) {
            const top = stack.pop();
            if (top.liOpen) chunks.push('</li>');
            chunks.push(`</${top.tag}>`);
          }
          if (!stack.length || item.indent > stack[stack.length - 1].indent || stack[stack.length - 1].tag !== item.tag) {
            if (stack.length && stack[stack.length - 1].indent === item.indent && stack[stack.length - 1].tag !== item.tag) {
              const prev = stack.pop();
              if (prev.liOpen) chunks.push('</li>');
              chunks.push(`</${prev.tag}>`);
            }
            const startAttr = item.ordered && item.start !== 1 ? ` start="${item.start}"` : '';
            chunks.push(`<${item.tag} class="md-list"${startAttr}>`);
            stack.push({ tag: item.tag, indent: item.indent, liOpen: false });
          }
          const cur = stack[stack.length - 1];
          if (cur.liOpen) chunks.push('</li>');
          i++;
          const bodyParts = [renderInline(item.body)];
          while (i < lines.length && lines[i].trim() && !isBlockStarter(lines, i)) {
            bodyParts.push(renderInline(lines[i].trim()));
            i++;
          }
          if (item.checked !== null) {
            chunks.push(`<li class="md-task-item"><input type="checkbox" disabled${item.checked ? ' checked' : ''} class="md-checkbox" /><span>${bodyParts.join('<br />')}</span>`);
          } else {
            chunks.push(`<li>${bodyParts.join('<br />')}`);
          }
          cur.liOpen = true;
        }
        closeTo(0);
        html.push(chunks.join(''));
        continue;
      }

      const para = [line];
      i++;
      while (i < lines.length && lines[i].trim() && !isBlockStarter(lines, i)) {
        para.push(lines[i++]);
      }
      html.push(`<p>${para.map(renderInline).join('<br />')}</p>`);
    }
    return html.join('');
  }

  function renderMarkdown(value) {
    const { text, blocks } = extractFencedBlocks(value);
    const rendered = renderBlocks(text.split('\n'), blocks);
    return rendered || (String(value || '').trim() ? `<p>${renderInline(value)}</p>` : '');
  }

  let mermaidPromise = null;
  let mermaidInitialized = false;
  let mermaidSeq = 0;

  function loadMermaidOnce() {
    if (typeof window === 'undefined') return Promise.resolve(null);
    if (window.mermaid) {
      if (!mermaidInitialized) {
        mermaidInitialized = true;
        window.mermaid.initialize({
          startOnLoad: false,
          securityLevel: 'strict',
          suppressErrorRendering: true,
          theme: 'base',
          fontFamily: 'Inter, system-ui, sans-serif',
          themeVariables: {
            darkMode: true,
            background: '#080c0e',
            primaryColor: '#131d21',
            primaryTextColor: '#f1f5f9',
            primaryBorderColor: '#e6b84a',
            lineColor: '#94a3b8',
            secondaryColor: '#10181c',
            secondaryTextColor: '#e2e8f0',
            secondaryBorderColor: '#38bdf8',
            tertiaryColor: '#1a150b',
            tertiaryTextColor: '#fde68a',
            tertiaryBorderColor: '#b88616',
            noteBkgColor: '#171306',
            noteTextColor: '#fde68a',
            noteBorderColor: '#e6b84a',
            actorBkg: '#11191d',
            actorBorder: '#e6b84a',
            actorTextColor: '#f8fafc',
            signalColor: '#e2e8f0',
            edgeLabelBackground: '#0b1012',
            nodeTextColor: '#f1f5f9',
            clusterBkg: '#0b1013',
            clusterBorder: '#2a3a38',
          }
        });
      }
      return Promise.resolve(window.mermaid);
    }
    if (!mermaidPromise) {
      mermaidPromise = new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = '/vendor/mermaid/mermaid.min.js';
        s.async = true;
        s.onload = () => loadMermaidOnce().then(resolve, reject);
        s.onerror = () => reject(new Error('Failed to load Mermaid engine'));
        document.head.appendChild(s);
      });
    }
    return mermaidPromise;
  }

  async function hydrateMarkdownBlocks(rootEl) {
    if (typeof document === 'undefined') return;
    const scope = rootEl || document;
    const cards = Array.from(scope.querySelectorAll('.md-diagram-card[data-mermaid-pending="1"][data-mermaid-closed="1"]'));
    if (!cards.length) return;
    let mmd;
    try { mmd = await loadMermaidOnce(); } catch { return; }
    if (!mmd || typeof mmd.render !== 'function') return;

    for (const card of cards) {
      if (card.dataset.mermaidRendered === '1' || card.dataset.mermaidBusy === '1') continue;
      const src = card.querySelector('.md-diagram-source code')?.textContent?.trim() || '';
      const stage = card.querySelector('.md-diagram-stage');
      const dlBtn = card.querySelector('[data-md-action="download-svg"]');
      if (!src || !stage) continue;
      card.dataset.mermaidBusy = '1';
      try {
        const id = 'md-mmd-' + (++mermaidSeq);
        const { svg } = await mmd.render(id, src);
        if (!card.isConnected) continue;
        stage.innerHTML = svg;
        const svgEl = stage.querySelector('svg');
        if (svgEl) {
          svgEl.style.maxWidth = '100%';
          svgEl.style.height = 'auto';
        }
        card.dataset.mermaidRendered = '1';
        if (dlBtn) dlBtn.hidden = false;
      } catch (err) {
        if (!card.isConnected) continue;
        stage.innerHTML = `<div class="md-diagram-err">Diagram syntax preview fallback${err?.message ? ': ' + escapeHtml(String(err.message).slice(0, 120)) : ''}</div>`;
        card.querySelector('.md-diagram-source')?.classList.remove('hidden');
        card.dataset.mermaidRendered = 'error';
      } finally {
        delete card.dataset.mermaidBusy;
      }
    }
  }

  return { renderMarkdown, hydrateMarkdownBlocks };
})();

if (typeof window !== 'undefined') {
  window.renderMarkdown = renderMarkdown;
  window.hydrateMarkdownBlocks = hydrateMarkdownBlocks;
}
if (typeof document !== 'undefined') {
  document.addEventListener('click', (event) => {
    const btn = event.target?.closest?.('[data-md-action]');
    if (!btn) return;
    const action = btn.dataset.mdAction;
    if (action === 'copy-code') {
      const wrap = btn.closest('.md-code-wrap, .md-diagram-card');
      const text = wrap?.querySelector('pre code')?.textContent || '';
      if (typeof window.copyDashboardText === 'function') window.copyDashboardText(text, btn);
      return;
    }
    if (action === 'toggle-code') {
      const card = btn.closest('.md-diagram-card');
      const stage = card?.querySelector('.md-diagram-stage');
      const source = card?.querySelector('.md-diagram-source');
      if (!stage || !source) return;
      const showingSource = !source.classList.contains('hidden');
      source.classList.toggle('hidden', showingSource);
      stage.classList.toggle('hidden', !showingSource);
      btn.textContent = showingSource ? 'Code' : 'Diagram';
      return;
    }
    if (action === 'download-svg') {
      const card = btn.closest('.md-diagram-card');
      const svgEl = card?.querySelector('.md-diagram-stage svg');
      if (!svgEl) return;
      const xml = '<?xml version="1.0" encoding="UTF-8"?>\n' + new XMLSerializer().serializeToString(svgEl);
      const blob = new Blob([xml], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'diagram.svg';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  });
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
const overlayStack = [];
const overlayInert = new Set();

function isolateOverlay() {
  for (const element of overlayInert) element.inert = false;
  overlayInert.clear();
  let branch = overlayStack.at(-1)?.element;
  while (branch && branch !== document.body) {
    for (const sibling of branch.parentElement.children) {
      if (sibling === branch || sibling.inert) continue;
      sibling.inert = true;
      overlayInert.add(sibling);
    }
    branch = branch.parentElement;
  }
}

function overlayControls(element) {
  return [...element.querySelectorAll('button, a[href], input, textarea, select, summary, [tabindex]')]
    .filter(control => control.tabIndex >= 0 && !control.matches(':disabled') &&
      !control.closest('[inert]') && control.checkVisibility({visibilityProperty: true}));
}

function openOverlay(id, dismiss) {
  const element = document.getElementById(id);
  if (overlayStack.some(entry => entry.element === element)) return;
  const trigger = document.activeElement;
  if (id !== 'sidebar') element.classList.remove('hidden');
  overlayStack.push({element, trigger, dismiss});
  isolateOverlay();
  const focusFirst = () => {
    if (overlayStack.at(-1)?.element === element && !element.contains(document.activeElement))
      (id === 'sidebar' ? document.getElementById('sidebarCloseBtn') : overlayControls(element)[0])?.focus();
  };
  focusFirst();
  requestAnimationFrame(focusFirst);
  if (id === 'sidebar') {
    const delay = parseFloat(getComputedStyle(element).getPropertyValue('--motion-panel'));
    setTimeout(() => requestAnimationFrame(focusFirst), delay);
  }
}

function closeOverlay(id, restoreFocus = true) {
  const index = overlayStack.findIndex(entry => entry.element.id === id);
  if (index < 0) return;
  const wasTop = index === overlayStack.length - 1;
  const [{element, trigger}] = overlayStack.splice(index, 1);
  if (id !== 'sidebar') element.classList.add('hidden');
  isolateOverlay();
  if (wasTop && restoreFocus) trigger?.focus({preventScroll: true});
}

document.addEventListener('keydown', event => {
  const entry = overlayStack.at(-1);
  if (!entry) return;
  if (event.key === 'Escape') {
    event.preventDefault();
    event.stopImmediatePropagation();
    entry.dismiss();
  } else if (event.key === 'Tab') {
    const controls = overlayControls(entry.element);
    const edge = event.shiftKey ? controls[0] : controls.at(-1);
    if (!controls.includes(document.activeElement) || document.activeElement === edge) {
      event.preventDefault();
      (event.shiftKey ? controls.at(-1) : controls[0])?.focus();
    }
  }
}, true);

// The backdrop is inert along with the other siblings of the drawer.
document.addEventListener('pointerdown', event => {
  const entry = overlayStack.at(-1);
  if (entry?.element.id === 'sidebar' && !entry.element.contains(event.target) &&
      event.target !== document.getElementById('menuBtn')) entry.dismiss();
});
