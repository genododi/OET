import { CompletedTestReview } from '../components/CompletedTestReview';
import { finishTestReview } from '../lib/testReviews';
import { useCallback, useEffect, useRef, useState } from 'react';
import { MaterialPracticePaper, type MaterialContext } from '../components/MaterialPracticePaper';
import { StudyAudioPlayer } from '../components/StudyAudioPlayer';
import { notebookWritingChecklist } from '../data/notebookNotes';
import catalog from '../data/desktopMaterials.generated.json';
import type { NavSection, OetSubtest } from '../types';
import { isDesktop } from '../lib/desktop';
import { materialOriginal } from '../lib/materialPractice';
import { SourcePracticeCoach } from '../components/SourcePracticeCoach';
import { OriginalLink } from '../components/OriginalLink';
import { MaterialDone, CompletionFilter } from '../components/MaterialDone';
import { useMaterialCompletion } from '../lib/materialCompletion';
import { loadModelAnswers, type ModelAnswerFile } from '../lib/modelAnswers';
import { answerCards, answersFor, belongsTo, openingSkill, openTarget, rememberOpenTarget, showModelAnswer, skillWithSavedWork, type AnswerCard } from '../lib/cardAnswers';
import { earlierWork, type EarlierDraft } from '../lib/earlierWork';
import './materials.css';

type Material = (typeof catalog.files)[number];
type SavedPractice = { response: string; notes: string; completed: boolean; checks: string[] };
const skills: OetSubtest[] = ['listening', 'reading', 'writing', 'speaking'];
const blank: SavedPractice = { response: '', notes: '', completed: false, checks: [] };
const title = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const url = (path: string) => /^https?:\/\//.test(path) ? path : `${import.meta.env.BASE_URL}${path}`;
const size = (bytes: number) => bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
const guidance: Record<OetSubtest, string> = {
  writing: 'Choose a task or page in the source. Identify the reader, purpose and relevant case notes, then write your letter. Use the original task instructions when they differ from your practice settings.',
  reading: 'Choose a passage and its questions in the document. Record numbered answers, then compare them with the source answer key if one is supplied. Use your notes to record evidence for each correction.',
  listening: 'Use the original recording with its matching paper. Match the title, test number and part before practising. Paper-only work is vocabulary or transcript study, not a scored listening test.',
  speaking: 'Choose a role-play or teaching point in the source. Prepare, then record your response and listen back. You can also type a transcript. Recordings stay in this session until downloaded.',
};
const checklists: Record<OetSubtest, string[]> = {
  writing: notebookWritingChecklist,
  reading: ['All selected questions attempted', 'Evidence located in the source', 'Answers compared with an available key', 'Errors and next steps recorded'],
  listening: ['Matched paper and recording, or labelled this as vocabulary study', 'Key words and spellings checked', 'Answers compared with an available key', 'Missed details recorded for review'],
  speaking: ['Established the patient’s concerns', 'Used clear, patient-friendly language', 'Acknowledged feelings and checked understanding', 'Explained the next steps', 'Listened back or reviewed my transcript'],
};

function readSaved(key: string): SavedPractice {
  try {
    const value = JSON.parse(localStorage.getItem(key) || 'null');
    if (!value || typeof value.response !== 'string' || typeof value.notes !== 'string') return { ...blank };
    return { response: value.response, notes: value.notes, completed: value.completed === true, checks: Array.isArray(value.checks) ? value.checks.filter((v: unknown) => typeof v === 'string') : [] };
  } catch { return { ...blank }; }
}

function download(blob: Blob, name: string) {
  const href = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = href; link.download = name; link.click();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}

