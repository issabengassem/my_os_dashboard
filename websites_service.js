const fs = require('fs');
const path = require('path');
const { execFileSync, execSync } = require('child_process');
const kieService = require('./lib/kie_service');

const WEBSITES_DIR = path.join(__dirname, 'data', 'websites');
const SLOPMONSTER_SCRIPT = path.join(__dirname, 'lib', 'slopmonster', 'deslop.py');
const TUIGLO_DIR = 'C:/Bureau/My Business/02-WEBSITE/tuiglo-store';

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
      site.realProducts = getTuigloProducts();
      site.devServerUrl = 'http://127.0.0.1:3001/backpacks';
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

// Save / update website
function saveWebsite(id, updates) {
  ensureDir();
  const existing = getWebsite(id) || { id, name: updates.name || id, version: 1 };
  
  const nextVersion = (existing.version || 1) + 1;
  const history = Array.isArray(existing.versions) ? [...existing.versions] : [];
  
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

  const filePath = path.join(WEBSITES_DIR, `${id}.json`);
  fs.writeFileSync(filePath, JSON.stringify(merged, null, 2), 'utf8');
  return merged;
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

// Generate the full HTML preview of the website
function renderSiteHtml(site) {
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
    url: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=1200&q=80'
  };
  const jackPortrait = graphics.find(g => g.id === 'issa-bengassem' || g.id === 'jack-roberts') || {
    url: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=800&q=80'
  };
  const claudeGraphic = graphics.find(g => g.id === 'claude-sculpture') || {
    url: 'https://images.unsplash.com/photo-1634017839464-5c339ebe3cb4?auto=format&fit=crop&w=1000&q=80'
  };
  const figmaGraphic = graphics.find(g => g.id === 'figma-device') || {
    url: 'https://images.unsplash.com/photo-1589254065878-42c9da997008?auto=format&fit=crop&w=1000&q=80'
  };
  const cursorGraphic = graphics.find(g => g.id === 'cursor-frame') || {
    url: 'https://images.unsplash.com/photo-1550751827-4bd374c3f58b?auto=format&fit=crop&w=900&q=80'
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
  </style>
</head>
<body>
  <div class="bg-mesh"></div>
  <div class="noise-overlay"></div>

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
        <span id="siteNameLogo">${site.name || 'ISSA+AI'}</span>
        <span class="logo-dot"></span>
      </a>
      <a href="#hero" class="cta-btn" id="headerCtaBtn">${hero.cta || 'START HERE →'}</a>
    </div>
  </header>

  <!-- Hero Section -->
  <main class="container">
    <section id="hero">
      <h1 class="hero-title">
        <span class="line-1" id="dom-hero-line1">${hero.line1 || 'Less watching'}</span>
        <span class="line-2" id="dom-hero-line2">${hero.line2 || 'More building.'}</span>
        <span class="line-3" id="dom-hero-line3">${hero.line3 || 'With AI'}</span>
      </h1>

      <div class="orb-stage">
        <div class="orb-ring"></div>
        <div class="orb-ring-2"></div>
        <img src="${heroGraphic.url}" alt="Iridescent Core" class="orb-img" id="dom-graphic-hero-orb">
      </div>

      <p class="hero-subtext" id="dom-hero-subtext">${hero.subtext || ''}</p>

      <div class="scroll-hint">
        <span>SCROLL</span>
        <span>↓</span>
      </div>
    </section>

    <!-- Work Showcase Grid -->
    <section id="work">
      <span class="section-tag">PORTFOLIO</span>
      <h2 class="section-title">Selected Deployments</h2>
      
      <div class="grid-cards">
        <!-- Card 1 -->
        <article class="work-card">
          <div class="card-media">
            <img src="${claudeGraphic.url}" alt="Claude Fluid" id="dom-graphic-claude-sculpture">
          </div>
          <div class="card-content">
            <span class="badge" id="dom-work-badge1">${work.item1_badge || 'Claude'}</span>
            <h3 class="card-title" id="dom-work-title1">${work.item1_title || 'Kernel / Agent Systems'}</h3>
            <p class="card-desc" id="dom-work-desc1">${work.item1_desc || ''}</p>
          </div>
        </article>

        <!-- Card 2 -->
        <article class="work-card">
          <div class="card-media">
            <img src="${figmaGraphic.url}" alt="Robotic Camera" id="dom-graphic-figma-device">
          </div>
          <div class="card-content">
            <span class="badge" id="dom-work-badge2">${work.item2_badge || 'Live API'}</span>
            <h3 class="card-title" id="dom-work-title2">${work.item2_title || 'Signal / AI Voice'}</h3>
            <p class="card-desc" id="dom-work-desc2">${work.item2_desc || ''}</p>
          </div>
        </article>

        <!-- Card 3 -->
        <article class="work-card">
          <div class="card-media">
            <img src="${cursorGraphic.url}" alt="Cursor Loop" id="dom-graphic-cursor-frame">
          </div>
          <div class="card-content">
            <span class="badge" id="dom-work-badge3">${work.item3_badge || 'Figma & Cursor'}</span>
            <h3 class="card-title" id="dom-work-title3">${work.item3_title || 'Form / Product Design'}</h3>
            <p class="card-desc" id="dom-work-desc3">${work.item3_desc || ''}</p>
          </div>
        </article>
      </div>
    </section>

    <!-- About Section -->
    <section id="about">
      <div class="about-box">
        <div>
          <span class="section-tag">PHILOSOPHY</span>
          <h2 class="section-title" id="dom-about-headline" style="margin-bottom:16px;">${about.headline || 'Beyond Prompts. Real Execution.'}</h2>
          <p class="hero-subtext" id="dom-about-body" style="margin-bottom:20px;">${about.body || ''}</p>
          <p style="font-family:'JetBrains Mono',monospace;font-size:12px;color:var(--accent);" id="dom-about-founder">${about.founder || ''}</p>
        </div>
        <img src="${jackPortrait.url}" alt="Jack Roberts" class="founder-avatar" id="dom-graphic-jack-roberts">
      </div>
    </section>

    <!-- Method Section -->
    <section id="method">
      <span class="section-tag">ARCHITECTURE</span>
      <h2 class="section-title">The Runtime Method</h2>
      <div class="method-list">
        <div class="method-item" id="dom-method-step1">${method.step1 || '01 Discovery'}</div>
        <div class="method-item" id="dom-method-step2">${method.step2 || '02 Tool Binding'}</div>
        <div class="method-item" id="dom-method-step3">${method.step3 || '03 Runtime Node'}</div>
        <div class="method-item" id="dom-method-step4">${method.step4 || '04 Memory Hardening'}</div>
      </div>
    </section>
  </main>

  <!-- Footer -->
  <footer>
    <div class="container">
      <h2 class="footer-title" id="dom-footer-headline">${footer.headline || 'Ready to engineer the future?'}</h2>
      <a href="mailto:${footer.email || 'hello@jack-ai.studio'}" class="footer-email" id="dom-footer-email">${footer.email || 'hello@jack-ai.studio'}</a>
      <p class="copyright" id="dom-footer-copyright">${footer.copyright || '© 2026 JACK+AI. All rights reserved.'}</p>
    </div>
  </footer>

  <!-- Real-time two-way sync script -->
  <script>
    window.addEventListener('message', function(e) {
      if (!e.data || typeof e.data !== 'object') return;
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
          if (el) el.textContent = value;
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
        if (img) img.src = url;
      } else if (type === 'SCROLL_TO_SECTION') {
        const section = document.getElementById(payload.sectionId);
        if (section) section.scrollIntoView({ behavior: 'smooth', block: 'start' });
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
    if (!fs.existsSync(file)) continue;
    const content = fs.readFileSync(file, 'utf8');
    const regex = /\{\s*id:\s*"([^"]+)",\s*slug:\s*"([^"]+)",\s*categoryId:\s*"([^"]+)",\s*name:\s*\{\s*ar:\s*"([^"]+)"\s*\}(?:,\s*shortDescription:\s*\{\s*ar:\s*"([^"]*)"\s*\})?[\s\S]*?price:\s*(\d+)/g;
    let m;
    while ((m = regex.exec(content)) !== null) {
      const slug = m[2];
      let photoUrl = `http://127.0.0.1:3001/products/${slug}/primary.png`;
      const prodDir = path.join(TUIGLO_DIR, 'public', 'products', slug);
      if (fs.existsSync(prodDir)) {
        const photos = fs.readdirSync(prodDir).filter(f => f.endsWith('.png') || f.endsWith('.jpg') || f.endsWith('.webp'));
        if (photos.length > 0) {
          photoUrl = `http://127.0.0.1:3001/products/${slug}/${photos[0]}`;
        }
      }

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
  const files = [
    path.join(TUIGLO_DIR, 'data/products/backpacks.ts'),
    path.join(TUIGLO_DIR, 'data/products/lunch-boxes.ts'),
    path.join(TUIGLO_DIR, 'data/products/cross-body-bags.ts')
  ];

  for (const file of files) {
    if (!fs.existsSync(file)) continue;
    let content = fs.readFileSync(file, 'utf8');
    const prodRegex = new RegExp(`(\\{[\\s\\S]*?id:\\s*"${productId}"[\\s\\S]*?\\})`, 'm');
    const match = content.match(prodRegex);
    if (!match) continue;

    let block = match[1];
    let newBlock = block;

    if (updates.nameAr !== undefined) {
      newBlock = newBlock.replace(/name:\s*\{\s*ar:\s*"[^"]*"\s*\}/, `name: { ar: "${updates.nameAr}" }`);
    }
    if (updates.shortDescAr !== undefined) {
      newBlock = newBlock.replace(/shortDescription:\s*\{\s*ar:\s*"[^"]*"\s*\}/, `shortDescription: { ar: "${updates.shortDescAr}" }`);
    }
    if (updates.price !== undefined) {
      newBlock = newBlock.replace(/price:\s*\d+/, `price: ${parseInt(updates.price, 10)}`);
    }

    if (newBlock !== block) {
      content = content.replace(block, newBlock);
      fs.writeFileSync(file, content, 'utf8');
      return { success: true, file, productId };
    }
  }
  return { success: false, error: 'Product not found in store files' };
}

function publishTuigloGit(commitMsg = 'Update products and copy via Website OS') {
  try {
    execSync('git add .', { cwd: TUIGLO_DIR, encoding: 'utf8' });
    let commitOut = '';
    try {
      commitOut = execSync(`git commit -m "${commitMsg.replace(/"/g, '\\"')}"`, { cwd: TUIGLO_DIR, encoding: 'utf8' });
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
      publicUrl = `http://127.0.0.1:3001/products/${productSlug}/${filename}`;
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

module.exports = {
  getWebsite,
  listWebsites,
  saveWebsite,
  scanSlop,
  renderSiteHtml,
  getTuigloProducts,
  updateTuigloProduct,
  publishTuigloGit,
  generateKieAsset
};
