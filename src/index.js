// fallvetpaper SDK · sovereign single-file library · MIT · AI-Native Solutions
// Extracted from fallvetpaper/index.html · 63603 bytes of source logic
// Public-safe: no primes/glyphs/dyad references

/*!
 * Fall Kit · v1.0.0 · the shared cascade for every estate seed
 *
 * Inlineable JS module. Drop into any seed via <script> or copy-paste inline.
 * Preserves single-HTML sovereignty (no external deps until user opts in to T2 WebLLM).
 *
 * What it gives every seed:
 *  - AI tier picker: T0 (off · default) · T2 (WebLLM in-browser, 5 models 1B-70B) · T3 (BYOK Anthropic/OpenAI/Google)
 *  - Universal entry: FallKit.aiComplete(systemPrompt, userMsg, maxTokens) → string|null
 *  - AI chip UI in header
 *  - WebRTC P2P mesh (ported from canonical fallnet · fall-signal channel · Google STUN)
 *  - Help section partial: FallKit.helpSection()
 *  - Settings panel: FallKit.openSettings()
 *
 * Doctrine (per botler CLAUDE.md):
 *  - T0 fallback ALWAYS works · aiComplete returns null · caller MUST degrade gracefully
 *  - NEVER hide a feature behind AI · NEVER proxy API keys · NEVER log keys
 *  - WebLLM is lazy-loaded · model weights download ONLY on user opt-in
 *
 * Estate-first canonical references:
 *  - WebLLM pattern: Downloads/botler/index.html (T0/T2/T3 cascade)
 *  - WebRTC pattern: Downloads/fallnet/fallnet-shim.js (raw RTCPeerConnection)
 *  - Mesh channel:   'fall-signal'
 */