export function VoiceRecorder() {
  const [recording, setRecording] = useState(false);
  const [audio, setAudio] = useState('');
  const [audioExtension, setAudioExtension] = useState('webm');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const audioRef = useRef('');
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (recorder.current?.state === 'recording') recorder.current.stop();
      stream.current?.getTracks().forEach(track => track.stop());
      if (audioRef.current) URL.revokeObjectURL(audioRef.current);
    };
  }, []);
  const start = async () => {
    setError(''); setPending(true);
    try {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') throw new Error('Recording is unavailable here. Type your transcript below instead.');
      const acquired = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!mounted.current) { acquired.getTracks().forEach(track => track.stop()); return; }
      stream.current = acquired;
      const next = new MediaRecorder(acquired);
      recorder.current = next;
      const chunks: BlobPart[] = [];
      next.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
      next.onstop = () => {
        acquired.getTracks().forEach(track => track.stop());
        if (!mounted.current) return;
        if (audioRef.current) URL.revokeObjectURL(audioRef.current);
        audioRef.current = URL.createObjectURL(new Blob(chunks, { type: next.mimeType }));
        setAudio(audioRef.current); setAudioExtension(next.mimeType.includes('mp4') ? 'm4a' : next.mimeType.includes('ogg') ? 'ogg' : 'webm'); setRecording(false);
      };
      next.onerror = () => { acquired.getTracks().forEach(track => track.stop()); if (mounted.current) { setError('Recording failed. Please try again or use the transcript field.'); setRecording(false); } };
      next.start(); setRecording(true);
    } catch (err) {
      stream.current?.getTracks().forEach(track => track.stop());
      if (mounted.current) setError(err instanceof Error ? err.message : 'Microphone access failed. You can type your transcript instead.');
    } finally { if (mounted.current) setPending(false); }
  };
  return <div className="material-recorder" data-recording={recording}>
    <button className="btn btn-secondary" disabled={pending} onClick={() => recording ? recorder.current?.stop() : void start()}>{pending ? 'Waiting for microphone…' : recording ? 'Stop recording' : 'Record speaking response'}</button>
    {recording && <span role="status">Recording…</span>}
    {error && <p role="alert">{error}</p>}
    {audio && <><StudyAudioPlayer src={audio} label="My speaking recording" /><a href={audio} download={`oet-speaking.${audioExtension}`}>Download recording before leaving</a></>}
  </div>;
}

