import { useEffect, useMemo, useRef, useState } from 'react';
import { bankBySubtest } from '../data/sessionTaskBank';
import { useApiKey } from '../lib/apiKeyStore';
import { hasLocalAi } from '../lib/localAi';
import { streamMentorReply } from '../lib/mentorApi';
import type { MentorMessage } from '../lib/mentor';
import { scriptedPatientReply } from '../lib/scriptedPatient';
import { engVidLessons } from '../data/externalLearning';
import './studySources.css';
import './virtualPatient.css';

const STORE = 'oet-virtual-patient-v1';
const PREP_SECONDS = 180;
const ROLEPLAY_SECONDS = 300;
type Phase = 'prep' | 'live' | 'review';
type Turn = { role: 'doctor' | 'patient'; text: string };
interface Recognition {
  lang: string; continuous: boolean; interimResults: boolean;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null; onend: (() => void) | null; start: () => void; stop: () => void; abort: () => void;
}

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

function saveSession(entry: { taskId: string; title: string; endedAt: string; seconds: number; turns: Turn[] }) {
  try {
    const previous = JSON.parse(localStorage.getItem(STORE) ?? '[]');
    localStorage.setItem(STORE, JSON.stringify([entry, ...(Array.isArray(previous) ? previous : [])].slice(0, 20)));
  } catch { /* Saving is best effort; the review still shows. */ }
}