(function (root) {
  'use strict';
  const FALL_KIT_VERSION = '1.2.0';
  const KCC_MINT_URL = 'https://sjgant80-hub.github.io/kcc-mint/';
  // ─── Model registry ──────────────────────────────────────────────
  const WEBLLM_MODELS = {
    'llama-1b':  { id: 'Llama-3.2-1B-Instruct-q4f16_1-MLC',   size: '~700MB', label: '1B · fast · any laptop / phone' },
    'llama-3b':  { id: 'Llama-3.2-3B-Instruct-q4f16_1-MLC',   size: '~2GB',   label: '3B · balanced · default · most laptops' },
    'qwen-7b':   { id: 'Qwen2.5-7B-Instruct-q4f16_1-MLC',     size: '~5GB',   label: '7B · capable · needs decent GPU (M-series Mac / 8GB+ VRAM)' },
    'llama-8b':  { id: 'Llama-3.1-8B-Instruct-q4f16_1-MLC',   size: '~5GB',   label: '8B · common · needs decent GPU' },
    'llama-70b': { id: 'Llama-3.1-70B-Instruct-q4f16_1-MLC',  size: '~40GB',  label: '70B · frontier · needs serious GPU + 64GB+ RAM' },
  };
  const DEFAULT_MODEL = 'llama-3b';
  const T3_PROVIDERS = {
    anthropic: { label: 'Anthropic Claude', models: ['claude-sonnet-4-5','claude-opus-4-7','claude-haiku-4-5'], default: 'claude-sonnet-4-5', url: 'https://api.anthropic.com/v1/messages' },
    openai:    { label: 'OpenAI',           models: ['gpt-4o','gpt-4o-mini','o1-mini'],                          default: 'gpt-4o-mini',      url: 'https://api.openai.com/v1/chat/completions' },
    google:    { label: 'Google Gemini',    models: ['gemini-1.5-pro','gemini-1.5-flash','gemini-2.0-flash-exp'], default: 'gemini-1.5-flash', url: 'https://generativelanguage.googleapis.com/v1beta/models/' },
  };
  // ─── State ───────────────────────────────────────────────────────
  const STATE = {
    config: loadConfig(),
    ai: { ready: false, loading: false, progress: 0, engine: null, model: null },
    mesh: { active: false, peers: new Map(), bc: null, signal: null },
  };
  function loadConfig() {
    try { return JSON.parse(localStorage.getItem('fall-kit.config') || '{}'); }
    catch (e) { return {}; }
  }
  function saveConfig() {
    try { localStorage.setItem('fall-kit.config', JSON.stringify(STATE.config)); } catch (e) {}
  }
  // ─── DOM helpers ─────────────────────────────────────────────────
  function $(s, root) { return (root || document).querySelector(s); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c])); }
  // ─── AI tier ─────────────────────────────────────────────────────
  function aiTier() { return STATE.config.ai_tier || 'T0'; }
  function renderAiChip() {
    const chip = $('#fk-ai-chip');
    if (!chip) return;
    const txt = $('#fk-ai-chip-text');
    chip.classList.remove('fk-chip-live', 'fk-chip-loading', 'fk-chip-warn');
    const tier = aiTier();
    if (tier === 'T0') { txt.textContent = 'T0 · off'; }
    else if (tier === 'T2') {
      if (STATE.ai.ready) { txt.textContent = 'T2 ' + (WEBLLM_MODELS[STATE.config.webllm_model || DEFAULT_MODEL]?.label.split(' · ')[0] || '') + ' · ready'; chip.classList.add('fk-chip-live'); }
      else if (STATE.ai.loading) { txt.textContent = 'T2 loading ' + Math.round(STATE.ai.progress) + '%'; chip.classList.add('fk-chip-loading'); }
      else { txt.textContent = 'T2 · click to load'; chip.classList.add('fk-chip-warn'); }
    } else if (tier === 'T3') {
      if (STATE.config.api_key) { txt.textContent = 'T3 ' + (T3_PROVIDERS[STATE.config.api_provider]?.label || 'BYOK') + ' · active'; chip.classList.add('fk-chip-live'); }
      else { txt.textContent = 'T3 · no key set'; chip.classList.add('fk-chip-warn'); }
    }
  }
  async function loadWebLLM(modelKey) {
    if (STATE.ai.loading) return;
    const key = modelKey || STATE.config.webllm_model || DEFAULT_MODEL;
    const model = WEBLLM_MODELS[key];
    if (!model) { console.error('fall-kit: unknown model', key); return; }
    if (STATE.ai.ready && STATE.ai.model === model.id) return;
    STATE.ai.loading = true; STATE.ai.progress = 0; renderAiChip();
    notify('Loading WebLLM · ' + model.label + ' · ' + model.size + ' first time', 'info');
    try {
      const { CreateMLCEngine } = await import('https://esm.run/@mlc-ai/web-llm@0.2.79');
      const engine = await CreateMLCEngine(model.id, {
        initProgressCallback: p => { STATE.ai.progress = (p.progress || 0) * 100; renderAiChip(); }
      });
      STATE.ai.engine = engine;
      STATE.ai.model = model.id;
      STATE.ai.ready = true;
      STATE.ai.loading = false;
      STATE.config.webllm_model = key; saveConfig();
      renderAiChip();
      notify('WebLLM ready · sovereign mode · ' + model.label.split(' · ')[0], 'ok');
    } catch (e) {
      console.error('fall-kit: WebLLM load failed', e);
      STATE.ai.loading = false; renderAiChip();
      notify('WebLLM load failed · ' + e.message, 'err');
    }
  }
  async function aiComplete(systemPrompt, userMsg, maxTokens) {
    maxTokens = maxTokens || 600;
    const tier = aiTier();
    if (tier === 'T2' && STATE.ai.ready && STATE.ai.engine) {
      const r = await STATE.ai.engine.chat.completions.create({
        messages: [{ role: 'system', content: systemPrompt }, { role: 'user', content: userMsg }],
        max_tokens: maxTokens,
      });
      return r.choices[0].message.content;
    }
    if (tier === 'T3' && STATE.config.api_key && STATE.config.api_provider) {
      return await aiCloudCall(systemPrompt, userMsg, maxTokens);
    }
    return null;
  }
  async function aiCloudCall(sys, msg, maxTokens) {
    const provider = STATE.config.api_provider;
    const key = STATE.config.api_key;
    const model = STATE.config.api_model || T3_PROVIDERS[provider]?.default;
    if (provider === 'anthropic') {
      const r = await fetch(T3_PROVIDERS.anthropic.url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
        body: JSON.stringify({ model, max_tokens: maxTokens, system: sys, messages: [{ role: 'user', content: msg }] }),
      });
      if (!r.ok) throw new Error('Anthropic ' + r.status + ': ' + (await r.text()).slice(0, 200));
      const j = await r.json();
      return j.content[0].text;
    }
    if (provider === 'openai') {
      const r = await fetch(T3_PROVIDERS.openai.url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'Authorization': 'Bearer ' + key },
        body: JSON.stringify({ model, max_tokens: maxTokens, messages: [{ role: 'system', content: sys }, { role: 'user', content: msg }] }),
      });
      if (!r.ok) throw new Error('OpenAI ' + r.status);
      const j = await r.json();
      return j.choices[0].message.content;
    }
    if (provider === 'google') {
      const r = await fetch(T3_PROVIDERS.google.url + model + ':generateContent?key=' + encodeURIComponent(key), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: sys + '\n\n---\n\n' + msg }] }], generationConfig: { maxOutputTokens: maxTokens } }),
      });
      if (!r.ok) throw new Error('Google ' + r.status);
      const j = await r.json();
      return j.candidates[0].content.parts[0].text;
    }
    throw new Error('unknown provider: ' + provider);
  }
  // ─── WebRTC P2P mesh (ported from canonical fallnet · fall-signal channel · Google STUN) ───
  const MESH_CHANNEL = 'fall-signal';
  const STUN_SERVERS = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }];
  function meshStart(opts) {
    if (STATE.mesh.active) return;
    opts = opts || {};
    const seedId = opts.seedId || (location.pathname + '#' + Math.random().toString(36).slice(2, 8));
    STATE.mesh.seedId = seedId;
    try { STATE.mesh.bc = new BroadcastChannel(MESH_CHANNEL); }
    catch (e) { console.warn('fall-kit: BroadcastChannel unavailable'); return; }
    STATE.mesh.bc.onmessage = e => {
      const m = e.data;
      if (!m || !m.kind || m.peerId === seedId) return;
      if (opts.onMessage) opts.onMessage(m);
    };
    STATE.mesh.bc.postMessage({ kind: 'fall-kit:hello', peerId: seedId, ts: Date.now(), seedName: opts.seedName || 'unknown' });
    STATE.mesh.active = true;
    notify('Mesh active · channel ' + MESH_CHANNEL, 'ok');
  }
  function meshPost(kind, payload) {
    if (!STATE.mesh.active || !STATE.mesh.bc) return false;
    STATE.mesh.bc.postMessage({ kind: kind, peerId: STATE.mesh.seedId, ts: Date.now(), payload: payload });
    return true;
  }
  // ─── Toast ───────────────────────────────────────────────────────
  function notify(msg, kind) {
    let t = $('#fk-toast');
    if (!t) {
      t = document.createElement('div'); t.id = 'fk-toast';
      t.style.cssText = 'position:fixed;bottom:18px;left:50%;transform:translateX(-50%) translateY(20px);background:#c08a3a;color:#0a0a0a;padding:9px 18px;border-radius:3px;font-family:ui-monospace,Menlo,monospace;font-size:11px;letter-spacing:.08em;text-transform:uppercase;font-weight:700;opacity:0;transition:all .22s;z-index:10000;pointer-events:none';
      document.body.appendChild(t);
    }
    t.textContent = msg;
    t.style.background = kind === 'err' ? '#a14a2a' : kind === 'ok' ? '#6b8d4a' : '#c08a3a';
    t.style.color = kind === 'err' ? '#fff' : '#0a0a0a';
    t.style.opacity = '1';
    t.style.transform = 'translateX(-50%) translateY(0)';
    clearTimeout(t._to);
    t._to = setTimeout(() => { t.style.opacity = '0'; t.style.transform = 'translateX(-50%) translateY(20px)'; }, 2400);
  }
  // ─── Settings modal ──────────────────────────────────────────────
  function openSettings() {
    let bg = $('#fk-modal-bg');
    if (!bg) {
      bg = document.createElement('div'); bg.id = 'fk-modal-bg';
      bg.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.72);display:flex;align-items:flex-start;justify-content:center;padding:60px 16px;overflow-y:auto;z-index:9999';
      bg.onclick = e => { if (e.target.id === 'fk-modal-bg') closeSettings(); };
      document.body.appendChild(bg);
    }
    const tier = aiTier();
    const provider = STATE.config.api_provider || 'anthropic';
    const providerCfg = T3_PROVIDERS[provider];
    bg.innerHTML = `
      <div style="background:#13121a;border:1px solid #c08a3a;border-radius:5px;max-width:600px;width:100%;padding:22px 24px;color:#ebe3d2;font-family:system-ui,-apple-system,sans-serif;font-size:13.5px;line-height:1.55">
        <div style="margin-bottom:14px"><label style="display:block;font-size:11px;color:#a89e88;letter-spacing:.04em;margin-bottom:6px;text-transform:uppercase">Tier</label>
          <select id="fk-tier" style="width:100%;padding:8px 11px;background:#1a1922;border:1px solid #3a342c;color:#ebe3d2;border-radius:3px;font-size:13.5px;font-family:inherit">
            <option value="T0"${tier==='T0'?' selected':''}>T0 · off (default · the seed works fully without AI)</option>
            <option value="T2"${tier==='T2'?' selected':''}>T2 · WebLLM in-browser · sovereign · pick a model below</option>
            <option value="T3"${tier==='T3'?' selected':''}>T3 · BYOK · Anthropic / OpenAI / Google · stored in your browser only</option>
          </select>
        </div>
        <div id="fk-t2-block" style="display:${tier==='T2'?'block':'none'};margin-bottom:14px;padding:12px 14px;background:#1a1922;border:1px solid #2a2934;border-radius:4px">
          <label style="display:block;font-size:11px;color:#a89e88;letter-spacing:.04em;margin-bottom:6px;text-transform:uppercase">WebLLM model · 1B → 70B cascade</label>
          <select id="fk-model" style="width:100%;padding:8px 11px;background:#22212c;border:1px solid #3a342c;color:#ebe3d2;border-radius:3px;font-size:13px;font-family:inherit">
            ${Object.entries(WEBLLM_MODELS).map(([k,m]) => `<option value="${k}"${(STATE.config.webllm_model||DEFAULT_MODEL)===k?' selected':''}>${esc(m.label)} · ${esc(m.size)}</option>`).join('')}
          </select>
          <div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap;align-items:center">
            <button id="fk-load-llm" style="padding:7px 14px;background:#c08a3a;color:#0a0a0a;border:none;border-radius:3px;font-weight:600;font-size:12px;cursor:pointer;font-family:inherit">${STATE.ai.ready?'✓ Loaded · switch':'Load model (one-time download)'}</button>
            <span id="fk-llm-status" style="font-family:ui-monospace,Menlo,monospace;font-size:10px;color:#a89e88;letter-spacing:.04em">${STATE.ai.ready?'ready':STATE.ai.loading?Math.round(STATE.ai.progress)+'%':'not loaded'}</span>
          </div>
          <div style="margin-top:8px;font-size:11px;color:#6e6a5e;line-height:1.55">First load downloads the model from @mlc-ai/web-llm CDN. Cached forever after. Inference is 100% local — open DevTools → Network during use, nothing leaves.</div>
        </div>
        <div id="fk-t3-block" style="display:${tier==='T3'?'block':'none'};margin-bottom:14px;padding:12px 14px;background:#1a1922;border:1px solid #2a2934;border-radius:4px">
          <label style="display:block;font-size:11px;color:#a89e88;letter-spacing:.04em;margin-bottom:6px;text-transform:uppercase">BYOK provider</label>
          <select id="fk-provider" style="width:100%;padding:8px 11px;background:#22212c;border:1px solid #3a342c;color:#ebe3d2;border-radius:3px;font-size:13px;font-family:inherit;margin-bottom:10px">
            ${Object.entries(T3_PROVIDERS).map(([k,p]) => `<option value="${k}"${provider===k?' selected':''}>${esc(p.label)}</option>`).join('')}
          </select>
          <label style="display:block;font-size:11px;color:#a89e88;letter-spacing:.04em;margin-bottom:6px;text-transform:uppercase">Model</label>
          <select id="fk-api-model" style="width:100%;padding:8px 11px;background:#22212c;border:1px solid #3a342c;color:#ebe3d2;border-radius:3px;font-size:13px;font-family:inherit;margin-bottom:10px">
            ${providerCfg.models.map(m => `<option value="${m}"${(STATE.config.api_model||providerCfg.default)===m?' selected':''}>${esc(m)}</option>`).join('')}
          </select>
          <label style="display:block;font-size:11px;color:#a89e88;letter-spacing:.04em;margin-bottom:6px;text-transform:uppercase">API key</label>
          <input type="password" id="fk-key" value="${esc(STATE.config.api_key || '')}" placeholder="${STATE.config.api_key ? '(set · leave empty to keep)' : 'sk-ant-... or sk-... or AIza...'}" autocomplete="off" style="width:100%;padding:8px 11px;background:#22212c;border:1px solid #3a342c;color:#ebe3d2;border-radius:3px;font-size:13px;font-family:ui-monospace,Menlo,monospace">
          <div style="margin-top:8px;font-size:11px;color:#6e6a5e;line-height:1.55">Key lives in this browser only (localStorage). Sent direct to the provider — never to us. Wipe with Reset.</div>
        </div>
        <div style="margin-bottom:14px;padding:12px 14px;background:#1a1922;border:1px solid #2a2934;border-radius:4px">
          <label style="display:block;font-size:11px;color:#a89e88;letter-spacing:.04em;margin-bottom:6px;text-transform:uppercase">Cross-seed mesh</label>
          <div style="display:flex;gap:8px;align-items:center">
            <button id="fk-mesh-toggle" style="padding:6px 12px;background:${STATE.mesh.active?'#6b8d4a':'#1a1922'};color:${STATE.mesh.active?'#fff':'#a89e88'};border:1px solid ${STATE.mesh.active?'#6b8d4a':'#3a342c'};border-radius:3px;font-size:11px;cursor:pointer;font-family:inherit">${STATE.mesh.active?'✓ Active · disconnect':'Activate mesh'}</button>
            <span style="font-family:ui-monospace,Menlo,monospace;font-size:10px;color:#6e6a5e;letter-spacing:.04em">channel · <code style="background:#22212c;padding:1px 5px;border-radius:2px">${MESH_CHANNEL}</code></span>
          </div>
          <div style="margin-top:8px;font-size:11px;color:#6e6a5e;line-height:1.55">BroadcastChannel for same-device · WebRTC for cross-device (planned). Other estate seeds on the same channel discover each other automatically.</div>
        </div>
        <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:16px">
          <button onclick="FallKit.closeSettings()" style="padding:7px 14px;background:transparent;color:#a89e88;border:1px solid #3a342c;border-radius:3px;font-size:12px;cursor:pointer;font-family:inherit">Close</button>
          <button id="fk-save" style="padding:7px 14px;background:#c08a3a;color:#0a0a0a;border:none;border-radius:3px;font-weight:600;font-size:12px;cursor:pointer;font-family:inherit">Save</button>
        </div>
      </div>`;
    // Wire interactions
    $('#fk-tier').onchange = () => {
      const t = $('#fk-tier').value;
      $('#fk-t2-block').style.display = t === 'T2' ? 'block' : 'none';
      $('#fk-t3-block').style.display = t === 'T3' ? 'block' : 'none';
    };
    $('#fk-provider') && ($('#fk-provider').onchange = () => {
      const p = $('#fk-provider').value;
      const sel = $('#fk-api-model');
      sel.innerHTML = T3_PROVIDERS[p].models.map(m => `<option value="${m}">${esc(m)}</option>`).join('');
    });
    $('#fk-load-llm') && ($('#fk-load-llm').onclick = () => {
      const m = $('#fk-model').value;
      loadWebLLM(m);
    });
    $('#fk-mesh-toggle').onclick = () => {
      if (STATE.mesh.active) { STATE.mesh.bc?.close(); STATE.mesh.active = false; STATE.mesh.bc = null; notify('Mesh disconnected'); }
      else meshStart({ seedName: STATE.config.seedName || 'seed' });
      openSettings();  // refresh modal
    };
    $('#fk-save').onclick = () => {
      STATE.config.ai_tier = $('#fk-tier').value;
      if ($('#fk-model')) STATE.config.webllm_model = $('#fk-model').value;
      if ($('#fk-provider')) STATE.config.api_provider = $('#fk-provider').value;
      if ($('#fk-api-model')) STATE.config.api_model = $('#fk-api-model').value;
      const newKey = $('#fk-key')?.value;
      if (newKey) STATE.config.api_key = newKey;
      saveConfig(); renderAiChip(); notify('Saved', 'ok'); closeSettings();
    };
  }
  function closeSettings() { const bg = $('#fk-modal-bg'); if (bg) bg.remove(); }
  // ─── Help section (returns HTML string for inclusion in seed Help tabs) ───
  function helpSection() {
    return `<div style="background:rgba(192,138,58,.05);border:1px solid #3a342c;border-radius:4px;padding:18px 22px;margin:14px 0">
      <p style="font-size:13px;color:#a89e88;line-height:1.7;margin-bottom:10px">This seed runs fully without AI (<strong style="color:#c08a3a">T0</strong>, default). Enable a tier in settings if you want AI-assist features:</p>
      <table style="width:100%;border-collapse:collapse;font-size:12.5px">
        <thead><tr><th style="padding:6px 10px;text-align:left;background:rgba(0,0,0,.2);font-family:ui-monospace,Menlo,monospace;font-size:10px;color:#a89e88;letter-spacing:.08em;text-transform:uppercase">Tier</th><th style="padding:6px 10px;text-align:left;background:rgba(0,0,0,.2);font-family:ui-monospace,Menlo,monospace;font-size:10px;color:#a89e88;letter-spacing:.08em;text-transform:uppercase">What it is</th></tr></thead>
        <tbody>
          <tr><td style="padding:6px 10px;border-top:1px solid #2a2934;color:#c08a3a;font-weight:600">T0</td><td style="padding:6px 10px;border-top:1px solid #2a2934;color:#a89e88">Off. The seed works fully. No AI · no downloads · no API calls.</td></tr>
          <tr><td style="padding:6px 10px;border-top:1px solid #2a2934;color:#c08a3a;font-weight:600">T2</td><td style="padding:6px 10px;border-top:1px solid #2a2934;color:#a89e88">WebLLM in-browser. Pick a model: 1B (700MB, fast) → 3B (2GB, balanced) → 7B (5GB, capable) → 70B (40GB, frontier). One-time download, runs offline forever after. Zero data leaves your device.</td></tr>
          <tr><td style="padding:6px 10px;border-top:1px solid #2a2934;color:#c08a3a;font-weight:600">T3</td><td style="padding:6px 10px;border-top:1px solid #2a2934;color:#a89e88">BYOK · Anthropic Claude · OpenAI GPT · Google Gemini. You bring the API key, you pay the provider direct. Key stays in your browser, sent direct to the provider, never proxied.</td></tr>
        </tbody>
      </table>
      <p style="font-size:12px;color:#6e6a5e;line-height:1.6;margin-top:10px">Open the AI chip in the header to switch tier or check status. Cross-seed mesh activates a BroadcastChannel on <code style="background:#1a1922;padding:1px 5px;border-radius:2px">${MESH_CHANNEL}</code> so other estate seeds on the same device discover this one.</p>
    </div>`;
  }
  // ─── CSS for AI chip ─────────────────────────────────────────────
  function injectCss() {
    const s = document.createElement('style');
    s.id = 'fk-css';
    s.textContent = `
      #fk-ai-chip { display:inline-flex; align-items:center; gap:6px; padding:4px 9px; border-radius:3px; font-family:ui-monospace,Menlo,monospace; font-size:10px; letter-spacing:.08em; text-transform:uppercase; font-weight:600; cursor:pointer; border:1px solid #3a342c; background:#1a1922; color:#a89e88; user-select:none; vertical-align:middle }
      #fk-ai-chip:hover { border-color:#c08a3a; color:#ebe3d2 }
      #fk-ai-chip.fk-chip-live { border-color:#6b8d4a; color:#6b8d4a; background:rgba(107,141,74,.10) }
      #fk-ai-chip.fk-chip-loading { border-color:#e8a83a; color:#e8a83a; background:rgba(232,168,58,.10) }
      #fk-ai-chip.fk-chip-warn { border-color:#a14a2a; color:#a14a2a; background:rgba(161,74,42,.08) }
      #fk-ai-chip .fk-dot { width:6px; height:6px; border-radius:50%; background:currentColor; flex-shrink:0 }
      #fk-ai-chip.fk-chip-loading .fk-dot { animation:fk-pulse 1s infinite }
      @keyframes fk-pulse { 0%,100%{opacity:1}50%{opacity:.3} }
      .fk-ai-assist { display:inline-flex; align-items:center; gap:5px; padding:4px 9px; font-size:11px; border:1px solid #c08a3a; color:#c08a3a; background:transparent; border-radius:3px; cursor:pointer; font-family:inherit }
      .fk-ai-assist:hover { background:#c08a3a; color:#0a0a0a }
      .fk-ai-assist::before { content:'✦'; font-size:12px }
    `;
    document.head.appendChild(s);
  }
  // ─── KCC Mint launcher (v1.2 · fork-this-seed shortcut) ──────────
  function openMint() {
    const slug = (STATE.config.seedName || location.hostname.split('.')[0] || 'seed').replace(/[^a-z0-9-]/gi, '-').toLowerCase();
    const url = location.href.split('?')[0].split('#')[0];
    const params = new URLSearchParams({ fork: '1', parent_slug: slug, parent_name: name, parent_url: url, parent_desc: desc });
  }
  // ─── Init ────────────────────────────────────────────────────────
  function init(opts) {
    opts = opts || {};
    injectCss();
    if (opts.seedName) STATE.config.seedName = opts.seedName;
    if ($('#fk-ai-chip')) { renderAiChip(); return { version: FALL_KIT_VERSION, mounted: false }; }
    const chip = document.createElement('button');
    chip.id = 'fk-ai-chip';
    chip.title = 'AI cascade · click to configure tier and model';
    chip.innerHTML = '<span class="fk-dot"></span><span id="fk-ai-chip-text">T0 · off</span>';
    chip.onclick = openSettings;
    // Try anchor first, fall back to floating bottom-right
    const anchor = opts.chipAnchor ? $(opts.chipAnchor) : null;
    if (anchor) { anchor.appendChild(chip); }
    else {
      chip.style.cssText += ';position:fixed;bottom:14px;left:14px;z-index:9998;box-shadow:0 4px 14px rgba(0,0,0,.4)';
      document.body.appendChild(chip);
    }
    // v1.2 · floating mint button next to chip
    if (!$('#fk-mint-btn') && !opts.hideMint) {
      const mintBtn = document.createElement('button');
      mintBtn.id = 'fk-mint-btn';
      mintBtn.title = 'Mint a fork of this seed as a KCC bundle · provenance economy';
      mintBtn.innerHTML = '<span style="font-size:13px">✦</span> mint fork';
      mintBtn.style.cssText = 'position:fixed;bottom:14px;left:130px;z-index:9998;display:inline-flex;align-items:center;gap:5px;padding:5px 10px;border-radius:3px;font-family:ui-monospace,Menlo,monospace;font-size:10px;letter-spacing:.08em;text-transform:uppercase;font-weight:600;cursor:pointer;border:1px solid #c08a3a;color:#c08a3a;background:rgba(10,10,15,.7);box-shadow:0 4px 14px rgba(0,0,0,.4)';
      mintBtn.onmouseover = () => { mintBtn.style.background = '#c08a3a'; mintBtn.style.color = '#0a0a0a'; };
      mintBtn.onmouseout  = () => { mintBtn.style.background = 'rgba(10,10,15,.7)'; mintBtn.style.color = '#c08a3a'; };
      mintBtn.onclick = openMint;
      document.body.appendChild(mintBtn);
    }
    renderAiChip();
    return { version: FALL_KIT_VERSION, mounted: true };
  }
  // ─── Public API ──────────────────────────────────────────────────
  root.FallKit = {
    version: FALL_KIT_VERSION,
    init: init,
    aiTier: aiTier,
    aiComplete: aiComplete,
    loadWebLLM: loadWebLLM,
    openSettings: openSettings,
    closeSettings: closeSettings,
    renderAiChip: renderAiChip,
    helpSection: helpSection,
    meshStart: meshStart,
    meshPost: meshPost,
    notify: notify,
    openMint: openMint,  // v1.2 · launch kcc-mint with this seed prefilled as parent
    MODELS: WEBLLM_MODELS,
    PROVIDERS: T3_PROVIDERS,
    state: STATE,
  };
})(typeof window !== 'undefined' ? window : globalThis);
  // fall-kit init · auto-mounts a floating AI chip bottom-left
  (function () {
    function go() { if (typeof FallKit !== 'undefined') FallKit.init({ seedName: "fallvetpaper" }); }
    else go();
  })();
