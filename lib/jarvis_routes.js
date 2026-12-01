// lib/jarvis_routes.js — Agentic OS Jarvis API: Telemetry, Voice (STT/TTS), Focus, Call Prep, Self-Writing Skills, Jarvis City
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { execFile } = require('child_process');

const SLUG_RE = /^[a-z0-9][a-z0-9_-]{1,60}$/;

function safeSlug(raw, fallback = 'item') {
  const s = String(raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return SLUG_RE.test(s) ? s : fallback;
}

function readJsonSafe(filePath, fallback) {
  try {
    if (fs.existsSync(filePath)) return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch { /* ignore corrupt file */ }
  return fallback;
}

function writeJsonSafe(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
}

function sampleCpuPercent() {
  const cpus = os.cpus() || [];
  let idle = 0, total = 0;
  for (const cpu of cpus) {
    const t = cpu.times || {};
    idle += t.idle || 0;
    total += (t.user || 0) + (t.nice || 0) + (t.sys || 0) + (t.irq || 0) + (t.idle || 0);
  }
  return { cores: cpus.length, model: cpus[0]?.model || 'CPU', idle, total };
}

function isAllowedLocalFolder(targetPath, allowedRoots) {
  if (!targetPath || typeof targetPath !== 'string') return false;
  const resolved = path.resolve(targetPath);
  return allowedRoots.some(root => {
    if (!root) return false;
    const base = path.resolve(root);
    return resolved === base || resolved.toLowerCase().startsWith((base + path.sep).toLowerCase());
  });
}

function parseJsonFromLlm(raw) {
  const txt = String(raw || '').trim();
  const fenced = txt.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = (fenced ? fenced[1] : txt).trim();
  try { return JSON.parse(candidate); } catch {}
  const firstBrace = candidate.indexOf('{');
  const lastBrace = candidate.lastIndexOf('}');
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    try { return JSON.parse(candidate.slice(firstBrace, lastBrace + 1)); } catch {}
  }
  return null;
}

function resolveLocalHermesExec(localHermesCmd) {
  if (!fs.existsSync(localHermesCmd)) return null;
  if (!/\.(?:cmd|bat)$/i.test(localHermesCmd)) {
    return { exe: localHermesCmd, prefixArgs: [] };
  }
  const exeCandidate = localHermesCmd.replace(/\.(?:cmd|bat)$/i, '.exe');
  if (fs.existsSync(exeCandidate)) {
    return { exe: exeCandidate, prefixArgs: [] };
  }
  try {
    const content = fs.readFileSync(localHermesCmd, 'utf8');
    const m = content.match(/"([^"]+?python[^"]*\.exe)"\s+-I\s+-c\s+"([^"]+)"/i);
    if (m && fs.existsSync(m[1])) {
      return { exe: m[1], prefixArgs: ['-I', '-c', m[2]] };
    }
  } catch { /* fall through */ }
  return null;
}

function buildLocalBrainContext(searchSecondBrain, query) {
  if (typeof searchSecondBrain !== 'function' || !query) return '';
  try {
    const matches = searchSecondBrain(query, 4) || [];
    if (!matches.length) return '';
    const snippets = matches.map(m => `[Source: ${m.source} | Note: ${m.title}]: ${String(m.summary || '').slice(0, 600)}`).join('\n');
    return `\n\n[AI OS Second Brain Context for Issa]:\n${snippets}\n[End AI OS Context]\n`;
  } catch {
    return '';
  }
}