export function VirtualPatientPage({ itemId }: { itemId?: string }) {
  const cards = bankBySubtest.speaking;
  const [taskId, setTaskId] = useState(() => cards.find(card => card.id === itemId)?.id ?? cards[0]!.id);
  const task = cards.find(card => card.id === taskId)!;
  const { apiKey, hasKey } = useApiKey();
  const live = hasLocalAi() || hasKey;
  const [phase, setPhase] = useState<Phase>('prep');
  const [endsAt, setEndsAt] = useState(() => Date.now() + PREP_SECONDS * 1000);
  const [now, setNow] = useState(() => Date.now());
  const [spoken, setSpoken] = useState(0);
  const left = Math.max(0, Math.ceil((endsAt - now) / 1000));
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [voiceOn, setVoiceOn] = useState(true);
  const [handsFree, setHandsFree] = useState(false);
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef<Recognition | null>(null);
  const controllerRef = useRef<AbortController | null>(null);
  const turnsRef = useRef<Turn[]>([]);
  const busyRef = useRef(false);
  const finishRef = useRef<() => void>(() => {});
  useEffect(() => { turnsRef.current = turns; busyRef.current = busy; });
  const speechWindow = window as Window & { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  const RecognitionCtor = speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition;

  useEffect(() => {
    if (phase === 'review') return;
    const timer = window.setInterval(() => {
      const time = Date.now();
      setNow(time);
      if (time < endsAt) return;
      if (phase === 'prep') startLive(); else finishRef.current();
    }, 500);
    return () => window.clearInterval(timer);
  }, [phase, endsAt]);
  useEffect(() => () => { controllerRef.current?.abort(); recognitionRef.current?.abort(); window.speechSynthesis?.cancel(); }, []);

  function startLive() { const time = Date.now(); setNow(time); setEndsAt(time + ROLEPLAY_SECONDS * 1000); setPhase('live'); }
  const choose = (id: string) => { controllerRef.current?.abort(); const time = Date.now(); setTaskId(id); setPhase('prep'); setNow(time); setEndsAt(time + PREP_SECONDS * 1000); setTurns([]); setError(''); };

  const listen = () => {
    if (!RecognitionCtor || busyRef.current) return;
    window.speechSynthesis?.cancel();
    const recognition = new RecognitionCtor();
    recognitionRef.current = recognition;
    recognition.lang = 'en-GB'; recognition.continuous = false; recognition.interimResults = false;
    recognition.onresult = event => {
      const text = Array.from(event.results).map(result => result[0]?.transcript ?? '').join(' ').trim();
      if (text) void send(text);
    };
    recognition.onerror = () => { setListening(false); setError('The microphone was unavailable or permission was denied. You can type instead.'); };
    recognition.onend = () => setListening(false);
    try { recognition.start(); setListening(true); setError(''); } catch { setError('Could not start the microphone. You can type instead.'); }
  };

  const speak = (text: string) => {
    if (!voiceOn || typeof window.speechSynthesis === 'undefined' || typeof SpeechSynthesisUtterance === 'undefined') { if (handsFree) listen(); return; }
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'en-GB'; utterance.rate = 0.95;
    utterance.onend = () => { if (handsFree) listen(); };
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
  };

  async function send(raw: string) {
    const doctor = raw.trim();
    if (!doctor || busyRef.current || phase !== 'live') return;
    const history = turnsRef.current;
    const next: Turn[] = [...history, { role: 'doctor', text: doctor }];
    setTurns(next); setInput(''); setError('');
    if (!live) {
      const pairs = history.reduce<{ doctor: string; patient: string }[]>((list, turn, index) => turn.role === 'patient' && history[index - 1]?.role === 'doctor' ? [...list, { doctor: history[index - 1]!.text, patient: turn.text }] : list, []);
      const reply = scriptedPatientReply(task, doctor, pairs);
      setTurns([...next, { role: 'patient', text: reply }]);
      speak(reply);
      return;
    }
    setBusy(true); busyRef.current = true;
    const controller = new AbortController();
    controllerRef.current = controller;
    const messages: MentorMessage[] = next.map((turn, index) => ({ id: `vp-${index}`, role: turn.role === 'doctor' ? 'user' : 'assistant', text: turn.text }));
    try {
      const reply = await streamMentorReply({ task, response: '', learnerMemory: '', hintLevel: 0, action: 'patient', messages }, apiKey ?? '', controller.signal, text => setTurns([...next, { role: 'patient', text }]));
      setTurns([...next, { role: 'patient', text: reply }]);
      busyRef.current = false;
      speak(reply);
    } catch (problem) {
      if ((problem as Error).name !== 'AbortError') setError(`${(problem as Error).message} Your words are kept; send again or keep going.`);
    } finally { setBusy(false); busyRef.current = false; }
  }

  function finish() {
    controllerRef.current?.abort(); recognitionRef.current?.abort(); window.speechSynthesis?.cancel();
    const seconds = Math.min(ROLEPLAY_SECONDS, Math.max(0, ROLEPLAY_SECONDS - Math.ceil((endsAt - Date.now()) / 1000)));
    setSpoken(seconds);
    saveSession({ taskId: task.id, title: task.title, endedAt: new Date().toISOString(), seconds, turns: turnsRef.current });
    setPhase('review');
  }
  useEffect(() => { finishRef.current = finish; });

  const doctorWords = useMemo(() => turns.filter(turn => turn.role === 'doctor').map(turn => turn.text).join(' ').toLowerCase(), [turns]);
  const keywords = task.speakingCriteria?.expectedKeywords ?? [];
  const covered = keywords.filter(word => doctorWords.includes(word.toLowerCase()));
  const speakingLessons = engVidLessons.filter(lesson => lesson.skill === 'speaking');

  return <div className="page-section virtual-patient">
    <section className="card">
      <span className="section-kicker">OET SPEAKING · LIVE VIRTUAL PATIENT</span>
      <h2>Talk to a patient, out loud</h2>
      <p>Pick a role-play card, use the 3 minutes to prepare, then speak with the patient for up to 5 minutes, as in the exam. The patient talks back, and you can answer with your voice or by typing.</p>
      <p className="meta">{live
        ? hasLocalAi() ? 'Live AI patient running on this Mac. Your conversation stays on this device.' : 'Live AI patient. Your words and the card are sent to Anthropic with your own API key.'
        : 'No live AI is connected, so a practice patient follows the card’s concerns. Add an API key in Settings for a patient that answers freely.'}</p>
      <label>Role-play card <select value={taskId} onChange={event => choose(event.target.value)} disabled={busy}>{cards.map(card => <option key={card.id} value={card.id}>{card.title}</option>)}</select></label>
    </section>

    <section className="card vp-card">
      <h3>{task.title}</h3>
      <p className="vp-role">{(task.prompt ?? '').split('\n\n')[0]}</p>
      <ul>{(task.checklist ?? []).map(item => <li key={item}>{item}</li>)}</ul>
    </section>

    {phase === 'prep' && <section className="card vp-stage">
      <p><strong>Preparation time</strong> <span className="vp-clock">{clock(left)}</span></p>
      <p>Plan how you will open, what you need to find out, and how you will check the patient understands.</p>
      <button type="button" className="btn btn-primary" onClick={startLive}>Start the role-play now</button>
    </section>}

    {phase === 'live' && <section className="card vp-stage">
      <div className="vp-toolbar">
        <span className="vp-clock" aria-label="Role-play time left">{clock(left)}</span>
        <label><input type="checkbox" checked={voiceOn} onChange={event => setVoiceOn(event.target.checked)} /> Patient speaks aloud</label>
        {RecognitionCtor && <label><input type="checkbox" checked={handsFree} onChange={event => setHandsFree(event.target.checked)} /> Hands-free (listen again after each reply)</label>}
        <button type="button" className="btn btn-secondary" onClick={finish}>End role-play</button>
      </div>
      <div className="vp-transcript" aria-live="polite">
        {!turns.length && <p className="meta">You start. Greet the patient and introduce yourself.</p>}
        {turns.map((turn, index) => <p key={index} className={`vp-turn vp-${turn.role}`}><span>{turn.role === 'doctor' ? 'You' : 'Patient'}</span>{turn.text}</p>)}
        {busy && <p className="meta">The patient is thinking…</p>}
      </div>
      {error && <p className="vp-error" role="alert">{error}</p>}
      <form className="vp-composer" onSubmit={event => { event.preventDefault(); void send(input); }}>
        <label className="sr-only" htmlFor="vp-input">Your words to the patient</label>
        <textarea id="vp-input" rows={3} maxLength={3000} value={input} onChange={event => setInput(event.target.value)} placeholder="Hello, I’m Dr … How can I help you today?" disabled={busy} />
        <div className="vp-actions">
          {RecognitionCtor && <button type="button" className="btn btn-secondary" onClick={() => listening ? recognitionRef.current?.stop() : listen()} disabled={busy}>{listening ? 'Stop listening' : '🎙 Speak'}</button>}
          {busy ? <button type="button" className="btn btn-secondary" onClick={() => controllerRef.current?.abort()}>Stop reply</button> : <button type="submit" className="btn btn-primary" disabled={!input.trim()}>Speak to patient</button>}
        </div>
      </form>
    </section>}

    {phase === 'review' && <section className="card vp-stage">
      <h3>Role-play review</h3>
      <p>The role-play lasted {clock(spoken)} over {turns.filter(turn => turn.role === 'doctor').length} turns. The transcript is saved in this profile.</p>
      {keywords.length > 0 && <p>Key ideas you used: {covered.length} of {keywords.length}{covered.length ? ` (${covered.join(', ')})` : ''}.{keywords.length > covered.length ? ` Not yet: ${keywords.filter(word => !covered.includes(word)).join(', ')}.` : ''}</p>}
      <p className="meta">This is a practice check, not an OET score. For a full criteria review, record the same card in Speaking practice.</p>
      <div className="vp-transcript">{turns.map((turn, index) => <p key={index} className={`vp-turn vp-${turn.role}`}><span>{turn.role === 'doctor' ? 'You' : 'Patient'}</span>{turn.text}</p>)}</div>
      <button type="button" className="btn btn-primary" onClick={() => choose(taskId)}>Try this card again</button>
    </section>}

    <section className="card">
      <h3>Phrases for the role-play — engVid lessons</h3>
      <div className="study-source-links">{speakingLessons.map(lesson => <a key={lesson.url} href={lesson.url} target="_blank" rel="noopener noreferrer" title={lesson.use}>{lesson.title} ↗</a>)}</div>
    </section>
  </div>;
}