'use strict';
const TOOLNAME='fallvetpaper',VERSION='1.0.0',PRIME=967,STORE='fallvetpaper-v1';
const TABS=[{id:'templates',label:'templates'},{id:'generate',label:'generate'},{id:'documents',label:'documents'},{id:'practice',label:'practice'},{id:'clients',label:'clients'},{id:'qa',label:'Q&A'}];
const TEMPLATE_DEFS=[
  {id:'consent-treatment',name:'Consent to Treatment',code:'VCT-01',cat:'consent',desc:'Owner consent for examination, diagnostics, and treatment',
   sections:[
    {id:'header',name:'Header',locked:false,text:'**CONSENT TO EXAMINATION AND TREATMENT**\n\nDate: {{ctx.date}}\n\n**Practice:** {{practice.name}}\n{{practice.address}}'},
    {id:'animal',name:'Animal Details',locked:false,text:'**Animal:** {{animal.name}} ({{animal.species}}, {{animal.breed}})\n**Microchip:** {{animal.microchip}}\n**Owner:** {{client.name}}\n**Contact during procedure:** {{ctx.contactNumber}}'},
    {id:'procedure',name:'Procedure',locked:false,text:'**Proposed procedure / treatment:**\n{{ctx.procedure}}\n\n**Reason:**\n{{ctx.reason}}\n\n**Estimated cost:** {{ctx.estimatedCost}}\n**Cost limit (do not exceed without calling):** {{ctx.costLimit}}'},
    {id:'risks',name:'Risks',locked:true,text:'I understand that:\n\n1. All anaesthetics and procedures carry a degree of risk, including risk of death, even in apparently healthy animals\n2. Pre-anaesthetic blood tests are recommended but not mandatory\n3. Unexpected findings during the procedure may require additional treatment\n4. The practice will attempt to contact me before exceeding the agreed cost limit\n5. I am responsible for all costs incurred\n6. Post-operative complications may occur and may require further treatment at additional cost'},
    {id:'sigs',name:'Signatures',locked:false,text:'[SIGNATURE_BLOCK]'},
   ]},
  {id:'consent-surgery',name:'Consent to Surgery',code:'VCS-01',cat:'consent',desc:'Detailed surgical consent including anaesthesia risks',
   sections:[
    {id:'header',name:'Header',locked:false,text:'**CONSENT TO SURGICAL PROCEDURE**\n\nDate: {{ctx.date}}\nVet: {{ctx.vetName}} (MRCVS)\n\n**Animal:** {{animal.name}} ({{animal.species}}, {{animal.breed}}, {{animal.age}})\n**Owner:** {{client.name}}'},
    {id:'procedure',name:'Procedure',locked:false,text:'**Proposed surgery:** {{ctx.surgery}}\n\n**Pre-operative requirements:**\n- Starve from {{ctx.starveTime}} (water allowed until {{ctx.waterTime}})\n- Pre-anaesthetic blood screen: {{ctx.preAnBlood}}\n\n**Estimated cost range:** {{ctx.costRange}}'},
    {id:'anaesthesia',name:'Anaesthesia',locked:true,text:'**Anaesthesia risks:**\nGeneral anaesthesia carries inherent risks. The RCVS requires that I inform you:\n\n- Overall anaesthetic mortality rate in healthy dogs: approximately 1 in 2,000\n- Overall anaesthetic mortality rate in healthy cats: approximately 1 in 1,000\n- Risk increases with: age, obesity, brachycephalic breeds, pre-existing conditions\n- Your animal will be monitored throughout by trained staff\n- Intravenous fluid therapy is recommended during all general anaesthetics'},
    {id:'additional',name:'Additional',locked:false,text:'**Additional procedures authorised (if clinically indicated):**\n☐ Dental extractions (additional cost per extraction)\n☐ Biopsy submission (histopathology lab fee applies)\n☐ Microchip insertion\n☐ Other: {{ctx.additionalProcedures}}'},
    {id:'sigs',name:'Signatures',locked:false,text:'[SIGNATURE_BLOCK]'},
   ]},
  {id:'euthanasia',name:'Euthanasia Authorisation',code:'VEU-01',cat:'end-of-life',desc:'Owner authorisation for euthanasia and remains handling',
   sections:[
    {id:'header',name:'Header',locked:false,text:'**EUTHANASIA AUTHORISATION**\n\nDate: {{ctx.date}}\n\n**Animal:** {{animal.name}} ({{animal.species}}, {{animal.breed}}, {{animal.age}})\n**Microchip:** {{animal.microchip}}\n**Owner:** {{client.name}}'},
    {id:'authorisation',name:'Authorisation',locked:true,text:'I, the undersigned, being the owner (or authorised agent of the owner) of the above-named animal, hereby authorise the veterinary surgeon to perform euthanasia.\n\nI understand that:\n1. Euthanasia is an irreversible procedure\n2. The veterinary surgeon has discussed the reasons for euthanasia and any alternatives with me\n3. I have had the opportunity to ask questions\n4. This decision is made voluntarily and in what I believe to be the best interests of the animal\n\nThe Animal Welfare Act 2006 places a duty of care on animal owners to ensure that the welfare needs of their animals are met. Euthanasia, when performed by a veterinary surgeon, is a humane and painless procedure.'},
    {id:'remains',name:'Remains',locked:false,text:'**Disposal of remains:**\n\n☐ Individual cremation with ashes returned (cost: {{ctx.cremationIndividual}})\n☐ Communal cremation (cost: {{ctx.cremationCommunal}})\n☐ Practice disposal\n☐ I wish to take the remains home\n\n**Memorials/paw print:** {{ctx.memorial}}'},
    {id:'sigs',name:'Signatures',locked:false,text:'[SIGNATURE_BLOCK]'},
   ]},
  {id:'referral',name:'Veterinary Referral Letter',code:'VRF-01',cat:'clinical',desc:'Referral to specialist or referral hospital',
   sections:[
    {id:'header',name:'Header',locked:false,text:'**VETERINARY REFERRAL**\n\nDate: {{ctx.date}}\nUrgency: {{ctx.urgency}}\n\nFrom: {{practice.name}}, {{practice.address}}\nReferring vet: {{ctx.referringVet}} MRCVS\n\nTo: {{ctx.referTo}}\nDepartment: {{ctx.department}}'},
    {id:'animal',name:'Animal',locked:false,text:'**Animal:** {{animal.name}}\n**Species/Breed:** {{animal.species}} / {{animal.breed}}\n**Age:** {{animal.age}} · **Sex:** {{animal.sex}} · **Neutered:** {{animal.neutered}}\n**Weight:** {{ctx.weight}}\n**Microchip:** {{animal.microchip}}\n**Owner:** {{client.name}} ({{client.phone}})'},
    {id:'clinical',name:'Clinical Summary',locked:false,text:'**Presenting complaint:**\n{{ctx.presentingComplaint}}\n\n**Duration:**\n{{ctx.duration}}\n\n**Clinical findings:**\n{{ctx.clinicalFindings}}\n\n**Diagnostics performed:**\n{{ctx.diagnostics}}\n\n**Treatment to date:**\n{{ctx.treatmentToDate}}\n\n**Current medications:**\n{{ctx.currentMeds}}'},
    {id:'request',name:'Request',locked:false,text:'**Reason for referral:**\n{{ctx.reasonForReferral}}\n\n**Specific questions:**\n{{ctx.questions}}'},
    {id:'footer',name:'Footer',locked:true,text:'This referral is made with the informed consent of the owner. Please contact the referring practice if further information is required.\n\nThe owner is aware that referral fees are separate from, and in addition to, first-opinion fees.'},
   ]},
  {id:'discharge',name:'Discharge Instructions',code:'VDI-01',cat:'clinical',desc:'Post-operative / post-treatment discharge instructions',
   sections:[
    {id:'header',name:'Header',locked:false,text:'**DISCHARGE INSTRUCTIONS**\n\nDate: {{ctx.date}}\n\n**Animal:** {{animal.name}} ({{animal.species}})\n**Owner:** {{client.name}}\n**Procedure/Treatment:** {{ctx.procedure}}'},
    {id:'post-op',name:'Post-operative Care',locked:false,text:'**Restrictions:**\n{{ctx.restrictions}}\n\n**Exercise:** {{ctx.exercise}}\n\n**Wound care:** {{ctx.woundCare}}\n\n**Collar/buster collar:** {{ctx.collar}}\n\n**Feeding:** {{ctx.feeding}}'},
    {id:'medications',name:'Medications',locked:false,text:'**Medications to give at home:**\n\n{{ctx.medications}}\n\n**Pain relief:** {{ctx.painRelief}}'},
    {id:'followup',name:'Follow-up',locked:false,text:'**Re-check appointment:** {{ctx.recheckDate}}\n\n**Suture/staple removal:** {{ctx.sutureRemoval}}'},
    {id:'emergency',name:'Emergency',locked:true,text:'**Contact us immediately if:**\n- Excessive bleeding, swelling, or discharge from the wound\n- Your pet is not eating or drinking within 24 hours\n- Your pet appears to be in significant pain despite pain relief\n- Vomiting or diarrhoea persists for more than 24 hours\n- Your pet becomes lethargic or unresponsive\n- Breathing difficulties\n\n**Emergency contact:** {{practice.phone}}\nOut of hours: {{ctx.oohNumber}}'},
   ]},
  {id:'vaccination',name:'Vaccination Certificate',code:'VVC-01',cat:'preventive',desc:'Primary and booster vaccination record',
   sections:[
    {id:'cert',name:'Certificate',locked:false,text:'**VACCINATION CERTIFICATE**\n\n**Animal:** {{animal.name}}\n**Species/Breed:** {{animal.species}} / {{animal.breed}}\n**DOB:** {{animal.dob}}\n**Microchip:** {{animal.microchip}}\n**Colour/Markings:** {{animal.colour}}\n**Owner:** {{client.name}}, {{client.address}}'},
    {id:'vaccines',name:'Vaccines Administered',locked:false,text:'**Date:** {{ctx.vaccineDate}}\n**Vaccine:** {{ctx.vaccineName}}\n**Batch no:** {{ctx.batchNo}}\n**Expiry:** {{ctx.vaccineExpiry}}\n**Next due:** {{ctx.nextDue}}\n\n**Administered by:** {{ctx.vetName}} MRCVS\n**Practice stamp:** {{practice.name}}'},
    {id:'note',name:'Note',locked:true,text:'This certificate confirms that the above-named animal has received the vaccination(s) listed. Vaccinations should be kept up to date in accordance with the manufacturer\'s data sheet. This certificate does not guarantee immunity. Travel vaccinations (including rabies) require separate APHA/DEFRA pet passport documentation.'},
   ]},
  {id:'insurance-claim',name:'Insurance Claim Form',code:'VIC-01',cat:'admin',desc:'Veterinary section of pet insurance claim',
   sections:[
    {id:'header',name:'Header',locked:false,text:'**VETERINARY CERTIFICATE — INSURANCE CLAIM**\n\nDate: {{ctx.date}}\nInsurer: {{ctx.insurer}}\nPolicy number: {{ctx.policyNumber}}\nClaim number: {{ctx.claimNumber}}'},
    {id:'animal',name:'Animal',locked:false,text:'**Animal:** {{animal.name}}\n**Species/Breed:** {{animal.species}} / {{animal.breed}}\n**Age:** {{animal.age}} · **Sex:** {{animal.sex}}\n**Microchip:** {{animal.microchip}}\n**Owner:** {{client.name}}'},
    {id:'clinical',name:'Clinical Details',locked:false,text:'**Date symptoms first noticed by owner:** {{ctx.symptomDate}}\n**Date first presented:** {{ctx.presentedDate}}\n**Is this a pre-existing condition?** {{ctx.preExisting}}\n\n**Diagnosis:** {{ctx.diagnosis}}\n\n**Treatment provided:**\n{{ctx.treatment}}\n\n**Prognosis:** {{ctx.prognosis}}'},
    {id:'costs',name:'Costs',locked:false,text:'**Itemised costs:**\n{{ctx.itemisedCosts}}\n\n**Total claim:** {{ctx.totalClaim}}\n**Excess:** {{ctx.excess}}\n**Amount payable:** {{ctx.amountPayable}}'},
    {id:'declaration',name:'Declaration',locked:true,text:'I certify that the information provided is accurate and complete to the best of my knowledge. The treatment described was clinically necessary for the condition diagnosed.\n\nI understand that providing false or misleading information constitutes fraud under the Fraud Act 2006.'},
    {id:'sig',name:'Signature',locked:false,text:'**Veterinary surgeon:** {{ctx.vetName}} MRCVS\n**RCVS number:** {{ctx.rcvsNumber}}\n[SIGNATURE_BLOCK]'},
   ]},
  {id:'cd-register',name:'Controlled Drug Register Entry',code:'VCD-01',cat:'prescribing',desc:'Misuse of Drugs Regulations 2001 — Schedule 2 CD register',
   sections:[
    {id:'entry',name:'Register Entry',locked:false,text:'**CONTROLLED DRUG REGISTER**\n\nDate: {{ctx.date}}\n\n**Drug:** {{ctx.drugName}}\n**Schedule:** {{ctx.schedule}}\n**Form:** {{ctx.form}}\n**Strength:** {{ctx.strength}}'},
    {id:'supply',name:'Supply/Administration',locked:false,text:'**Supplied/administered to:** {{animal.name}} ({{client.name}})\n**Amount:** {{ctx.amount}}\n**Running balance:** {{ctx.runningBalance}}\n\n**Authorised by:** {{ctx.vetName}} MRCVS'},
    {id:'legal',name:'Legal Requirements',locked:true,text:'Misuse of Drugs Regulations 2001 (as amended):\n\n- Schedule 2 CDs: register must be maintained, entries made on day of transaction or next day\n- Register must be bound (or computerised per Home Office approval), indelible entries\n- Separate page per drug and strength\n- Running balance recommended (mandatory from 2006 amendments)\n- Annual stock check and destruction witnessed by authorised person\n- Safe/cabinet meeting BS2881 security requirements\n- Records retained for 2 years from date of last entry\n\nRCVS guidance: quarterly stock reconciliation recommended.'},
   ]},
  {id:'clinical-notes',name:'Clinical Notes Template',code:'VCN-01',cat:'clinical',desc:'SOAP-format clinical note for patient record',
   sections:[
    {id:'header',name:'Header',locked:false,text:'**CLINICAL NOTES**\n\nDate: {{ctx.date}} · Time: {{ctx.time}}\nVet: {{ctx.vetName}} MRCVS\n\n**Animal:** {{animal.name}} ({{animal.species}}, {{animal.breed}}, {{animal.age}})\n**Owner:** {{client.name}}\n**Weight:** {{ctx.weight}}'},
    {id:'soap',name:'SOAP',locked:false,text:'**S — Subjective (history):**\n{{ctx.subjective}}\n\n**O — Objective (examination):**\nTemp: {{ctx.temp}} · HR: {{ctx.hr}} · RR: {{ctx.rr}} · BCS: {{ctx.bcs}}/9\n{{ctx.examination}}\n\n**A — Assessment:**\n{{ctx.assessment}}\n\n**P — Plan:**\n{{ctx.plan}}'},
    {id:'meds',name:'Medications Dispensed',locked:false,text:'{{ctx.medications}}'},
   ]},
  {id:'estimate',name:'Treatment Estimate',code:'VTE-01',cat:'admin',desc:'Itemised cost estimate for owner approval',
   sections:[
    {id:'header',name:'Header',locked:false,text:'**TREATMENT ESTIMATE**\n\nDate: {{ctx.date}}\n\n**Animal:** {{animal.name}} ({{animal.species}})\n**Owner:** {{client.name}}\n**Condition:** {{ctx.condition}}'},
    {id:'items',name:'Itemised Costs',locked:false,text:'{{ctx.items}}\n\n**Estimated total (excl. VAT):** {{ctx.subtotal}}\n**VAT (20%):** {{ctx.vat}}\n**Estimated total (incl. VAT):** {{ctx.total}}\n\nThis is an estimate only. Actual costs may vary depending on clinical findings.'},
    {id:'payment',name:'Payment',locked:true,text:'Payment is due at the time of treatment or discharge. We accept cash, card, and bank transfer. Payment plans may be available — please ask at reception.\n\nIf you have pet insurance, you are responsible for payment in full. We can provide a completed claim form and direct payment may be available with selected insurers.'},
    {id:'sigs',name:'Approval',locked:false,text:'I have read and understood this estimate and authorise the practice to proceed with treatment.\n\n[SIGNATURE_BLOCK]'},
   ]},
];
let state={active:'templates',firm:null,clients:[],documents:[],audit:[],
  ui:{selectedTemplate:null,selectedClient:null,editingSections:{},extraContext:'',chat:[]},
  settings:{anthropicKey:'',auditChain:true}};
