/* Voices, listening, recording and a live patient for places where claude.ai does not provide them
   (the OET site, its Mac and iPhone apps). Each stand-in answers to the same calls as the claude.ai one. */
const Voice = (() => {
  const fail = (code, message = code) => Object.assign(Error(message), { code });
  const lines = x => (Array.isArray(x) ? x : [{ text: x }]);

  /** Reads text aloud with the device's own voices. */
  function mouth() {
    const synth = self.speechSynthesis; if (!synth || !self.SpeechSynthesisUtterance) return null;
    const cast = { buttery: 0, airy: 1, glassy: 2, rounded: 3 }; let run = 0, onState = () => {}, onLine = () => {};
    const voices = () => { const all = synth.getVoices(), en = all.filter(v => /^en[-_](GB|AU|IE|NZ)/i.test(v.lang)), any = all.filter(v => /^en/i.test(v.lang)); return en.length > 1 ? en : any; };
    /** Some browsers never say that a line ended, so a line may take at most twice its usual time. */
    const one = (text, voice, rate, mine) => new Promise(done => {
      const u = new SpeechSynthesisUtterance(text), list = voices(), v = list[(cast[voice] ?? 0) % (list.length || 1)]; if (v) u.voice = v; u.lang = v?.lang || 'en-GB'; u.rate = rate;
      const t = setTimeout(() => { if (mine === run) synth.cancel(); done(); }, 5000 + text.length * 140); u.onend = u.onerror = () => { clearTimeout(t); done(); }; synth.speak(u);
    });
    const stop = async () => { run++; synth.cancel(); onState({ state: 'idle', reason: 'stopped' }); };
    return {
      onState: f => { onState = f; }, onLine: f => { onLine = f; }, stop,
      async speak(what, { voice, rate = .95 } = {}) {
        const mine = ++run; synth.cancel(); onState({ state: 'speaking' });
        for (const [i, l] of lines(what).entries()) { onLine({ line: i, id: l.id }); for (const s of l.text.match(/[^.?!]+[.?!]*\s*/g) || [l.text]) { await one(s, l.voice || voice, l.rate || rate, mine); if (mine !== run) throw fail('stopped'); } }
        onState({ state: 'idle', reason: 'completed' });
      },
    };
  }

  /** Turns speech into words with the browser's own recogniser. */
  function ears() {
    const Ear = self.SpeechRecognition || self.webkitSpeechRecognition; if (!Ear) return null;
    let ear = null, want = false, onPartial = () => {}, onFinal = () => {}, onState = () => {}, ended = null;
    return {
      free: true, onPartial: f => { onPartial = f; }, onFinal: f => { onFinal = f; }, onState: f => { onState = f; },
      start: () => new Promise((ok, no) => {
        want = true; let quick = 0;
        const open = () => {
          const e = ear = new Ear(), since = Date.now(); e.lang = 'en-GB'; e.continuous = true; e.interimResults = true; let seen = 0;
          e.onstart = () => { onState({ state: 'listening' }); ok(); };
          e.onresult = r => { let part = ''; for (let i = seen; i < r.results.length; i++) { const x = r.results[i]; if (x.isFinal) { onFinal({ text: x[0].transcript }); seen = i + 1; } else part += x[0].transcript; } if (part) onPartial({ text: part }); };
          e.onerror = x => { if (['no-speech', 'aborted'].includes(x.error)) return; want = false; no(fail({ 'not-allowed': 'not_granted', network: 'upstream_error' }[x.error] || 'unavailable')); };
          e.onend = () => { if (ear !== e) return; quick = Date.now() - since < 700 ? quick + 1 : 0; if (want && quick < 4) return open(); want = false; ear = null; onState({ state: 'idle', reason: 'stopped' }); ended?.(); };
          try { e.start(); } catch { want = false; no(fail('unavailable')); }
        };
        open();
      }),
      stop: () => new Promise(done => { want = false; if (!ear) return done(); const t = setTimeout(() => { ear = null; onState({ state: 'idle', reason: 'stopped' }); ended?.(); }, 1500); ended = () => { clearTimeout(t); ended = null; done(); }; ear.stop(); }),
    };
  }

  /** Asks Claude with the learner's own key from the OET site, or the Mac app's own mentor. The key stays in this browser. */
  function claude(profile, mac) {
    const key = () => { try { return localStorage.getItem(profile + 'oet-study-partner-anthropic-key'); } catch { return null; } };
    if (!mac && !key()) return null;
    return Object.assign(async (prompt, { onText, signal } = {}) => {
      const stop = signal || AbortSignal.timeout(90000), messages = [{ role: 'user', content: prompt }];
      const r = await (mac ? fetch('../desktop/ai/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: stop, body: JSON.stringify({ messages, stream: true, json: false, max_tokens: 1600 }) })
        : fetch('https://api.anthropic.com/v1/messages', { method: 'POST', signal: stop, headers: { 'content-type': 'application/json', 'x-api-key': key(), 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' }, body: JSON.stringify({ model: '__MENTOR_MODEL__', max_tokens: 2400, thinking: { type: 'disabled' }, stream: true, messages }) }));
      if (!r.ok) throw fail({ 401: 'not_granted', 403: 'not_granted', 429: 'rate_limited' }[r.status] || 'upstream_error');
      const read = r.body.pipeThrough(new TextDecoderStream()).getReader(); let buffer = '', text = '';
      for (;;) {
        const { value, done } = await read.read(); buffer += value || ''; const rows = buffer.split('\n'); buffer = done ? '' : rows.pop();
        for (const row of rows) { if (!row.startsWith('data:') || row.includes('[DONE]')) continue; const x = JSON.parse(row.slice(5)); if (x.error) throw fail('upstream_error'); const more = x.delta?.text ?? x.choices?.[0]?.delta?.content; if (typeof more === 'string') { text += more; onText?.({ text }); } }
        if (done) break;
      }
      if (!text.trim()) throw fail('upstream_error'); return { text };
    }, { own: mac ? 'the mentor on this Mac' : 'the Anthropic key you saved on your OET site' });
  }

  /** Records the learner: one file for the whole talk and one for each turn. */
  const canTape = () => !!(navigator.mediaDevices?.getUserMedia && self.MediaRecorder);
  async function tape() {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    const mimeType = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'].find(t => MediaRecorder.isTypeSupported(t)), opt = mimeType ? { mimeType } : {};
    const reel = () => { const r = new MediaRecorder(stream, opt), bits = []; r.ondataavailable = e => e.data.size && bits.push(e.data); r.closed = new Promise(done => { r.onstop = () => done(new Blob(bits, { type: r.mimeType || mimeType || 'audio/webm' })); }); return r; };
    let whole = null, turn = null, from = 0, sound = null, meter = null;
    try { sound = new AudioContext(); meter = sound.createAnalyser(); meter.fftSize = 512; sound.createMediaStreamSource(stream).connect(meter); } catch { meter = null; }
    const data = new Uint8Array(512);
    return {
      /** How loud the learner is now, from 0 to 1. */
      level() { if (!meter) return 0; meter.getByteTimeDomainData(data); let n = 0; for (const x of data) n += (x - 128) ** 2; return Math.min(1, Math.sqrt(n / data.length) / 40); },
      open() { if (turn) return; if (!whole) { whole = reel(); whole.start(); } else if (whole.state === 'paused') whole.resume(); turn = reel(); turn.start(); from = Date.now(); },
      async cut(keep = true) { if (!turn) return null; const t = turn, ms = Date.now() - from; turn = null; if (whole.state === 'recording') whole.pause(); t.stop(); const blob = await t.closed; return keep && blob.size ? { url: URL.createObjectURL(blob), ms } : null; },
      async finish() { if (turn) await this.cut(false); let blob = null; if (whole && whole.state !== 'inactive') { whole.stop(); blob = await whole.closed; } stream.getTracks().forEach(t => t.stop()); sound?.close().catch(() => {}); return blob?.size ? blob : null; },
    };
  }
  return { mouth, ears, claude, tape, canTape };
})();
