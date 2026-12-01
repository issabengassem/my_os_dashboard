/* public/jarvis.js — Agentic OS Jarvis Voice Core, Focus Lock, Self-Writing Skills & 3D Jarvis City */
(function () {
  const _savedProv = localStorage.getItem('jarvis_tts_provider');
  const VALID_BRAIN_MODES = new Set(['deepseek', 'nvidia-direct-super', 'nvidia-direct-ultra', 'nvidia-free', 'openrouter', 'hermes', 'local-hermes']);
  const _savedBrain = localStorage.getItem('jarvis_brain_mode');
  const J = {
    state: 'idle', // idle | wake | listening | thinking | speaking
    ttsProvider: (_savedProv && _savedProv !== 'kie-elevenlabs') ? _savedProv : 'auto',
    ttsVoice: localStorage.getItem('jarvis_tts_voice') || 'Microsoft David Desktop',
    sttMode: localStorage.getItem('jarvis_stt_mode') || 'whisper', // whisper | browser
    brainMode: (_savedBrain && VALID_BRAIN_MODES.has(_savedBrain)) ? _savedBrain : 'deepseek',
    autoSpeakChat: localStorage.getItem('jarvis_chat_autospeak') === '1',
    wakeActive: false,
    conversationActive: false,
    recording: false,
    audioCtx: null,
    analyser: null,
    micStream: null,
    mediaRecorder: null,
    audioChunks: [],
    currentAudio: null,
    currentAudioUrl: null,
    energyLevel: 0,
    focus: null,
    focusTick: null,
    lastDriftAt: 0,
    cityTowers: [],
    cityIndexState: null,
    cityLoadFailed: false,
    cityFilter: 'all',
    citySelected: null,
    cityHover: null,
    cityHitBoxes: [],
    lastSkillDraft: null,
    voicesByProvider: {},
    wakeCooldownUntil: 0,
    armedForCommandUntil: 0,
    speechActiveSince: 0,
    silenceSince: 0,
    vadLoopId: null,
  };

  function el(id) { return document.getElementById(id); }

  function jarvisHeaders(extra = {}) {
    const h = { ...extra };
    const token = typeof dashToken !== 'undefined' && dashToken ? dashToken : localStorage.getItem('dash_token') || '';
    if (token) h['x-dash-token'] = token;
    const elKey = localStorage.getItem('elevenlabs_api_key');
    const hgKey = localStorage.getItem('heygen_api_key');
    if (elKey) h['x-elevenlabs-api-key'] = elKey;
    if (hgKey) h['x-heygen-api-key'] = hgKey;
    return h;
  }

  async function jFetch(url, opts = {}) {
    const headers = jarvisHeaders(opts.headers || {});
    return fetch(url, { ...opts, headers });
  }

  function recordVoiceTiming(requestId, stage, durationMs) {
    jFetch('/api/jarvis/timing', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-request-id': requestId },
      body: JSON.stringify({ stage, durationMs: Math.round(durationMs) }),
    }).catch(() => {});
  }

  function syncMicTargetUi(nextState) {
    const map = {
      jarvis: el('jarvisMicBtn'),
      chats: el('chatMicBtn'),
      'skill-gen': el('skillMicBtn'),
    };
    const isListening = nextState === 'listening';
    const isThinking = nextState === 'thinking' && !!J.activeMicContext;
    Object.entries(map).forEach(([ctx, btn]) => {
      if (!btn) return;
      const activeForCtx = !J.activeMicContext || J.activeMicContext === ctx;
      btn.classList.toggle('on', isListening && activeForCtx);
      btn.classList.toggle('mic-listening', isListening && activeForCtx);
      btn.classList.toggle('mic-thinking', isThinking && J.activeMicContext === ctx);
    });
    const chatInp = el('chatInput');
    if (chatInp) {
      if (isListening && J.activeMicContext === 'chats') {
        if (!chatInp.dataset.savedPlaceholder) chatInp.dataset.savedPlaceholder = chatInp.placeholder || 'Message Hermes…';
        chatInp.placeholder = 'Listening… speak now (click mic to stop)';
      } else if (isThinking && J.activeMicContext === 'chats') {
        if (!chatInp.dataset.savedPlaceholder) chatInp.dataset.savedPlaceholder = chatInp.placeholder || 'Message Hermes…';
        chatInp.placeholder = 'Transcribing speech…';
      } else if (chatInp.dataset.savedPlaceholder) {
        chatInp.placeholder = chatInp.dataset.savedPlaceholder;
        delete chatInp.dataset.savedPlaceholder;
      }
    }
  }

  function setJarvisState(nextState) {
    J.state = nextState;
    const colors = {
      idle: { text: '#38bdf8', badge: 'Standby' },
      wake: { text: '#f43f5e', badge: 'Standby' },
      listening: { text: '#fb7185', badge: 'Listening' },
      thinking: { text: '#e8b73a', badge: 'Thinking' },
      speaking: { text: '#10b981', badge: 'Speaking' },
    };
    const cfg = colors[nextState] || colors.idle;
    if (el('jarvisStateBadge')) {
      el('jarvisStateBadge').textContent = cfg.badge;
      el('jarvisStateBadge').style.color = cfg.text;
      el('jarvisStateBadge').style.borderColor = cfg.text + '55';
    }
    if (el('chatVoiceDot')) {
      el('chatVoiceDot').style.background = cfg.text;
      el('chatVoiceDot').style.boxShadow = `0 0 10px ${cfg.text}`;
    }
    if (el('jarvisTopDot')) {
      el('jarvisTopDot').style.background = cfg.text;
      el('jarvisTopDot').style.boxShadow = `0 0 8px ${cfg.text}`;
    }
    syncMicTargetUi(nextState);
    const wakeBtn = el('jarvisWakeBtn');
    if (wakeBtn) wakeBtn.classList.toggle('on', J.wakeActive);
  }

  // ---- Reactor Canvas Animation ----
  function startReactorLoop() {
    let phase = 0;
    let frameId;
    const reactor = el('jarvisReactorCanvas');
    if (!reactor) return;
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
    function frame() {
      phase += J.state === 'thinking' ? 0.08 : J.state === 'speaking' ? 0.06 : 0.025;
      const canvas = el('jarvisReactorCanvas');
      if (canvas && canvas.offsetParent !== null) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const w = canvas.clientWidth || 220;
        const h = canvas.clientHeight || 220;
        if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
          canvas.width = w * dpr;
          canvas.height = h * dpr;
        }
        const ctx = canvas.getContext('2d');
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, w, h);

        const cx = w / 2, cy = h / 2, baseR = Math.min(w, h) * 0.31;
        const palette = {
          idle: [56, 189, 248],
          wake: [244, 63, 94],
          listening: [251, 113, 133],
          thinking: [232, 183, 58],
          speaking: [16, 185, 129],
        }[J.state] || [56, 189, 248];
        const rgb = palette.join(',');
        const pulse = J.state === 'idle' ? Math.sin(phase) * 2 : J.energyLevel * 18 + Math.sin(phase * 2) * 3;

        // Ambient glow
        const grad = ctx.createRadialGradient(cx, cy, baseR * 0.2, cx, cy, baseR * 1.65 + pulse);
        grad.addColorStop(0, `rgba(${rgb}, 0.35)`);
        grad.addColorStop(0.55, `rgba(${rgb}, 0.12)`);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cx, cy, baseR * 1.65 + pulse, 0, Math.PI * 2);
        ctx.fill();

        // Outer segmented ring
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(phase * (J.state === 'thinking' ? 1.8 : 0.4));
        const segments = 24;
        for (let i = 0; i < segments; i++) {
          const a = (i / segments) * Math.PI * 2;
          const amp = (J.state === 'speaking' || J.state === 'listening')
            ? (0.3 + J.energyLevel * 1.1 * (0.6 + 0.4 * Math.sin(phase * 4 + i)))
            : 0.45;
          ctx.strokeStyle = `rgba(${rgb}, ${0.35 + 0.55 * (i % 3 === 0 ? 1 : 0.5)})`;
          ctx.lineWidth = i % 3 === 0 ? 3 : 1.5;
          ctx.beginPath();
          ctx.arc(0, 0, baseR + 14 + amp * 10, a, a + 0.14);
          ctx.stroke();
        }
        ctx.restore();

        // Inner core ring
        ctx.strokeStyle = `rgba(${rgb}, 0.9)`;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(cx, cy, baseR + pulse * 0.35, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = `rgba(${rgb}, 0.16)`;
        ctx.beginPath();
        ctx.arc(cx, cy, baseR * 0.72 + pulse * 0.2, 0, Math.PI * 2);
        ctx.fill();
      }
      frameId = requestAnimationFrame(frame);
    }
    let visible = false;
    function syncAnimation() {
      if (visible && !document.hidden && !reducedMotion.matches) {
        if (frameId === undefined) frameId = requestAnimationFrame(frame);
      } else if (frameId !== undefined) {
        cancelAnimationFrame(frameId);
        frameId = undefined;
      }
    }
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      syncAnimation();
    }).observe(reactor);
    document.addEventListener('visibilitychange', syncAnimation);
    reducedMotion.addEventListener('change', syncAnimation);
  }

  // ---- Audio Playback / TTS ----
  window.stopJarvisAudio = function () {
    J.speakSeq = (J.speakSeq || 0) + 1;
    J.finishPlayback?.();
    if (J.ttsAbort) {
      try { J.ttsAbort.abort(); } catch {}
      J.ttsAbort = null;
    }
    if (J.currentAudio) {
      try { J.currentAudio.pause(); J.currentAudio.src = ''; } catch {}
      J.currentAudio = null;
    }
    if (J.currentAudioUrl) {
      try { URL.revokeObjectURL(J.currentAudioUrl); } catch {}
      J.currentAudioUrl = null;
    }
    try { window.speechSynthesis && window.speechSynthesis.cancel(); } catch {}
    J.energyLevel = 0;
    if (J.state === 'speaking') setJarvisState(J.wakeActive ? 'wake' : 'idle');
  };

  window.stopJarvisVoice = function () {
    J.conversationActive = false;
    J.turn?.abort();
    J.capture?.abort();
    J.capture = null;
    J.activeMicContext = null;
    const recognition = J.recognition;
    J.recognition = null;
    recognition?.abort();
    if (J.wakeActive) {
      J.wakeActive = false;
      stopWakeMonitor();
      const wakeButton = el('jarvisWakeBtn');
      if (wakeButton) wakeButton.textContent = 'Wake Word';
    }
    releaseMicStream();
    window.stopJarvisAudio();
    window.abortOperatorChat?.();
    setJarvisState('idle');
  };

  window.speakJarvisText = async function (text, overrideOpts = {}) {
    const clean = String(text || '').replace(/```[\s\S]*?```/g, ' Code snippet ready. ').replace(/[*#`>-]/g, ' ').replace(/\s+/g, ' ').trim();
    if (!clean) return;
    window.stopJarvisAudio();
    const mySeq = J.speakSeq || 1;

    const provider = overrideOpts.provider || J.ttsProvider || 'auto';
    const voiceId = overrideOpts.voiceId || J.ttsVoice || '';

    if (provider === 'browser' && 'speechSynthesis' in window) {
      setJarvisState('speaking');
      const u = new SpeechSynthesisUtterance(clean.slice(0, 1200));
      u.onend = () => { J.energyLevel = 0; setJarvisState(J.conversationActive ? 'thinking' : J.wakeActive ? 'wake' : 'idle'); };
      u.onerror = () => { J.energyLevel = 0; setJarvisState(J.conversationActive ? 'thinking' : J.wakeActive ? 'wake' : 'idle'); };
      J.energyLevel = 0.45;
      window.speechSynthesis.speak(u);
      return;
    }

    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    J.ttsAbort = ctrl;
    try {
      setJarvisState('thinking');
      const synthesisStarted = performance.now();
      const resp = await jFetch('/api/jarvis/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(overrideOpts.requestId ? { 'x-request-id': overrideOpts.requestId } : {}) },
        signal: ctrl ? ctrl.signal : undefined,
        body: JSON.stringify({ text: clean.slice(0, 2000), provider, voiceId, allowFallback: true }),
      });
      if (mySeq !== J.speakSeq) return;
      if (!resp.ok) {
        let msg = `HTTP ${resp.status}`;
        try { const err = await resp.json(); msg = err.error || msg; } catch {}
        throw new Error(msg);
      }
      const blob = await resp.blob();
      if (mySeq !== J.speakSeq) return;
      const url = URL.createObjectURL(blob);
      J.currentAudioUrl = url;
      const audio = new Audio(url);
      J.currentAudio = audio;
      audio.addEventListener('playing', () => {
        if (mySeq !== J.speakSeq) return;
        setJarvisState('speaking');
        if (overrideOpts.requestId) recordVoiceTiming(overrideOpts.requestId, 'audio_started', performance.now() - synthesisStarted);
      }, { once: true });

      let animMeter = setInterval(() => {
        if (!J.currentAudio || J.currentAudio.paused) {
          clearInterval(animMeter);
          J.energyLevel = 0;
          return;
        }
        J.energyLevel = 0.25 + Math.random() * 0.55;
      }, 90);

      await new Promise((resolve) => {
        function finishPlayback() {
          clearInterval(animMeter);
          if (J.finishPlayback === finishPlayback) J.finishPlayback = null;
          resolve();
        }
        J.finishPlayback = finishPlayback;
        audio.onended = finishPlayback;
        audio.onerror = finishPlayback;
        audio.play().catch(finishPlayback);
      });
    } catch (err) {
      if (err && err.name === 'AbortError') return;
      if (mySeq !== J.speakSeq) return;
      if (typeof toast === 'function') toast('Could not play this voice.');
      if ('speechSynthesis' in window) {
        const u = new SpeechSynthesisUtterance(clean.slice(0, 600));
        window.speechSynthesis.speak(u);
      }
    } finally {
      if (J.ttsAbort === ctrl) J.ttsAbort = null;
      if (mySeq === J.speakSeq) {
        J.energyLevel = 0;
        if (J.currentAudioUrl) { try { URL.revokeObjectURL(J.currentAudioUrl); } catch {} J.currentAudioUrl = null; }
        J.currentAudio = null;
        if (J.state === 'speaking') setJarvisState(J.conversationActive ? 'thinking' : J.wakeActive ? 'wake' : 'idle');
      }
    }
  };

  // ---- Voice Provider & Voice List Management ----
  window.setJarvisTtsProvider = async function (provider) {
    J.ttsProvider = (provider && provider !== 'kie-elevenlabs') ? provider : 'auto';
    localStorage.setItem('jarvis_tts_provider', J.ttsProvider);
    if (el('jarvisTtsProvider')) el('jarvisTtsProvider').value = J.ttsProvider;
    if (el('chatTtsProvider')) el('chatTtsProvider').value = J.ttsProvider;
    await loadJarvisVoices(J.ttsProvider);
  };

  window.setJarvisTtsVoice = function (voiceId) {
    J.ttsVoice = voiceId || '';
    localStorage.setItem('jarvis_tts_voice', J.ttsVoice);
    localStorage.setItem('jarvis_tts_voice_' + (J.ttsProvider || 'auto'), J.ttsVoice);
  };

  window.setJarvisSttMode = function (mode) {
    J.sttMode = mode || 'whisper';
    localStorage.setItem('jarvis_stt_mode', J.sttMode);
  };

  window.setJarvisBrainMode = function (mode) {
    J.brainMode = mode || 'hermes';
    localStorage.setItem('jarvis_brain_mode', J.brainMode);
  };

  window.toggleChatAutoSpeak = function () {
    J.autoSpeakChat = !J.autoSpeakChat;
    localStorage.setItem('jarvis_chat_autospeak', J.autoSpeakChat ? '1' : '0');
    const b = el('chatAutoSpeakBtn');
    if (b) {
      b.classList.toggle('on', J.autoSpeakChat);
      b.setAttribute('aria-pressed', String(J.autoSpeakChat));
      setDashboardStatus('chatAutoSpeakBtn', J.autoSpeakChat ? '🔊 AUTO-SPEAK: ON' : '🔇 AUTO-SPEAK: OFF');
    }
    if (!J.autoSpeakChat) window.stopJarvisAudio();
  };

  async function loadJarvisVoices(provider) {
    const p = provider || J.ttsProvider || 'auto';
    const sel = el('jarvisTtsVoice');
    if (!sel) return;
    if (p === 'browser') {
      const voices = ('speechSynthesis' in window ? window.speechSynthesis.getVoices() : []).slice(0, 30);
      sel.innerHTML = voices.length
        ? voices.map(v => `<option value="${escAttr(v.name)}">${esc(v.name)} (${esc(v.lang)})</option>`).join('')
        : '<option value="">Browser Default Voice</option>';
      return;
    }
    sel.innerHTML = '<option value="">Loading voices…</option>';
    try {
      const r = await jFetch('/api/jarvis/voices?provider=' + encodeURIComponent(p));
      const d = await r.json();
      if (!d.ok || !Array.isArray(d.voices) || !d.voices.length) throw new Error(d.error || 'No voices');
      J.voicesByProvider[p] = d.voices;
      sel.innerHTML = d.voices.map(v => `<option value="${escAttr(v.id)}">${esc(v.name)}</option>`).join('');
      const saved = localStorage.getItem('jarvis_tts_voice_' + p) || J.ttsVoice;
      if (saved && d.voices.some(v => v.id === saved)) {
        sel.value = saved;
        J.ttsVoice = saved;
      } else {
        J.ttsVoice = d.voices[0].id;
        sel.value = J.ttsVoice;
      }
    } catch (err) {
      sel.innerHTML = `<option value="">${esc(err.message)}</option>`;
    }
  }

  // ---- Mic Capture + Local Faster-Whisper STT + VAD Wake Word ----
  async function ensureMicStream() {
    if (J.micStream && J.micStream.active) return J.micStream;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error('Browser microphone access is unavailable.');
    }
    J.micStream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    J.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const src = J.audioCtx.createMediaStreamSource(J.micStream);
    J.analyser = J.audioCtx.createAnalyser();
    J.analyser.fftSize = 512;
    src.connect(J.analyser);
    return J.micStream;
  }

  function releaseMicStream() {
    for (const track of J.micStream?.getTracks() || []) {
      try { track.stop(); } catch {}
    }
    J.micStream = null;
    const ctx = J.audioCtx;
    J.audioCtx = null;
    J.analyser = null;
    if (ctx && ctx.state !== 'closed') ctx.close().catch(() => {});
  }

  function currentMicRms() {
    if (!J.analyser) return 0;
    const data = new Uint8Array(J.analyser.fftSize);
    J.analyser.getByteTimeDomainData(data);
    let sum = 0;
    for (let i = 0; i < data.length; i++) {
      const n = (data[i] - 128) / 128;
      sum += n * n;
    }
    return Math.sqrt(sum / data.length);
  }

  function blobToBase64(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(String(reader.result || ''));
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  }

  function encodeWav16k(floatChunks, inputRate) {
    let totalLen = 0;
    for (let i = 0; i < floatChunks.length; i++) totalLen += floatChunks[i].length;
    const mono = new Float32Array(totalLen);
    let offset = 0;
    for (let i = 0; i < floatChunks.length; i++) {
      mono.set(floatChunks[i], offset);
      offset += floatChunks[i].length;
    }
    const targetRate = 16000;
    let resampled = mono;
    if (inputRate && Math.abs(inputRate - targetRate) > 100) {
      const ratio = inputRate / targetRate;
      const outLen = Math.max(1, Math.floor(mono.length / ratio));
      resampled = new Float32Array(outLen);
      for (let i = 0; i < outLen; i++) {
        const start = Math.floor(i * ratio);
        const end = Math.min(mono.length, Math.floor((i + 1) * ratio));
        let sum = 0;
        let count = 0;
        for (let j = start; j < end; j++) { sum += mono[j]; count++; }
        resampled[i] = count ? (sum / count) : mono[Math.min(mono.length - 1, start)];
      }
    }
    const buf = new ArrayBuffer(44 + resampled.length * 2);
    const v = new DataView(buf);
    const writeStr = (off, s) => { for (let i = 0; i < s.length; i++) v.setUint8(off + i, s.charCodeAt(i)); };
    writeStr(0, 'RIFF');
    v.setUint32(4, 36 + resampled.length * 2, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    v.setUint32(16, 16, true);
    v.setUint16(20, 1, true);
    v.setUint16(22, 1, true);
    v.setUint32(24, targetRate, true);
    v.setUint32(28, targetRate * 2, true);
    v.setUint16(32, 2, true);
    v.setUint16(34, 16, true);
    writeStr(36, 'data');
    v.setUint32(40, resampled.length * 2, true);
    let pos = 44;
    for (let i = 0; i < resampled.length; i++) {
      const s = Math.max(-1, Math.min(1, resampled[i]));
      v.setInt16(pos, s < 0 ? s * 0x8000 : s * 0x7FFF, true);
      pos += 2;
    }
    return new Blob([buf], { type: 'audio/wav' });
  }

  async function transcribeBlobLocally(blob, signal, requestId) {
    const audioBase64 = await blobToBase64(blob);
    const sttModel = J.sttMode === 'whisper-base' ? 'base' : 'tiny';
    const resp = await jFetch('/api/jarvis/stt', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(requestId ? { 'x-request-id': requestId } : {}) },
      signal,
      body: JSON.stringify({ audioBase64, mimeType: blob.type || 'audio/wav', model: sttModel }),
    });
    const data = await resp.json();
    if (!resp.ok || !data.ok) throw new Error(data.error || 'Transcription failed');
    return String(data.text || '').trim();
  }

  async function captureMicClip({ maxMs = 15000, silenceMs = 740, idleTimeoutMs = maxMs, signal } = {}) {
    window.stopJarvisAudio();
    const stream = await ensureMicStream();
    if (signal?.aborted) {
      stream.getTracks().forEach(track => track.stop());
      if (J.micStream === stream) J.micStream = null;
      return null;
    }
    if (J.audioCtx && J.audioCtx.state === 'suspended') {
      try { await J.audioCtx.resume(); } catch {}
    }
    if (J.recording || signal?.aborted) return null;
    J.recording = true;
    setJarvisState('listening');

    const ctx = J.audioCtx;
    const sourceNode = ctx.createMediaStreamSource(stream);
    const proc = ctx.createScriptProcessor(2048, 1, 1);
    const silentGain = ctx.createGain();
    silentGain.gain.value = 0;
    sourceNode.connect(proc);
    proc.connect(silentGain);
    silentGain.connect(ctx.destination);

    const chunks = [];
    let totalSamples = 0;
    let heardSpeech = false;
    let peakRms = 0;
    let lastSoundAt = Date.now();
    const startedAt = Date.now();
    let settled = false;
    let manualStopped = false;
    let monitor = null;

    return await new Promise((resolve) => {
      const finish = (manual = false) => {
        if (settled) return;
        settled = true;
        manualStopped = manual;
        if (monitor) { clearInterval(monitor); monitor = null; }
        signal?.removeEventListener('abort', abortCapture);
        J.stopActiveCapture = null;
        J.recording = false;
        J.energyLevel = 0;
        try { proc.onaudioprocess = null; proc.disconnect(); } catch {}
        try { sourceNode.disconnect(); } catch {}
        try { silentGain.disconnect(); } catch {}
        releaseMicStream();

        if (signal?.aborted) return resolve(null);
        const minSamples = Math.floor((ctx.sampleRate || 48000) * 0.25);
        if (!chunks.length || totalSamples < minSamples || (!manualStopped && !heardSpeech && peakRms < 0.005)) {
          setJarvisState(J.wakeActive ? 'wake' : 'idle');
          return resolve(null);
        }
        resolve(encodeWav16k(chunks, ctx.sampleRate || 48000));
      };

      const abortCapture = () => finish();
      signal?.addEventListener('abort', abortCapture, { once: true });
      J.stopActiveCapture = () => finish(true);

      proc.onaudioprocess = (ev) => {
        if (settled) return;
        const input = ev.inputBuffer.getChannelData(0);
        const copy = new Float32Array(input.length);
        copy.set(input);
        chunks.push(copy);
        totalSamples += copy.length;

        let sum = 0;
        for (let i = 0; i < copy.length; i++) sum += copy[i] * copy[i];
        const rms = Math.sqrt(sum / copy.length);
        peakRms = Math.max(peakRms, rms);
        J.energyLevel = Math.min(1, rms * 14);
        if (rms > 0.012) {
          heardSpeech = true;
          lastSoundAt = Date.now();
        }
      };

      monitor = setInterval(() => {
        if (!J.recording || settled) { finish(false); return; }
        const elapsed = Date.now() - startedAt;
        if ((!heardSpeech && elapsed > idleTimeoutMs) || (heardSpeech && Date.now() - lastSoundAt > silenceMs) || elapsed > maxMs) {
          finish(false);
        }
      }, 45);
    });
  }

  async function checkWakeClip(blob) {
    const audioBase64 = await blobToBase64(blob);
    const resp = await jFetch('/api/jarvis/wake/check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ audioBase64, mimeType: blob.type || 'audio/webm' }),
    });
    const data = await resp.json();
    if (!resp.ok || !data.ok) throw new Error(data.error || 'Wake check failed');
    return data;
  }

  async function recordOneUtterance({ onTranscript, maxMs = 15000, silenceMs = 740, idleTimeoutMs = maxMs, targetContext = 'jarvis', signal, requestId }) {
    const started = performance.now();
    const blob = await captureMicClip({ maxMs, silenceMs, idleTimeoutMs, signal });
    if (!blob || signal?.aborted) return '';
    if (requestId) recordVoiceTiming(requestId, 'capture_finished', performance.now() - started);
    setJarvisState('thinking');
    const text = await transcribeBlobLocally(blob, signal, requestId);
    if (!signal?.aborted && typeof onTranscript === 'function') await onTranscript(text, targetContext, requestId);
    return text;
  }

  function browserSpeechCapture(onDone) {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return false;
    window.stopJarvisAudio();
    const rec = new SR();
    J.recognition = rec;
    rec.onend = () => { if (J.recognition === rec) J.recognition = null; };
    rec.lang = 'en-US';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    setJarvisState('listening');
    rec.onresult = async (ev) => {
      if (J.recognition !== rec) return;
      const txt = ev.results?.[0]?.[0]?.transcript || '';
      await onDone(txt.trim());
    };
    rec.onerror = (ev) => {
      if (ev.error === 'aborted') return;
      if (typeof toast === 'function') toast('Could not use browser speech recognition.');
      setJarvisState(J.wakeActive ? 'wake' : 'idle');
    };
    rec.start();
    return true;
  }

  function browserSpeechCaptureForSession(signal) {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return null;
    return new Promise((resolve, reject) => {
      const rec = new SR();
      let settled = false;
      let transcript = '';
      let silenceTimer = null;
      let stopTimer = null;
      const finish = (value, error) => {
        if (settled) return;
        settled = true;
        if (silenceTimer) clearTimeout(silenceTimer);
        if (stopTimer) clearTimeout(stopTimer);
        signal?.removeEventListener('abort', abort);
        if (J.recognition === rec) J.recognition = null;
        if (error) reject(error);
        else resolve(value);
      };
      const abort = () => {
        try { rec.abort(); } catch {}
        finish(null);
      };

      rec.lang = 'en-US';
      rec.interimResults = true;
      rec.maxAlternatives = 1;
      J.recognition = rec;
      setJarvisState('listening');
      const resetSilenceTimer = () => {
        if (silenceTimer) clearTimeout(silenceTimer);
        silenceTimer = setTimeout(() => {
          try { rec.stop(); } catch {}
          finish('');
        }, 8000);
      };
      rec.onresult = (ev) => {
        if (settled || J.recognition !== rec) return;
        let interim = '';
        let finalText = '';
        for (let i = 0; i < (ev.results?.length || 0); i++) {
          const result = ev.results[i];
          const value = String(result?.[0]?.transcript || '').trim();
          if (result?.isFinal) finalText += (finalText ? ' ' : '') + value;
          else interim += (interim ? ' ' : '') + value;
        }
        transcript = (finalText || interim || transcript).trim();
        if (finalText) {
          if (silenceTimer) clearTimeout(silenceTimer);
          setJarvisState('thinking');
          try {
            rec.stop();
            stopTimer = setTimeout(() => finish(transcript), 1500);
          } catch { finish(transcript); }
        } else {
          resetSilenceTimer();
        }
      };
      rec.onerror = (ev) => {
        if (ev.error === 'aborted' || signal?.aborted) return finish(null);
        if (ev.error !== 'no-speech' && typeof toast === 'function') toast('Could not use browser speech recognition.');
        finish('');
      };
      rec.onend = () => finish(transcript);
      signal?.addEventListener('abort', abort, { once: true });
      resetSilenceTimer();
      try { rec.start(); }
      catch (error) { finish(null, error); }
    });
  }

  async function startJarvisConversation() {
    const controller = new AbortController();
    J.capture = controller;
    J.conversationActive = true;
    J.activeMicContext = 'jarvis';
    if (J.wakeActive) {
      J.wakeActive = false;
      stopWakeMonitor();
      const wakeButton = el('jarvisWakeBtn');
      if (wakeButton) wakeButton.textContent = 'Wake Word';
    }

    try {
      while (J.conversationActive && !controller.signal.aborted) {
        const requestId = crypto.randomUUID();
        J.activeMicContext = 'jarvis';
        setJarvisState('listening');
        let text;
        if (J.sttMode === 'browser' && (window.SpeechRecognition || window.webkitSpeechRecognition)) {
          text = await browserSpeechCaptureForSession(controller.signal);
          if (controller.signal.aborted) break;
          if (!text) break;
          await handleCapturedSpeech(text, 'jarvis', requestId);
        } else {
          text = await recordOneUtterance({
            targetContext: 'jarvis',
            signal: controller.signal,
            requestId,
            maxMs: 60000,
            idleTimeoutMs: 8000,
            onTranscript: handleCapturedSpeech,
          });
        }
        if (!text || controller.signal.aborted) break;
      }
    } catch (err) {
      if (!controller.signal.aborted && typeof toast === 'function') {
        toast(err.name === 'NotAllowedError' ? 'Allow microphone access and try again.' : 'Could not continue voice mode. Try again.');
      }
    } finally {
      if (J.capture === controller) {
        J.conversationActive = false;
        J.capture = null;
        J.activeMicContext = null;
        const recognition = J.recognition;
        J.recognition = null;
        try { recognition?.abort(); } catch {}
        releaseMicStream();
        window.stopJarvisAudio();
        setJarvisState('idle');
      }
    }
  }

  window.jarvisToggleMic = async function (targetContext = 'jarvis') {
    if (targetContext === 'jarvis') {
      if (J.conversationActive) {
        window.stopJarvisVoice();
        return;
      }
      if (J.capture) return;
      await startJarvisConversation();
      return;
    }
    if (J.recording && typeof J.stopActiveCapture === 'function') {
      J.stopActiveCapture();
      return;
    }
    if (J.capture) return;
    const capture = new AbortController();
    const requestId = crypto.randomUUID();
    J.capture = capture;
    J.activeMicContext = targetContext;
    try {
      if (J.sttMode === 'browser' && browserSpeechCapture((txt) => handleCapturedSpeech(txt, targetContext, requestId))) return;
      const text = await recordOneUtterance({ targetContext, signal: capture.signal, requestId, onTranscript: handleCapturedSpeech });
      if (!text && !capture.signal.aborted && typeof toast === 'function') toast('No speech detected. Try again.');
    } catch (err) {
      if (capture.signal.aborted) return;
      J.activeMicContext = null;
      setJarvisState(J.wakeActive ? 'wake' : 'idle');
      if (typeof toast === 'function') toast(err.name === 'NotAllowedError' ? 'Allow microphone access and try again.' : 'Could not capture your voice. Try again.');
    } finally {
      if (J.capture === capture) {
        J.capture = null;
        J.activeMicContext = null;
      }
      if (!J.recording && J.state === 'listening') setJarvisState(J.wakeActive ? 'wake' : 'idle');
    }
  };

  const jarvisChordPressed = new Set();
  let jarvisChordLatched = false;
  const jarvisChordKeys = new Set(['Backquote', 'Digit1']);
  function isJarvisShortcutBlocked(target) {
    const node = target instanceof Element ? target : target?.parentElement;
    return !!node?.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"], #view-terminal, .xterm');
  }
  window.addEventListener('keydown', (event) => {
    if (!jarvisChordKeys.has(event.code)) return;
    if (!document.hasFocus() || isJarvisShortcutBlocked(event.target) || isJarvisShortcutBlocked(document.activeElement)) {
      jarvisChordPressed.clear();
      jarvisChordLatched = false;
      return;
    }
    event.preventDefault();
    if (event.repeat) return;
    jarvisChordPressed.add(event.code);
    if (!jarvisChordLatched && jarvisChordPressed.has('Backquote') && jarvisChordPressed.has('Digit1')) {
      jarvisChordLatched = true;
      window.jarvisToggleMic('jarvis');
    }
  });
  window.addEventListener('keyup', (event) => {
    if (!jarvisChordKeys.has(event.code)) return;
    jarvisChordPressed.delete(event.code);
    if (!jarvisChordPressed.has('Backquote') || !jarvisChordPressed.has('Digit1')) jarvisChordLatched = false;
  });
  window.addEventListener('blur', () => {
    jarvisChordPressed.clear();
    jarvisChordLatched = false;
  });

  async function handleCapturedSpeech(text, targetContext, requestId) {
    J.activeMicContext = J.conversationActive && targetContext === 'jarvis' ? 'jarvis' : null;
    if (!text) {
      setJarvisState(J.wakeActive ? 'wake' : 'idle');
      return;
    }
    if (targetContext === 'chats') {
      const inp = el('chatInput');
      if (inp) {
        const existing = inp.value.trim();
        inp.value = existing ? `${existing} ${text}` : text;
        inp.focus({ preventScroll: true });
        if (typeof inp.setSelectionRange === 'function') {
          const end = inp.value.length;
          inp.setSelectionRange(end, end);
        }
        inp.dispatchEvent(new Event('input', { bubbles: true }));
      }
      setJarvisState(J.wakeActive ? 'wake' : 'idle');
      return;
    }
    if (targetContext === 'skill-gen') {
      if (el('skillGenPrompt')) el('skillGenPrompt').value = text;
      await window.jarvisGenerateSkill();
      setJarvisState(J.wakeActive ? 'wake' : 'idle');
      return;
    }
    if (el('jarvisPromptInput')) el('jarvisPromptInput').value = text;
    if (el('jarvisLastHeard')) el('jarvisLastHeard').textContent = text;
    await window.runJarvisCommand(text, requestId);
  }

  // ---- Hands-Free Wake Word ("Hey Jarvis" / "Hey Hermes") ----
  function stopWakeMonitor() {
    if (J.vadLoopId) { clearInterval(J.vadLoopId); J.vadLoopId = null; }
    if (J.wakeProc) { try { J.wakeProc.onaudioprocess = null; J.wakeProc.disconnect(); } catch {} J.wakeProc = null; }
    if (J.wakeSrc) { try { J.wakeSrc.disconnect(); } catch {} J.wakeSrc = null; }
    if (J.wakeGain) { try { J.wakeGain.disconnect(); } catch {} J.wakeGain = null; }
  }

  window.jarvisToggleWakeWord = async function () {
    if (J.wakeActive) {
      J.wakeActive = false;
      stopWakeMonitor();
      if (J.recording && typeof J.stopActiveCapture === 'function') {
        J.stopActiveCapture();
      }
      setJarvisState('idle');
      if (typeof toast === 'function') toast('Hands-free wake word paused');
      return;
    }
    try {
      await ensureMicStream();
      if (J.audioCtx && J.audioCtx.state === 'suspended') {
        try { await J.audioCtx.resume(); } catch {}
      }
      J.wakeActive = true;
      setJarvisState('wake');
      if (typeof toast === 'function') toast('👂 Listening locally for "Hey Jarvis" or "Hey Hermes"');
      runWakeVadMonitor();
    } catch (err) {
      J.wakeActive = false;
      stopWakeMonitor();
      setJarvisState('idle');
      if (typeof toast === 'function') toast('Wake mode failed: ' + err.message);
    }
  };

  function runWakeVadMonitor() {
    stopWakeMonitor();
    const ctx = J.audioCtx;
    const stream = J.micStream;
    if (!ctx || !stream) return;

    const src = ctx.createMediaStreamSource(stream);
    const proc = ctx.createScriptProcessor(4096, 1, 1);
    const mute = ctx.createGain();
    mute.gain.value = 0;
    src.connect(proc);
    proc.connect(mute);
    mute.connect(ctx.destination);
    J.wakeSrc = src;
    J.wakeProc = proc;
    J.wakeGain = mute;

    const ringMaxChunks = Math.max(4, Math.ceil(((ctx.sampleRate || 48000) * 1.2) / 4096));
    let ring = [];
    let collecting = false;
    let utterance = [];
    let captureStartedAt = 0;
    let lastSoundAt = 0;
    let busy = false;

    const processWakeUtterance = async (wavBlob) => {
      busy = true;
      try {
        setJarvisState('thinking');
        const wakeRes = await checkWakeClip(wavBlob);
        const clean = String(wakeRes.text || '').trim();
        const wakeMatch = clean.match(/^(?:hey\s+|ok\s+|hi\s+)?(?:jarvis|hermes)[,:\s]*(.*)$/i);
        const triggered = !!(wakeRes.keyword || wakeMatch);

        if (triggered) {
          const cmd = wakeMatch ? (wakeMatch[1] || '').trim() : clean.replace(/^(?:hey\s+|ok\s+|hi\s+)?(?:jarvis|hermes)[,:\s]*/i, '').trim();
          if (cmd.length > 2) {
            if (el('jarvisPromptInput')) el('jarvisPromptInput').value = cmd;
            if (el('jarvisLastHeard')) el('jarvisLastHeard').textContent = clean || wakeRes.keyword;
            await window.runJarvisCommand(cmd);
          } else {
            J.armedForCommandUntil = Date.now() + 12000;
            await window.speakJarvisText('Yes, sir. Listening.');
            if (J.wakeActive) {
              const followUp = await recordOneUtterance({ maxMs: 10000, silenceMs: 950, targetContext: 'jarvis' });
              if (followUp) await handleCapturedSpeech(followUp, 'jarvis');
            }
          }
          J.wakeCooldownUntil = Date.now() + 1000;
        } else if (Date.now() < J.armedForCommandUntil && clean) {
          J.armedForCommandUntil = 0;
          await handleCapturedSpeech(clean, 'jarvis');
        } else {
          setJarvisState(J.wakeActive ? 'wake' : 'idle');
        }
      } catch {
        setJarvisState(J.wakeActive ? 'wake' : 'idle');
      } finally {
        ring = [];
        busy = false;
      }
    };

    proc.onaudioprocess = (ev) => {
      if (!J.wakeActive) { stopWakeMonitor(); return; }
      if (busy || J.recording || J.state === 'thinking' || J.state === 'speaking') return;
      if (Date.now() < J.wakeCooldownUntil) return;

      const input = ev.inputBuffer.getChannelData(0);
      const copy = new Float32Array(input.length);
      copy.set(input);
      let sum = 0;
      for (let i = 0; i < copy.length; i++) sum += copy[i] * copy[i];
      const rms = Math.sqrt(sum / copy.length);
      J.energyLevel = Math.min(1, rms * 12);

      if (!collecting) {
        ring.push(copy);
        if (ring.length > ringMaxChunks) ring.shift();
        if (rms >= 0.015) {
          collecting = true;
          utterance = ring.slice();
          ring = [];
          captureStartedAt = Date.now();
          lastSoundAt = Date.now();
          setJarvisState('listening');
        }
        return;
      }

      utterance.push(copy);
      if (rms >= 0.012) lastSoundAt = Date.now();
      const now = Date.now();
      if ((now - lastSoundAt > 750 && now - captureStartedAt > 550) || (now - captureStartedAt > 7500)) {
        collecting = false;
        const blob = encodeWav16k(utterance, ctx.sampleRate || 48000);
        utterance = [];
        processWakeUtterance(blob);
      }
    };
  }

  // ---- SSE Helper & Jarvis Command Execution ----
  async function consumeSseResponse(resp, { onStatus, onToken, onDone, onError } = {}) {
    const reader = resp.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buf = '';
    let curEvent = 'message';
    let dataLines = [];
    const dispatch = () => {
      if (!dataLines.length) { curEvent = 'message'; return; }
      const raw = dataLines.join('\n');
      dataLines = [];
      let payload = raw;
      try { payload = JSON.parse(raw); } catch {}
      if (curEvent === 'status' && onStatus) onStatus(payload);
      else if (curEvent === 'token' && onToken) onToken(payload);
      else if (curEvent === 'done' && onDone) onDone(payload);
      else if (curEvent === 'error' && onError) onError(payload);
      curEvent = 'message';
    };
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      const lines = buf.split(/\r?\n/);
      buf = lines.pop() || '';
      for (const line of lines) {
        if (!line) { dispatch(); continue; }
        if (line.startsWith('event:')) curEvent = line.slice(6).trim();
        else if (line.startsWith('data:')) dataLines.push(line.slice(5).trimStart());
      }
    }
    if (buf.trim()) {
      if (buf.startsWith('data:')) dataLines.push(buf.slice(5).trimStart());
    }
    dispatch();
  }

  function getBrainTarget() {
    const profile = typeof curBot === 'string' && curBot ? curBot : 'default';
    if (J.brainMode === 'deepseek') {
      return { action: 'auto', provider: 'deepseek', model: 'deepseek-v4-flash', profile };
    }
    if (J.brainMode === 'nvidia-direct-super') {
      return { action: 'auto', provider: 'nvidia', model: 'nemotron-3.5-super-vl-120b-a12b', profile };
    }
    if (J.brainMode === 'nvidia-direct-ultra') {
      return { action: 'auto', provider: 'nvidia', model: 'nemotron-3-ultra-550b-a55b', profile };
    }
    if (J.brainMode === 'nvidia-free') {
      return { action: 'auto', provider: 'openrouter', model: 'nvidia/nemotron-3-ultra-550b-a55b:free', profile };
    }
    if (J.brainMode === 'openrouter') {
      const m = (typeof curModel === 'string' && curModel.includes('/') && curModel !== 'openai/gpt-5.6-luna')
        ? curModel : 'deepseek/deepseek-v4-flash-0731';
      return { action: 'auto', provider: 'openrouter', model: m, profile };
    }
    if (J.brainMode === 'local-hermes') {
      return { action: 'local_hermes', provider: '', model: '', profile };
    }
    return { action: 'auto', provider: 'openai-codex', model: 'gpt-6.2-sol', profile };
  }

  window.runJarvisCommand = async function (explicitPrompt, requestId = crypto.randomUUID()) {
    const input = el('jarvisPromptInput');
    const prompt = String(explicitPrompt ?? input?.value ?? '').trim();
    if (!prompt) return;
    J.turn?.abort();
    window.stopJarvisAudio();
    const turn = new AbortController();
    J.turn = turn;
    if (input && explicitPrompt === undefined) input.value = '';
    if (el('jarvisLastHeard')) el('jarvisLastHeard').textContent = prompt;
    setJarvisState('thinking');

    const box = el('jarvisReplyBox');
    if (box) box.innerHTML = '<div id="jarvisReplyText" class="md-body text-slate-300" aria-live="polite">Thinking…</div>';
    const textEl = el('jarvisReplyText');
    let streamed = '';
    let spokenPrefix = '';
    let done;
    let streamError;
    let frame;
    let speech = Promise.resolve();

    function queueSpeech(text) {
      if (!text.trim()) return;
      speech = speech.then(() => {
        if (!turn.signal.aborted) return window.speakJarvisText(text, { requestId });
      });
    }
    function paint(reply, isFinal = false) {
      if (textEl) {
        textEl.innerHTML = typeof renderMarkdown === 'function' ? renderMarkdown(reply) : esc(reply);
        if (isFinal && typeof window.hydrateMarkdownBlocks === 'function') window.hydrateMarkdownBlocks(textEl);
      }
    }
    try {
      const resp = await jFetch('/api/jarvis/command/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-request-id': requestId },
        signal: turn.signal,
        body: JSON.stringify({ ...getBrainTarget(), prompt, useBrain: true }),
      });
      if (!resp.ok) throw new Error('Command failed');
      if (resp.headers.get('content-type')?.includes('text/event-stream') && resp.body) {
        await consumeSseResponse(resp, {
          onToken: (event) => {
            streamed += event?.text || '';
            if (frame === undefined) frame = requestAnimationFrame(() => { frame = undefined; paint(streamed); });
            if (!spokenPrefix && !streamed.includes('```')) {
              const firstSentence = streamed.match(/^(.{16,220}?[.!?])(?=\s)/s);
              if (firstSentence) {
                spokenPrefix = firstSentence[1];
                queueSpeech(spokenPrefix);
              }
            }
          },
          onDone: event => { done = event; },
          onError: () => { streamError = new Error('Command failed'); },
        });
      } else {
        done = await resp.json();
      }
      if (streamError || !done?.ok) throw new Error('Command did not complete');
      if (turn.signal.aborted) return;
      if (frame !== undefined) { cancelAnimationFrame(frame); frame = undefined; }
      const reply = done.markdown || done.output || streamed || done.spokenReply || '';
      paint(reply, true);
      if (box && reply) {
        const replay = document.createElement('button');
        replay.type = 'button';
        replay.className = 'pillbtn !py-0.5 !text-[10px] mt-2';
        replay.textContent = 'Replay';
        replay.onclick = () => window.speakJarvisText(reply);
        box.appendChild(replay);
      }
      if (done.action === 'call_prep' && el('jarvisCallPrepOutput')) {
        const output = el('jarvisCallPrepOutput');
        output.classList.remove('hidden');
        output.innerHTML = '<div class="text-[10px] font-mono text-emerald-300 mb-1">Briefing saved</div><div class="md-body">' + (typeof renderMarkdown === 'function' ? renderMarkdown(reply) : esc(reply)) + '</div>';
        if (typeof window.hydrateMarkdownBlocks === 'function') window.hydrateMarkdownBlocks(output);
      }
      queueSpeech(spokenPrefix && reply.startsWith(spokenPrefix) ? reply.slice(spokenPrefix.length) : (done.spokenReply || reply));
      await speech;
    } catch {
      if (turn.signal.aborted) paint(streamed || 'Stopped.', true);
      else if (!streamed) paint('Could not finish this reply. Try again.', true);
      else paint(streamed + '\n\nReply interrupted. Try again.', true);
    } finally {
      if (frame !== undefined) cancelAnimationFrame(frame);
      if (J.turn === turn) {
        J.turn = null;
        setJarvisState(J.conversationActive ? 'listening' : J.wakeActive ? 'wake' : 'idle');
      }
    }
  };

  window.jarvisLocalAction = async function (action, extra = {}) {
    try {
      const r = await jFetch('/api/jarvis/command', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, ...extra }),
      });
      const d = await r.json();
      if (!r.ok || !d.ok) throw new Error(d.error || 'Action failed');
      if (typeof toast === 'function') toast('✓ ' + (d.spokenReply || 'Executed locally'));
    } catch (err) {
      if (typeof toast === 'function') toast('Could not complete this action. Try again.');
    }
  };

  // ---- Call Prep & Focus Lock ----
  window.jarvisRunCallPrep = async function () {
    const topic = (el('jarvisPrepTopic')?.value || '').trim() || 'Business Priorities';
    const startFocus = !!el('jarvisPrepStartFocus')?.checked;
    const btn = el('jarvisCallPrepBtn');
    const orig = btn ? btn.innerHTML : '';
    if (btn) { btn.disabled = true; btn.innerHTML = '⏳ PREPARING…'; }
    try {
      setJarvisState('thinking');
      const target = getBrainTarget();
      const r = await jFetch('/api/jarvis/command', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'call_prep',
          topic,
          profile: target.profile,
          model: target.model,
          provider: target.provider,
        }),
      });
      const d = await r.json();
      if (!r.ok || !d.ok) throw new Error(d.error || 'Call prep failed');

      if (el('jarvisCallPrepOutput')) {
        const callOut = el('jarvisCallPrepOutput');
        callOut.classList.remove('hidden');
        callOut.innerHTML = `
          <div class="flex items-center justify-between gap-2 mb-2 pb-1.5 border-b border-white/10">
            <span class="text-[10px] font-mono text-emerald-300">✓ Saved: ${esc(d.briefingPath || '')}</span>
            ${d.suggestedView ? `<button class="pillbtn !text-[10px]" data-open-view="${escAttr(d.suggestedView)}">OPEN ${esc(d.suggestedView.toUpperCase())} →</button>` : ''}
          </div>
          <div class="text-xs leading-relaxed text-slate-200">${typeof renderMarkdown === 'function' ? renderMarkdown(d.markdown || '') : esc(d.markdown || '')}</div>
        `;
        const openViewBtn = callOut.querySelector('[data-open-view]');
        if (openViewBtn) openViewBtn.onclick = () => show(openViewBtn.dataset.openView);
      }
      if (startFocus) {
        if (el('jarvisFocusTarget')) el('jarvisFocusTarget').value = `Call: ${topic}`;
        if (el('jarvisFocusView') && d.suggestedView) el('jarvisFocusView').value = d.suggestedView;
        await window.jarvisStartFocus();
      }
      await window.speakJarvisText(d.spokenReply || `Prepared briefing for ${topic}.`);
    } catch (err) {
      if (typeof toast === 'function') toast('Call prep error: ' + err.message);
      setJarvisState(J.wakeActive ? 'wake' : 'idle');
    } finally {
      if (btn) { btn.disabled = false; btn.innerHTML = orig; }
    }
  };

  window.jarvisStartFocus = async function () {
    const target = (el('jarvisFocusTarget')?.value || '').trim() || 'Deep Work';
    const durationMin = Number(el('jarvisFocusDuration')?.value || 30) || 30;
    const lockedView = el('jarvisFocusView')?.value || 'websites';
    const r = await jFetch('/api/jarvis/focus', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'start', target, durationMin, lockedView }),
    });
    const d = await r.json();
    if (d.ok) {
      applyFocusSnapshot(d.focus);
      if (typeof toast === 'function') toast(`🔒 Focus locked (${durationMin}m) on ${target}`);
      window.speakJarvisText(`Focus lock engaged for ${durationMin} minutes on ${target}.`);
    }
  };

  window.jarvisStopFocus = async function () {
    const r = await jFetch('/api/jarvis/focus', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'stop' }),
    });
    const d = await r.json();
    if (d.ok) {
      applyFocusSnapshot(d.focus);
      if (typeof toast === 'function') toast(d.summary || 'Focus lock stopped');
    }
  };

  function applyFocusSnapshot(focus) {
    J.focus = focus;
    if (J.focusTick) { clearInterval(J.focusTick); J.focusTick = null; }
    const renderTimer = () => {
      const active = !!(J.focus && J.focus.active && J.focus.endsAt > Date.now());
      const rem = active ? Math.max(0, Math.round((J.focus.endsAt - Date.now()) / 1000)) : 0;
      const mm = String(Math.floor(rem / 60)).padStart(2, '0');
      const ss = String(rem % 60).padStart(2, '0');
      if (el('jarvisFocusStatus')) {
        el('jarvisFocusStatus').classList.toggle('focus-locked', active);
        el('jarvisFocusStatus').innerHTML = active
          ? `<span class="text-emerald-300 font-bold">● LOCKED ${mm}:${ss}</span> · ${esc(J.focus.target)} · target: <b>${esc(J.focus.lockedView)}</b> · drifts: <b class="${J.focus.drifts ? 'text-rose-400' : 'text-slate-300'}">${J.focus.drifts || 0}</b>`
          : `<span class="text-slate-400">○ Focus Lock Idle</span>`;
      }
      if (el('jarvisTopFocus')) {
        el('jarvisTopFocus').textContent = active ? `🔒 ${mm}:${ss}` : '';
        el('jarvisTopFocus').classList.toggle('hidden', !active);
      }
      if (active && rem === 0) {
        window.jarvisStopFocus();
        window.speakJarvisText('Focus session complete, sir.');
      }
    };
    renderTimer();
    if (focus && focus.active) J.focusTick = setInterval(renderTimer, 1000);
  }

  function recordFocusDrift(reason) {
    if (!J.focus || !J.focus.active || Date.now() - J.lastDriftAt < 8000) return;
    J.lastDriftAt = Date.now();
    jFetch('/api/jarvis/focus', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'drift', reason }),
    }).then(r => r.json()).then(d => {
      if (d.ok && d.focus) applyFocusSnapshot(d.focus);
      if (typeof toast === 'function') toast(`⚠ Focus drift (${reason}) — stay on ${J.focus.lockedView}!`);
      window.speakJarvisText(`Sir, focus lock is active on ${J.focus.target}. Return when ready.`);
    }).catch(() => {});
  }

  window.onJarvisViewChange = function (viewName) {
    if (viewName === 'jarvis') window.loadJarvisView();
    if (J.focus && J.focus.active && viewName !== J.focus.lockedView && viewName !== 'jarvis') {
      recordFocusDrift(`Switched to ${viewName}`);
    }
  };

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && J.focus && J.focus.active) {
      recordFocusDrift('Left dashboard tab');
    }
  });

  // ---- Self-Writing Skills Builder (Skills Tab) ----
  window.jarvisGenerateSkill = async function () {
    const desc = (el('skillGenPrompt')?.value || '').trim();
    if (!desc) { if (typeof toast === 'function') toast('Describe the skill first'); return; }
    const btn = el('skillGenBtn');
    const orig = btn ? btn.innerHTML : '';
    if (btn) { btn.disabled = true; btn.innerHTML = '⏳ BUILDING…'; }
    try {
      const target = getBrainTarget();
      const r = await jFetch('/api/jarvis/skills/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          description: desc,
          model: target.model,
          provider: target.provider,
        }),
      });
      const d = await r.json();
      if (!r.ok || !d.ok) throw new Error(d.error || 'Failed to generate skill');
      J.lastSkillDraft = d;
      if (el('skillGenPreview')) el('skillGenPreview').classList.remove('hidden');
      if (el('skillGenSlug')) el('skillGenSlug').value = d.slug || '';
      if (el('skillGenMarkdown')) el('skillGenMarkdown').value = d.skillMarkdown || '';
      if (el('skillGenSample')) el('skillGenSample').value = d.sampleInput || '';
      if (el('skillGenTestOut')) el('skillGenTestOut').textContent = 'Ready to preview.';
      if (typeof toast === 'function') toast(`✦ Generated draft skill /${d.slug}`);
    } catch (err) {
      if (typeof toast === 'function') toast('Skill generation failed: ' + err.message);
    } finally {
      if (btn) { btn.disabled = false; btn.innerHTML = orig; }
    }
  };

  window.jarvisTestSkill = async function () {
    const skillMarkdown = (el('skillGenMarkdown')?.value || '').trim();
    const sampleInput = (el('skillGenSample')?.value || '').trim();
    if (!skillMarkdown) return;
    const btn = el('skillTestBtn');
    const orig = btn ? btn.innerHTML : '';
    if (btn) { btn.disabled = true; btn.innerHTML = '⏳ TESTING…'; }
    if (el('skillGenTestOut')) el('skillGenTestOut').textContent = 'Running isolated dry-run test…';
    try {
      const target = getBrainTarget();
      const r = await jFetch('/api/jarvis/skills/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          skillMarkdown,
          sampleInput,
          model: target.model,
          provider: target.provider,
        }),
      });
      const d = await r.json();
      if (!r.ok || !d.ok) throw new Error(d.error || 'Test failed');
      if (el('skillGenTestOut')) el('skillGenTestOut').textContent = d.output || '(no output)';
    } catch (err) {
      if (el('skillGenTestOut')) el('skillGenTestOut').textContent = 'Could not preview output. Try again.';
    } finally {
      if (btn) { btn.disabled = false; btn.innerHTML = orig; }
    }
  };

  window.jarvisSaveSkill = async function () {
    const slug = (el('skillGenSlug')?.value || '').trim();
    const skillMarkdown = (el('skillGenMarkdown')?.value || '').trim();
    if (!slug || !skillMarkdown) return;
    try {
      const r = await jFetch('/api/jarvis/skills/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug, skillMarkdown, overwrite: true }),
      });
      const d = await r.json();
      if (!r.ok || !d.ok) throw new Error(d.error || 'Save failed');
      if (typeof toast === 'function') toast(`✓ Installed /${d.slug} into ./skills`);
      if (typeof loadSkills === 'function') await loadSkills();
    } catch (err) {
      if (typeof toast === 'function') toast('Save failed: ' + err.message);
    }
  };

  // ---- 3D Isometric Jarvis City Canvas ----
  function filteredTowers() {
    if (J.cityFilter === 'all') return J.cityTowers;
    return J.cityTowers.filter(t => t.status === J.cityFilter);
  }

  window.setJarvisCityFilter = function (f) {
    J.cityFilter = f || 'all';
    document.querySelectorAll('.jcity-filter').forEach(b => {
      b.classList.toggle('on', b.dataset.filter === J.cityFilter);
      b.setAttribute('aria-pressed', String(b.dataset.filter === J.cityFilter));
    });
    J.cityHover = null;
    syncCitySelection();
  };

  function drawIsoBox(ctx, x, y, w, d, h, topCol, leftCol, rightCol, highlight) {
    ctx.beginPath();
    ctx.moveTo(x, y - h);
    ctx.lineTo(x + w, y - h + d * 0.5);
    ctx.lineTo(x, y - h + d);
    ctx.lineTo(x - w, y - h + d * 0.5);
    ctx.closePath();
    ctx.fillStyle = topCol;
    ctx.fill();
    if (highlight) { ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.6; ctx.stroke(); }

    ctx.beginPath();
    ctx.moveTo(x - w, y - h + d * 0.5);
    ctx.lineTo(x, y - h + d);
    ctx.lineTo(x, y + d);
    ctx.lineTo(x - w, y + d * 0.5);
    ctx.closePath();
    ctx.fillStyle = leftCol;
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(x + w, y - h + d * 0.5);
    ctx.lineTo(x, y - h + d);
    ctx.lineTo(x, y + d);
    ctx.lineTo(x + w, y + d * 0.5);
    ctx.closePath();
    ctx.fillStyle = rightCol;
    ctx.fill();
  }

  function drawJarvisCity() {
    const canvas = el('jarvisCityCanvas');
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = canvas.clientWidth || 720;
    const H = canvas.clientHeight || 360;
    if (canvas.width !== W * dpr || canvas.height !== H * dpr) {
      canvas.width = W * dpr;
      canvas.height = H * dpr;
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    // Grid backdrop
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#071014');
    bg.addColorStop(1, '#040709');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    const towers = filteredTowers();
    J.cityHitBoxes = [];
    if (!towers.length) {
      ctx.fillStyle = '#64748b';
      ctx.font = '12px JetBrains Mono, monospace';
      ctx.fillText(cityEmptyState().message, 16, H / 2, W - 32);
      return;
    }

    const cols = 7;
    const tileW = Math.min(36, Math.max(18, W / 24));
    const tileD = tileW * 0.9;
    const originX = W / 2;
    const originY = 92;

    const palette = {
      active: ['#38bdf8', '#0e7490', '#083344'],
      cooling: ['#f59e0b', '#b45309', '#451a03'],
      quiet: ['#fb7185', '#be123c', '#4c0519'],
    };

    const ordered = [];
    towers.forEach((t, idx) => {
      const gx = idx % cols;
      const gy = Math.floor(idx / cols);
      ordered.push({ t, gx, gy, depth: gx + gy });
    });
    ordered.sort((a, b) => a.depth - b.depth);

    for (const item of ordered) {
      const { t, gx, gy } = item;
      const sx = originX + (gx - gy) * (tileW * 1.15);
      const sy = originY + (gx + gy) * (tileD * 0.58) + 45;
      const hPx = Math.round((t.height / 100) * 115) + 16;
      const colsSet = palette[t.status] || palette.active;
      const isSel = J.citySelected?.id === t.id;
      const isHov = J.cityHover?.id === t.id;
      drawIsoBox(ctx, sx, sy, tileW * 0.65, tileD * 0.65, hPx, colsSet[0], colsSet[1], colsSet[2], isSel || isHov);

      if (t.status === 'quiet') {
        ctx.fillStyle = '#fda4af';
        ctx.beginPath();
        ctx.arc(sx, sy - hPx - 6, 2.8, 0, Math.PI * 2);
        ctx.fill();
      }
      J.cityHitBoxes.push({ t, x1: sx - tileW * 0.7, y1: sy - hPx - 8, x2: sx + tileW * 0.7, y2: sy + tileD * 0.7 });
    }
  }

  function bindCityEvents() {
    const canvas = el('jarvisCityCanvas');
    if (!canvas || canvas._bound) return;
    canvas._bound = true;
    const hitAt = (ev) => {
      const rect = canvas.getBoundingClientRect();
      const x = ev.clientX - rect.left;
      const y = ev.clientY - rect.top;
      for (let i = J.cityHitBoxes.length - 1; i >= 0; i--) {
        const b = J.cityHitBoxes[i];
        if (x >= b.x1 && x <= b.x2 && y >= b.y1 && y <= b.y2) return b.t;
      }
      return null;
    };
    canvas.addEventListener('mousemove', (ev) => {
      const h = hitAt(ev);
      if (h?.id !== J.cityHover?.id) {
        J.cityHover = h;
        canvas.style.cursor = h ? 'pointer' : 'default';
        drawJarvisCity();
      }
    });
    canvas.addEventListener('click', (ev) => {
      const hit = hitAt(ev);
      if (hit) selectCityTower(hit);
    });
  }

  function selectCityTower(t) {
    J.citySelected = t;
    el('jarvisCityCanvas').setAttribute('aria-label', 'Jarvis City radar');
    drawJarvisCity();
    const box = el('jarvisCityInspector');
    if (!box) return;
    const badgeCol = t.status === 'quiet' ? 'text-rose-300 border-rose-500/40 bg-rose-500/15'
      : t.status === 'cooling' ? 'text-amber-300 border-amber-500/40 bg-amber-500/15'
        : 'text-cyan-300 border-cyan-500/40 bg-cyan-500/15';
    box.innerHTML = `
      <div class="flex items-center justify-between gap-2 flex-wrap">
        <span class="text-[10px] font-mono px-2 py-0.5 rounded border ${badgeCol}">${esc(t.status.toUpperCase())} · ${t.ageDays}d old</span>
        <span class="text-[10px] font-mono text-slate-400">${esc(t.sourceLabel)} · ${t.degree} links</span>
      </div>
      <h4 class="text-sm font-bold text-white mt-2">${esc(t.title)}</h4>
      <p class="text-[11px] font-mono text-slate-500 truncate">${esc(t.path || '')}</p>
      <p class="text-xs text-slate-300 mt-2 leading-relaxed">${esc(t.summary || '(no summary)')}</p>
      <div class="flex flex-wrap gap-2 mt-3">
        <button id="jarvisDraftTowerBtn" class="pillbtn !text-gold !border-gold/50 hover:!bg-gold hover:!text-black" data-city-draft="${escAttr(t.id)}">✍ DRAFT FOLLOW-UP</button>
        <button class="pillbtn !text-cyan-300 !border-cyan-500/40" data-city-ask="${escAttr(t.title)}">🎙 ASK JARVIS</button>
      </div>
    `;
    const draftBtn = box.querySelector('[data-city-draft]');
    if (draftBtn) draftBtn.onclick = () => jarvisDraftCityFollowup(draftBtn.dataset.cityDraft);
    const askBtn = box.querySelector('[data-city-ask]');
    if (askBtn) askBtn.onclick = () => runJarvisCommand(`Analyze ${askBtn.dataset.cityAsk} and summarize what needs attention.`);
  }

  function cityEmptyState() {
    if (J.cityTowers.length) return { message: 'No towers match this filter.', action: 'Show all', handler: "setJarvisCityFilter('all')" };
    if (J.cityLoadFailed) return { message: 'Could not load the radar.', action: 'Retry', handler: 'loadJarvisCity()' };
    if (!J.cityIndexState) return { message: 'Loading radar…' };
    if (J.cityIndexState === 'missing' || J.cityIndexState === 'stale') {
      return {
        message: J.cityIndexState === 'missing' ? 'Second Brain index is missing.' : 'Second Brain index needs a refresh.',
        action: 'Open Second Brain to sync', handler: "show('brain')",
      };
    }
    return { message: 'No knowledge towers in the index.', action: 'Open Second Brain', handler: "show('brain')" };
  }

  function syncCitySelection() {
    const visible = filteredTowers();
    const group = el('jarvisTowerButtons');
    const focusedId = document.activeElement?.dataset.towerId;
    const buttons = visible.map(tower => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'pillbtn';
      button.dataset.towerId = tower.id;
      button.textContent = tower.title || tower.id;
      button.onclick = () => selectCityTower(tower);
      return button;
    });
    const current = buttons.find(button => button.dataset.towerId === focusedId) || buttons[0];
    for (const button of buttons) button.tabIndex = button === current ? 0 : -1;
    group.replaceChildren(...buttons);
    if (focusedId !== undefined) current?.focus();
    group.onkeydown = event => {
      const direction = {ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1}[event.key];
      const index = buttons.indexOf(event.target);
      if (!direction || index < 0) return;
      event.preventDefault();
      const next = buttons[(index + direction + buttons.length) % buttons.length];
      event.target.tabIndex = -1;
      next.tabIndex = 0;
      next.focus();
    };
    const selected = visible.find(tower => tower.id === J.citySelected?.id) ||
      visible.find(tower => tower.status === 'quiet') || visible[0];
    if (selected) return selectCityTower(selected);
    J.citySelected = null;
    drawJarvisCity();
    const { message, action, handler } = cityEmptyState();
    const inspector = el('jarvisCityInspector');
    if (action) inspector.innerHTML = dashboardEmpty(message, action, handler);
    else inspector.textContent = message;
    el('jarvisCityCanvas').setAttribute('aria-label', message);
  }

  let cityLoading = false;
  let cityLoaded = false;
  window.loadJarvisCity = async function () {
    if (cityLoading) return;
    cityLoading = true;
    J.cityLoadFailed = false;
    if (!cityLoaded) syncCitySelection();
    bindCityEvents();
    if (!cityLoaded) showDashboardSkeleton('jarvisDraftsList', 'Loading follow-up drafts', 'cards', 2);
    try {
      const r = await jFetch('/api/jarvis/city');
      const d = await r.json();
      if (!r.ok || !d.ok) throw new Error('Jarvis City unavailable');
      J.cityTowers = d.towers || [];
      J.cityIndexState = d.indexState || 'current';
      if (el('jCityTotal')) el('jCityTotal').textContent = d.summary?.total ?? 0;
      if (el('jCityActive')) el('jCityActive').textContent = d.summary?.activeCount ?? 0;
      if (el('jCityCooling')) el('jCityCooling').textContent = d.summary?.coolingCount ?? 0;
      if (el('jCityQuiet')) el('jCityQuiet').textContent = d.summary?.quietCount ?? 0;
      syncCitySelection();
      renderCityDrafts(d.drafts || []);
      cityLoaded = true;
    } catch {
      J.cityLoadFailed = true;
      if (!cityLoaded) {
        syncCitySelection();
        el('jarvisDraftsList').innerHTML = dashboardEmpty('Could not load Jarvis City.', 'Retry', 'loadJarvisCity()');
      }
    } finally {
      cityLoading = false;
    }
  };

  function renderCityDrafts(drafts) {
    const box = el('jarvisDraftsList');
    if (!box) return;
    if (!drafts.length) {
      box.innerHTML = dashboardEmpty('No follow-up drafts yet.', 'View quiet towers', "setJarvisCityFilter('quiet')");
      return;
    }
    box.innerHTML = drafts.map(dr => `
      <div class="card p-3 border border-white/10">
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-bold text-white truncate">${esc(dr.title)}</span>
          <span class="text-[9px] font-mono text-amber-300 border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 rounded">${esc(dr.via || 'draft')} · REVIEW</span>
        </div>
        <div class="text-xs text-slate-300 mt-1.5 leading-relaxed">${typeof renderMarkdown === 'function' ? renderMarkdown(dr.draft || '') : esc(dr.draft || '')}</div>
        <div class="flex gap-2 mt-2">
          <button class="pillbtn !text-[10px]" data-draft-read="1">🔊 READ</button>
          <button class="pillbtn !text-[10px] !text-red-300" data-draft-delete="${escAttr(dr.id)}">✕ DISMISS</button>
        </div>
      </div>
    `).join('');
    box.querySelectorAll('[data-draft-read]').forEach(btn => {
      btn.onclick = () => speakJarvisText(btn.closest('.card').innerText);
    });
    box.querySelectorAll('[data-draft-delete]').forEach(btn => {
      btn.onclick = () => jarvisDeleteDraft(btn.dataset.draftDelete);
    });
  }

  window.jarvisDraftCityFollowup = async function (nodeId) {
    const btn = el('jarvisDraftTowerBtn');
    const orig = btn ? btn.innerHTML : '';
    if (btn) { btn.disabled = true; btn.innerHTML = '⏳ DRAFTING…'; }
    try {
      const target = getBrainTarget();
      const r = await jFetch('/api/jarvis/city/draft', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nodeId,
          model: target.model,
          provider: target.provider,
        }),
      });
      const d = await r.json();
      if (!r.ok || !d.ok) throw new Error(d.error || 'Draft failed');
      if (typeof toast === 'function') toast(`✍ Drafted follow-up for ${d.draft?.title}`);
      await window.loadJarvisCity();
    } catch (err) {
      if (typeof toast === 'function') toast('Draft error: ' + err.message);
    } finally {
      if (btn) { btn.disabled = false; btn.innerHTML = orig; }
    }
  };

  window.jarvisDeleteDraft = async function (id) {
    await jFetch('/api/jarvis/city/drafts/' + encodeURIComponent(id), { method: 'DELETE' });
    await window.loadJarvisCity();
  };

  // ---- Script-to-Audio Studio (ElevenLabs / Local Windows Voice / HeyGen Free Last Fallback) ----
  window.jarvisStudioGenerate = async function () {
    const text = (el('studioScriptInput')?.value || '').trim();
    const provider = el('studioProviderSelect')?.value || 'sapi';
    const voiceId = el('studioVoiceSelect')?.value || '';
    const language = (el('studioLangInput')?.value || '').trim();
    if (!text) { if (typeof toast === 'function') toast('Paste a script first'); return; }

    const btn = el('studioGenBtn');
    const orig = btn ? btn.innerHTML : '';
    if (btn) { btn.disabled = true; btn.innerHTML = '⏳ SYNTHESIZING…'; }
    try {
      const r = await jFetch('/api/jarvis/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, provider, voiceId, language, allowFallback: false, save: true }),
      });
      const d = await r.json();
      if (!r.ok || !d.ok) throw new Error(d.error || 'Synthesis failed');
      if (el('studioResultBox')) {
        el('studioResultBox').classList.remove('hidden');
        el('studioResultBox').innerHTML = `
          <div class="flex items-center justify-between gap-2 mb-2 text-[11px] font-mono text-emerald-300">
            <span>✓ Ready (${esc(d.provider)} · ${Math.round((d.bytes || 0) / 1024)} KB)</span>
            <a class="link" href="${escAttr(d.url)}" download>⬇ Download Audio</a>
          </div>
          <audio controls autoplay src="${escAttr(d.url)}" class="w-full h-9"></audio>
        `;
      }
    } catch (err) {
      if (el('studioResultBox')) {
        el('studioResultBox').classList.remove('hidden');
        el('studioResultBox').innerHTML = `<div class="text-xs font-mono text-rose-300">⚠ ${esc(err.message)}</div>`;
      }
      if (typeof toast === 'function') toast('Studio TTS error: ' + err.message);
    } finally {
      if (btn) { btn.disabled = false; btn.innerHTML = orig; }
    }
  };

  window.loadStudioVoices = async function () {
    const p = el('studioProviderSelect')?.value || 'sapi';
    const sel = el('studioVoiceSelect');
    if (!sel) return;
    sel.innerHTML = '<option value="">Loading…</option>';
    try {
      const r = await jFetch('/api/jarvis/voices?provider=' + encodeURIComponent(p));
      const d = await r.json();
      if (!d.ok || !d.voices?.length) throw new Error(d.error || 'No voices');
      sel.innerHTML = d.voices.map(v => `<option value="${escAttr(v.id)}">${esc(v.name)}</option>`).join('');
    } catch (err) {
      sel.innerHTML = `<option value="">${esc(err.message)}</option>`;
    }
  };

  window.prepareJarvisSherpaWake = async function () {
    const btn = el('jarvisSherpaBtn');
    const orig = btn ? btn.textContent : '';
    if (btn) { btn.disabled = true; btn.textContent = '⏳ Downloading Sherpa ONNX (13 MB)…'; }
    try {
      const r = await jFetch('/api/jarvis/wake/prepare', { method: 'POST' });
      const d = await r.json();
      if (!r.ok || !d.ok) throw new Error(d.error || 'Failed to cache Sherpa model');
      if (typeof toast === 'function') toast('✓ Sherpa ONNX wake-word model cached locally');
      await window.loadJarvisView();
    } catch (err) {
      if (typeof toast === 'function') toast('Sherpa download failed: ' + err.message);
      if (btn) { btn.disabled = false; btn.textContent = orig; }
    }
  };

  // ---- Status / Telemetry Loader ----
  let telemetryLoaded = false;
  window.loadJarvisView = async function () {
    loadJarvisCity();
    const metrics = ['jTelCpu', 'jTelRam', 'jTelAudio'];
    if (!telemetryLoaded) metrics.forEach(id => showDashboardSkeleton(id, 'Loading Jarvis telemetry', 'metric'));
    try {
      const r = await jFetch('/api/jarvis/status');
      const d = await r.json();
      if (!r.ok || !d.ok) throw new Error('Jarvis telemetry unavailable');
      const sys = d.system || {};
      const vc = d.voice || {};
      const mods = vc.modules || {};
      if (el('jTelCpu')) el('jTelCpu').textContent = `${sys.cpuPercent ?? 0}% (${sys.cpuCores || '?'}c)`;
      if (el('jTelRam')) el('jTelRam').textContent = `${sys.memUsedPct ?? 0}% · ${sys.memFreeGb ?? '?'} GB free`;
      if (el('jTelAudio')) {
        const flags = [
          mods.faster_whisper ? 'Whisper ✓' : 'Whisper ✕',
          mods.sherpa_onnx ? (vc.sherpaModelCached ? 'Sherpa ✓' : 'Sherpa ○') : 'Sherpa ✕',
          vc.elevenlabsConfigured ? 'ElevenLabs ✓' : 'ElevenLabs ○',
          vc.heygenConfigured ? 'HeyGen ✓' : 'HeyGen ○',
        ];
        el('jTelAudio').textContent = flags.join(' · ');
      }
      if (el('jarvisSherpaBtn')) {
        el('jarvisSherpaBtn').classList.toggle('hidden', !(mods.sherpa_onnx && !vc.sherpaModelCached));
      }
      if (d.focus) applyFocusSnapshot(d.focus);
      if (el('jarvisTtsProvider')) el('jarvisTtsProvider').value = J.ttsProvider;
      if (el('jarvisSttMode')) el('jarvisSttMode').value = J.sttMode;
      if (el('jarvisBrainMode')) el('jarvisBrainMode').value = J.brainMode;
      if (!J.voicesByProvider[J.ttsProvider]) loadJarvisVoices(J.ttsProvider);
      if (!J.voicesByProvider[el('studioProviderSelect')?.value || 'sapi']) loadStudioVoices();
      telemetryLoaded = true;
    } catch {
      if (!telemetryLoaded) metrics.forEach(id => { el(id).textContent = 'Unavailable'; });
    }
  };

  // ---- Operator Chat Integration Hook ----
  window.onJarvisAssistantReply = function (replyText, cardEl, opts = {}) {
    if (cardEl && !cardEl.querySelector('.jarvis-bubble-speak')) {
      const btnWrap = document.createElement('div');
      btnWrap.className = 'mt-2 pt-2 border-t border-white/5 flex items-center justify-end gap-1.5';

      if (typeof window.setOperatorChatQuote === 'function') {
        const qBtn = document.createElement('button');
        qBtn.type = 'button';
        qBtn.className = 'jarvis-bubble-quote pillbtn !py-0.5 !text-[10px]';
        qBtn.textContent = '❝ Quote';
        qBtn.onclick = () => {
          const sel = window.getSelection ? String(window.getSelection()).trim() : '';
          const excerpt = (sel && cardEl.contains(window.getSelection()?.anchorNode)) ? sel : String(replyText || '').trim().slice(0, 220);
          window.setOperatorChatQuote(excerpt);
        };
        btnWrap.appendChild(qBtn);
      }

      if (typeof window.copyDashboardText === 'function') {
        const cBtn = document.createElement('button');
        cBtn.type = 'button';
        cBtn.className = 'jarvis-bubble-copy pillbtn !py-0.5 !text-[10px]';
        cBtn.textContent = 'Copy';
        cBtn.onclick = () => window.copyDashboardText(String(replyText || ''), cBtn);
        btnWrap.appendChild(cBtn);
      }

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'jarvis-bubble-speak pillbtn !py-0.5 !text-[10px]';
      btn.textContent = '🔊 Speak';
      btn.setAttribute('aria-label', 'Speak reply');
      btn.onclick = () => window.speakJarvisText(replyText);
      btnWrap.appendChild(btn);
      cardEl.appendChild(btnWrap);
    }
    if (opts.autoSpeak !== false && J.autoSpeakChat && replyText) {
      window.speakJarvisText(replyText);
    }
  };

  // ---- Init ----
  document.addEventListener('DOMContentLoaded', () => {
    startReactorLoop();
    const b = el('chatAutoSpeakBtn');
    if (b) {
      b.classList.toggle('on', J.autoSpeakChat);
      b.setAttribute('aria-pressed', String(J.autoSpeakChat));
      b.textContent = J.autoSpeakChat ? '🔊 AUTO-SPEAK: ON' : '🔇 AUTO-SPEAK: OFF';
    }
    if (el('chatTtsProvider')) el('chatTtsProvider').value = J.ttsProvider;
    setJarvisState('idle');
    jFetch('/api/jarvis/focus').then(r => r.json()).then(d => { if (d.ok && d.focus) applyFocusSnapshot(d.focus); }).catch(() => {});
    let resizeTid = null;
    window.addEventListener('resize', () => {
      if (!J.cityTowers.length) return;
      clearTimeout(resizeTid);
      resizeTid = setTimeout(drawJarvisCity, 120);
    });
  });
})();