const $=(s,p=document)=>p.querySelector(s);const uid=p=>(p||'')+'_'+Math.random().toString(36).slice(2,11);const now=()=>Date.now();
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const dateStr=ts=>{if(!ts)return '—';return new Date(ts).toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'})};
function toast(m){const t=$('#toast');t.textContent=m;t.classList.add('show');clearTimeout(t._to);t._to=setTimeout(()=>t.classList.remove('show'),1900)}
async function sha256(s){const buf=new TextEncoder().encode(s);const h=await crypto.subtle.digest('SHA-256',buf);return Array.from(new Uint8Array(h)).map(b=>b.toString(16).padStart(2,'0')).join('')}
let db;
function openDB(){return new Promise((res,rej)=>{const r=indexedDB.open(STORE,1);r.onupgradeneeded=e=>{const d=e.target.result;['state','audit','clients','firms','documents'].forEach(s=>{if(!d.objectStoreNames.contains(s))d.createObjectStore(s,{keyPath:s==='state'?undefined:'id'})})};r.onsuccess=e=>{db=e.target.result;res(db)};r.onerror=rej})}
function idbGetAll(s){return new Promise(res=>{const tx=db.transaction(s,'readonly');const q=tx.objectStore(s).getAll();q.onsuccess=()=>res(q.result||[]);q.onerror=()=>res([])})}
function idbGet(s,k){return new Promise(res=>{const tx=db.transaction(s,'readonly');const q=tx.objectStore(s).get(k);q.onsuccess=()=>res(q.result);q.onerror=()=>res(null)})}
function idbPut(s,v,k){return new Promise(res=>{const tx=db.transaction(s,'readwrite');const o=tx.objectStore(s);const q=k!=null?o.put(v,k):o.put(v);q.onsuccess=()=>res(true);q.onerror=()=>res(false)})}
async function loadAll(){if(!db)await openDB();const[firms,clients,docs,auditArr,uiState]=await Promise.all([idbGetAll('firms'),idbGetAll('clients'),idbGetAll('documents'),idbGetAll('audit'),idbGet('state','ui')]);state.firm=firms[0]||null;state.clients=clients;state.documents=docs;state.audit=auditArr.sort((a,b)=>a.i-b.i);if(uiState){state.ui=Object.assign({},state.ui,uiState.value||{});state.settings=Object.assign({},state.settings,uiState.settings||{})}}
async function persistUI(){await idbPut('state',{value:{...state.ui},settings:state.settings},'ui')}
async function auditLog(action,opts={}){if(!state.settings.auditChain)return;const prev=state.audit.length?state.audit[state.audit.length-1]:null;const i=(prev?prev.i:0)+1;const entry={id:uid('au'),i,ts:now(),tool:TOOLNAME,action,reasoning:opts.reasoning||'',configVersion:TOOLNAME+'@'+VERSION,prevHash:prev?.docHash||'',docHash:'',payload:opts.payload||{}};entry.docHash=await sha256(JSON.stringify({i,ts:entry.ts,action,prevHash:entry.prevHash,payload:entry.payload}));state.audit.push(entry);await idbPut('audit',entry)}
let bcVet,bcSignal;
function initMesh(){try{bcSignal=new BroadcastChannel('fall-signal');bcSignal.postMessage({source:TOOLNAME,type:'hello',prime:PRIME,version:VERSION,ts:now()})}catch(e){}try{bcVet=new BroadcastChannel('fall-vet');bcVet.addEventListener('message',async e=>{const m=e.data;if(!m||m.source===TOOLNAME)return;if(m.type==='sync.snapshot'){const p=m.payload||{};if(Array.isArray(p.clients))for(const c of p.clients){if(!state.clients.find(x=>x.id===c.id)){state.clients.push(c);await idbPut('clients',c)}}if(p.firm&&!state.firm){state.firm=p.firm;await idbPut('firms',p.firm)}render()}});bcVet.postMessage({v:1,type:'sync.request',ts:now(),source:TOOLNAME})}catch(e){}}
function buildContext(){
  const f=state.firm||{};const cl=state.ui.selectedClient?state.clients.find(c=>c.id===state.ui.selectedClient):null;
  const map={'practice.name':f.name||'','practice.address':f.address||'','practice.phone':f.phone||'','practice.email':f.email||''};
  if(cl){map['client.name']=cl.ownerName||((cl.title||'')+' '+(cl.firstName||'')+' '+(cl.lastName||'')).trim()||'';map['client.phone']=cl.phone||'';map['client.address']=cl.address||'';
    const a=(cl.animals||[])[0]||{};map['animal.name']=a.name||'';map['animal.species']=a.species||'';map['animal.breed']=a.breed||'';map['animal.age']=a.age||'';map['animal.sex']=a.sex||'';map['animal.neutered']=a.neutered||'';map['animal.microchip']=a.microchip||'';map['animal.dob']=a.dob||'';map['animal.colour']=a.colour||''}
  const extra=(state.ui.extraContext||'').split('\n');for(const line of extra){const eq=line.indexOf('=');if(eq>0)map['ctx.'+line.slice(0,eq).trim()]=line.slice(eq+1).trim()}
  return map;
}
function resolveText(text,ctx){return text.replace(/\{\{([^}]+)\}\}/g,(_,key)=>{const v=ctx[key.trim()];return v!=null&&v!==''?String(v):`<span class="placeholder-empty">{{${key.trim()}}}</span>`})}
function renderPaper(tpl,ctx,sections){return `<div class="doc-meta">${esc(tpl.name)} · ${esc(tpl.code)} · ${TOOLNAME} · ${dateStr(now())}</div>\n`+sections.map(s=>{const text=state.ui.editingSections?.[s.id]??s.text;const html=resolveText(text,ctx);if(s.locked)return `<div class="clause-locked">${mdB(html)}</div>`;return mdB(html)}).join('\n')}
function mdB(md){return md.replace(/\*\*(.+?)\*\*/g,'<strong>$1</strong>').replace(/\n\n/g,'</p><p>').replace(/\n(\d+\.\s)/g,'<br>$1').replace(/\n-\s/g,'<br>• ').replace(/☐/g,'<span style="font-size:16px">☐</span>').replace(/\[SIGNATURE_BLOCK\]/g,'<div class="sig-block"><div><div class="sig-line"></div>Signed (Vet)</div><div><div class="sig-line"></div>Signed (Owner)</div></div>').replace(/^/,'<p>').replace(/$/,'</p>')}
function render(){$('#tabNav').innerHTML=TABS.map(t=>`<button class="${state.active===t.id?'active':''}" onclick="switchTab('${t.id}')">${t.label}</button>`).join('');const v=$('#view');switch(state.active){case 'templates':return renderTemplates(v);case 'generate':return renderGenerate(v);case 'documents':return renderDocuments(v);case 'practice':return renderPractice(v);case 'clients':return renderClients(v);case 'qa':return renderQA(v)}}
function switchTab(id){state.active=id;persistUI();render()}
function selectTemplate(id){state.ui.selectedTemplate=id;state.ui.editingSections={};state.active='generate';persistUI();render()}
function renderGenerate(v){const tpl=TEMPLATE_DEFS.find(t=>t.id===state.ui.selectedTemplate);if(!tpl){v.innerHTML='<div class="empty">Select a template from the Templates tab.</div>';return}const ctx=buildContext();v.innerHTML=`<div class="section-h"><h2>${esc(tpl.name)}</h2><div class="actions"><button class="btn brass sm" onclick="saveDocument('draft')">Save draft</button><button class="btn sm" style="border-color:var(--green);color:var(--green)" onclick="saveDocument('issued')">Issue</button><button class="btn ghost sm" onclick="printDoc()">Print</button></div></div><div class="doc-stage"><div class="doc-side"><div class="card"><h3>Client/Animal</h3><select id="clientSelect" style="width:100%" onchange="state.ui.selectedClient=this.value;persistUI();render()"><option value="">— select —</option>${state.clients.map(c=>{const n=c.ownerName||((c.title||'')+' '+(c.firstName||'')+' '+(c.lastName||'')).trim()||c.id.slice(0,8);return `<option value="${c.id}" ${state.ui.selectedClient===c.id?'selected':''}>${esc(n)}</option>`}).join('')}</select></div><div class="card"><h3>Extra Context</h3><textarea id="ctxArea" rows="6" style="width:100%;font-size:11px" oninput="state.ui.extraContext=this.value">${esc(state.ui.extraContext||'')}</textarea><div class="field"><div class="hint">key=value per line</div></div></div><div class="card"><h3>Sections</h3>${tpl.sections.map(s=>`<div class="section-edit ${s.locked?'locked':''}"><div class="hd"><span class="nm">${esc(s.name)}</span><span class="tg">${s.locked?'locked':'editable'}</span></div><textarea rows="4" ${s.locked?'readonly':''} onchange="state.ui.editingSections['${s.id}']=this.value;renderPreview()">${esc(state.ui.editingSections?.[s.id]??s.text)}</textarea></div>`).join('')}</div></div><div><div class="paper" id="paperPreview">${renderPaper(tpl,ctx,tpl.sections)}</div></div></div>`}
function renderPreview(){const tpl=TEMPLATE_DEFS.find(t=>t.id===state.ui.selectedTemplate);if(!tpl)return;const pp=$('#paperPreview');if(pp)pp.innerHTML=renderPaper(tpl,buildContext(),tpl.sections)}
async function saveDocument(status){const tpl=TEMPLATE_DEFS.find(t=>t.id===state.ui.selectedTemplate);if(!tpl){toast('No template');return}const content=renderPaper(tpl,buildContext(),tpl.sections);const hash=await sha256(content);const doc={id:uid('doc'),templateId:tpl.id,templateName:tpl.name,code:tpl.code,clientId:state.ui.selectedClient||'',status,content,hash:hash.slice(0,16),createdAt:now(),sections:{...state.ui.editingSections},extraContext:state.ui.extraContext||''};state.documents.push(doc);await idbPut('documents',doc);await auditLog('document.'+status,{reasoning:tpl.name,payload:{docId:doc.id,hash:doc.hash}});toast(status==='issued'?'Issued':'Draft saved');persistUI();render()}
function renderDocuments(v){const docs=state.documents.sort((a,b)=>b.createdAt-a.createdAt);v.innerHTML=`<div class="section-h"><h2>Documents</h2><div class="sub">${docs.length}</div></div>${docs.length?`<table><thead><tr><th>Date</th><th>Template</th><th>Code</th><th>Status</th><th>Hash</th></tr></thead><tbody>${docs.map(d=>`<tr><td>${dateStr(d.createdAt)}</td><td>${esc(d.templateName)}</td><td>${esc(d.code)}</td><td><span class="pill ${d.status}">${d.status}</span></td><td style="font-family:var(--mono);font-size:10px;color:var(--cream-muted)">${esc(d.hash)}</td></tr>`).join('')}</tbody></table>`:'<div class="empty">No documents.</div>'}`}
function renderPractice(v){const f=state.firm||{};v.innerHTML=`<div class="section-h"><h2>Practice Setup</h2></div><div class="card" style="max-width:620px"><div class="row"><div class="field"><label>Practice name</label><input id="fName" value="${esc(f.name||'')}"></div><div class="field"><label>Email</label><input id="fEmail" value="${esc(f.email||'')}"></div></div><div class="field"><label>Address</label><input id="fAddr" value="${esc(f.address||'')}"></div><div class="row"><div class="field"><label>Phone</label><input id="fPhone" value="${esc(f.phone||'')}"></div><div class="field"><label>RCVS Practice no</label><input id="fRcvs" value="${esc(f.rcvsNumber||'')}"></div></div><button class="btn brass" onclick="savePracticeForm()" style="margin-top:8px">Save</button></div>`}
async function savePracticeForm(){const f=state.firm||{id:uid('fi'),ts:now()};f.name=$('#fName').value.trim();f.email=$('#fEmail').value.trim();f.address=$('#fAddr').value.trim();f.phone=$('#fPhone').value.trim();f.rcvsNumber=$('#fRcvs').value.trim();f.updatedAt=now();state.firm=f;await idbPut('firms',f);await auditLog('practice.saved');toast('Saved');render()}
function renderClients(v){v.innerHTML=`<div class="section-h"><h2>Clients</h2><div class="sub">${state.clients.length}</div></div>${state.clients.length?`<table><thead><tr><th>Owner</th><th>Animal</th><th>Species</th></tr></thead><tbody>${state.clients.map(c=>{const n=c.ownerName||((c.title||'')+' '+(c.firstName||'')+' '+(c.lastName||'')).trim()||c.id.slice(0,8);const a=(c.animals||[])[0]||{};return `<tr><td>${esc(n)}</td><td>${esc(a.name||'—')}</td><td>${esc(a.species||'—')}</td></tr>`}).join('')}</tbody></table>`:'<div class="empty">Clients sync from fallvetonboard.</div>'}`}
const T0_QA=[
  {q:/consent|informed|owner/i,a:'RCVS Code of Professional Conduct (Chapter 11): obtain informed consent before treatment. Explain: diagnosis, prognosis, treatment options, risks, costs. Consent should be documented. Emergency: treat without consent if in the animal\'s best interest and owner cannot be contacted. Under 16: parental consent required. Non-owner presenting: establish authority to consent.'},
  {q:/euthanasia|put.?down|pts/i,a:'Animal Welfare Act 2006: euthanasia must be carried out humanely. RCVS: euthanasia is a clinical decision — can refuse if not in the animal\'s interest, but cannot refuse if animal is suffering and no alternative. Methods: IV barbiturate injection (pentobarbitone). Schedule 2 CD — record in register. Owner consent should be documented. Remains: offer individual/communal cremation or owner to take home.'},
  {q:/controlled.?drug|cd|schedule|register/i,a:'Misuse of Drugs Regulations 2001: vets can possess, supply, and administer Schedule 2-5 CDs. Schedule 2 (ketamine, methadone, morphine, pethidine): bound register, safe storage (BS2881), running balance, annual stockcheck, destruction witnessed. Schedule 3 (buprenorphine, midazolam): safe custody required, no register needed. Schedule 4 (diazepam, zolazepam): invoice records only. Quarterly reconciliation recommended by RCVS.'},
  {q:/referral|specialist|second.?opinion/i,a:'RCVS Code 3: client has right to seek a second opinion or referral. Vet should refer when case is beyond competence. Referral letter should include: signalment, history, clinical findings, diagnostics, treatment to date, reason for referral. Referral does not transfer clinical responsibility until the referral practice accepts the case. Referral fees are the client\'s responsibility.'},
  {q:/vaccination|vaccine|titre/i,a:'WSAVA vaccination guidelines: core vaccines (dogs: DHP; cats: FPV, FHV, FCV) — primary course + 12-month booster, then every 3 years. Non-core based on risk. Titre testing available as alternative to booster vaccination. Rabies: required for APHA Pet Passport (travel). No UK legal requirement for vaccination (unlike some countries). Record batch number, expiry, and site.'},
  {q:/insurance|claim|pre.?existing/i,a:'Vet completes the clinical section of the insurance claim form. Must be accurate and complete. Pre-existing conditions: must disclose to insurer. Common issues: policy exclusions, excess, co-payment, annual/lifetime limits. Direct claims: some insurers pay practice directly. Vet cannot refuse to complete a claim form. Fee chargeable for completion. Fraud Act 2006 applies to false claims.'},
  {q:/rcvs|code|conduct|fitness/i,a:'RCVS (Royal College of Veterinary Surgeons) regulates the veterinary profession. Code of Professional Conduct: 10 principles. Fitness to Practise: disciplinary committee can warn, suspend, or remove from register. Annual renewal fee required. Practice Standards Scheme: voluntary accreditation (Core, GP, Hospital). CPD: minimum 35 hours over 3 years (RCVS requirement).'},
  {q:/record|clinical|notes|soap/i,a:'RCVS requires adequate clinical records. SOAP format recommended: Subjective (history), Objective (examination), Assessment (diagnosis), Plan (treatment). Records must include: date, animal ID, owner, clinical findings, treatment, medications dispensed, consent obtained. Retain for minimum 7 years. Digital records: must be backed up. Records belong to the practice, not the client — but client has right to request copies.'},
];
function askT0(q){for(const r of T0_QA){if(r.q.test(q))return {answer:r.a,source:'T0 · UK veterinary rules'}}return null}
async function askT3(q){if(!state.settings.anthropicKey)return null;try{const res=await fetch('https://api.anthropic.com/v1/messages',{method:'POST',headers:{'x-api-key':state.settings.anthropicKey,'anthropic-version':'2023-06-01','content-type':'application/json'},body:JSON.stringify({model:'claude-sonnet-4-20250514',max_tokens:600,messages:[{role:'user',content:'You are a UK veterinary practice expert. RCVS, VSA 1966, controlled drugs, animal welfare. Concise.\n\n'+q}]})});if(!res.ok)return null;const j=await res.json();return {answer:j.content?.[0]?.text,source:'T3 · Anthropic'}}catch(e){return null}}
function renderQA(v){v.innerHTML=`<div class="section-h"><h2>Q & A</h2><div class="sub">T0 + T3 BYOK</div></div><div class="card" style="max-width:780px"><div class="chat" id="chatBox">${(state.ui.chat||[]).map(m=>`<div class="msg ${m.role}">${esc(m.text)}${m.source?`<div class="src">${esc(m.source)}</div>`:''}</div>`).join('')}</div><div class="chat-input"><input id="chatIn" placeholder="Ask… 'CD register requirements?' · 'euthanasia consent?' · 'RCVS CPD?'" onkeydown="if(event.key==='Enter')askQ()"><button class="btn brass" onclick="askQ()">Ask</button></div></div>`;const box=$('#chatBox');if(box)box.scrollTop=box.scrollHeight}
async function askQ(){const inp=$('#chatIn');if(!inp)return;const q=inp.value.trim();if(!q)return;inp.value='';if(!state.ui.chat)state.ui.chat=[];state.ui.chat.push({role:'user',text:q});render();let r=askT0(q);if(!r)r=await askT3(q);state.ui.chat.push(r?{role:'bot',text:r.answer,source:r.source}:{role:'bot',text:'No T0 match. Add BYOK key for T3.',source:'system'});persistUI();render()}
function openModal(type){const modal=$('#modal');$('#modalTitle').textContent='Settings';modal.classList.add('open');$('#modalBody').innerHTML=`<div class="field"><label>Anthropic key (T3)</label><input type="password" id="sKey" value="${esc(state.settings.anthropicKey||'')}"></div><div style="margin:10px 0"><label style="font-size:12px"><input type="checkbox" id="sAudit" ${state.settings.auditChain?'checked':''}> Audit chain</label></div><div class="actions"><button class="btn ghost sm" onclick="exportAll()">Export</button><button class="btn ghost sm" onclick="importAll()">Import</button><button class="btn danger sm" onclick="wipeAll()">Wipe</button><button class="btn brass" onclick="saveSettings()">Save</button><button class="btn ghost" onclick="closeModal()">Cancel</button></div>`}
function closeModal(){$('#modal').classList.remove('open')}
function saveSettings(){state.settings.anthropicKey=$('#sKey').value.trim();state.settings.auditChain=$('#sAudit').checked;$('#tierBadge').textContent=state.settings.anthropicKey?'T3':'T0';persistUI();closeModal();toast('Saved');render()}
function exportAll(){const d={tool:TOOLNAME,v:VERSION,ts:now(),firm:state.firm,clients:state.clients,documents:state.documents};const b=new Blob([JSON.stringify(d,null,2)],{type:'application/json'});const u=URL.createObjectURL(b);const a=document.createElement('a');a.href=u;a.download='fallvetpaper-export.json';a.click();URL.revokeObjectURL(u);toast('Exported')}
function importAll(){const inp=document.createElement('input');inp.type='file';inp.accept='.json';inp.onchange=async()=>{const f=inp.files[0];if(!f)return;try{const d=JSON.parse(await f.text());if(d.firm){state.firm=d.firm;await idbPut('firms',d.firm)}for(const k of['clients','documents']){if(Array.isArray(d[k]))for(const r of d[k]){state[k].push(r);await idbPut(k,r)}}persistUI();toast('Imported');render()}catch(e){toast('Failed')}};inp.click()}
async function wipeAll(){if(!confirm('Wipe ALL data?'))return;for(const s of['clients','firms','documents','audit','state']){const tx=db.transaction(s,'readwrite');tx.objectStore(s).clear();await new Promise(r=>{tx.oncomplete=r})}location.reload()}
async function seedDemo(){if(state.clients.length||state.firm)return;
  const firm={id:uid('fi'),name:'Demo Veterinary Practice',address:'3 Green Lane, London SW6 4AB',email:'info@demovets.co.uk',phone:'020 7890 1234',rcvsNumber:'XVP-12345',updatedAt:now(),isDemo:true};
  state.firm=firm;await idbPut('firms',firm);
  const c1={id:uid('cl'),ownerName:'Sarah Mitchell',phone:'07700 900111',email:'s.mitchell@email.co.uk',address:'42 Park Road, London SW6 5QR',animals:[{name:'Max',species:'Dog',breed:'Labrador Retriever',age:'6 years',sex:'Male',neutered:'Yes',microchip:'981234567890123',colour:'Golden',dob:'2020-03-15'}],ts:now(),isDemo:true};
  const c2={id:uid('cl'),ownerName:'David Chen',phone:'07700 900222',email:'d.chen@email.co.uk',address:'15 Elm Street, London SW6 3TT',animals:[{name:'Luna',species:'Cat',breed:'British Shorthair',age:'3 years',sex:'Female',neutered:'Yes',microchip:'981987654321098',colour:'Blue',dob:'2023-01-10'}],ts:now(),isDemo:true};
  state.clients.push(c1,c2);await idbPut('clients',c1);await idbPut('clients',c2);
  await auditLog('demo.seeded',{reasoning:'first boot'});await persistUI()}

// Named exports for the primary API surface
export { loadConfig };
export { saveConfig };
export { $ };
export { esc };
export { aiTier };
export { renderAiChip };
export { loadWebLLM };
export { aiComplete };
export { aiCloudCall };
export { meshStart };

export { FALL_KIT_VERSION };
export { KCC_MINT_URL };
export { WEBLLM_MODELS };
export { DEFAULT_MODEL };
export { T3_PROVIDERS };
export { STATE };
export { MESH_CHANNEL };
export { STUN_SERVERS };
export { TOOLNAME };
export { TABS };
