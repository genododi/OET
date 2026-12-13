import { useEffect, useState } from 'react';
import { loadModelAnswers, type ModelAnswer } from '../lib/modelAnswers';

export function MaterialModelAnswer({ sha256 }: { sha256: string }) {
  const [answers, setAnswers] = useState<ModelAnswer[]>([]);
  useEffect(() => {
    let live = true;
    void loadModelAnswers().then(file => {
      if (!live || !file) return;
      setAnswers((file.bySha[sha256] ?? []).map(id => file.answers[id]).filter(Boolean));
    });
    return () => { live = false; };
  }, [sha256]);
  if (!answers.length) return null;
  return <>{answers.map(answer => <details className="card material-source-review material-model-answer" key={answer.id}>
    <summary>Show / hide drafted model answer · {answer.title}</summary>
    <p className="meta">{answer.source}. Try the role-play yourself first, then compare. This is an original practice answer drafted for you, not official OET material; the doctor's lines are yours to say.</p>
    {answer.phrases.length > 0 && <div className="material-model-phrases"><strong>Useful phrases</strong><ul>{answer.phrases.map(phrase => <li key={phrase}>{phrase}</li>)}</ul></div>}
    <ol className="material-model-dialogue">{answer.turns.map((turn, index) => <li key={index} className={`material-model-turn ${turn.role}`}><span className="tag">{turn.role === 'doctor' ? 'Doctor (you)' : 'Patient / carer'}</span> {turn.text}</li>)}</ol>
  </details>)}</>;
}