function PracticeWorkspace({ file, skill, openPage, hasAnswer, onNavigate }: { file: Material; skill: OetSubtest; openPage?: number; hasAnswer: boolean; onNavigate: (section: NavSection, itemId?: string) => void }) {
  const baseKey = `oet-supplied-v1:${file.id}:${skill}`;
  const [drafts, setDrafts] = useState<Record<string,SavedPractice>>(() => ({[baseKey]:readSaved(baseKey)}));
  const [saveError, setSaveError] = useState(false);
  const [wideSource,setWideSource] = useState(true);
  const [earlier, setEarlier] = useState<EarlierDraft[]>([]);
  const findEarlier = useCallback((units: string[]) => setEarlier(earlierWork(file, units)), [file]);
  const [structured, setStructured] = useState(false);
  const [context, setContext] = useState<MaterialContext | null>(null);
  const [duration, setDuration] = useState(skill === 'writing' ? 40 : skill === 'speaking' ? 5 : 15);
  const [remaining, setRemaining] = useState(duration * 60);
  const [deadline, setDeadline] = useState<number | null>(null);
  const firstUnit = useRef<string | null>(null);
  const lastUnit = useRef<string | null>(null);
  const storageKey = context ? `${baseKey}:${context.id}` : baseKey;
  const saved = drafts[storageKey] ?? readSaved(storageKey);
  const changeContext = useCallback((next:MaterialContext | null) => {
    setContext(next);
    if (!next) return;
    if (lastUnit.current!==next.id) { lastUnit.current=next.id;setDeadline(null);setRemaining(duration*60); }
    if (firstUnit.current===null) {
      firstUnit.current=next.id;
      // Keep an earlier file-level draft visible in the first selected task.
      const destination=`${baseKey}:${next.id}`;
      try {
        if (!localStorage.getItem(destination)) {
          let previous=readSaved(baseKey);
          if (!previous.response && !previous.notes && !previous.checks.length) {
            // A formerly grouped source may now open under its own file. Copy
            // only one unambiguous draft for this exact task and skill.
            const matches = new Map<string,SavedPractice>();
            for (let index=0;index<localStorage.length;index++) {
              const candidate=localStorage.key(index);
              if (!candidate?.startsWith('oet-supplied-v1:') || !candidate.includes(`:${skill}:`) || !candidate.endsWith(`:${next.id}`)) continue;
              const draft=readSaved(candidate);
              if (draft.response || draft.notes || draft.checks.length) matches.set(JSON.stringify(draft),draft);
            }
            if (matches.size===1) previous=[...matches.values()][0];
          }
          if (previous.response || previous.notes || previous.checks.length) {
            localStorage.setItem(destination,JSON.stringify(previous));
            setDrafts(current=>({...current,[destination]:previous}));
          }
        }
      } catch { setSaveError(true); }
    }
  },[baseKey,duration,skill]);
  useEffect(() => {
    if (!deadline) return;
    const timer = window.setInterval(() => {
      const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setRemaining(left);
      if (!left) setDeadline(null);
    }, 250);
    return () => clearInterval(timer);
  }, [deadline]);
  const update = (changes: Partial<SavedPractice>) => {
    const next = { ...saved, ...changes }; setDrafts(current=>({...current,[storageKey]:next}));
    try { localStorage.setItem(storageKey, JSON.stringify({ ...next, source: file.sha256 })); setSaveError(false); } catch { setSaveError(true); }
  };
  const ReviewContainer = structured ? 'details' : 'section';
  const wordCount = saved.response.trim().split(/\s+/).filter(Boolean).length;
  const exportDraft = () => download(new Blob([`${title(skill)} practice\nSource: ${file.relativePath}\n\n${saved.response}\n\nReview notes\n${saved.notes}\n\nSelf-review\n${saved.checks.join('\n')}`], { type: 'text/plain;charset=utf-8' }), `${file.filename.replace(/\.[^.]+$/, '')}-${skill}-practice.txt`);
  return <section className="material-workspace" aria-label="Source practice workspace">
    <header className="card material-workspace-header">
      <div><span className="hero-eyebrow">{file.collection} collection · {title(skill)} practice</span><h2>1 · {file.filename}</h2><p>{file.relativePath}</p></div>
      <OriginalLink className="btn btn-secondary" href={materialOriginal(file)} filename={file.filename} format={file.format} download>Download original · {size(file.bytes)}</OriginalLink>
    </header>
    <p className="material-guidance">{guidance[skill]}</p>
    {hasAnswer && <p className="material-answer-ready"><span>A {skill === 'writing' ? 'model letter' : 'model answer'} is drafted for this file. Try the task first, then compare.</span><button type="button" className="btn btn-primary btn-sm" onClick={showModelAnswer}>Show the {skill === 'writing' ? 'model letter' : 'model answer'} ↓</button></p>}
    {skill === 'listening' && <button className="btn btn-secondary" onClick={() => onNavigate('listening')}>Open real listening recordings</button>}
    {skill === 'writing' && <p className="meta">Applying your NotebookLM writing checklist. <a href="#notebook">Review the imported guide →</a></p>}
    {skill !== 'listening' && <div className="reading-paper-actions"><button className="btn btn-secondary" aria-pressed={wideSource} onClick={() => setWideSource(!wideSource)}>{wideSource ? skill === 'reading' ? 'Show source beside questions' : 'Show source beside my response' : 'Expand source to full width'}</button></div>}
    <div className={`material-workspace-grid${(skill === 'writing' || skill === 'speaking') && !wideSource ? ' material-productive-workbench' : ''}`}>
      <MaterialPracticePaper file={file} skill={skill} openPage={openPage} wideSource={wideSource} onAnswers={response=>update({response,completed:false})} onQuestionMode={setStructured} onContext={changeContext} onUnits={findEarlier} />
      <ReviewContainer className="card material-answer material-review-details" aria-label="Your practice response">
        {structured && <summary>4 · Review notes, timer and saved work</summary>}
        <h3>{structured ? '4' : '3'} · {skill === 'writing' ? 'Write your letter and review' : skill === 'speaking' ? 'Practise speaking and review' : structured ? 'Review your work and save notes' : 'Record your answers and review'}</h3>
        <div className="material-timer">
          <label>Practice timer<select value={duration} disabled={deadline !== null} onChange={e => { const minutes = Number(e.target.value); setDuration(minutes); setRemaining(minutes * 60); }}>{[3, 5, 15, 40, 45, 60].map(minutes => <option key={minutes} value={minutes}>{minutes} minutes</option>)}</select></label>
          <strong aria-label="Time remaining">{String(Math.floor(remaining / 60)).padStart(2, '0')}:{String(remaining % 60).padStart(2, '0')}</strong>
          <button className="btn btn-secondary btn-sm" disabled={!remaining} onClick={() => setDeadline(deadline ? null : Date.now() + remaining * 1000)}>{deadline ? 'Pause timer' : 'Start timer'}</button>
          <button className="btn btn-ghost btn-sm" onClick={() => { setDeadline(null); setRemaining(duration * 60); }}>Reset timer</button>
        </div>
        {remaining === 0 && <p role="status">Practice time is up. Your response remains editable and saved.</p>}
        {skill === 'speaking' && <VoiceRecorder />}
        <label className="material-response-label" htmlFor="material-response">{skill === 'writing' ? 'Your letter' : skill === 'speaking' ? 'Your transcript or speaking notes' : structured ? 'Answer summary or additional notes' : 'Your numbered answers'}</label>
        <textarea id="material-response" placeholder={skill === 'writing' ? 'Write your letter here…' : 'Choose the page or task, then record your answers here…'} value={saved.response} onChange={e => update({ response: e.target.value, completed: false })} />
        <div className="material-answer-meta"><span>{wordCount} words</span><span role="status">{saveError ? 'Browser storage unavailable — download your work' : 'Saved on this browser'}</span></div>
        <label htmlFor="material-notes">Page / task, corrections and next steps</label>
        <textarea id="material-notes" className="material-notes" value={saved.notes} onChange={e => update({ notes: e.target.value })} placeholder="e.g. Page 12, Task 2. What will you improve next time?" />
        <fieldset><legend>Self-review</legend>{checklists[skill].map(check => <label key={check}><input type="checkbox" checked={saved.checks.includes(check)} onChange={e => update({ checks: e.target.checked ? [...saved.checks, check] : saved.checks.filter(item => item !== check) })} />{check}</label>)}</fieldset>
        <div className="material-actions"><button className="btn btn-primary" disabled={!saved.response.trim()} onClick={() => { update({ completed: !saved.completed }); if(!saved.completed)finishTestReview(context ? `material-unit:${file.sha256}:${context.id}:${skill}` : file.sha256,context?.title ?? file.filename); }}>{saved.completed ? 'Reviewed ✓ — reopen' : 'Mark as reviewed'}</button><button className="btn btn-secondary" onClick={exportDraft}>Download my work</button></div>
        <p className="meta">Printed keys are shown only when matched to the supplied source. Writing and speaking have no single correct response. Drafts are saved separately for each file, skill and selected task in this profile or browser.</p>
      </ReviewContainer>
    </div>
    {earlier.length > 0 && <details className="card material-source-review"><summary>Earlier saved work for this file ({earlier.length})</summary><p className="meta">Saved before this file’s task list changed. It is kept until you delete it yourself.</p>{earlier.map(draft => <article key={draft.key}><h4>{title(draft.skill)}</h4><pre className="material-earlier-work">{[draft.response, draft.notes && `Notes: ${draft.notes}`].filter(Boolean).join('\n\n')}</pre>{draft.response && <button type="button" className="btn btn-secondary btn-sm" disabled={!!saved.response.trim()} onClick={() => update({ response: draft.response, notes: saved.notes || draft.notes, completed: false })}>Continue this work here</button>}</article>)}</details>}
    <CompletedTestReview completionId={context ? `material-unit:${file.sha256}:${context.id}:${skill}` : file.sha256} />
    <SourcePracticeCoach id={context?.id ?? file.id} title={context?.title ?? file.filename} skill={skill} response={saved.response} textPath={context?.textPath ?? file.textPath} startPage={context?.startPage} endPage={context?.endPage} sourceRanges={context?.ranges} />
  </section>;
}

