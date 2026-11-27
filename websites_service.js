const fs = require('fs');
const path = require('path');
const { execFileSync, execSync } = require('child_process');
const kieService = require('./lib/kie_service');
const higgsfieldService = require('./lib/higgsfield_service');

const WEBSITES_DIR = process.env.WEBSITES_DIR || path.join(__dirname, 'data', 'websites');
const SLOPMONSTER_SCRIPT = path.join(__dirname, 'lib', 'slopmonster', 'deslop.py');
const TUIGLO_DIR = process.env.TUIGLO_DIR || [
  'C:/Bureau/PROJECTS/My Business/02-WEBSITE/tuiglo-store',
  'C:/Bureau/My Business/02-WEBSITE/tuiglo-store',
].find(dir => fs.existsSync(path.join(dir, 'data', 'products'))) ||
  'C:/Bureau/PROJECTS/My Business/02-WEBSITE/tuiglo-store';
const previewAssets = require('./public/vendor/site-preview/assets.json');
const escapePreviewText = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function escapePreviewTree(value) {
  if (typeof value === 'string') return escapePreviewText(value);
  if (Array.isArray(value)) return value.map(escapePreviewTree);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,escapePreviewTree(v)]));
  return value;
}
function safeDesign(design={}) {
  const colors={};
  for(const [key,value] of Object.entries(design.colors || {}))
    if (typeof value === 'string' && (/^#[0-9a-f]{3,8}$/i.test(value) || /^rgba?\([\d.,\s%]+\)$/.test(value))) colors[key]=value;
  const raw=design.typography || {}, ui=design.uiSniping || {};
  const cssSize=value=>typeof value==='string' && /^-?\d+(?:\.\d+)?(?:px|rem|em|%)$/.test(value) ? value : undefined;
  return {...design,colors:{bg:'#050708',surface:'#0c1112',card:'#101618',border:'#1e2a29',accent:'#f5c93f',accentGlow:'#e8b73a33',text:'#ffffff',muted:'#94a3b8',...colors},
    typography:{...raw,headingFont:/^[\w -]{1,40}$/.test(raw.headingFont)?raw.headingFont:'Inter',bodyFont:/^[\w -]{1,40}$/.test(raw.bodyFont)?raw.bodyFont:'Inter',headingTransform:['uppercase','lowercase','capitalize','none'].includes(raw.headingTransform)?raw.headingTransform:'none',letterSpacing:cssSize(raw.letterSpacing)||'0em'},
    uiSniping:{...ui,borderRadius:cssSize(ui.borderRadius)||'12px',blurAmount:cssSize(ui.blurAmount)||'12px',buttonStyle:['pill','rounded','square'].includes(ui.buttonStyle)?ui.buttonStyle:'rounded'}
  };
}
function previewAssetUrl(url) {
  if (typeof url !== 'string') return '/vendor/site-preview/unavailable.svg';
  if (previewAssets[url]) return previewAssets[url];
  if (url.startsWith('https://assets.mixkit.co/videos/preview/mixkit-digital-animation-of-screens-with-code-31910-large.mp4')) return '/vendor/site-preview/unavailable.svg';
  if (url.startsWith('http://127.0.0.1:3001/products/')) return url.replace('http://127.0.0.1:3001/products/','/tuiglo-assets/products/');
  return /^(?:\/(?!\/)|https?:\/\/)/.test(url) ? escapePreviewText(url) : '/vendor/site-preview/unavailable.svg';
}
function safePreviewSite(site) {
  const liveUrl=typeof site.liveUrl==='string' && /^https?:\/\/[^"<>\s]+$/.test(site.liveUrl) ? escapePreviewText(site.liveUrl) : '';
  return {...site,
    name:escapePreviewText(site.name),tagline:escapePreviewText(site.tagline),localPath:escapePreviewText(site.localPath),liveUrl,
    copy:escapePreviewTree(site.copy || {}),seo:escapePreviewTree(site.seo || {}),design:safeDesign(site.design || {}),
    graphics:(site.graphics || []).map(g=>({...g,url:previewAssetUrl(g.url)}))
  };
}

function ensureDir() {
  if (!fs.existsSync(WEBSITES_DIR)) {
    fs.mkdirSync(WEBSITES_DIR, { recursive: true });
  }
}

// Ensure directory on module load
ensureDir();

// Load single website
function getWebsite(id) {
  ensureDir();
  if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,120}$/.test(id)) return null;
  // Map legacy / alias id
  let targetId = id;
  if (targetId === 'jack-ai' && fs.existsSync(path.join(WEBSITES_DIR, 'issa-ai.json'))) {
    targetId = 'issa-ai';
  }

  let filePath = path.join(WEBSITES_DIR, `${targetId}.json`);
  if (!fs.existsSync(filePath)) {
    // fallback
    filePath = path.join(WEBSITES_DIR, `${id}.json`);
    if (!fs.existsSync(filePath)) return null;
  }

  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    const site = JSON.parse(raw);
    if (targetId === 'tuiglo-store') {
      site.devServerUrl = 'http://127.0.0.1:3002/';
    }
    return site;
  } catch (e) {
    console.error(`Error reading website ${id}:`, e);
    return null;
  }
}

// List all websites
function listWebsites() {
  ensureDir();
  const files = fs.readdirSync(WEBSITES_DIR).filter(f => f.endsWith('.json'));
  const list = [];
  const seenIds = new Set();

  // Prioritize issa-ai and tuiglo-store first
  const order = ['issa-ai.json', 'tuiglo-store.json'];
  const sortedFiles = [...files].sort((a, b) => {
    const ia = order.indexOf(a), ib = order.indexOf(b);
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return a.localeCompare(b);
  });

  for (const file of sortedFiles) {
    try {
      const data = JSON.parse(fs.readFileSync(path.join(WEBSITES_DIR, file), 'utf8'));
      if (file === 'jack-ai.json' && fs.existsSync(path.join(WEBSITES_DIR, 'issa-ai.json'))) {
        continue; // Skip legacy jack-ai duplicate
      }
      if (seenIds.has(data.id)) continue;
      seenIds.add(data.id);

      list.push({
        id: data.id,
        name: data.name,
        tagline: data.tagline || '',
        version: data.version || 1,
        status: data.status || 'Draft',
        updatedAt: data.updatedAt || new Date().toISOString(),
        theme: data.design?.theme || 'midnight',
        liveUrl: data.liveUrl || '',
        localPath: data.localPath || ''
      });
    } catch (e) {
      console.warn(`Failed to parse ${file}:`, e.message);
    }
  }
  return list;
}

function validateWebsiteUpdate(id, updates) {
  if (!/^[a-zA-Z0-9_-]{1,120}$/.test(id) || !updates || typeof updates !== 'object' || Array.isArray(updates)) throw Object.assign(new Error('Invalid website update.'),{status:400});
  for (const key of ['copy','design','seo']) if (updates[key] != null && (typeof updates[key] !== 'object' || Array.isArray(updates[key]))) throw Object.assign(new Error('Invalid '+key+' data.'),{status:400});
  const bad=message=>{throw Object.assign(new Error(message),{status:400});};
  for (const key of ['name','tagline','status','liveUrl','localPath','saveNote'])
    if (updates[key] != null && (typeof updates[key] !== 'string' || updates[key].length > 2000)) bad('Invalid '+key+'.');
  if (updates.copy && Object.values(updates.copy).some(section=>!section || typeof section!=='object' || Array.isArray(section) || Object.values(section).some(value=>typeof value!=='string' || value.length>10000))) bad('Invalid copy fields.');
  if (updates.seo && Object.values(updates.seo).some(value=>typeof value!=='string' || value.length>2000)) bad('Invalid SEO fields.');
  if (updates.design && ['colors','typography','uiSniping'].some(key=>updates.design[key] != null && (!updates.design[key] || typeof updates.design[key]!=='object' || Array.isArray(updates.design[key]) || Object.values(updates.design[key]).some(value=>!['string','number','boolean'].includes(typeof value) || (typeof value==='string' && value.length>100))))) bad('Invalid design fields.');
  if (updates.graphics != null && (!Array.isArray(updates.graphics) || updates.graphics.length>100 || updates.graphics.some(g => !g || typeof g.id !== 'string' || !/^[\w-]{1,120}$/.test(g.id) || typeof g.url !== 'string' || g.url.length>4000 || !/^(\/(?!\/)|https?:\/\/)/.test(g.url)))) bad('Invalid graphics.');
  if (updates.previewOverrides != null) {
    const overrides=updates.previewOverrides;
    if (!overrides || typeof overrides!=='object' || Array.isArray(overrides) || ['copy','graphics'].some(k=>overrides[k] != null && (typeof overrides[k]!=='object' || Array.isArray(overrides[k]) || Object.values(overrides[k]).some(value=>typeof value!=='string' || value.length>10000 || (k==='graphics' && !/^(\/(?!\/)|https?:\/\/)/.test(value)))))) bad('Invalid preview overrides.');
  }
}

function saveWebsite(id, updates) {
  ensureDir();
  validateWebsiteUpdate(id, updates);
  const existing = getWebsite(id) || { id, name: updates.name || id, version: 1 };

  const nextVersion = (existing.version || 0) + 1;
  const history = Array.isArray(existing.versions) ? [...existing.versions] : [];

  const snapshot = Object.fromEntries(['name','tagline','copy','seo','design','graphics','previewOverrides'].filter(k => existing[k] !== undefined).map(k=>[k,existing[k]]));
  const previous = history.find(v => v.version === existing.version);
  if (previous) previous.snapshot = snapshot;
  else if (existing.copy) history.unshift({version:existing.version,savedAt:existing.updatedAt,snapshot,note:'Previous content'});
  history.unshift({
    version: nextVersion,
    savedAt: new Date().toISOString(),
    note: updates.saveNote || `Updated website content (v${nextVersion})`
  });

  const merged = {
    ...existing,
    ...updates,
    id,
    version: nextVersion,
    updatedAt: new Date().toISOString(),
    versions: history.slice(0, 20) // Keep last 20 snapshots
  };
  delete merged.realProducts;
  delete merged.devServerUrl;

  const filePath = path.join(WEBSITES_DIR, `${id}.json`);
  fs.writeFileSync(filePath, JSON.stringify(merged, null, 2), 'utf8');
  return id === 'tuiglo-store' ? {...merged,devServerUrl:'http://127.0.0.1:3002/'} : merged;
}

