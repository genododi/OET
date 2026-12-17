import { useEffect, useState } from 'react';
import { loadModelAnswers, type ModelAnswerFile } from '../lib/modelAnswers';
import { AnswerBody } from './MaterialModelAnswer';
import '../pages/materials.css';

/** The model letter for an in-app writing test, such as "benchmark:writing-3" or "official:1". */
export function TestModelLetter({ test }: { test: string }) {
  const [file, setFile] = useState<ModelAnswerFile | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    void loadModelAnswers().then(loaded => { if (live) { setFile(loaded); setFailed(!loaded); } });
    return () => { live = false; };
  }, [attempt]);
  if (failed) return <p className="meta" role="status">The model letter could not be loaded. <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAttempt(attempt + 1)}>Try again</button></p>;
  if (!file) return null;
  const answers = (file.byTest?.[test] ?? []).map(id => file.answers[id]).filter(Boolean);
  if (!answers.length) return <p className="source-document-notice" role="status">No model letter has been written for this test yet.</p>;
  return <>{answers.map(answer => <details className="card material-source-review material-model-answer" key={`${test}-${answer.id}`}>
    <summary>Show / hide model letter · {answer.title}</summary>
    <AnswerBody answer={answer} />
  </details>)}</>;
}