export function MaterialsPage({ itemId, returnTo, onNavigate }: { itemId?: string; returnTo?: 'recent'; onNavigate: (section: NavSection, itemId?: string) => void }) {
  const [files, setFiles] = useState<Material[]>(catalog.files);
  const [libraryError, setLibraryError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    const readCatalog = async (path: string) => {
      const response=await fetch(url(path),{signal:controller.signal});
      if (!response.ok) throw Error('Library unavailable');
      return response.json();
    };
    void (isDesktop() ? readCatalog('offline-library/catalog.json').catch(async error => {
      if (controller.signal.aborted) throw error;
      const cached=await readCatalog('imported-resources/catalog.json');
      setLibraryError('The local original-file copy is incomplete. Saved text, questions and answers are available; the library update can restore missing originals from GitHub.');
      return cached;
    }) : readCatalog('imported-resources/catalog.json')).then(extra => {
      if (!Array.isArray(extra.files) || extra.files.some((file: Material) => typeof file.id !== 'string' || typeof file.assetPath !== 'string' || !Array.isArray(file.skills))) throw Error('The offline library index is invalid.');
      const known = new Set(catalog.files.map(file => file.sha256));
      if (!controller.signal.aborted) setFiles([...catalog.files, ...extra.files.filter((file: Material) => !known.has(file.sha256))]);
    }).catch(error => { if (!controller.signal.aborted && isDesktop()) setLibraryError(error.message); });
    return () => controller.abort();
  }, []);
  const [query, setQuery] = useState('');
  const [collection, setCollection] = useState('all');
  const listSkill = itemId === 'writing' || itemId === 'speaking' ? itemId : null;
  const [skillFilter, setSkillFilter] = useState<string>(listSkill ?? 'all');
  const [format, setFormat] = useState('all');
  const [completion, setCompletion] = useState('all');
  const { isDone } = useMaterialCompletion();
  const [answers, setAnswers] = useState<ModelAnswerFile | null>(null);
  useEffect(() => { let live = true; void loadModelAnswers().then(file => { if (live) setAnswers(file); }); return () => { live = false; }; }, []);
  const [answered, setAnswered] = useState(false);
  const [allCards, setAllCards] = useState(false);
  const [target] = useState(() => openTarget(itemId));
  const [chosenSkill, setSkill] = useState<OetSubtest | null>(target?.skill ?? null);
  const [limit, setLimit] = useState(18);
  const selected = files.find(file => file.id === itemId);
  const skill = chosenSkill ?? (selected ? skillWithSavedWork(selected.id, openingSkill(selected, answers)) : 'writing');
  const cardSkill = skillFilter === 'writing' || skillFilter === 'speaking' ? skillFilter : null;
  const answerName = cardSkill === 'speaking' ? 'model answer' : 'model letter';
  const hasAnswer = (file: Material) => answersFor(answers, file.sha256, cardSkill ?? undefined).length > 0;
  const matching = files.filter(file => {
    if (answered && cardSkill && !hasAnswer(file)) return false;
    if (completion === 'undone' && isDone(file.sha256) || completion === 'done' && !isDone(file.sha256)) return false;
    const q = query.toLocaleLowerCase().trim();
    return (collection === 'all' || file.collection === collection) && (skillFilter === 'all' || belongsTo(file, skillFilter, answers)) && (format === 'all' || file.format === format) && (!q || `${file.filename} ${file.relativePath} ${file.excerpt}`.toLocaleLowerCase().includes(q));
  });