// Real SlopMonster Linter + 3-Pass Cleanse Engine
// Based on official SlopMonster (https://github.com/ItsssssJack/SlopMonster)
const SLOP_DICTIONARY = [
  { pattern: /\bin today'?s (fast-paced|rapidly evolving|ever-changing) (digital|modern)? (world|landscape|era)\b/gi, suggestion: "Today", category: "fluff" },
  { pattern: /\bdelve (deeply )?into\b/gi, suggestion: "explore / examine", category: "AI vocabulary" },
  { pattern: /\btestament to\b/gi, suggestion: "proof of / demonstrates", category: "AI vocabulary" },
  { pattern: /\brich tapestry\b/gi, suggestion: "diverse system / blend", category: "AI vocabulary" },
  { pattern: /\bunleash(ing)? (the (full )?(power|potential) of)?\b/gi, suggestion: "activate / build with", category: "AI vocabulary" },
  { pattern: /\brevolutioniz(e|ing|ed)\b/gi, suggestion: "transform / upgrade", category: "AI vocabulary" },
  { pattern: /\bgame-?changer\b/gi, suggestion: "high-impact breakthrough", category: "AI vocabulary" },
  { pattern: /\bseamless(ly)? integrat(ed|ion)?\b/gi, suggestion: "built-in / direct", category: "AI vocabulary" },
  { pattern: /\bharness(ing)? the power of\b/gi, suggestion: "using / applying", category: "AI vocabulary" },
  { pattern: /\belevate your\b/gi, suggestion: "level up / accelerate", category: "AI vocabulary" },
  { pattern: /\bcrucial and vital\b/gi, suggestion: "key / essential", category: "redundancy" },
  { pattern: /\bnavigat(e|ing) the complex(ities)?\b/gi, suggestion: "handling / solving", category: "AI vocabulary" },
  { pattern: /\bat the forefront of\b/gi, suggestion: "leading in", category: "cliché" },
  { pattern: /\bplethora of\b/gi, suggestion: "wide array of / many", category: "stilted" },
  { pattern: /\bsynerg(y|ies|istic)\b/gi, suggestion: "coordination / workflow", category: "corporate-speak" },
  { pattern: /\bcutting-edge\b/gi, suggestion: "modern / frontier", category: "AI vocabulary" },
  { pattern: /\bholistic approach\b/gi, suggestion: "end-to-end process", category: "AI vocabulary" },
  { pattern: /\bunlock(ing)? (your|the)?\b/gi, suggestion: "access / enable", category: "AI vocabulary" },
  { pattern: /\bembark on a journey\b/gi, suggestion: "start / build", category: "cliché" },
  { pattern: /\bnot only (.*?), but (also )?(.*?)\b/gi, suggestion: "$1 and $3", category: "AI constructions" }
];

function scanSlop(text) {
  if (!text || typeof text !== 'string') {
    return {
      wordCount: 0,
      linterScore: "5/5",
      humanityScore: 100,
      slopPercentage: 0,
      isClean: true,
      flagged: [],
      rawLinterOutput: "No text provided.",
      cleanseNotes: [],
      rewritten: text || ''
    };
  }

  const words = text.split(/\s+/).filter(Boolean);
  const wordCount = Math.max(words.length, 1);
  const flagged = [];
  let rawLinterOutput = "";
  let linterScore = "5/5";
  let isClean = true;

  // 1. Run official python deslop.py tool
  try {
    if (fs.existsSync(SLOPMONSTER_SCRIPT)) {
      rawLinterOutput = execFileSync('python', [SLOPMONSTER_SCRIPT, '--text', text], {
        encoding: 'utf8',
        timeout: 8000
      });
      linterScore = "5/5";
      isClean = true;
    }
  } catch (err) {
    // Non-zero exit code means tells were found by deslop.py
    rawLinterOutput = String(err.stdout || '') + String(err.stderr || '');
    const m = rawLinterOutput.match(/score\s+(\d)\/5/i);
    if (m) {
      linterScore = `${m[1]}/5`;
      isClean = parseInt(m[1], 10) === 5;
    } else {
      linterScore = "3/5";
      isClean = false;
    }
  }

  // 2. Perform dictionary and structural match
  let rewritten = text;
  const cleanseNotes = [];

  for (const item of SLOP_DICTIONARY) {
    const matches = text.match(item.pattern);
    if (matches) {
      for (const match of matches) {
        flagged.push({
          match,
          suggestion: item.suggestion,
          category: item.category
        });
        const repl = item.suggestion.split('/')[0].trim();
        rewritten = rewritten.replace(new RegExp(match, 'gi'), repl);
        cleanseNotes.push(`Replaced "${match}" with "${repl}"`);
      }
    }
  }

  // PASS 2: Kill shapes ("not just X, but Y")
  rewritten = rewritten.replace(/\bnot just (.*?), but (also )?(.*?)\b/gi, (m, g1, g2, g3) => {
    cleanseNotes.push(`Stripped 'not just X, but Y' shape on: "${m}"`);
    return `${g3}`;
  });

  // Calculate scores
  const scoreNum = parseInt(linterScore.split('/')[0], 10) || 5;
  const penalty = Math.max(0, (5 - scoreNum) * 18);
  const humanityScore = Math.max(10, Math.min(100, 100 - penalty));

  return {
    wordCount,
    linterScore,
    humanityScore,
    slopPercentage: 100 - humanityScore,
    isClean,
    rawLinterOutput,
    flagged,
    cleanseNotes: cleanseNotes.slice(0, 5),
    original: text,
    rewritten
  };
}

// Render the dedicated, pixel-perfect Moroccan lifestyle Tuiglo Store
function renderTuigloStoreHtml(site) {
  const copy = site.copy || {};
  const hero = copy.hero || {};
  const work = copy.work || {};
  const about = copy.about || {};
  const footer = copy.footer || {};

  const announcement = hero.line1 || 'عروض الجملة: وفر حتى 20 درهماً للقطعة';
  const headline = hero.line2 || 'خفيفة كل يوم، أصيلة من الدار البيضاء';
  const cta = hero.cta || 'تسوق المجموعة';
  const subtext = hero.subtext || '';

  const cat1Title = work.item1_title || 'حقائب الظهر';
  const cat1Desc = work.item1_desc || 'حقائب ظهر عملية وأنيقة لكل يوم.';
  const cat2Title = work.item2_title || 'علب الغداء';
  const cat2Desc = work.item2_desc || 'علب غداء عازلة تحافظ على طعامك طازجاً.';
  const cat3Title = work.item3_title || 'حقائب كروس';
  const cat3Desc = work.item3_desc || 'حقائب كروس خفيفة تناسب تحركاتك اليومية.';

  const aboutHeadline = about.headline || 'بساطة التصميم وأصالة الدار البيضاء';
  const aboutBody = about.body || 'تويغلو (Tuiglo) علامة مغربية متخصصة في الحقائب الحضرية المصممة لتدوم. نركز على الخفة، والراحة، والأناقة العملية التي ترافقك في العمل والجامعة والسفر.';
  const aboutFounder = about.founder || 'عيسى بن قاسم — مؤسس تويغلو · Casablanca, Morocco';

  let realProducts = [];
  try { realProducts = getTuigloProducts(); } catch (error) { console.warn('Tuiglo preview catalog:', error.code || error.message); }

  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>TUIGLO — حقائب ظهر، علب غداء، وحقائب كروس</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&family=Montserrat:wght@500;600;700&display=swap" rel="stylesheet">
  <style>
    :root {
      --brand-brown: #A79277;
      --brand-beige: #D1BB9E;
      --brand-cream: #EAD8C0;
      --brand-offwhite: #FFF2E1;
      --ink: #443A2C;
      --ink-muted: rgba(68, 58, 44, 0.7);
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html { scroll-behavior: smooth; }
    body {
      background-color: var(--brand-offwhite);
      color: var(--ink);
      font-family: 'IBM Plex Sans Arabic', sans-serif;
      line-height: 1.6;
      direction: rtl;
      text-align: right;
      overflow-x: hidden;
    }

    /* Announcement Bar */
    .announcement-bar {
      background: var(--brand-brown);
      color: var(--brand-offwhite);
      text-align: center;
      font-size: 13px;
      font-weight: 600;
      padding: 9px 16px;
      letter-spacing: 0.2px;
      transition: background 0.2s;
    }

    /* Header */
    .header {
      background: #FAF7F2;
      border-bottom: 1px solid rgba(167, 146, 119, 0.25);
      padding: 14px 28px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      position: sticky;
      top: 0;
      z-index: 40;
      backdrop-filter: blur(10px);
    }
    .header-links {
      display: flex;
      align-items: center;
      gap: 22px;
    }
    .nav-link {
      color: var(--ink);
      text-decoration: none;
      font-size: 14px;
      font-weight: 600;
      transition: color 0.2s;
    }
    .nav-link:hover { color: var(--brand-brown); }
    .brand-wordmark {
      display: flex;
      align-items: center;
      gap: 8px;
      text-decoration: none;
    }
    .brand-wordmark img {
      height: 32px;
      object-fit: contain;
    }
    .cart-btn {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      font-size: 13px;
      font-weight: 700;
      color: var(--ink);
      background: var(--brand-cream);
      padding: 6px 14px;
      border-radius: 9999px;
      text-decoration: none;
      border: 1px solid rgba(167, 146, 119, 0.35);
      transition: transform 0.15s, background 0.15s;
      cursor: pointer;
    }
    .cart-btn:hover {
      background: var(--brand-beige);
      transform: translateY(-1px);
    }
    .cart-count-badge {
      background: rgba(68, 58, 44, 0.15);
      font-size: 11px;
      font-weight: 800;
      padding: 1px 6px;
      border-radius: 9999px;
      color: var(--ink);
    }
    .cart-drawer-overlay {
      position: fixed;
      inset: 0;
      background: rgba(0,0,0,0.45);
      backdrop-filter: blur(4px);
      z-index: 100;
      opacity: 0;
      pointer-events: none;
      transition: opacity 0.25s ease;
    }
    .cart-drawer-overlay.open {
      opacity: 1;
      pointer-events: auto;
    }
    .cart-drawer {
      position: fixed;
      top: 0;
      left: -400px;
      width: 360px;
      max-width: 90vw;
      height: 100%;
      background: #FAF7F2;
      border-right: 1px solid rgba(167, 146, 119, 0.3);
      z-index: 101;
      box-shadow: 10px 0 35px rgba(0,0,0,0.25);
      transition: left 0.3s cubic-bezier(0.16, 1, 0.3, 1);
      display: flex;
      flex-direction: column;
      direction: rtl;
      text-align: right;
    }
    .cart-drawer.open {
      left: 0;
    }
    .cart-drawer-header {
      padding: 16px 20px;
      border-bottom: 1px solid rgba(167, 146, 119, 0.25);
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    .cart-drawer-header h3 {
      font-size: 15px;
      font-weight: 700;
      color: var(--ink);
    }
    .cart-drawer-close {
      background: none;
      border: none;
      font-size: 24px;
      color: var(--ink);
      cursor: pointer;
      line-height: 1;
      padding: 4px;
    }
    .cart-drawer-body {
      flex: 1;
      padding: 24px 20px;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
    }
    .cart-empty-state {
      text-align: center;
      display: flex;
      flex-direction: column;
      align-items: center;
    }
    .cart-drawer-footer {
      padding: 16px 20px;
      border-top: 1px solid rgba(167, 146, 119, 0.25);
      background: #FFF2E1;
    }

    /* Hero */
    .hero {
      position: relative;
      min-height: 520px;
      display: flex;
      align-items: center;
      overflow: hidden;
      background: linear-gradient(135deg, #A79277 0%, #D1BB9E 50%, #EAD8C0 100%);
      color: #FFF2E1;
    }
    .hero-video {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      object-fit: cover;
      z-index: 1;
    }
    .hero-overlay {
      position: absolute;
      inset: 0;
      background: linear-gradient(to top, rgba(68,58,44,0.65) 0%, rgba(68,58,44,0.18) 50%, transparent 100%);
      z-index: 2;
    }
    .hero-content {
      position: relative;
      z-index: 3;
      max-width: 1100px;
      margin: 0 auto;
      padding: 64px 24px;
      width: 100%;
    }
    .hero-headline {
      font-size: 38px;
      font-weight: 700;
      line-height: 1.35;
      max-width: 620px;
      margin-bottom: 18px;
      text-shadow: 0 2px 10px rgba(0,0,0,0.45);
    }
    .hero-subtext {
      font-size: 17px;
      max-width: 560px;
      margin-bottom: 28px;
      opacity: 0.95;
      text-shadow: 0 1px 6px rgba(0,0,0,0.45);
      line-height: 1.6;
    }
    .hero-cta {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      height: 48px;
      padding: 0 32px;
      background: #FFF2E1;
      color: #A79277;
      font-weight: 700;
      font-size: 15px;
      border-radius: 6px;
      text-decoration: none;
      transition: transform 0.2s, box-shadow 0.2s;
      box-shadow: 0 6px 18px rgba(0,0,0,0.18);
    }
    .hero-cta:hover {
      transform: translateY(-2px);
      box-shadow: 0 8px 24px rgba(0,0,0,0.25);
    }

    /* Section Container */
    .container {
      max-width: 1100px;
      margin: 0 auto;
      padding: 56px 24px;
    }
    .section-title {
      font-size: 24px;
      font-weight: 700;
      margin-bottom: 24px;
      color: var(--ink);
      display: flex;
      align-items: center;
      justify-content: space-between;
    }

    /* Category Grid */
    .category-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
      gap: 20px;
    }
    .category-card {
      background: var(--brand-cream);
      border-radius: 16px;
      padding: 28px;
      box-shadow: 0 8px 24px rgba(74,58,32,0.12);
      transition: transform 0.2s, box-shadow 0.2s;
      text-decoration: none;
      color: var(--ink);
      display: flex;
      flex-direction: column;
      justify-content: flex-end;
      min-height: 150px;
      border: 1px solid rgba(167, 146, 119, 0.2);
    }
    .category-card:hover {
      transform: translateY(-3px);
      box-shadow: 0 12px 28px rgba(74,58,32,0.18);
    }
    .category-card h3 {
      font-size: 21px;
      font-weight: 700;
      margin-bottom: 6px;
    }
    .category-card p {
      font-size: 14px;
      color: var(--ink-muted);
    }

    /* Catalog Products Grid */
    .products-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
      gap: 20px;
      margin-top: 10px;
    }
    .product-card {
      background: #FAF7F2;
      border: 1px solid rgba(167, 146, 119, 0.25);
      border-radius: 14px;
      overflow: hidden;
      transition: transform 0.2s, box-shadow 0.2s;
      display: flex;
      flex-direction: column;
    }
    .product-card:hover {
      transform: translateY(-3px);
      box-shadow: 0 10px 24px rgba(74,58,32,0.12);
    }
    .product-media {
      position: relative;
      width: 100%;
      height: 220px;
      background: var(--brand-cream);
      overflow: hidden;
    }
    .product-media img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      transition: transform 0.3s;
    }
    .product-card:hover .product-media img {
      transform: scale(1.04);
    }
    .product-badge {
      position: absolute;
      top: 10px;
      right: 10px;
      background: rgba(68, 58, 44, 0.85);
      color: var(--brand-offwhite);
      font-size: 10px;
      font-weight: 600;
      padding: 3px 8px;
      border-radius: 4px;
      letter-spacing: 0.5px;
    }
    .product-body {
      padding: 16px;
      display: flex;
      flex-direction: column;
      flex: 1;
    }
    .product-cat {
      font-size: 11px;
      font-weight: 600;
      color: var(--brand-brown);
      margin-bottom: 4px;
    }
    .product-name {
      font-size: 14px;
      font-weight: 700;
      color: var(--ink);
      line-height: 1.4;
      margin-bottom: 6px;
      flex: 1;
    }
    .product-shortdesc {
      font-size: 12px;
      color: var(--ink-muted);
      line-height: 1.4;
      margin-bottom: 12px;
    }
    .product-footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding-top: 10px;
      border-top: 1px solid rgba(167, 146, 119, 0.2);
    }
    .product-price {
      font-size: 17px;
      font-weight: 800;
      color: var(--ink);
    }
    .order-btn {
      font-size: 11px;
      font-weight: 700;
      color: var(--brand-offwhite);
      background: var(--brand-brown);
      padding: 6px 12px;
      border-radius: 6px;
      text-decoration: none;
      transition: background 0.15s;
    }
    .order-btn:hover {
      background: var(--ink);
    }

    /* About Section */
    .about-section {
      background: #FAF7F2;
      border-top: 1px solid rgba(167, 146, 119, 0.2);
      border-bottom: 1px solid rgba(167, 146, 119, 0.2);
      padding: 56px 24px;
      margin-top: 40px;
    }
    .about-inner {
      max-width: 900px;
      margin: 0 auto;
      text-align: center;
    }
    .about-inner h2 {
      font-size: 26px;
      font-weight: 700;
      margin-bottom: 16px;
      color: var(--ink);
    }
    .about-inner p {
      font-size: 15px;
      color: var(--ink-muted);
      line-height: 1.8;
      margin-bottom: 18px;
    }
    .about-founder {
      font-family: 'Montserrat', sans-serif;
      font-size: 13px;
      font-weight: 600;
      color: var(--brand-brown);
    }

    /* Footer */
    .footer {
      background: var(--brand-cream);
      color: var(--ink);
      padding: 48px 24px 30px;
      border-top: 1px solid rgba(167, 146, 119, 0.3);
    }
    .footer-inner {
      max-width: 1100px;
      margin: 0 auto;
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
      gap: 32px;
    }
    .footer-col h4 {
      font-size: 15px;
      font-weight: 700;
      margin-bottom: 12px;
      color: var(--ink);
    }
    .footer-col p {
      font-size: 13px;
      color: var(--ink-muted);
      line-height: 1.7;
    }
    .whatsapp-badge {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      background: #25D366;
      color: white;
      padding: 8px 16px;
      border-radius: 8px;
      font-weight: 700;
      font-size: 13px;
      text-decoration: none;
      margin-top: 8px;
      box-shadow: 0 4px 12px rgba(37, 211, 102, 0.25);
    }
    .footer-bottom {
      max-width: 1100px;
      margin: 36px auto 0;
      padding-top: 20px;
      border-top: 1px solid rgba(68, 58, 44, 0.15);
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 12px;
      color: var(--ink-muted);
    }

    /* Interactive Click-to-Edit & Selection */
    [data-editable="true"] {
      position: relative;
      cursor: pointer;
      transition: outline 0.15s, background-color 0.15s;
      outline: 1px dashed transparent;
      outline-offset: 4px;
    }
    [data-editable="true"]:hover {
      outline: 1px dashed #A79277 !important;
      background-color: rgba(167, 146, 119, 0.08);
      border-radius: 4px;
    }
    [data-editable="true"].selected-for-edit {
      outline: 2px solid #e8b73a !important;
      background-color: rgba(232, 183, 58, 0.12) !important;
      border-radius: 4px;
      box-shadow: 0 0 12px rgba(232, 183, 58, 0.25);
    }
    .edit-bubble {
      position: fixed;
      z-index: 99999;
      background: #101314;
      border: 1px solid #e8b73a;
      border-radius: 8px;
      padding: 4px 8px;
      display: none;
      align-items: center;
      gap: 6px;
      box-shadow: 0 8px 24px rgba(0,0,0,0.5);
      font-family: 'IBM Plex Sans Arabic', sans-serif;
      font-size: 11px;
      color: #fff;
    }
    .edit-bubble button {
      background: rgba(255,255,255,0.08);
      border: 1px solid rgba(255,255,255,0.15);
      color: #e8b73a;
      font-size: 10px;
      font-weight: 700;
      padding: 3px 8px;
      border-radius: 4px;
      cursor: pointer;
      display: flex;
      align-items: center;
      gap: 4px;
    }
    .edit-bubble button:hover {
      background: #e8b73a;
      color: #000;
    }
  </style>
</head>
<body>
  <!-- Announcement Bar -->
  <div class="announcement-bar" id="dom-hero-line1" data-editable="true" data-key="hero.line1" data-label="Announcement Banner">
    ${announcement}
  </div>

  <!-- Header -->
  <header class="header">
    <a href="#cart" class="cart-btn" onclick="openTuigloCart(event)" title="سلة التسوق">
      <svg aria-hidden="true" viewBox="0 0 24 24" style="width:20px;height:20px;stroke:#443A2C;" fill="none" stroke="currentColor" stroke-width="1.75">
        <path stroke-linecap="round" stroke-linejoin="round" d="M3 4h1.5l1.5 12.5A2 2 0 0 0 8 18.5h9a2 2 0 0 0 2-1.7L20.5 8H6"></path>
        <circle cx="9" cy="21" r="1.25" fill="currentColor" stroke="none"></circle>
        <circle cx="17" cy="21" r="1.25" fill="currentColor" stroke="none"></circle>
      </svg>
      <span class="cart-count-badge">0</span>
    </a>

    <nav class="header-links">
      <a href="#categories" class="nav-link" onclick="scrollToSection('categories', event)">حقائب الظهر</a>
      <a href="#categories" class="nav-link" onclick="scrollToSection('categories', event)">علب الغداء</a>
      <a href="#categories" class="nav-link" onclick="scrollToSection('categories', event)">حقائب كروس</a>
    </nav>

    <a href="#hero" class="brand-wordmark" onclick="scrollToSection('hero', event)">
      <img src="/tuiglo-assets/brand/tuiglo_logo_brown.svg" onerror="this.outerHTML='<span style=\\'font-family:Montserrat,sans-serif;font-weight:700;letter-spacing:3px;font-size:22px;color:#A79277;\\'>TUIGLO</span>'" alt="TUIGLO">
    </a>
  </header>

  <!-- Hero Section -->
  <section class="hero" id="hero">
    <video class="hero-video" autoplay muted loop playsinline poster="/tuiglo-assets/hero/hero_poster.png">
      <source src="/tuiglo-assets/hero/hero_background_final.mp4" type="video/mp4">
    </video>
    <div class="hero-overlay"></div>
    <div class="hero-content">
      <h1 class="hero-headline" id="dom-hero-line2" data-editable="true" data-key="hero.line2" data-label="Hero Headline">
        ${headline}
      </h1>
      ${subtext ? `<p class="hero-subtext" id="dom-hero-subtext" data-editable="true" data-key="hero.subtext" data-label="Hero Subtext">${subtext}</p>` : ''}
      <a href="#categories" class="hero-cta" id="dom-hero-cta" data-editable="true" data-key="hero.cta" data-label="CTA Button">
        ${cta}
      </a>
    </div>
  </section>

  <!-- Categories Grid -->
  <div class="container" id="categories">
    <h2 class="section-title">
      <span>تسوق حسب الفئة</span>
      <span style="font-size:12px;font-weight:normal;color:var(--brand-brown);font-family:Montserrat,sans-serif;">SHOP BY CATEGORY</span>
    </h2>
    <div class="category-grid">
      <a href="#catalog" class="category-card" data-editable="true" data-key="work.item1_title" data-label="Backpacks Category">
        <h3 id="dom-work-title1">${cat1Title}</h3>
        <p id="dom-work-desc1">${cat1Desc}</p>
      </a>
      <a href="#catalog" class="category-card" data-editable="true" data-key="work.item2_title" data-label="Lunchboxes Category">
        <h3 id="dom-work-title2">${cat2Title}</h3>
        <p id="dom-work-desc2">${cat2Desc}</p>
      </a>
      <a href="#catalog" class="category-card" data-editable="true" data-key="work.item3_title" data-label="Crossbody Category">
        <h3 id="dom-work-title3">${cat3Title}</h3>
        <p id="dom-work-desc3">${cat3Desc}</p>
      </a>
    </div>
  </div>

  <!-- Real Products Catalog -->
  <div class="container" id="catalog">
    <h2 class="section-title">
      <span>الأكثر مبيعاً · التشكيلة الأصلية</span>
      <span style="font-size:12px;font-weight:normal;color:var(--brand-brown);">${realProducts.length} منتجات أصلية</span>
    </h2>
    <div class="products-grid">
      ${realProducts.map(p => `
        <div class="product-card" id="${p.slug}">
          <div class="product-media">
            <img src="${p.photoUrl}" alt="${p.nameAr}" onerror="this.src='/tuiglo-assets/hero/hero_poster.png'">
            <span class="product-badge">متوفر في المخزون ✓</span>
          </div>
          <div class="product-body">
            <span class="product-cat">${p.categoryNameAr}</span>
            <h4 class="product-name">${p.nameAr}</h4>
            ${p.shortDescAr ? `<p class="product-shortdesc">${p.shortDescAr}</p>` : ''}
            <div class="product-footer">
              <span class="product-price">${p.price} د.م.</span>
              <a href="https://wa.me/212650186851?text=${encodeURIComponent('السلام عليكم، أريد طلب ' + p.nameAr + ' بسعر ' + p.price + ' د.م.')}" target="_blank" class="order-btn">
                اطلب الآن ↗
              </a>
            </div>
          </div>
        </div>
      `).join('')}
    </div>
  </div>

  <!-- About Section -->
  <section class="about-section" id="about">
    <div class="about-inner">
      <h2 id="dom-about-headline" data-editable="true" data-key="about.headline" data-label="About Headline">${aboutHeadline}</h2>
      <p id="dom-about-body" data-editable="true" data-key="about.body" data-label="About Story">${aboutBody}</p>
      <div class="about-founder" id="dom-about-founder" data-editable="true" data-key="about.founder" data-label="Founder Byline">${aboutFounder}</div>
    </div>
  </section>

  <!-- Footer -->
  <footer class="footer">
    <div class="footer-inner">
      <div class="footer-col">
        <h4 style="font-family:Montserrat,sans-serif;letter-spacing:2px;color:var(--brand-brown);">TUIGLO</h4>
        <p>خفيفة كل يوم، أصيلة من الدار البيضاء. حقائب ظهر، علب غداء، وحقائب كروس مصممة بأناقة وجودة عالية لتلبي احتياجاتك اليومية في العمل والدراسة والتنقل.</p>
      </div>
      <div class="footer-col">
        <h4>تواصل معنا</h4>
        <p>خدمة الزبائن واستفسارات الجملة متاحة يومياً على مدار الساعة:</p>
        <a href="https://wa.me/212650186851" target="_blank" class="whatsapp-badge">
          <span>💬</span>
          <span>واتساب: 851 186 650 212+</span>
        </a>
      </div>
      <div class="footer-col">
        <h4>التوصيل والضمان</h4>
        <p>• توصيل سريع لكافة مدن المملكة المغربية.<br>• الدفع نقداً عند الاستلام (Cash on Delivery).<br>• ضمان الجودة وإمكانية المعاينة قبل الاستلام.</p>
      </div>
    </div>
    <div class="footer-bottom">
      <span>© 2026 Tuiglo Store (تويغلو). جميع الحقوق محفوظة · الدار البيضاء، المغرب</span>
      <span>الدرهم المغربي (MAD)</span>
    </div>
  </footer>

  <!-- Slide-Over Cart Drawer -->
  <div id="tuigloCartDrawerOverlay" class="cart-drawer-overlay" onclick="closeTuigloCart()"></div>
  <aside id="tuigloCartDrawer" class="cart-drawer">
    <div class="cart-drawer-header">
      <div style="display:flex;align-items:center;gap:8px;">
        <svg aria-hidden="true" viewBox="0 0 24 24" style="width:20px;height:20px;stroke:#443A2C;" fill="none" stroke="currentColor" stroke-width="1.75">
          <path stroke-linecap="round" stroke-linejoin="round" d="M3 4h1.5l1.5 12.5A2 2 0 0 0 8 18.5h9a2 2 0 0 0 2-1.7L20.5 8H6"></path>
          <circle cx="9" cy="21" r="1.25" fill="currentColor" stroke="none"></circle>
          <circle cx="17" cy="21" r="1.25" fill="currentColor" stroke="none"></circle>
        </svg>
        <h3>سلة التسوق · TUIGLO</h3>
      </div>
      <button class="cart-drawer-close" onclick="closeTuigloCart()">&times;</button>
    </div>
    <div class="cart-drawer-body">
      <div class="cart-empty-state">
        <div style="font-size:42px;margin-bottom:12px;">🛍️</div>
        <p style="font-weight:700;font-size:16px;color:var(--ink);">سلتك فارغة حالياً</p>
        <p style="font-size:13px;color:var(--ink-muted);margin-top:6px;max-width:240px;line-height:1.5;">استكشف تشكيلتنا من حقائب الظهر وعلب الغداء وأضف منتجاتك المفضلة.</p>
        <button onclick="closeTuigloCart(); scrollToSection('categories')" class="hero-cta" style="margin-top:20px;height:40px;padding:0 22px;font-size:13px;background:var(--brand-brown);color:var(--brand-offwhite);cursor:pointer;border:none;">
          تصفح المنتجات
        </button>
      </div>
    </div>
    <div class="cart-drawer-footer">
      <div style="display:flex;justify-content:space-between;font-size:12px;color:var(--ink-muted);margin-bottom:12px;">
        <span>التوصيل لكافة مدن المغرب</span>
        <span>الدفع عند الاستلام ✓</span>
      </div>
      <a href="https://wa.me/212691186890" target="_blank" class="order-btn" style="display:block;text-align:center;padding:12px;font-size:13px;text-decoration:none;">
        طلب مباشر عبر واتساب ↗
      </a>
    </div>
  </aside>

  <!-- In-iframe Interactive Selection & Bridge Bubble -->
  <div id="selectionBubble" class="edit-bubble">
    <button id="bubbleEditBtn">✎ Edit</button>
    <button id="bubbleAiBtn">⚡ AI Rewrite</button>
    <button id="bubbleShorterBtn">✂ Shorter</button>
  </div>

  <script>
    function openTuigloCart(e) {
      if (e) { e.preventDefault(); e.stopPropagation(); }
      const d = document.getElementById('tuigloCartDrawer');
      const o = document.getElementById('tuigloCartDrawerOverlay');
      if (d) d.classList.add('open');
      if (o) o.classList.add('open');
    }
    function closeTuigloCart() {
      const d = document.getElementById('tuigloCartDrawer');
      const o = document.getElementById('tuigloCartDrawerOverlay');
      if (d) d.classList.remove('open');
      if (o) o.classList.remove('open');
    }
    function scrollToSection(id, e) {
      if (e) e.preventDefault();
      const el = document.getElementById(id);
      if (el) el.scrollIntoView({ behavior: 'smooth' });
    }

    document.addEventListener('click', function(e) {
      const a = e.target.closest('a');
      if (a && a.getAttribute('href')) {
        const href = a.getAttribute('href');
        if (href === '/cart' || href === '#cart') {
          e.preventDefault();
          openTuigloCart();
        } else if (href.startsWith('#')) {
          e.preventDefault();
          scrollToSection(href.substring(1));
        } else if (href === '/backpacks' || href === '/lunch-boxes' || href === '/cross-body-bags') {
          e.preventDefault();
          scrollToSection('catalog');
        }
      }
    });
    let selectedEl = null;
    const bubble = document.getElementById('selectionBubble');
    const bubbleEditBtn = document.getElementById('bubbleEditBtn');
    const bubbleAiBtn = document.getElementById('bubbleAiBtn');
    const bubbleShorterBtn = document.getElementById('bubbleShorterBtn');

    function positionBubble(el) {
      if (!bubble || !el) return;
      const rect = el.getBoundingClientRect();
      bubble.style.top = Math.max(10, rect.top - 38) + 'px';
      bubble.style.left = Math.max(10, rect.left + (rect.width / 2) - 80) + 'px';
      bubble.style.display = 'flex';
    }

    function selectElement(el) {
      if (selectedEl) {
        selectedEl.classList.remove('selected-for-edit');
        selectedEl.contentEditable = 'false';
      }
      selectedEl = el;
      selectedEl.classList.add('selected-for-edit');
      positionBubble(el);

      const isText = el.dataset.type !== 'media' && el.tagName !== 'IMG';
      if (isText) {
        el.contentEditable = 'true';
      }

      window.parent.postMessage({
        type: 'ELEMENT_SELECTED',
        payload: {
          id: el.id,
          key: el.dataset.key,
          label: el.dataset.label || el.dataset.key,
          text: el.innerText || el.alt || '',
          type: el.dataset.type || (el.tagName === 'IMG' ? 'media' : 'text'),
          tag: el.tagName
        }
      }, window.origin);
    }

    document.addEventListener('click', function(e) {
      if (bubble && bubble.contains(e.target)) return;
      const target = e.target.closest('[data-editable="true"]');
      if (target) {
        e.preventDefault();
        e.stopPropagation();
        selectElement(target);
      } else {
        if (selectedEl) {
          selectedEl.classList.remove('selected-for-edit');
          selectedEl.contentEditable = 'false';
          selectedEl = null;
        }
        if (bubble) bubble.style.display = 'none';
        window.parent.postMessage({ type: 'ELEMENT_DESELECTED' }, window.origin);
      }
    });

    document.addEventListener('input', function(e) {
      if (e.target && e.target.dataset && e.target.dataset.editable === 'true') {
        const key = e.target.dataset.key;
        const val = e.target.innerText;
        window.parent.postMessage({
          type: 'ELEMENT_INLINE_EDITED',
          payload: { key, value: val }
        }, window.origin);
        positionBubble(e.target);
      }
    });

    if (bubbleEditBtn) {
      bubbleEditBtn.onclick = function(e) {
        e.stopPropagation();
        if (selectedEl) {
          selectedEl.contentEditable = 'true';
          selectedEl.focus();
          document.execCommand('selectAll', false, null);
        }
      };
    }
    if (bubbleAiBtn) {
      bubbleAiBtn.onclick = function(e) {
        e.stopPropagation();
        if (selectedEl) {
          window.parent.postMessage({
            type: 'FOCUS_AI_ASSISTANT',
            payload: {
              key: selectedEl.dataset.key,
              label: selectedEl.dataset.label,
              text: selectedEl.innerText,
              type: selectedEl.dataset.type || 'text'
            }
          }, window.origin);
        }
      };
    }
    if (bubbleShorterBtn) {
      bubbleShorterBtn.onclick = function(e) {
        e.stopPropagation();
        if (selectedEl) {
          window.parent.postMessage({
            type: 'QUICK_AI_ACTION',
            payload: {
              action: 'shorter',
              key: selectedEl.dataset.key,
              label: selectedEl.dataset.label,
              text: selectedEl.innerText
            }
          }, window.origin);
        }
      };
    }

    window.addEventListener('scroll', function() {
      if (selectedEl && bubble && bubble.style.display === 'flex') {
        positionBubble(selectedEl);
      }
    });

    // Parent to iframe sync listener
    window.addEventListener('message', function(e) {
      if (e.source !== window.parent || e.origin !== window.origin || !e.data || typeof e.data !== 'object') return;
      const { type, payload } = e.data;
      if (type === 'SYNC_COPY' && payload) {
        const { key, value } = payload;
        const target = document.querySelector('[data-key="' + key + '"]');
        if (target) {
          target.innerText = value;
          if (selectedEl === target) positionBubble(target);
        }
      }
    });
  </script>
</body>
</html>`;
}

// Generate the full HTML preview of the website
function renderSiteHtml(site) {
  site=safePreviewSite(site || {});
  if (site && site.id === 'tuiglo-store') {
    return renderTuigloStoreHtml(site);
  }
  const d = site.design || {};
  const c = d.colors || {
    bg: '#050708',
    surface: '#0c1112',
    card: '#101618',
    border: '#1e2a29',
    accent: '#f5c93f',
    accentGlow: 'rgba(232, 183, 58, 0.2)',
    text: '#ffffff',
    muted: '#94a3b8'
  };
  const typo = d.typography || {
    headingFont: 'Syne',
    bodyFont: 'Inter',
    headingTransform: 'uppercase',
    letterSpacing: '-0.02em'
  };
  const ui = d.uiSniping || {
    borderRadius: '16px',
    glassmorphism: true,
    blurAmount: '16px',
    glowIntensity: 'high',
    buttonStyle: 'pill'
  };

  const copy = site.copy || {};
  const hero = copy.hero || {
    line1: 'Less watching',
    line2: 'More building.',
    line3: 'With AI',
    cta: 'START HERE →',
    subtext: 'Autonomous engineering agents and hyper-performant AI workflows built for scale.'
  };
  const about = copy.about || {
    headline: 'Beyond Prompts. Real Execution.',
    body: 'We craft autonomous agent architectures, local intelligence nodes, and custom digital experiences that bridge human vision and frontier AI capability.',
    founder: 'Issa Bengassem — Founder & Agentic Architect'
  };
  const work = copy.work || {
    item1_title: 'Kernel / Agent Systems',
    item1_badge: 'Claude',
    item1_desc: 'Self-directing cognitive loops and long-horizon execution runtime with local memory.',
    item2_title: 'Signal / AI Voice',
    item2_badge: 'Live API',
    item2_desc: 'Sub-150ms latency bidirectional conversational intelligence streams.',
    item3_title: 'Form / Product Design',
    item3_badge: 'Figma & Cursor',
    item3_desc: 'Design-to-code pipelines orchestrated seamlessly with autonomous agent swarms.'
  };
  const method = copy.method || {
    step1: '01 Discovery & System Blueprinting',
    step2: '02 Model Fine-tuning & Tool Binding',
    step3: '03 Local Runtime Deployment',
    step4: '04 Continuous Feedback & Memory Hardening'
  };
  const footer = copy.footer || {
    headline: 'Ready to engineer the future?',
    email: 'issabengassem@gmail.com',
    copyright: '© 2026 ISSA+AI. All rights reserved.'
  };

  const graphics = site.graphics || [];
  const heroGraphic = graphics.find(g => g.id === 'hero-orb') || {
    url: previewAssetUrl('https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=1200&q=80')
  };
  const jackPortrait = graphics.find(g => g.id === 'issa-bengassem' || g.id === 'jack-roberts') || {
    url: previewAssetUrl('https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=800&q=80')
  };
  const claudeGraphic = graphics.find(g => g.id === 'claude-sculpture') || {
    url: previewAssetUrl('https://images.unsplash.com/photo-1634017839464-5c339ebe3cb4?auto=format&fit=crop&w=1000&q=80')
  };
  const figmaGraphic = graphics.find(g => g.id === 'figma-device') || {
    url: previewAssetUrl('https://images.unsplash.com/photo-1589254065878-42c9da997008?auto=format&fit=crop&w=1000&q=80')
  };
  const cursorGraphic = graphics.find(g => g.id === 'cursor-frame') || {
    url: previewAssetUrl('https://images.unsplash.com/photo-1550751827-4bd374c3f58b?auto=format&fit=crop&w=900&q=80')
  };

  const btnRadius = ui.buttonStyle === 'pill' ? '9999px' : ui.borderRadius || '8px';
  const isRtl = d.direction === 'rtl' || /[\u0600-\u06FF]/.test(hero.line1 || '') || site.id === 'tuiglo-store';

  return `<!DOCTYPE html>
<html lang="${isRtl ? 'ar' : 'en'}" dir="${isRtl ? 'rtl' : 'ltr'}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${site.seo?.title || site.name || 'Website OS Preview'}</title>
  <meta name="description" content="${site.seo?.description || ''}">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800&family=Alexandria:wght@400;600;700;800&family=Inter:wght@300;400;500;600;700;800&family=Syne:wght@600;700;800&family=Space+Grotesk:wght@500;700&family=JetBrains+Mono:wght@400;600&family=Outfit:wght@500;700;800&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg: ${c.bg};
      --surface: ${c.surface};
      --card: ${c.card};
      --border: ${c.border};
      --accent: ${c.accent};
      --accent-glow: ${c.accentGlow || 'rgba(232, 183, 58, 0.2)'};
      --text: ${c.text};
      --muted: ${c.muted};
      --radius: ${ui.borderRadius};
      --btn-radius: ${btnRadius};
      --blur: ${ui.blurAmount};
      --font-heading: '${typo.headingFont}', sans-serif;
      --font-body: '${typo.bodyFont}', sans-serif;
      --heading-transform: ${typo.headingTransform};
      --letter-spacing: ${typo.letterSpacing};
    }

    * { box-sizing: border-box; margin: 0; padding: 0; }
    html { scroll-behavior: smooth; }
    body {
      background-color: var(--bg);
      color: var(--text);
      font-family: var(--font-body);
      line-height: 1.6;
      overflow-x: hidden;
      min-height: 100vh;
      display: flex;
      flex-direction: column;
      -webkit-font-smoothing: antialiased;
    }

    /* Ambient Background Glow */
    .bg-mesh {
      position: fixed;
      inset: 0;
      pointer-events: none;
      z-index: 0;
      background:
        radial-gradient(circle at 50% 15%, var(--accent-glow), transparent 45%),
        radial-gradient(circle at 85% 65%, rgba(60, 100, 255, 0.08), transparent 50%),
        radial-gradient(circle at 15% 85%, rgba(200, 50, 150, 0.05), transparent 45%);
    }

    /* Noise overlay */
    .noise-overlay {
      position: fixed;
      inset: 0;
      pointer-events: none;
      z-index: 1;
      opacity: 0.025;
      background-image: radial-gradient(#fff 1px, transparent 1px);
      background-size: 16px 16px;
    }

    .container {
      width: 100%;
      max-width: 1100px;
      margin: 0 auto;
      padding: 0 24px;
      position: relative;
      z-index: 2;
    }

    /* Header Nav */
    header {
      position: sticky;
      top: 0;
      z-index: 50;
      backdrop-filter: blur(var(--blur));
      -webkit-backdrop-filter: blur(var(--blur));
      border-bottom: 1px solid var(--border);
      background: rgba(5, 7, 8, 0.7);
      padding: 18px 0;
      transition: all 0.3s ease;
    }
    .nav-inner {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    .logo {
      font-family: var(--font-heading);
      font-weight: 800;
      font-size: 18px;
      letter-spacing: -0.01em;
      color: var(--text);
      display: flex;
      align-items: center;
      gap: 6px;
      text-decoration: none;
    }
    .logo-dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: var(--accent);
      box-shadow: 0 0 10px var(--accent);
    }
    .cta-btn {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 10px 22px;
      border-radius: var(--btn-radius);
      background: #ffffff;
      color: #000000;
      font-family: var(--font-body);
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      text-decoration: none;
      transition: all 0.2s ease;
      box-shadow: 0 4px 20px rgba(255, 255, 255, 0.15);
      border: 1px solid rgba(255, 255, 255, 0.8);
      cursor: pointer;
    }
    .cta-btn:hover {
      transform: translateY(-2px);
      box-shadow: 0 6px 25px rgba(255, 255, 255, 0.25);
    }

    /* Hero Section */
    #hero {
      padding: 70px 0 60px 0;
      text-align: center;
      display: flex;
      flex-direction: column;
      align-items: center;
      position: relative;
    }
    .hero-title {
      font-family: var(--font-heading);
      text-transform: var(--heading-transform);
      letter-spacing: var(--letter-spacing);
      font-size: clamp(32px, 6vw, 68px);
      font-weight: 800;
      line-height: 1.05;
      margin-bottom: 30px;
    }
    .hero-title .line-1 { display: block; color: var(--text); }
    .hero-title .line-2 { display: block; color: var(--text); }
    .hero-title .line-3 {
      display: block;
      background: linear-gradient(135deg, var(--accent) 0%, #fff 70%);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
    }

    /* 3D Core Visual */
    .orb-stage {
      position: relative;
      width: 240px;
      height: 240px;
      margin: 10px auto 35px auto;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .orb-ring {
      position: absolute;
      inset: -15px;
      border-radius: 50%;
      border: 1px dashed rgba(255, 255, 255, 0.15);
      animation: spin 30s linear infinite;
    }
    .orb-ring-2 {
      position: absolute;
      inset: -35px;
      border-radius: 50%;
      border: 1px dotted rgba(232, 183, 58, 0.25);
      animation: spin-rev 45s linear infinite;
    }
    @keyframes spin { 100% { transform: rotate(360deg); } }
    @keyframes spin-rev { 100% { transform: rotate(-360deg); } }

    .orb-img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      border-radius: 50%;
      box-shadow: 0 0 60px var(--accent-glow), 0 0 100px rgba(255, 255, 255, 0.08);
      filter: drop-shadow(0 15px 30px rgba(0, 0, 0, 0.7));
      transition: transform 0.4s ease;
    }
    .orb-img:hover {
      transform: scale(1.04);
    }

    .hero-subtext {
      max-width: 540px;
      color: var(--muted);
      font-size: 15px;
      line-height: 1.6;
      margin-bottom: 25px;
    }
    .scroll-hint {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 11px;
      font-family: 'JetBrains Mono', monospace;
      color: var(--muted);
      letter-spacing: 0.15em;
      text-transform: uppercase;
      margin-top: 15px;
    }

    /* Cards / Showcase Grid */
    #work {
      padding: 50px 0;
    }
    .section-tag {
      font-family: 'JetBrains Mono', monospace;
      font-size: 11px;
      letter-spacing: 0.2em;
      color: var(--accent);
      text-transform: uppercase;
      margin-bottom: 12px;
      display: block;
    }
    .section-title {
      font-family: var(--font-heading);
      font-size: clamp(24px, 3.5vw, 42px);
      font-weight: 800;
      text-transform: var(--heading-transform);
      margin-bottom: 30px;
      letter-spacing: var(--letter-spacing);
    }
    .grid-cards {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
      gap: 20px;
    }
    .work-card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      overflow: hidden;
      display: flex;
      flex-direction: column;
      transition: transform 0.3s ease, border-color 0.3s ease, box-shadow 0.3s ease;
      position: relative;
    }
    .work-card:hover {
      transform: translateY(-4px);
      border-color: rgba(255, 255, 255, 0.25);
      box-shadow: 0 12px 32px rgba(0, 0, 0, 0.4);
    }
    .card-media {
      width: 100%;
      height: 260px;
      position: relative;
      overflow: hidden;
      background: #000;
    }
    .card-media img, .card-media video {
      width: 100%;
      height: 100%;
      object-fit: cover;
      transition: transform 0.5s ease;
    }
    .work-card:hover .card-media img {
      transform: scale(1.05);
    }
    .card-content {
      padding: 22px;
      display: flex;
      flex-direction: column;
      flex: 1;
    }
    .badge {
      display: inline-block;
      align-self: flex-start;
      font-family: 'JetBrains Mono', monospace;
      font-size: 10px;
      padding: 4px 10px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.08);
      border: 1px solid rgba(255, 255, 255, 0.12);
      color: var(--accent);
      margin-bottom: 12px;
      text-transform: uppercase;
      letter-spacing: 0.06em;
    }
    .card-title {
      font-family: var(--font-heading);
      font-size: 18px;
      font-weight: 700;
      color: var(--text);
      margin-bottom: 8px;
    }
    .card-desc {
      font-size: 13px;
      color: var(--muted);
      line-height: 1.5;
    }

    /* About Section */
    #about {
      padding: 60px 0;
      border-top: 1px solid var(--border);
    }
    .about-box {
      background: linear-gradient(180deg, var(--surface) 0%, var(--card) 100%);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      padding: clamp(28px, 4vw, 48px);
      display: grid;
      grid-template-columns: 1fr auto;
      gap: 36px;
      align-items: center;
    }
    .founder-avatar {
      width: 140px;
      height: 140px;
      border-radius: var(--radius);
      object-fit: cover;
      border: 2px solid var(--border);
      box-shadow: 0 10px 30px rgba(0, 0, 0, 0.5);
    }

    /* Method Section */
    #method {
      padding: 50px 0;
    }
    .method-list {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 16px;
    }
    .method-item {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      padding: 20px;
      font-family: 'JetBrains Mono', monospace;
      font-size: 13px;
      color: var(--text);
      transition: all 0.2s;
    }
    .method-item:hover {
      border-color: var(--accent);
      background: var(--card);
    }

    /* Footer */
    footer {
      margin-top: auto;
      border-top: 1px solid var(--border);
      padding: 50px 0 30px 0;
      background: var(--surface);
      text-align: center;
    }
    .footer-title {
      font-family: var(--font-heading);
      font-size: clamp(22px, 3vw, 36px);
      font-weight: 800;
      margin-bottom: 20px;
    }
    .footer-email {
      font-family: 'JetBrains Mono', monospace;
      color: var(--accent);
      font-size: 15px;
      text-decoration: none;
      display: inline-block;
      margin-bottom: 30px;
      padding-bottom: 2px;
      border-bottom: 1px dashed var(--accent);
    }
    .copyright {
      font-size: 12px;
      color: var(--muted);
      font-family: 'JetBrains Mono', monospace;
    }

    /* Mobile adjustments */
    @media (max-width: 640px) {
      .about-box {
        grid-template-columns: 1fr;
        text-align: center;
      }
      .founder-avatar {
        margin: 0 auto;
      }
      .orb-stage {
        width: 180px;
        height: 180px;
      }
    }
    /* Visual Edit Mode & Click-to-Edit Styles */
    body.edit-mode-active [data-editable="true"] {
      cursor: pointer !important;
      transition: outline 0.15s ease, box-shadow 0.15s ease;
      position: relative;
    }
    body.edit-mode-active [data-editable="true"]:hover {
      outline: 2px dashed rgba(245, 201, 63, 0.85) !important;
      outline-offset: 4px;
    }
    body.edit-mode-active [data-editable="true"].selected-for-edit {
      outline: 2px solid #3b82f6 !important;
      outline-offset: 4px;
      box-shadow: 0 0 0 5px rgba(59, 130, 246, 0.3) !important;
    }
    @keyframes pulseSuccess {
      0% { outline: 3px solid #10b981; box-shadow: 0 0 30px rgba(16, 185, 129, 0.8); }
      100% { outline: 0px solid transparent; box-shadow: none; }
    }
    .pulse-update {
      animation: pulseSuccess 1.6s ease-out;
    }

    #inlineActionBubble {
      position: fixed;
      display: none;
      z-index: 999999;
      background: #0f1416;
      border: 1px solid rgba(255, 255, 255, 0.2);
      box-shadow: 0 12px 35px rgba(0,0,0,0.85), 0 0 20px rgba(59,130,246,0.35);
      border-radius: 999px;
      padding: 5px 10px;
      align-items: center;
      gap: 6px;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      font-size: 11px;
      color: #fff;
      pointer-events: auto;
      transform: translate(-50%, -100%);
      margin-top: -10px;
      white-space: nowrap;
      user-select: none;
    }
    #inlineActionBubble .bubble-tag {
      background: #3b82f6;
      color: #fff;
      font-size: 10px;
      font-weight: 700;
      padding: 2px 8px;
      border-radius: 999px;
      letter-spacing: 0.04em;
    }
    #inlineActionBubble .bubble-btn {
      background: rgba(255,255,255,0.08);
      border: 1px solid rgba(255,255,255,0.12);
      color: #f1f5f9;
      padding: 3px 9px;
      border-radius: 999px;
      cursor: pointer;
      font-size: 11px;
      font-weight: 600;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      transition: all 0.15s ease;
    }
    #inlineActionBubble .bubble-btn:hover {
      background: #f5c93f;
      color: #000;
      border-color: #f5c93f;
    }
  </style>
