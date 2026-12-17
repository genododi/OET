import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import published from '../../public/material-practice/model-answers.json';
import { resetModelAnswersForTests } from '../lib/modelAnswers';
import { writingTasks } from '../data/sessionTaskBank';
import { evaluateWritingDraft } from '../lib/oetScoring';
import { TestModelLetter } from './TestModelLetter';
import { TaskReviewPanel } from './SessionReviewPanel';
import { OfficialPaperRunner } from './OfficialPaperRunner';
import { FullPaperSitting } from './FullPaperSitting';
import { BenchmarkPage } from '../pages/BenchmarkPage';
import { JahshanProductivePractice } from '../pages/JahshanProductivePractice';
vi.mock('./PdfViewer', () => ({ PdfViewer: () => null }));

const offline = () => vi.stubGlobal('fetch', vi.fn(async (url: string) => String(url).includes('model-answers.json') ? { ok: true, json: async () => published } : { ok: false, json: async () => ({}) }));
beforeEach(() => { localStorage.clear(); offline(); });
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); resetModelAnswersForTests(); });

it('shows the Benchmark test its own letter, hidden until opened, with the six OET criteria', async () => {
  render(<BenchmarkPage itemId="writing-2" onNavigate={vi.fn()} />);
  const summary = await screen.findByText(/Show \/ hide model letter/);
  expect(summary.closest('details')).not.toHaveAttribute('open');
  expect(screen.getByText('Re: Mrs Kathy Jonnas Shawn, aged 26')).toBeInTheDocument();
  expect(screen.queryByText(/Mrs Julia Smith, aged 21/)).not.toBeInTheDocument();
  for (const name of ['Purpose', 'Content', 'Conciseness & Clarity', 'Genre & Style', 'Organisation & Layout', 'Language']) expect(screen.getByText(name)).toBeInTheDocument();
});
it('keeps the official letter out of the timed test and shows it once the test is finished', async () => {
  vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-17T10:00:00Z'));
  render(<OfficialPaperRunner skill="writing" sample={1} onExit={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: 'Start timed writing' }));
  await act(async () => { await vi.advanceTimersByTimeAsync(1000); });
  expect(screen.queryByText(/model letter ·/)).not.toBeInTheDocument();
  await act(async () => { await vi.advanceTimersByTimeAsync(2700_000); });
  expect(screen.getByText('Re: Ms Anne Hall, DOB 19/09/1972')).toBeInTheDocument();
});
it('shows the letter after a full written sitting', async () => {
  localStorage.setItem('oet-full-paper-sitting-2-v1', JSON.stringify({ phase: 'done', listeningStartedAt: 1 }));
  render(<FullPaperSitting sample={2} onExit={vi.fn()} />);
  expect(await screen.findByText('Re: Mrs Priya Sharma, DOB 08/05/1958')).toBeInTheDocument();
});
it('shows each Jahshan writing sample its letter, and speaking none', async () => {
  const view = render(<JahshanProductivePractice skill="writing" />);
  expect(await screen.findByText('Re: Ms Anne Hall, DOB 19/09/1972')).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Choose a sample'), { target: { value: '2' } });
  expect(await screen.findByText('Re: Mrs Priya Sharma, DOB 08/05/1958')).toBeInTheDocument();
  view.unmount();
  render(<JahshanProductivePractice skill="speaking" />);
  expect(screen.queryByText(/model letter/)).not.toBeInTheDocument();
});
it('reviews a practice letter against a full model letter and its left-out notes', () => {
  const task = writingTasks.find(item => item.id === 'write-33')!;
  render(<TaskReviewPanel task={task} mcqEval={null} speakingEval={null} writingEval={evaluateWritingDraft(task, 'Dear Dr Patel,')} userDraft="Dear Dr Patel," />);
  expect(screen.getByText(/Show \/ hide model letter/)).toBeInTheDocument();
  expect(screen.getByText(/Left out: .*tennis elbow/)).toBeInTheDocument();
});
it('ends the source line with a single full stop', async () => {
  render(<TestModelLetter test="benchmark:writing-1" />);
  expect(await screen.findByText(/reported as written\. Write your own letter first/)).toBeInTheDocument();
});
it('says so plainly when a new test has no letter yet', async () => {
  render(<TestModelLetter test="benchmark:writing-99" />);
  expect(await screen.findByText(/No model letter has been written for this test yet/)).toBeInTheDocument();
});
