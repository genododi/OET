import { useEffect, useState } from 'react';
import { loadModelAnswers, type ModelAnswer } from '../lib/modelAnswers';

interface Props {
  sha256: string;
  /** The practice skill being studied: speaking shows role-play dialogues, writing shows model letters. */
  skill?: 'speaking' | 'writing';
  /** Pages of the selected card or task; answers tied to other pages of a multi-card file are listed separately. */
  pages?: number[];
  /** Link to the original file, so cards on other pages can be opened. */
  originalUrl?: string;
}

function AnswerBody({ answer }: { answer: ModelAnswer }) {
  const letter = answer.kind === 'letter';
  return <>
    <p className="meta">{answer.source}. {letter ? 'Write your own letter first, then compare.' : 'Try the role-play yourself first, then compare.'} This is an original practice answer drafted for you, not official OET material{letter ? '.' : "; the doctor's lines are yours to say."}</p>
    {answer.phrases.length > 0 && <div className="material-model-phrases"><strong>Useful phrases</strong><ul>{answer.phrases.map(phrase => <li key={phrase}>{phrase}</li>)}</ul></div>}
    {letter
      ? <div className="material-model-letter">{(answer.letter ?? []).map((paragraph, index) => <p key={index}>{paragraph}</p>)}</div>
      : <ol className="material-model-dialogue">{(answer.turns ?? []).map((turn, index) => <li key={index} className={`material-model-turn ${turn.role}`}><span className="tag">{turn.role === 'doctor' ? 'Doctor (you)' : 'Patient / carer'}</span> {turn.text}</li>)}</ol>}
  </>;
}

export function MaterialModelAnswer({ sha256, skill, pages, originalUrl }: Props) {
  const [answers, setAnswers] = useState<ModelAnswer[]>([]);
  useEffect(() => {
    let live = true;
    void loadModelAnswers().then(file => {
      if (!live || !file) return;
      setAnswers((file.bySha[sha256] ?? []).map(id => file.answers[id]).filter(Boolean)
        .filter(answer => !skill || (skill === 'writing') === (answer.kind === 'letter')));
    });
    return () => { live = false; };
  }, [sha256, skill]);
  if (!answers.length) return null;
  const cardPages = (answer: ModelAnswer) => answer.pages?.[sha256];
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
        {first && originalUrl && <p><a href={`${originalUrl}#page=${first}`} target="_blank" rel="noopener noreferrer">Open the card · page {first} ↗</a></p>}
        <AnswerBody answer={answer} />
      </details>; })}
    </details>}
  </>;
}