// Cards with an answer come first; the supplied order is kept otherwise.
  const filtered = cardSkill ? [...matching.filter(hasAnswer), ...matching.filter(file => !hasAnswer(file))] : matching;
  const cards = cardSkill ? answerCards(answers, cardSkill, new Set(files.map(file => file.sha256))).filter(({ answer }) => !query.trim() || `${answer.title} ${answer.source}`.toLocaleLowerCase().includes(query.toLocaleLowerCase().trim())) : [];
  const open = (file: Material) => { rememberOpenTarget({ id: file.id, skill: cardSkill && hasAnswer(file) ? cardSkill : undefined, list: cardSkill ?? undefined }); onNavigate('materials', file.id); };
  const openCard = ({ sha256, page }: AnswerCard) => { const file = files.find(item => item.sha256 === sha256); if (file && cardSkill) { rememberOpenTarget({ id: file.id, skill: cardSkill, page, list: cardSkill }); onNavigate('materials', file.id); } };
  return <div className="page-section materials-page">
    <section className="card materials-hero">
      <div><span className="hero-eyebrow">Your files. Your daily practice.</span><h2>OET & AMR study collection</h2><p>Choose a file, read its text or use a matching recording, then practise and review. Your AMR writing collection comes first.</p><div className="material-stats"><span><strong>{files.length}</strong> supplied files</span><span><strong>{catalog.amrCount}</strong> AMR files</span><span><strong>4</strong> practice modes</span></div></div>
      <div className="materials-hero-mark" aria-hidden="true">OET<span>STUDY / PRACTISE / REVIEW</span></div>
    </section>
    {libraryError && <p role="alert">{libraryError}</p>}
    {selected ? <>
      <CompletedTestReview completionId={selected.sha256} />
      <div className="material-completion-toolbar"><button className="btn btn-ghost" onClick={() => { if (returnTo !== 'recent' && target?.list) onNavigate('materials', target.list); else onNavigate(returnTo === 'recent' ? 'recent' : 'materials'); }}>← {returnTo === 'recent' ? 'Back to recently added files' : 'Back to all supplied files'}</button><MaterialDone fileId={selected.sha256} filename={selected.filename} /></div>
      <div className="material-skill-tabs" role="group" aria-label="Practice skill">{skills.map(item => <button key={item} aria-pressed={skill === item} onClick={() => setSkill(item)}>{title(item)}</button>)}</div>
      <PracticeWorkspace key={`${selected.id}:${skill}`} file={selected} skill={skill} openPage={target?.page} hasAnswer={['writing', 'speaking'].includes(skill) && answersFor(answers, selected.sha256, skill).length > 0} onNavigate={onNavigate} />
    </> : <>
      {itemId && !listSkill && <p role="alert">That source was not found. Choose a file below.</p>}
      <h3>1 · Choose your practice</h3>
      <div className="material-skill-tabs" role="group" aria-label="Filter materials by skill"><button aria-pressed={skillFilter === 'all'} onClick={() => { setSkillFilter('all'); setLimit(18); }}>All materials</button>{skills.map(item => <button key={item} aria-pressed={skillFilter === item} onClick={() => { setSkillFilter(item); setLimit(18); }}>{title(item)} <span>{files.filter(file => belongsTo(file, item, answers)).length}</span></button>)}</div>
      <div className="material-filters"><label>Search your files<input type="search" placeholder="Find a task, topic or filename…" value={query} onChange={e => { setQuery(e.target.value); setLimit(18); }} /></label><label>Collection<select value={collection} onChange={e => { setCollection(e.target.value); setLimit(18); }}><option value="all">OET + AMR</option><option value="AMR">AMR only · 35 files</option><option value="OET">OET folder</option></select></label><label>File type<select value={format} onChange={e => { setFormat(e.target.value); setLimit(18); }}><option value="all">All file types</option>{[...new Set(files.map(file => file.format))].sort().map(item => <option key={item} value={item}>{item.toUpperCase()}</option>)}</select></label></div>
      <div className="material-completion-toolbar"><p className="meta">{filtered.length} files · {isDesktop() ? 'Originals included offline in this Mac app' : 'Originals available on any device'} · Duplicate filenames retained</p><CompletionFilter value={completion} onChange={value => { setCompletion(value); setLimit(18); }} /></div>
      {cardSkill && <label className="material-answered-only"><input type="checkbox" checked={answered} onChange={event => { setAnswered(event.target.checked); setLimit(18); }} /> Only files with a {answerName}</label>}
      {cards.length > 0 && <section className="card material-answer-cards" aria-label={`${title(cardSkill!)} cards with answers`}>
        <h3>{title(cardSkill!)} cards with a {answerName} · {cards.length}</h3>
        <p className="meta">Choose a card to open its {cardSkill === 'writing' ? 'case notes' : 'role-play'}, do the task and then compare with the {answerName}. These answers were drafted for practice; they are not official OET answers.</p>
        <ul>{cards.slice(0, allCards ? cards.length : 12).map(card => <li key={card.answer.id}><button type="button" onClick={() => openCard(card)}>{card.answer.title}<span>{card.answer.source}</span></button></li>)}</ul>
        {cards.length > 12 && <button type="button" className="btn btn-secondary btn-sm" onClick={() => setAllCards(!allCards)}>{allCards ? 'Show fewer cards' : `Show all ${cards.length} cards`}</button>}
      </section>}
      <div className="material-grid">{filtered.slice(0, limit).map(file => <article className="card material-card" key={file.id}>
        <div className="card-header-row"><span className={`tag ${file.collection === 'AMR' ? 'tag-available' : ''}`}>{file.collection} collection</span><span className="tag">{file.format.toUpperCase()}</span></div>
        <h3>{file.filename}</h3><p>{file.excerpt || 'Open the original document to study this material.'}</p>
        <div className="badge-row">{file.skills.length ? file.skills.map(item => <span key={item} className={`subtest-badge subtest-${item}`}>{item}</span>) : <span className="tag">Unclassified source</span>}{answersFor(answers, file.sha256, 'writing').length > 0 && <span className="tag tag-available">Model letter</span>}{answersFor(answers, file.sha256, 'speaking').length > 0 && <span className="tag tag-available">Model dialogue</span>}{file.duplicateOf && <span className="tag">Duplicate copy</span>}</div>
        <div className="material-card-footer"><button className="btn btn-primary btn-sm" onClick={() => open(file)}>Open & practise →</button><MaterialDone fileId={file.sha256} filename={file.filename} /><span>{size(file.bytes)}</span></div>
      </article>)}</div>
      {!filtered.length && <div className="card"><h3>No matching files</h3><p>Try another search or choose a different collection.</p></div>}
      {filtered.length > limit && <button className="btn btn-secondary" onClick={() => setLimit(limit + 18)}>Show more files ({filtered.length - limit} remaining)</button>}
      <p className="material-library-note">{files.length} supplied entries; exact duplicates share their stored originals. Scanned pages may not have searchable text. Anki decks and other non-previewable files are available to download. Materials retain their original authorship; inclusion does not grant a reuse licence.</p>
    </>}
  </div>;
}