</head>
<body class="edit-mode-active">
  <div class="bg-mesh"></div>
  <div class="noise-overlay"></div>

  <!-- Floating Inline Action Bubble -->
  <div id="inlineActionBubble">
    <span class="bubble-tag" id="bubbleLabel">Hero Eyebrow</span>
    <button type="button" class="bubble-btn" id="bubbleEditBtn">✏ Edit Text</button>
    <button type="button" class="bubble-btn" id="bubbleAiBtn">🤖 Ask AI</button>
    <button type="button" class="bubble-btn" id="bubbleShorterBtn">✨ Shorter</button>
  </div>

  <!-- Header -->
  ${site.liveUrl ? `
  <div style="background:#121619;border-bottom:1px solid var(--border);padding:6px 16px;text-align:center;font-size:11px;font-family:'JetBrains Mono',monospace;color:var(--muted);display:flex;align-items:center;justify-content:center;gap:12px;flex-wrap:wrap;position:relative;z-index:60;">
    <span>● Live Site: <a href="${site.liveUrl}" target="_blank" style="color:var(--accent);text-decoration:underline;font-weight:bold;">${site.liveUrl.replace('https://', '')} ↗</a></span>
    <span style="opacity:0.4;">|</span>
    <span>Folder: <code style="color:var(--text);">${site.localPath || 'C:\\Bureau\\My Business\\02-WEBSITE\\tuiglo-store'}</code></span>
  </div>` : ''}

  <header>
    <div class="container nav-inner">
      <a href="#hero" class="logo">
        <span id="siteNameLogo" data-editable="true" data-key="name" data-label="Site Name">${site.name || 'ISSA+AI'}</span>
        <span class="logo-dot"></span>
      </a>
      <a href="#hero" class="cta-btn" id="headerCtaBtn" data-editable="true" data-key="hero.cta" data-label="CTA Button">${hero.cta || 'START HERE →'}</a>
    </div>
  </header>

  <!-- Hero Section -->
  <main class="container">
    <section id="hero">
      <h1 class="hero-title">
        <span class="line-1" id="dom-hero-line1" data-editable="true" data-key="hero.line1" data-label="Hero Eyebrow / Line 1">${hero.line1 || 'Less watching'}</span>
        <span class="line-2" id="dom-hero-line2" data-editable="true" data-key="hero.line2" data-label="Hero Headline Line 2">${hero.line2 || 'More building.'}</span>
        <span class="line-3" id="dom-hero-line3" data-editable="true" data-key="hero.line3" data-label="Hero Accent Line 3">${hero.line3 || 'With AI'}</span>
      </h1>

      <div class="orb-stage">
        <div class="orb-ring"></div>
        <div class="orb-ring-2"></div>
        <img src="${heroGraphic.url}" alt="Hero Media" class="orb-img" id="dom-graphic-hero-orb" data-editable="true" data-key="graphics.hero-orb" data-type="media" data-label="Hero Section Media">
      </div>

      <p class="hero-subtext" id="dom-hero-subtext" data-editable="true" data-key="hero.subtext" data-label="Hero Subtext">${hero.subtext || ''}</p>

      <div class="scroll-hint">
        <span>SCROLL</span>
        <span>↓</span>
      </div>
    </section>

    <!-- Work Showcase Grid -->
    <section id="work">
      <span class="section-tag">${site.id === 'tuiglo-store' ? 'COLLECTION' : 'PORTFOLIO'}</span>
      <h2 class="section-title">${site.id === 'tuiglo-store' ? 'حقائب مختارة · Selected Collection' : 'Selected Deployments'}</h2>

      <div class="grid-cards">
        <!-- Card 1 -->
        <article class="work-card">
          <div class="card-media">
            <img src="${claudeGraphic.url}" alt="Card 1 Media" id="dom-graphic-claude-sculpture" data-editable="true" data-key="graphics.claude-sculpture" data-type="media" data-label="Card 1 Media">
          </div>
          <div class="card-content">
            <span class="badge" id="dom-work-badge1" data-editable="true" data-key="work.item1_badge" data-label="Card 1 Badge">${work.item1_badge || 'Claude'}</span>
            <h3 class="card-title" id="dom-work-title1" data-editable="true" data-key="work.item1_title" data-label="Card 1 Title">${work.item1_title || 'Kernel / Agent Systems'}</h3>
            <p class="card-desc" id="dom-work-desc1" data-editable="true" data-key="work.item1_desc" data-label="Card 1 Description">${work.item1_desc || ''}</p>
          </div>
        </article>

        <!-- Card 2 -->
        <article class="work-card">
          <div class="card-media">
            <img src="${figmaGraphic.url}" alt="Card 2 Media" id="dom-graphic-figma-device" data-editable="true" data-key="graphics.figma-device" data-type="media" data-label="Card 2 Media">
          </div>
          <div class="card-content">
            <span class="badge" id="dom-work-badge2" data-editable="true" data-key="work.item2_badge" data-label="Card 2 Badge">${work.item2_badge || 'Live API'}</span>
            <h3 class="card-title" id="dom-work-title2" data-editable="true" data-key="work.item2_title" data-label="Card 2 Title">${work.item2_title || 'Signal / AI Voice'}</h3>
            <p class="card-desc" id="dom-work-desc2" data-editable="true" data-key="work.item2_desc" data-label="Card 2 Description">${work.item2_desc || ''}</p>
          </div>
        </article>

        <!-- Card 3 -->
        <article class="work-card">
          <div class="card-media">
            <img src="${cursorGraphic.url}" alt="Card 3 Media" id="dom-graphic-cursor-frame" data-editable="true" data-key="graphics.cursor-frame" data-type="media" data-label="Card 3 Media">
          </div>
          <div class="card-content">
            <span class="badge" id="dom-work-badge3" data-editable="true" data-key="work.item3_badge" data-label="Card 3 Badge">${work.item3_badge || 'Figma & Cursor'}</span>
            <h3 class="card-title" id="dom-work-title3" data-editable="true" data-key="work.item3_title" data-label="Card 3 Title">${work.item3_title || 'Form / Product Design'}</h3>
            <p class="card-desc" id="dom-work-desc3" data-editable="true" data-key="work.item3_desc" data-label="Card 3 Description">${work.item3_desc || ''}</p>
          </div>
        </article>
      </div>
    </section>

    <!-- About Section -->
    <section id="about">
      <div class="about-box">
        <div>
          <span class="section-tag">${site.id === 'tuiglo-store' ? 'ABOUT TUIGLO' : 'PHILOSOPHY'}</span>
          <h2 class="section-title" id="dom-about-headline" data-editable="true" data-key="about.headline" data-label="About Headline" style="margin-bottom:16px;">${about.headline || 'Beyond Prompts. Real Execution.'}</h2>
          <p class="hero-subtext" id="dom-about-body" data-editable="true" data-key="about.body" data-label="About Story" style="margin-bottom:20px;">${about.body || ''}</p>
          <p style="font-family:'JetBrains Mono',monospace;font-size:12px;color:var(--accent);" id="dom-about-founder" data-editable="true" data-key="about.founder" data-label="Founder Note">${about.founder || ''}</p>
        </div>
        <img src="${jackPortrait.url}" alt="Founder Portrait" class="founder-avatar" id="dom-graphic-jack-roberts" data-editable="true" data-key="graphics.founder-portrait" data-type="media" data-label="Founder Portrait">
      </div>
    </section>

    <!-- Method Section -->
    <section id="method">
      <span class="section-tag">${site.id === 'tuiglo-store' ? 'PROMISES' : 'ARCHITECTURE'}</span>
      <h2 class="section-title">${site.id === 'tuiglo-store' ? 'مميزات تويغلو · Tuiglo Standards' : 'The Runtime Method'}</h2>
      <div class="method-list">
        <div class="method-item" id="dom-method-step1" data-editable="true" data-key="method.step1" data-label="Method Step 1">${method.step1 || '01 Discovery'}</div>
        <div class="method-item" id="dom-method-step2" data-editable="true" data-key="method.step2" data-label="Method Step 2">${method.step2 || '02 Tool Binding'}</div>
        <div class="method-item" id="dom-method-step3" data-editable="true" data-key="method.step3" data-label="Method Step 3">${method.step3 || '03 Runtime Node'}</div>
        <div class="method-item" id="dom-method-step4" data-editable="true" data-key="method.step4" data-label="Method Step 4">${method.step4 || '04 Memory Hardening'}</div>
      </div>
    </section>
  </main>

  <!-- Footer -->
  <footer>
    <div class="container">
      <h2 class="footer-title" id="dom-footer-headline" data-editable="true" data-key="footer.headline" data-label="Footer Headline">${footer.headline || 'Ready to engineer the future?'}</h2>
      <a href="mailto:${footer.email || 'hello@jack-ai.studio'}" class="footer-email" id="dom-footer-email" data-editable="true" data-key="footer.email" data-label="Footer Email">${footer.email || 'hello@jack-ai.studio'}</a>
      <p class="copyright" id="dom-footer-copyright" data-editable="true" data-key="footer.copyright" data-label="Footer Copyright">${footer.copyright || '© 2026 JACK+AI. All rights reserved.'}</p>
    </div>
  </footer>

  <!-- Real-time two-way sync script & visual click-to-edit engine -->
  <script>
    let editMode = true;
    let selectedEl = null;
    const bubble = document.getElementById('inlineActionBubble');
    const bubbleLabel = document.getElementById('bubbleLabel');
    const bubbleEditBtn = document.getElementById('bubbleEditBtn');
    const bubbleAiBtn = document.getElementById('bubbleAiBtn');
    const bubbleShorterBtn = document.getElementById('bubbleShorterBtn');

    function positionBubble(el) {
      if (!bubble || !el) return;
      const rect = el.getBoundingClientRect();
      bubble.style.display = 'flex';
      bubble.style.top = Math.max(10, rect.top) + 'px';
      bubble.style.left = (rect.left + rect.width / 2) + 'px';
      if (bubbleLabel) bubbleLabel.textContent = el.dataset.label || el.dataset.key || 'Element';
    }

    function selectElement(el) {
      if (!editMode || !el) return;
      if (selectedEl && selectedEl !== el) {
        selectedEl.classList.remove('selected-for-edit');
        selectedEl.contentEditable = 'false';
      }
      selectedEl = el;
      selectedEl.classList.add('selected-for-edit');
      positionBubble(el);

      const isText = el.dataset.type !== 'media' && el.tagName !== 'IMG';
      if (isText) {
        el.contentEditable = 'true';
      }

      window.parent.postMessage({
        type: 'ELEMENT_SELECTED',
        payload: {
          id: el.id,
          key: el.dataset.key,
          label: el.dataset.label || el.dataset.key,
          text: el.innerText || el.alt || '',
          type: el.dataset.type || (el.tagName === 'IMG' ? 'media' : 'text'),
          tag: el.tagName
        }
      }, window.origin);
    }

    document.addEventListener('click', function(e) {
      if (bubble && bubble.contains(e.target)) return;
      const target = e.target.closest('[data-editable="true"]');
      if (target) {
        e.preventDefault();
        e.stopPropagation();
        selectElement(target);
      } else {
        if (selectedEl) {
          selectedEl.classList.remove('selected-for-edit');
          selectedEl.contentEditable = 'false';
          selectedEl = null;
        }
        if (bubble) bubble.style.display = 'none';
        window.parent.postMessage({ type: 'ELEMENT_DESELECTED' }, window.origin);
      }
    });

    // Listen to inline editing on contenteditable elements
    document.addEventListener('input', function(e) {
      if (e.target && e.target.dataset && e.target.dataset.editable === 'true') {
        const key = e.target.dataset.key;
        const val = e.target.innerText;
        window.parent.postMessage({
          type: 'ELEMENT_INLINE_EDITED',
          payload: { key, value: val }
        }, window.origin);
        positionBubble(e.target);
      }
    });

    if (bubbleEditBtn) {
      bubbleEditBtn.onclick = function(e) {
        e.stopPropagation();
        if (selectedEl) {
          selectedEl.contentEditable = 'true';
          selectedEl.focus();
          document.execCommand('selectAll', false, null);
        }
      };
    }
    if (bubbleAiBtn) {
      bubbleAiBtn.onclick = function(e) {
        e.stopPropagation();
        if (selectedEl) {
          window.parent.postMessage({
            type: 'FOCUS_AI_ASSISTANT',
            payload: {
              key: selectedEl.dataset.key,
              label: selectedEl.dataset.label,
              text: selectedEl.innerText,
              type: selectedEl.dataset.type || 'text'
            }
          }, window.origin);
        }
      };
    }
    if (bubbleShorterBtn) {
      bubbleShorterBtn.onclick = function(e) {
        e.stopPropagation();
        if (selectedEl) {
          window.parent.postMessage({
            type: 'QUICK_AI_ACTION',
            payload: {
              action: 'shorter',
              key: selectedEl.dataset.key,
              label: selectedEl.dataset.label,
              text: selectedEl.innerText
            }
          }, window.origin);
        }
      };
    }

    window.addEventListener('scroll', function() {
      if (selectedEl && bubble && bubble.style.display === 'flex') {
        positionBubble(selectedEl);
      }
    });
    window.addEventListener('resize', function() {
      if (selectedEl && bubble && bubble.style.display === 'flex') {
        positionBubble(selectedEl);
      }
    });

    window.addEventListener('message', function(e) {
      if (e.source !== window.parent || e.origin !== window.origin || !e.data || typeof e.data !== 'object') return;
      const { type, payload } = e.data;

      if (type === 'SYNC_COPY') {
        const { key, value } = payload;
        const targetMap = {
          'hero.line1': 'dom-hero-line1',
          'hero.line2': 'dom-hero-line2',
          'hero.line3': 'dom-hero-line3',
          'hero.subtext': 'dom-hero-subtext',
          'hero.cta': 'headerCtaBtn',
          'about.headline': 'dom-about-headline',
          'about.body': 'dom-about-body',
          'about.founder': 'dom-about-founder',
          'work.item1_title': 'dom-work-title1',
          'work.item1_desc': 'dom-work-desc1',
          'work.item1_badge': 'dom-work-badge1',
          'work.item2_title': 'dom-work-title2',
          'work.item2_desc': 'dom-work-desc2',
          'work.item2_badge': 'dom-work-badge2',
          'work.item3_title': 'dom-work-title3',
          'work.item3_desc': 'dom-work-desc3',
          'work.item3_badge': 'dom-work-badge3',
          'method.step1': 'dom-method-step1',
          'method.step2': 'dom-method-step2',
          'method.step3': 'dom-method-step3',
          'method.step4': 'dom-method-step4',
          'footer.headline': 'dom-footer-headline',
          'footer.email': 'dom-footer-email',
          'footer.copyright': 'dom-footer-copyright'
        };
        const id = targetMap[key];
        if (id) {
          const el = document.getElementById(id);
          if (el) {
            el.textContent = value;
            el.classList.add('pulse-update');
            setTimeout(() => el.classList.remove('pulse-update'), 1600);
            if (selectedEl === el) positionBubble(el);
          }
        }
      } else if (type === 'SYNC_THEME') {
        const root = document.documentElement;
        const { colors, typography, uiSniping } = payload;
        if (colors) {
          if (colors.bg) root.style.setProperty('--bg', colors.bg);
          if (colors.surface) root.style.setProperty('--surface', colors.surface);
          if (colors.card) root.style.setProperty('--card', colors.card);
          if (colors.border) root.style.setProperty('--border', colors.border);
          if (colors.accent) root.style.setProperty('--accent', colors.accent);
          if (colors.accentGlow) root.style.setProperty('--accent-glow', colors.accentGlow);
          if (colors.text) root.style.setProperty('--text', colors.text);
          if (colors.muted) root.style.setProperty('--muted', colors.muted);
        }
        if (typography) {
          if (typography.headingFont) root.style.setProperty('--font-heading', "'" + typography.headingFont + "', sans-serif");
          if (typography.bodyFont) root.style.setProperty('--font-body', "'" + typography.bodyFont + "', sans-serif");
          if (typography.headingTransform) root.style.setProperty('--heading-transform', typography.headingTransform);
          if (typography.letterSpacing) root.style.setProperty('--letter-spacing', typography.letterSpacing);
        }
        if (uiSniping) {
          if (uiSniping.borderRadius) root.style.setProperty('--radius', uiSniping.borderRadius);
          if (uiSniping.blurAmount) root.style.setProperty('--blur', uiSniping.blurAmount);
          if (uiSniping.buttonStyle === 'pill') root.style.setProperty('--btn-radius', '9999px');
          else if (uiSniping.buttonStyle === 'sharp') root.style.setProperty('--btn-radius', '0px');
          else root.style.setProperty('--btn-radius', uiSniping.borderRadius || '8px');
        }
      } else if (type === 'SYNC_GRAPHIC') {
        const { assetId, url } = payload;
        const img = document.getElementById('dom-graphic-' + assetId);
        if (img) {
          img.src = url;
          img.classList.add('pulse-update');
          setTimeout(() => img.classList.remove('pulse-update'), 1600);
        }
      } else if (type === 'HIGHLIGHT_ELEMENT') {
        const { key } = payload;
        const el = document.querySelector('[data-key="' + key + '"]');
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          selectElement(el);
        }
      } else if (type === 'TOGGLE_EDIT_MODE') {
        editMode = !!payload.enabled;
        document.body.classList.toggle('edit-mode-active', editMode);
        if (!editMode) {
          if (selectedEl) selectedEl.classList.remove('selected-for-edit');
          if (bubble) bubble.style.display = 'none';
        }
      }
    });
  </script>