module.exports = function mountJarvisRoutes(app, deps) {
  const {
    root,
    brainStaticDir,
    skillsLocalDir,
    aiOsDir,
    eaDir,
    voiceService,
    searchSecondBrain,
    getSecondBrainGraph,
    getBrainIndexState,
    askBrain,
    refreshSkillsCache,
    getN8nSnapshot,
    log,
    logStage = () => {},
  } = deps;

  const dataDir = process.env.JARVIS_DATA_DIR || path.join(root, 'data');
  const stateFile = path.join(dataDir, 'jarvis-state.json');
  const draftsFile = path.join(dataDir, 'jarvis-drafts.json');
  const briefingsDir = path.join(dataDir, 'jarvis-briefings');
  const allowedWorkspaceRoots = [root, 'C:\\Bureau', aiOsDir, eaDir].filter(Boolean);
  const localHermesCmd = path.join(
    process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'),
    'hermes', 'bin', 'hermes.cmd'
  );

  let prevCpu = sampleCpuPercent();
  let focusState = readJsonSafe(stateFile, {
    active: false,
    target: '',
    lockedView: 'home',
    durationMin: 30,
    startedAt: null,
    endsAt: null,
    drifts: 0,
    driftLog: [],
  });

  function persistFocus() {
    writeJsonSafe(stateFile, focusState);
  }

  function currentFocusSnapshot() {
    if (focusState.active && focusState.endsAt && Date.now() >= focusState.endsAt) {
      focusState.active = false;
      persistFocus();
    }
    const remainingSec = focusState.active && focusState.endsAt
      ? Math.max(0, Math.round((focusState.endsAt - Date.now()) / 1000))
      : 0;
    return { ...focusState, remainingSec };
  }

  function readNotesMap() {
    return readJsonSafe(path.join(brainStaticDir, 'data', 'notes.json'), {});
  }

  // 1. Live System Telemetry & Voice Readiness
  app.get('/api/jarvis/status', async (req, res) => {
    const nowCpu = sampleCpuPercent();
    const dTotal = nowCpu.total - prevCpu.total;
    const dIdle = nowCpu.idle - prevCpu.idle;
    const cpuPct = dTotal > 0 ? Math.max(1, Math.min(100, Math.round(((dTotal - dIdle) / dTotal) * 100))) : 0;
    prevCpu = nowCpu;

    const totalMem = os.totalmem();
    const freeMem = os.freemem();
    const usedMemPct = totalMem > 0 ? Math.round(((totalMem - freeMem) / totalMem) * 100) : 0;
    const voiceCaps = await voiceService.getCapabilities(req.query.fresh === '1');
    const graph = getSecondBrainGraph();

    res.json({
      ok: true,
      system: {
        hostname: os.hostname(),
        platform: process.platform,
        cpuCores: nowCpu.cores,
        cpuModel: nowCpu.model,
        cpuPercent: cpuPct,
        memTotalGb: +(totalMem / (1024 ** 3)).toFixed(1),
        memFreeGb: +(freeMem / (1024 ** 3)).toFixed(1),
        memUsedPct: usedMemPct,
        uptimeSec: Math.round(os.uptime()),
      },
      voice: voiceCaps,
      focus: currentFocusSnapshot(),
      localHermesInstalled: fs.existsSync(localHermesCmd),
      brainNodesCount: graph?.nodes?.length || 0,
      draftsCount: readJsonSafe(draftsFile, []).length,
    });
  });

  // 2. List Voices (Auto/Local SAPI / ElevenLabs / HeyGen / Edge)
  app.get('/api/jarvis/voices', async (req, res) => {
    const provider = String(req.query.provider || 'auto').toLowerCase();
    const overrideKey = provider === 'elevenlabs'
      ? req.get('x-elevenlabs-api-key')
      : provider === 'heygen'
        ? req.get('x-heygen-api-key')
        : '';
    try {
      const voices = await voiceService.listVoices(provider, overrideKey);
      res.json({ ok: true, provider, voices });
    } catch (err) {
      res.status(400).json({ ok: false, provider, error: err.message });
    }
  });

  // 3. Speech-to-Text (Local faster-whisper)
  app.post('/api/jarvis/timing', (req, res) => {
    const { stage, durationMs } = req.body || {};
    if (!['capture_finished', 'audio_started'].includes(stage) || !Number.isInteger(durationMs) || durationMs < 0 || durationMs > 120000) {
      return res.status(400).json({ ok: false, error: 'Invalid timing.' });
    }
    logStage('voice.' + stage, 'browserMs=' + durationMs);
    return res.sendStatus(204);
  });

  app.post('/api/jarvis/stt', async (req, res) => {
    const { audioBase64, mimeType, model = 'tiny', language } = req.body || {};
    const ac = new AbortController();
    res.on('close', () => { if (!res.writableEnded) ac.abort(); });
    logStage('voice.stt.start');
    try {
      const result = await voiceService.transcribeBase64({ audioBase64, mimeType, model, language, signal: ac.signal });
      log({ skill: 'jarvis_stt', model: `faster-whisper:${model || 'base'}`, status: 'done', detail: `chars=${String(result.text || '').length}` });
      logStage('voice.stt.done', 'workerMs=' + (result.elapsedMs ?? 'unknown'));
      res.json(result);
    } catch (err) {
      if (ac.signal.aborted) {
        logStage('voice.stt.cancelled');
        return;
      }
      log({ skill: 'jarvis_stt', model: 'faster-whisper', status: 'failed', detail: 'Transcription failed' });
      console.error('Voice transcription:', err.message);
      res.status(400).json({ ok: false, error: 'Could not transcribe this recording. Try again.' });
    }
  });

  // 3b. Wake-Word Engine Prepare (cache ~13 MB Sherpa ONNX KWS model) & Check
  app.post('/api/jarvis/wake/prepare', async (_req, res) => {
    try {
      const out = await voiceService.prepareSherpaWake();
      log({ skill: 'jarvis_wake_prepare', model: 'sherpa-onnx-kws', status: 'done', detail: out.dir || 'cached' });
      res.json(out);
    } catch (err) {
      log({ skill: 'jarvis_wake_prepare', model: 'sherpa-onnx-kws', status: 'failed', detail: err.message });
      res.status(500).json({ ok: false, error: err.message });
    }
  });

  app.post('/api/jarvis/wake/check', async (req, res) => {
    const { audioBase64, mimeType } = req.body || {};
    const ac = new AbortController();
    res.on('close', () => { if (!res.writableEnded) ac.abort(); });
    try {
      const out = await voiceService.checkWakeBase64({ audioBase64, mimeType, signal: ac.signal });
      res.json(out);
    } catch (err) {
      if (ac.signal.aborted) return;
      res.status(400).json({ ok: false, error: err.message });
    }
  });

  // 4. Text-to-Speech (Auto cascade: Local SAPI -> ElevenLabs -> HeyGen Free Last Fallback)
  app.post('/api/jarvis/tts', async (req, res) => {
    const { text, provider = 'auto', voiceId = '', modelId = '', language = '', rate = '+0%', allowFallback, save = false } = req.body || {};
    const apiKeys = {
      elevenlabs: req.get('x-elevenlabs-api-key') || '',
      heygen: req.get('x-heygen-api-key') || '',
    };
    const overrideKey = provider === 'elevenlabs'
      ? apiKeys.elevenlabs
      : provider === 'heygen'
        ? apiKeys.heygen
        : '';
    const ac = new AbortController();
    res.on('close', () => { if (!res.writableEnded) ac.abort(); });
    logStage('voice.tts.start');
    const effectiveFallback = allowFallback !== undefined ? !!allowFallback : !save;
    try {
      const out = await voiceService.synthesize({
        text,
        provider,
        voiceId,
        modelId,
        language,
        rate,
        apiKey: overrideKey,
        apiKeys,
        allowFallback: effectiveFallback,
        save: !!save,
        signal: ac.signal,
      });
      logStage('voice.tts.done', 'provider=' + out.provider);
      log({ skill: 'jarvis_tts', model: `${out.provider}:${out.voiceId}`, status: 'done', detail: `${out.bytes}B` });
      if (save) {
        return res.json({
          ok: true,
          provider: out.provider,
          fallbackFrom: out.fallbackFrom || '',
          voiceId: out.voiceId,
          mimeType: out.mimeType,
          bytes: out.bytes,
          url: out.savedUrl,
        });
      }
      res.set('Content-Type', out.mimeType);
      res.set('X-Jarvis-Provider', out.provider || provider);
      res.set('X-Jarvis-Voice', out.voiceId || '');
      res.set('Cache-Control', 'no-store');
      return res.send(out.buffer);
    } catch (err) {
      if (ac.signal.aborted) {
        logStage('voice.tts.cancelled');
        return;
      }
      console.error('Voice synthesis:', res.get('X-Request-ID'), err.message);
      log({ skill: 'jarvis_tts', model: String(provider), status: 'failed', detail: 'Voice could not be generated' });
      return res.status(400).json({ ok: false, error: 'Could not generate voice audio. Try another voice.' });
    }
  });

  // 5. Focus Lock (Get / Start / Drift / Stop)
  app.get('/api/jarvis/focus', (_req, res) => {
    res.json({ ok: true, focus: currentFocusSnapshot() });
  });

  app.post('/api/jarvis/focus', (req, res) => {
    const { action = 'start', target = 'Deep Work', lockedView = 'home', durationMin = 30, reason = '' } = req.body || {};
    if (action === 'stop') {
      const prev = currentFocusSnapshot();
      focusState = { ...focusState, active: false };
      persistFocus();
      log({ skill: 'jarvis_focus', model: prev.lockedView || 'home', status: 'done', detail: `Stopped "${prev.target}" · drifts=${prev.drifts}` });
      return res.json({ ok: true, focus: currentFocusSnapshot(), summary: `Focus session ended (${prev.drifts} drift${prev.drifts === 1 ? '' : 's'}).` });
    }
    if (action === 'drift') {
      if (!focusState.active) return res.json({ ok: true, focus: currentFocusSnapshot() });
      focusState.drifts = (focusState.drifts || 0) + 1;
      focusState.driftLog = [...(focusState.driftLog || []).slice(-19), {
        at: new Date().toISOString(),
        reason: String(reason || 'Tab/view switch').slice(0, 120),
      }];
      persistFocus();
      return res.json({ ok: true, focus: currentFocusSnapshot() });
    }
    const mins = Math.max(1, Math.min(180, Number(durationMin) || 30));
    const cleanTarget = String(target || 'Deep Work').trim().slice(0, 120);
    const cleanView = /^[a-z0-9_-]{1,40}$/i.test(String(lockedView || 'home')) ? String(lockedView) : 'home';
    focusState = {
      active: true,
      target: cleanTarget,
      lockedView: cleanView,
      durationMin: mins,
      startedAt: Date.now(),
      endsAt: Date.now() + mins * 60 * 1000,
      drifts: 0,
      driftLog: [],
    };
    persistFocus();
    log({ skill: 'jarvis_focus', model: cleanView, status: 'running', detail: `Locked ${mins}m on "${cleanTarget}"` });
    return res.json({ ok: true, focus: currentFocusSnapshot() });
  });

  // 6. Smart Jarvis Command Router (Call Prep, Safe Local Windows Actions, Local Hermes, Voice Chat)
  async function executeJarvisCommand(body, { onToken = null, onStatus = null, signal = null } = {}) {
    const { action = 'auto', prompt = '', topic = '', targetPath = '', url = '', profile = 'default', model = '', provider = 'deepseek', useBrain = true, allowFallback = true } = body || {};
    const cleanPrompt = String(prompt || topic || '').trim().slice(0, 4000);
    const strictFallback = allowFallback !== false;

    // A) Safe local folder/URL open
    if (action === 'open_folder') {
      const resolved = targetPath ? path.resolve(targetPath) : root;
      if (!isAllowedLocalFolder(resolved, allowedWorkspaceRoots) || !fs.existsSync(resolved)) {
        return { status: 400, payload: { ok: false, error: 'Path is not inside an allowed workspace directory or does not exist.' } };
      }
      execFile('explorer.exe', [resolved], { windowsHide: true }, () => {});
      log({ skill: 'jarvis_local', model: 'explorer', status: 'done', detail: resolved });
      return { status: 200, payload: { ok: true, action: 'open_folder', spokenReply: `Opened ${path.basename(resolved)} on your computer.`, path: resolved } };
    }

    if (action === 'open_url') {
      let parsedUrl;
      try { parsedUrl = new URL(String(url || '').trim()); } catch { parsedUrl = null; }
      if (!parsedUrl || !['http:', 'https:'].includes(parsedUrl.protocol) || parsedUrl.username || parsedUrl.password || /[\r\n\0]/.test(parsedUrl.href) || parsedUrl.href.length > 1000) {
        return { status: 400, payload: { ok: false, error: 'Only http:// or https:// URLs are allowed.' } };
      }
      if (process.platform === 'win32') {
        execFile('rundll32.exe', ['url.dll,FileProtocolHandler', parsedUrl.href], { windowsHide: true }, () => {});
      } else {
        execFile(process.platform === 'darwin' ? 'open' : 'xdg-open', [parsedUrl.href], { windowsHide: true }, () => {});
      }
      log({ skill: 'jarvis_local', model: 'browser', status: 'done', detail: parsedUrl.href.slice(0, 140) });
      return { status: 200, payload: { ok: true, action: 'open_url', spokenReply: 'Opening that page now.', url: parsedUrl.href } };
    }

    // B) Call-Prep Macro (Second Brain + Workflows + Briefing File + Optional Focus)
    const isCallPrep = action === 'call_prep' || /\b(prep|prepare)\b.*\b(call|meeting|client)\b/i.test(cleanPrompt);
    if (isCallPrep) {
      const queryTopic = (topic || cleanPrompt.replace(/^.*?(for|about|on)\s+/i, '').replace(/\b(call|meeting)\b/gi, '').trim() || 'Business Priorities').slice(0, 120);
      const matches = searchSecondBrain(queryTopic, 5);
      const contextText = matches.map(m => `- [${m.source}] ${m.title}: ${String(m.summary || '').slice(0, 500)}`).join('\n');
      const wfList = typeof getN8nSnapshot === 'function' ? (getN8nSnapshot() || []).slice(0, 6).map(w => `${w.name} (${w.active ? 'active' : 'paused'})`).join(', ') : '';

      const prepPrompt = [
        `Prepare Issa for a call/session about: "${queryTopic}".`,
        contextText ? `Second Brain notes:\n${contextText}` : 'No direct Second Brain notes matched; build a sharp structured agenda.',
        wfList ? `Active n8n automations: ${wfList}` : '',
        `Return concise Markdown with:\n1. **Spoken Summary** (2 plain conversational sentences to read aloud)\n2. **Call Agenda (30m)**\n3. **Key Context & Open Questions**`,
      ].filter(Boolean).join('\n\n');

      let output = '';
      let via = 'local-brain';
      try {
        const brainRes = await askBrain({ message: prepPrompt, profile, model, provider, useBrain: false, allowFallback: strictFallback, maxTurns: 3, timeoutMs: 25000, signal });
        output = brainRes.output;
        via = brainRes.via || 'hermes';
      } catch {
        output = `### Spoken Summary\nYour workspace is ready for ${queryTopic}. I pulled ${matches.length} matching Second Brain notes into your briefing.\n\n### Call Agenda (30m)\n- Align on goals and current blockers for **${queryTopic}**\n- Review latest context from Second Brain\n- Confirm concrete next steps and owner\n\n### Matched Notes\n${matches.map(m => `- **${m.title}** (${m.source})`).join('\n') || '- No matching notes found yet.'}`;
      }

      signal?.throwIfAborted();
      fs.mkdirSync(briefingsDir, { recursive: true });
      const fileName = `${new Date().toISOString().slice(0, 10)}-${safeSlug(queryTopic, 'call-prep')}.md`;
      const outPath = path.join(briefingsDir, fileName);
      fs.writeFileSync(outPath, `# Call Prep: ${queryTopic}\n\n${output}\n`, 'utf8');

      const spokenMatch = output.match(/Spoken Summary[^\n]*\n+([\s\S]*?)(?=\n#|\n\*\*|$)/i);
      const spokenReply = (spokenMatch ? spokenMatch[1] : output).replace(/[*#`>-]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 320);

      const suggestedView = /tuiglo|website|store|friszita|landing/i.test(queryTopic) ? 'websites'
        : /workflow|n8n|automation/i.test(queryTopic) ? 'workflows'
          : 'brain';

      log({ skill: 'jarvis_call_prep', model: via, status: 'done', detail: `${queryTopic} -> ${fileName}` });
      return {
        status: 200,
        payload: {
          ok: true,
          action: 'call_prep',
          topic: queryTopic,
          via,
          spokenReply,
          markdown: output,
          briefingPath: outPath,
          matchedNotes: matches.map(m => ({ id: m.id, title: m.title, source: m.source })),
          suggestedView,
        },
      };
    }

    // C) Local Windows Hermes (explicit local execution mode)
    if (action === 'local_hermes') {
      if (!cleanPrompt) return { status: 400, payload: { ok: false, error: 'Prompt is required.' } };
      if (!fs.existsSync(localHermesCmd)) {
        return { status: 404, payload: { ok: false, error: 'Local Windows hermes.cmd was not found.' } };
      }
      const execSpec = resolveLocalHermesExec(localHermesCmd);
      if (!execSpec) {
        return { status: 500, payload: { ok: false, error: 'Local Windows Hermes launcher could not be resolved safely without a shell.' } };
      }
      if (signal?.aborted) return { status: 499, payload: { ok: false, error: 'Request cancelled.' } };
      const brainContext = useBrain !== false ? buildLocalBrainContext(searchSecondBrain, cleanPrompt) : '';
      const groundedPrompt = brainContext ? `${cleanPrompt}${brainContext}` : cleanPrompt;
      const args = [...execSpec.prefixArgs, 'chat', '-q', groundedPrompt, '--cli', '-Q', '--max-turns', '8'];
      if (profile && profile !== 'default' && /^[a-z0-9._-]+$/i.test(profile)) {
        args.push('--profile', profile);
      }
      if (provider && /^[a-z0-9._-]+$/i.test(provider) && !['openai-codex', 'local_hermes', 'local-hermes'].includes(provider)) {
        args.push('--provider', provider);
      }
      if (model && /^[a-z0-9._\/:-]+$/i.test(model)) {
        args.push('-m', model);
      }
      return await new Promise((resolve) => {
        execFile(execSpec.exe, args, { windowsHide: true, timeout: 60000, maxBuffer: 1024 * 1024, signal }, async (err, stdout, stderr) => {
          if (signal?.aborted) {
            return resolve({ status: 499, payload: { ok: false, error: 'Request cancelled.' } });
          }
          const rawErr = String(stderr || stdout || (err ? err.message : '')).trim();
          if (err) {
            if (strictFallback && body?.allowFallback === true && /No access token found|re-authenticate|Nous Portal/i.test(rawErr)) {
              try {
                const fb = await askBrain({ message: cleanPrompt, profile, model, provider: 'openrouter', useBrain, allowFallback: true, maxTurns: 6, timeoutMs: 25000, onToken, onStatus, signal });
                log({ skill: 'jarvis_local_hermes', model: `fallback:${fb.via}`, status: 'done', detail: `chars=${String(fb.output || '').length}` });
                return resolve({
                  status: 200,
                  payload: {
                    ok: true,
                    action: 'local_hermes',
                    via: `${fb.via} (local Hermes unauthenticated)`,
                    fallback: true,
                    model: fb.model || '',
                    output: fb.output,
                    spokenReply: String(fb.output || '').slice(0, 360),
                  },
                });
              } catch {}
            }
            log({ skill: 'jarvis_local_hermes', model: 'local-hermes', status: 'failed', detail: 'Local Hermes process failed' });
            console.error('Local Hermes:', rawErr.slice(0, 400));
            const authHint = /No access token found|re-authenticate|Nous Portal/i.test(rawErr)
              ? 'Local Hermes is not authenticated. Sign in to Local Hermes or enable cloud fallback explicitly.'
              : 'Local Hermes could not complete this reply.';
            return resolve({ status: 502, payload: { ok: false, error: authHint } });
          }
          const out = String(stdout || '').trim();
          if (typeof onToken === 'function' && out) onToken(out);
          log({ skill: 'jarvis_local_hermes', model: 'local-hermes', status: 'done', detail: `grounded=${!!brainContext} chars=${out.length}` });
          return resolve({ status: 200, payload: { ok: true, action: 'local_hermes', via: 'local-hermes', grounded: !!brainContext, output: out, spokenReply: out.slice(0, 360) } });
        });
      });
    }

    // D) Standard Voice Chat Turn (via Hermes VPS GPT-6.2 Sol, DeepSeek Direct, or OpenRouter + Second Brain)
    if (!cleanPrompt) return { status: 400, payload: { ok: false, error: 'Empty command prompt.' } };
    const voiceStyled = `[Voice Mode — reply directly and concisely so your answer sounds natural spoken aloud; put full details concisely in plain text]\n${cleanPrompt}`;
    if (typeof onStatus === 'function') onStatus('connecting', `Connecting to ${provider || 'hermes'} (${model || 'gpt-6.2-sol'})…`);
    const brainRes = await askBrain({ message: voiceStyled, profile, model, provider, useBrain, allowFallback: strictFallback, voice: true, onToken, onStatus, signal });
    return {
      status: 200,
      payload: {
        ok: true,
        action: 'chat',
        via: brainRes.via || 'hermes',
        model: brainRes.model || '',
        fallback: !!brainRes.fallback,
        output: brainRes.output,
        spokenReply: String(brainRes.output || '').replace(/```[\s\S]*?```/g, ' Code block ready on screen. ').replace(/[*#`>-]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 500),
      },
    };
  }

  app.post('/api/jarvis/command', async (req, res) => {
    try {
      const result = await executeJarvisCommand(req.body);
      return res.status(result.status).json(result.payload);
    } catch (err) {
      log({ skill: 'jarvis_command', model: String(req.body?.action || 'auto'), status: 'failed', detail: err.message });
      return res.status(502).json({ ok: false, error: err.message });
    }
  });

  app.post('/api/jarvis/command/stream', async (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    if (typeof res.flushHeaders === 'function') res.flushHeaders();

    const sendSse = (event, data) => {
      if (res.writableEnded || res.destroyed) return;
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    const ac = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) ac.abort();
    });

    const startedAt = Date.now();
    let streamedChunks = 0;
    try {
      const result = await executeJarvisCommand(req.body, {
        signal: ac.signal,
        onStatus: (stage, label) => logStage('jarvis.' + stage, label),
        onToken: (text) => {
          if (!text) return;
          if (streamedChunks++ === 0) logStage('jarvis.first_token');
          sendSse('token', { text });
        },
      });
      if (result.status >= 400 || !result.payload?.ok) {
        sendSse('error', { ok: false, status: result.status, error: result.payload?.error || 'Command failed' });
      } else {
        const finalText = String(result.payload.markdown || result.payload.output || result.payload.spokenReply || '');
        if (streamedChunks === 0 && finalText) sendSse('token', { text: finalText });
        if (result.payload.action === 'chat') {
          log({ skill: 'jarvis_command_stream', model: result.payload.model || 'jarvis', status: 'done', detail: 'Reply completed' });
        }
        sendSse('done', { ...result.payload, elapsedMs: Date.now() - startedAt });
      }
    } catch (err) {
      if (!ac.signal.aborted) {
        console.error('Jarvis command:', res.get('X-Request-ID'), err.message);
        log({ skill: 'jarvis_command_stream', model: 'jarvis', status: 'failed', detail: 'Reply could not be completed' });
        sendSse('error', { ok: false, error: 'Could not finish this reply. Try again.', requestId: res.get('X-Request-ID') });
      }
    } finally {
      logStage(ac.signal.aborted ? 'jarvis.cancelled' : 'jarvis.finished', 'chunks=' + streamedChunks);
      if (!res.writableEnded) res.end();
    }
  });

  // 7. Self-Writing Skills (Generate -> Sandbox Test -> Save)
  app.post('/api/jarvis/skills/generate', async (req, res) => {
    const description = String(req.body?.description || '').trim().slice(0, 1200);
    if (!description) return res.status(400).json({ ok: false, error: 'Describe the skill in one or more sentences.' });

    const genPrompt = [
      `Create an Agentic OS skill for this request: "${description}"`,
      `Return ONLY valid JSON with keys:`,
      `- "slug": lowercase kebab-case identifier (2-4 words, letters/numbers/dashes only)`,
      `- "title": short human title`,
      `- "description": 1-sentence summary`,
      `- "sampleInput": a realistic example input string to test this skill in a sandbox`,
      `- "skillMarkdown": complete SKILL.md content starting with YAML frontmatter (---\\nname: <slug>\\ndescription: <description>\\n---) followed by clear instructions, steps, output format, and safety rules.`,
    ].join('\n');

    try {
      const brainRes = await askBrain({
        message: genPrompt,
        profile: req.body?.profile || 'default',
        model: req.body?.model || '',
        provider: req.body?.provider || '',
        useBrain: false,
        maxTurns: 3,
        timeoutMs: 25000,
      });
      const parsed = parseJsonFromLlm(brainRes.output);
      const slug = safeSlug(parsed?.slug || description.split(/\s+/).slice(0, 3).join('-'), 'custom-skill');
      const title = String(parsed?.title || slug.replace(/-/g, ' ')).trim();
      const desc = String(parsed?.description || description).trim();
      const sampleInput = String(parsed?.sampleInput || `Test run for: ${description}`).trim();
      const skillMarkdown = String(parsed?.skillMarkdown || `---\nname: ${slug}\ndescription: ${desc}\n---\n\n# ${title}\n\n## Goal\n${description}\n\n## Steps\n1. Inspect the provided input carefully.\n2. Apply clear, structured reasoning and concise formatting.\n3. Verify all details before replying.\n`).trim();

      log({ skill: 'jarvis_skill_gen', model: brainRes.via || 'brain', status: 'done', detail: slug });
      res.json({ ok: true, slug, title, description: desc, sampleInput, skillMarkdown, via: brainRes.via || 'hermes' });
    } catch (err) {
      log({ skill: 'jarvis_skill_gen', model: 'generate', status: 'failed', detail: err.message });
      res.status(502).json({ ok: false, error: err.message });
    }
  });

  app.post('/api/jarvis/skills/test', async (req, res) => {
    const skillMarkdown = String(req.body?.skillMarkdown || '').trim().slice(0, 8000);
    const sampleInput = String(req.body?.sampleInput || '').trim().slice(0, 2000);
    if (!skillMarkdown) return res.status(400).json({ ok: false, error: 'skillMarkdown is required.' });

    const testPrompt = [
      `[SANDBOX DRY-RUN — Do NOT modify files, run shell commands, or send external messages. Only produce the simulated skill output.]`,
      `Skill Definition:\n${skillMarkdown}`,
      `Sample Input:\n${sampleInput || '(default sample)'}`,
    ].join('\n\n');

    try {
      const brainRes = await askBrain({
        message: testPrompt,
        profile: req.body?.profile || 'default',
        model: req.body?.model || '',
        provider: req.body?.provider || '',
        useBrain: false,
        maxTurns: 3,
        timeoutMs: 25000,
      });
      log({ skill: 'jarvis_skill_test', model: brainRes.via || 'sandbox', status: 'done', detail: sampleInput.slice(0, 120) });
      res.json({ ok: true, output: brainRes.output, via: brainRes.via || 'hermes' });
    } catch (err) {
      res.status(502).json({ ok: false, error: err.message });
    }
  });

  app.post('/api/jarvis/skills/save', (req, res) => {
    const rawSlug = typeof req.body?.slug === 'string' ? req.body.slug.trim() : '';
    const skillMarkdown = String(req.body?.skillMarkdown || '').trim();
    const overwrite = !!req.body?.overwrite;
    if (!rawSlug || !SLUG_RE.test(rawSlug)) {
      return res.status(400).json({ ok: false, error: 'Invalid slug. Use lowercase letters, numbers, and dashes (2-60 chars).' });
    }
    const slug = rawSlug;
    if (!skillMarkdown || skillMarkdown.length > 50000) {
      return res.status(400).json({ ok: false, error: 'Invalid skillMarkdown length.' });
    }
    const targetDir = path.join(skillsLocalDir, slug);
    const targetFile = path.join(targetDir, 'SKILL.md');
    if (fs.existsSync(targetFile) && !overwrite) {
      return res.status(409).json({ ok: false, error: `Skill "${slug}" already exists. Enable overwrite or pick a new slug.` });
    }
    fs.mkdirSync(targetDir, { recursive: true });
    fs.writeFileSync(targetFile, skillMarkdown + '\n', 'utf8');
    if (typeof refreshSkillsCache === 'function') refreshSkillsCache(true);
    log({ skill: 'jarvis_skill_save', model: 'local', status: 'done', detail: `Saved ./skills/${slug}/SKILL.md` });
    res.json({ ok: true, slug, path: targetFile });
  });

  // 8. 3D Jarvis City Business Radar (Real Second Brain + Workflows + Draft Review Queue)
  app.get('/api/jarvis/city', (_req, res) => {
    const g = getSecondBrainGraph();
    if (!g || !Array.isArray(g.nodes)) {
      return res.json({ ok: true, indexState: 'missing', towers: [], summary: { total: 0, activeCount: 0, coolingCount: 0, quietCount: 0 }, drafts: readJsonSafe(draftsFile, []) });
    }
    const sourceLabels = Object.fromEntries((g.sources || []).map(s => [s.id, s.label || s.short || s.id]));
    const allTowers = g.nodes
      .map(n => {
        const ageDays = Number.isFinite(n.ageDays) ? n.ageDays : 30;
        const flags = Array.isArray(n.flags) ? n.flags : [];
        const status = (ageDays > 45 || flags.includes('stale') || flags.includes('orphan')) ? 'quiet'
          : ageDays > 14 ? 'cooling'
            : 'active';
        const score = (n.degree || 0) * 12 + Math.min(40, Math.round((n.words || 100) / 80)) + (status === 'quiet' ? 10 : 0);
        return {
          id: n.id,
          title: n.title || n.slug || n.id,
          source: n.source,
          sourceLabel: sourceLabels[n.source] || n.source,
          kind: n.kind || 'note',
          summary: String(n.summary || '').slice(0, 260),
          words: n.words || 0,
          degree: n.degree || 0,
          ageDays,
          flags,
          tags: n.tags || [],
          path: n.path || '',
          status,
          height: Math.max(18, Math.min(100, 18 + Math.round(score * 0.65))),
          score,
        };
      })
      .sort((a, b) => (b.degree * 10 + b.words * 0.01) - (a.degree * 10 + a.words * 0.01));

    // Keep a balanced skyline across active, cooling, and quiet nodes (max 42)
    const activeSlice = allTowers.filter(t => t.status === 'active').slice(0, 14);
    const coolingSlice = allTowers.filter(t => t.status === 'cooling').slice(0, 14);
    const pickedIds = new Set([...activeSlice, ...coolingSlice].map(t => t.id));
    const restSlice = allTowers.filter(t => !pickedIds.has(t.id)).slice(0, 42 - pickedIds.size);
    const towers = [...activeSlice, ...coolingSlice, ...restSlice];

    const activeCount = towers.filter(t => t.status === 'active').length;
    const coolingCount = towers.filter(t => t.status === 'cooling').length;
    const quietCount = towers.filter(t => t.status === 'quiet').length;
    const drafts = readJsonSafe(draftsFile, []);

    res.json({
      ok: true,
      indexState: getBrainIndexState?.() || 'current',
      towers,
      summary: { total: towers.length, totalNodes: g.nodes.length, activeCount, coolingCount, quietCount, draftsCount: drafts.length },
      drafts: drafts.slice(-20).reverse(),
    });
  });

  app.post('/api/jarvis/city/draft', async (req, res) => {
    const nodeId = String(req.body?.nodeId || '').trim();
    const g = getSecondBrainGraph();
    const node = g?.nodes?.find(n => n.id === nodeId);
    if (!node) return res.status(404).json({ ok: false, error: 'Node not found in Second Brain.' });

    const notes = readNotesMap();
    const body = String(notes[node.id]?.markdown || node.summary || '').slice(0, 2200);
    const draftPrompt = [
      `This project/knowledge node in Issa's Second Brain hasn't been touched in ${node.ageDays ?? '?'} days.`,
      `Title: ${node.title}`,
      `Source: ${node.source} | Path: ${node.path}`,
      `Content excerpt:\n${body}`,
      `Write a brief, actionable follow-up / review draft (3-5 bullets max: why it matters now, one concrete action or outreach draft, and what to verify). Keep it practical.`,
    ].join('\n\n');

    let draftText = '';
    let via = 'local-summary';
    try {
      const brainRes = await askBrain({
        message: draftPrompt,
        profile: req.body?.profile || 'default',
        model: req.body?.model || '',
        provider: req.body?.provider || '',
        useBrain: false,
        maxTurns: 3,
        timeoutMs: 25000,
      });
      draftText = brainRes.output;
      via = brainRes.via || 'hermes';
    } catch {
      draftText = `- **Review:** ${node.title} (${node.ageDays ?? '?'}d since last update)\n- **Next Action:** Revisit ${node.path || node.title} and confirm current priorities or archive stale items.`;
    }

    const drafts = readJsonSafe(draftsFile, []);
    const item = {
      id: crypto.randomUUID(),
      nodeId: node.id,
      title: node.title,
      source: node.source,
      ageDays: node.ageDays ?? 0,
      via,
      draft: draftText,
      status: 'pending_review',
      createdAt: new Date().toISOString(),
    };
    drafts.push(item);
    writeJsonSafe(draftsFile, drafts.slice(-50));
    log({ skill: 'jarvis_city_draft', model: via, status: 'done', detail: node.title.slice(0, 120) });
    res.json({ ok: true, draft: item });
  });

  app.delete('/api/jarvis/city/drafts/:id', (req, res) => {
    const id = req.params.id;
    const drafts = readJsonSafe(draftsFile, []);
    const next = drafts.filter(d => d.id !== id);
    writeJsonSafe(draftsFile, next);
    res.json({ ok: true, remaining: next.length });
  });

  return { currentFocusSnapshot };
};
