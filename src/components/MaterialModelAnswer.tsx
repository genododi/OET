import { useEffect, useState } from 'react';
import { loadModelAnswers, type ModelAnswer, type ModelAnswerFile } from '../lib/modelAnswers';
import { LetterCriteria } from './LetterCriteria';
import { OriginalLink } from './OriginalLink';
import { answersFor } from '../lib/cardAnswers';

interface Props {
  sha256: string;
  /** The practice skill being studied: speaking shows role-play dialogues, writing shows model letters. */
  skill?: 'speaking' | 'writing';
  /** The document shown for the selected task, when it is a separate file of the same set. */
  sourceSha256?: string;
  /** Pages of the selected card or task; answers tied to other pages of a multi-card file are listed separately. */
  pages?: number[];
  /** Link to the original file, so cards on other pages can be opened. */
  originalUrl?: string;
  /** Name and type of that original. */
  filename?: string;
  format?: string;
}

export function AnswerBody({ answer }: { answer: ModelAnswer }) {
  const letter = answer.kind === 'letter';
  return <>
    <p className="meta">{answer.source.replace(/\.$/, '')}. {letter ? 'Write your own letter first, then compare.' : 'Try the role-play yourself first, then compare.'} This is an original practice answer drafted for you, not official OET material{letter ? '.' : "; the doctor's lines are yours to say."}</p>
    {answer.phrases.length > 0 && <div className="material-model-phrases"><strong>Useful phrases</strong><ul>{answer.phrases.map(phrase => <li key={phrase}>{phrase}</li>)}</ul></div>}
    {letter
      ? <><div className="material-model-letter">{(answer.letter ?? []).map((paragraph, index) => <p key={index}>{paragraph}</p>)}</div><LetterCriteria paragraphs={answer.letter ?? []} kept={answer.kept} left={answer.left} /></>
      : <ol className="material-model-dialogue">{(answer.turns ?? []).map((turn, index) => <li key={index} className={`material-model-turn ${turn.role}`}><span className="tag">{turn.role === 'doctor' ? 'Doctor (you)' : 'Patient / carer'}</span> {turn.text}</li>)}</ol>}
  </>;
}

export function MaterialModelAnswer({ sha256, sourceSha256, skill, pages: shownPages, originalUrl: shownOriginal, filename = 'Original', format = 'pdf' }: Props) {
  const [file, setFile] = useState<ModelAnswerFile | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    void loadModelAnswers().then(loaded => { if (live) { setFile(loaded); setFailed(!loaded); } });
    return () => { live = false; };
  }, [attempt]);
  if (failed) return <p className="meta" role="status">Drafted model answers could not be loaded. <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAttempt(attempt + 1)}>Try again</button></p>;
  if (!file) return null;
  const source = sourceSha256 && file.bySha[sourceSha256] ? sourceSha256 : sha256;
  // Page numbers and the original link describe the document on screen, not a fallback to the opened file.
  const onScreen = source === (sourceSha256 ?? sha256);
  const pages = onScreen ? shownPages : undefined;
  const originalUrl = onScreen ? shownOriginal : undefined;
  const answers = answersFor(file, source, skill);
  const task = file.writingTasks?.[source];
  if (!answers.length) {
    if (skill !== 'writing' || !task) return null;
    if (task.guide) return <p className="source-document-notice" role="status">This file is a writing guide or a set of corrected letters, not a task with its own case notes, so it has no model letter.</p>;
    const printed = task.letters?.length ? task.letters : undefined;
    return <p className="source-document-notice" role="status">{printed
      ? <>This file prints its own sample letter on page {printed[0]}{printed.length > 1 ? `–${printed.at(-1)}` : ''}. Write yours first, then compare.{originalUrl && <> <OriginalLink href={originalUrl} filename={filename} format={format} page={printed[0]}>Open the sample letter ↗</OriginalLink></>}</>
      : task.otherProfession ? 'This card was written for another profession, so no Medicine model letter was drafted for it.'
        : 'No model letter has been drafted for this card yet. Parts of the case notes may be missing or unreadable in this file.'}</p>;
  }
  const cardPages = (answer: ModelAnswer) => answer.pages?.[source];
  const here = answers.filter(answer => { const own = cardPages(answer); return !own || !pages?.length || own.some(page => pages.includes(page)); });
  const elsewhere = answers.filter(answer => !here.includes(answer));
  const noun = skill === 'writing' ? 'model letter' : 'model answer';
  return <>
    {here.map(answer => <details className="card material-source-review material-model-answer" key={answer.id}>
      <summary>Show / hide drafted {answer.kind === 'letter' ? 'model letter' : 'model answer'} · {answer.title}</summary>
      <AnswerBody answer={answer} />
    </details>)}
    {elsewhere.length > 0 && <details className="card material-source-review material-model-answer">
      <summary>Drafted {noun}s for other cards in this file ({elsewhere.length})</summary>
      {elsewhere.map(answer => { const first = cardPages(answer)?.[0]; return <details key={answer.id} className="material-model-other">
        <summary>{answer.title}{first ? ` · page ${first}` : ''}</summary>
        {first && originalUrl && <p><OriginalLink href={originalUrl} filename={filename} format={format} page={first}>Open the card · page {first} ↗</OriginalLink></p>}
        <AnswerBody answer={answer} />
      </details>; })}
    </details>}
  </>;
}