</body>
</html>`;
}

function getTuigloProducts() {
  const files = [
    { cat: 'backpacks', nameAr: 'حقائب الظهر', file: path.join(TUIGLO_DIR, 'data/products/backpacks.ts') },
    { cat: 'lunch-boxes', nameAr: 'علب الغداء', file: path.join(TUIGLO_DIR, 'data/products/lunch-boxes.ts') },
    { cat: 'cross-body-bags', nameAr: 'حقائب كروس', file: path.join(TUIGLO_DIR, 'data/products/cross-body-bags.ts') }
  ];

  const products = [];
  for (const { cat, nameAr, file } of files) {
    const content = fs.readFileSync(file, 'utf8');
    const regex = /\{\s*id:\s*"([^"]+)",\s*slug:\s*"([^"]+)",\s*categoryId:\s*"([^"]+)",\s*name:\s*\{\s*ar:\s*"([^"]+)"\s*\}(?:,\s*shortDescription:\s*\{\s*ar:\s*"([^"]*)"\s*\})?[\s\S]*?price:\s*(\d+)/g;
    const matches = [...content.matchAll(regex)];
    if (!matches.length && !/Product\[\]\s*=\s*\[\s*\]/.test(content)) {
      throw new Error('The store catalog source format is unsupported.');
    }
    for (const m of matches) {
      const slug = m[2];
      let photoUrl = `/tuiglo-assets/products/${slug}/primary.png`;
      const prodDir = path.join(TUIGLO_DIR, 'public', 'products', slug);
      if (fs.existsSync(prodDir)) {
        const photos = fs.readdirSync(prodDir).filter(f => f.endsWith('.png') || f.endsWith('.jpg') || f.endsWith('.webp'));
        if (photos.length > 0) {
          photoUrl = `/tuiglo-assets/products/${slug}/${photos[0]}`;
        }
      }
      // Variant photos may live in a different folder than the product slug.
      const variantLine = content.split('\n').find(line => line.includes(`productId: "${m[1]}"`) && line.includes('withImage('));
      const variantPhoto = variantLine?.match(/withImage\("(\/products\/[^"\r\n]+)"\)/)?.[1];
      if (variantPhoto && fs.existsSync(path.join(TUIGLO_DIR, 'public', variantPhoto))) photoUrl = '/tuiglo-assets' + variantPhoto;
      if (!fs.existsSync(path.join(TUIGLO_DIR, 'public', photoUrl.replace('/tuiglo-assets/', '')))) photoUrl = '';

      products.push({
        id: m[1],
        slug: m[2],
        categoryId: m[3],
        categoryNameAr: nameAr,
        nameAr: m[4],
        shortDescAr: m[5] || '',
        price: parseInt(m[6], 10),
        photoUrl,
        sourceFile: file,
        categorySlug: cat
      });
    }
  }
  return products;
}

function updateTuigloProduct(productId, updates = {}) {
  if (!updates || ['nameAr','shortDescAr'].some(k => updates[k] != null && typeof updates[k] !== 'string') || (updates.price != null && (!Number.isFinite(Number(updates.price)) || Number(updates.price)<0))) throw Object.assign(new Error('Invalid product fields.'),{status:400});
  const files = [
    path.join(TUIGLO_DIR, 'data/products/backpacks.ts'),
    path.join(TUIGLO_DIR, 'data/products/lunch-boxes.ts'),
    path.join(TUIGLO_DIR, 'data/products/cross-body-bags.ts')
  ];

  for (const file of files) {
    if (!fs.existsSync(file)) continue;
    let content = fs.readFileSync(file, 'utf8');
    const safeId = String(productId).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const idMatch = new RegExp(`id:\\s*"${safeId}"`).exec(content);
    if (!idMatch) continue;
    const start = content.lastIndexOf('{', idMatch.index);
    let depth=0, quoted=false, escaped=false, end=start;
    for (;end<content.length;end++) {
      const ch=content[end];
      if(quoted) {if(escaped) escaped=false; else if(ch==='\\') escaped=true; else if(ch==='"') quoted=false; continue;}
      if(ch==='"') quoted=true;
      else if(ch==='{') depth++;
      else if(ch==='}' && --depth===0) {end++;break;}
    }
    let block = content.slice(start,end);
    let newBlock = block;

    if (updates.nameAr !== undefined) {
      newBlock = newBlock.replace(/name:\s*\{\s*ar:\s*"[^"]*"\s*\}/, () => `name: { ar: ${JSON.stringify(updates.nameAr)} }`);
    }
    if (updates.shortDescAr !== undefined) {
      newBlock = newBlock.replace(/shortDescription:\s*\{\s*ar:\s*"[^"]*"\s*\}/, () => `shortDescription: { ar: ${JSON.stringify(updates.shortDescAr)} }`);
    }
    if (updates.price !== undefined) {
      newBlock = newBlock.replace(/price:\s*\d+/, `price: ${parseInt(updates.price, 10)}`);
    }

    if (newBlock !== block) {
      content = content.slice(0,start) + newBlock + content.slice(end);
      fs.writeFileSync(file, content, 'utf8');
      return { success: true, file, productId };
    }
    return {success:true,unchanged:true,productId};
  }
  return { success: false, error: 'Product not found in store files' };
}

function publishTuigloGit(commitMsg = 'Update products and copy via Website OS') {
  try {
    execFileSync('git', ['add', '--', 'data/products'], { cwd: TUIGLO_DIR, encoding: 'utf8' });
    let commitOut = '';
    try {
      commitOut = execFileSync('git', ['commit', '-m', String(commitMsg)], { cwd: TUIGLO_DIR, encoding: 'utf8' });
    } catch (commitErr) {
      if (String(commitErr.stdout || '').includes('nothing to commit')) {
        return { success: true, message: 'Nothing to commit, working tree clean.' };
      }
      throw commitErr;
    }
    const pushOut = execSync('git push origin main', { cwd: TUIGLO_DIR, encoding: 'utf8', timeout: 30000 });
    const logOut = execSync('git log -1 --format="%h - %s (%cr)"', { cwd: TUIGLO_DIR, encoding: 'utf8' }).trim();
    return {
      success: true,
      commitOut,
      pushOut,
      latestCommit: logOut
    };
  } catch (err) {
    console.error('Git publish error:', err);
    throw new Error(err.stdout || err.stderr || err.message);
  }
}

async function generateKieAsset({ prompt, model = 'flux-schnell', productSlug = null, apiKey = null }) {
  if (productSlug && !/^[a-z0-9-]+$/.test(productSlug)) throw new Error('Invalid product slug.');
  const result = await kieService.createTask({ model, prompt, apiKey });
  const poll = await kieService.pollTask(result.taskId, apiKey, 90000, 3000);

  let localPath = null;
  let publicUrl = poll.resultUrl;

  if (productSlug && poll.resultUrl) {
    try {
      const filename = `kie_${Date.now()}.png`;
      const destDir = path.join(TUIGLO_DIR, 'public', 'products', productSlug);
      const destFile = path.join(destDir, filename);
      await kieService.downloadMedia(poll.resultUrl, destFile);
      localPath = destFile;
      publicUrl = `/tuiglo-assets/products/${productSlug}/${filename}`;
    } catch (dlErr) {
      console.warn('Could not save media locally, using Kie remote URL:', dlErr.message);
    }
  }

  return {
    success: true,
    taskId: result.taskId,
    mediaUrl: publicUrl,
    localPath,
    model
  };
}

async function generateHiggsfieldAsset({ prompt, model = 'higgsfield-ai/marketing-studio', productSlug = null, keyId = null, keySecret = null }) {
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
      throw new Error(status.error || status.message || `Higgsfield reported task ${state}`);
    }
  }

  if (!finalMediaUrl) throw new Error('Higgsfield generation timed out or returned no media URL.');

  let localPath = null;
  let publicUrl = finalMediaUrl;

  if (productSlug && finalMediaUrl) {
    try {
      const ext = /\.mp4(?:\?|$)/i.test(finalMediaUrl) ? '.mp4' : '.png';
      const filename = `hf_${Date.now()}${ext}`;
      const destDir = path.join(TUIGLO_DIR, 'public', 'products', productSlug);
      const destFile = path.join(destDir, filename);
      await kieService.downloadMedia(finalMediaUrl, destFile);
      localPath = destFile;
      publicUrl = `/tuiglo-assets/products/${productSlug}/${filename}`;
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
        type: /\.mp4(?:\?|$)/i.test(finalMediaUrl) ? 'video' : 'image'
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
  validateWebsiteUpdate,
  TUIGLO_DIR,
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
};
