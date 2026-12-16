import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MaterialsPage } from './MaterialsPage';
import catalog from '../data/desktopMaterials.generated.json';
import { resetModelAnswersForTests } from '../lib/modelAnswers';
const task = catalog.files.find(file => file.filename === 'Sample Writing Task 1.docx')!;
beforeEach(() => { localStorage.clear(); vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ text: 'Darren Walker — supplied case notes' }) })); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); resetModelAnswersForTests(); });

describe('supplied source practice', () => {
  it('returns to Recently Added only when the file was opened there', async () => {
    const navigate = vi.fn();
    const view = render(<MaterialsPage itemId={task.id} returnTo="recent" onNavigate={navigate} />);
    fireEvent.click(screen.getByRole('button', { name: '← Back to recently added files' }));
    expect(navigate).toHaveBeenCalledWith('recent');
    expect(screen.queryByRole('button', { name: '← Back to all supplied files' })).toBeNull();
    view.rerender(<MaterialsPage itemId={task.id} onNavigate={navigate} />);
    fireEvent.click(screen.getByRole('button', { name: '← Back to all supplied files' }));
    expect(navigate).toHaveBeenLastCalledWith('materials');
    await screen.findByText('Darren Walker — supplied case notes');
  });
  it('filters the complete AMR collection and searches original filenames', () => {
    render(<MaterialsPage onNavigate={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Collection'), { target: { value: 'AMR' } });
    expect(screen.getByText(/35 files · Originals/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Search your files'), { target: { value: 'Sample Writing Task 1' } });
    expect(screen.getByText(/1 files · Originals/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: task.filename })).toBeInTheDocument();
  });
  it('restores a writing draft after reload and isolates it from other skill responses', async () => {
    const first = render(<MaterialsPage itemId={task.id} onNavigate={vi.fn()} />);
    await screen.findByText('Darren Walker — supplied case notes');
    expect(first.container.querySelector('.material-productive-workbench')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Show source beside my response' }));
    expect(first.container.querySelector('.material-productive-workbench')).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Expand source to full width' }));
    fireEvent.change(screen.getByLabelText('Your letter'), { target: { value: 'Dear Dr Booker, I am referring Mr Walker.' } });
    fireEvent.change(screen.getByLabelText('Page / task, corrections and next steps'), { target: { value: 'Task 1: improve the opening.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Mark as reviewed' }));
    fireEvent.click(screen.getByRole('button', { name: 'Reading' }));
    expect(screen.getByLabelText('Your numbered answers')).toHaveValue('');
    fireEvent.change(screen.getByLabelText('Your numbered answers'), { target: { value: '1. Evidence in paragraph 2' } });
    first.unmount();
    render(<MaterialsPage itemId={task.id} onNavigate={vi.fn()} />);
    expect(screen.getByLabelText('Your letter')).toHaveValue('Dear Dr Booker, I am referring Mr Walker.');
    expect(screen.getByLabelText('Page / task, corrections and next steps')).toHaveValue('Task 1: improve the opening.');
    expect(screen.getByRole('button', { name: 'Reviewed ✓ — reopen' })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Your letter'), { target: { value: 'Revised draft' } });
    expect(screen.getByRole('button', { name: 'Mark as reviewed' })).toBeInTheDocument();
  });
  it('retains access to the original when text cannot be loaded', async () => {
    vi.mocked(fetch).mockResolvedValue({ ok: false } as Response);
    render(<MaterialsPage itemId={task.id} onNavigate={vi.fn()} />);
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Text could not be loaded'));
    expect(screen.getByRole('link', { name: /Download original/ })).toHaveAttribute('href', expect.stringContaining(task.assetPath));
  });
  it('labels supplied listening work honestly and links to real audio tests', async () => {
    const navigate = vi.fn();
    render(<MaterialsPage itemId={task.id} onNavigate={navigate} />);
    fireEvent.click(screen.getByRole('button', { name: 'Listening' }));
    expect(screen.getByText(/Match the title, test number and part/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Open real listening recordings' }));
    expect(navigate).toHaveBeenCalledWith('listening');
    await screen.findByText('Darren Walker — supplied case notes');
  });
});

it('opens PDF text first and remembers the original page without changing the draft', async () => {
  const pdf = catalog.files.find(file => file.collection === 'AMR' && file.format === 'pdf')!;
  vi.mocked(fetch).mockResolvedValue({ ok: true, json: async () => ({ text: 'Complete source', pages: [
    { number: 1, text: 'First page case notes', extraction: 'text' },
    { number: 2, text: 'Scanned second page instructions', extraction: 'ocr' },
  ] }) } as Response);
  const view = render(<MaterialsPage itemId={pdf.id} onNavigate={vi.fn()} />);
  await screen.findByText('First page case notes');
  expect(view.container.querySelector('iframe')).toBeNull();
  fireEvent.change(screen.getByLabelText('Your letter'), { target: { value: 'Saved letter' } });
  fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
  expect(screen.getByText('Scanned second page instructions')).toBeVisible();
  expect(screen.getByRole('link', { name: 'Open original · page 2 ↗' })).toHaveAttribute('href', expect.stringContaining('#page=2'));
  expect(screen.getByLabelText('Your letter')).toHaveValue('Saved letter');
  view.unmount();
  render(<MaterialsPage itemId={pdf.id} onNavigate={vi.fn()} />);
  await screen.findByText('Scanned second page instructions');
  expect(screen.getByLabelText('Source page')).toHaveValue('2');
  fireEvent.click(screen.getByLabelText('Show all pages'));
  expect(screen.getByText('First page case notes')).toBeVisible();
  expect(screen.getByText('Scanned second page instructions')).toBeVisible();
});

it('plays only the matching audio selected by the learner and releases it on leaving', async () => {
  const create = vi.fn().mockReturnValue('blob:local-matching-audio');
  const revoke = vi.fn();
  vi.stubGlobal('URL', Object.assign(class extends URL {}, { createObjectURL: create, revokeObjectURL: revoke }));
  const view = render(<MaterialsPage itemId={task.id} onNavigate={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: 'Listening' }));
  expect(view.container.querySelector('audio')).toBeNull();
  fireEvent.change(screen.getByLabelText('Choose matching audio'), { target: { files: [new File(['original recording'], 'matching-test.mp3', { type: 'audio/mpeg' })] } });
  expect(view.container.querySelector('audio')).toHaveAttribute('src', 'blob:local-matching-audio');
  expect(view.container.querySelector('audio')).not.toHaveAttribute('controls');
  expect(screen.getByRole('button', { name: 'Play recording' })).toBeVisible();
  await screen.findByText('Darren Walker — supplied case notes');
  fireEvent.click(screen.getByRole('button', { name: 'Writing' }));
  expect(revoke).toHaveBeenCalledWith('blob:local-matching-audio');
  expect(view.container.querySelector('audio')).toBeNull();
});

it('keeps separate writing drafts per selected case and preserves an earlier file-level draft',async()=>{
  const previous={response:'My earlier saved letter',notes:'Keep these notes',completed:false,checks:[]};
  localStorage.setItem(`oet-supplied-v1:${task.id}:writing`,JSON.stringify(previous));
  const document={...task,role:'paper'};
  const sheet={version:1,sourceSha256:task.sha256,documents:[document],units:[1,2].map(number=>({id:`case-${number}`,label:`Case ${number}`,sourceSha256:task.sha256,pages:[number],questions:[],skills:['writing'],recordings:[],answerSources:[]}))};
  vi.stubGlobal('fetch',vi.fn(async(url:string)=>({ok:true,json:async()=>url.includes('/sheets/')?sheet:{text:'Cases',pages:[{number:1,text:'Full case one notes'},{number:2,text:'Full case two notes'}]}})));
  render(<MaterialsPage itemId={task.id} onNavigate={vi.fn()} />);
  await screen.findByText('Full case one notes');
  expect(screen.getByLabelText('Your letter')).toHaveValue(previous.response);
  fireEvent.change(screen.getByLabelText('Task or part'),{target:{value:'case-2'}});
  await screen.findByText('Full case two notes');
  expect(screen.getByLabelText('Your letter')).toHaveValue('');
  fireEvent.change(screen.getByLabelText('Your letter'),{target:{value:'Letter for case two'}});
  fireEvent.change(screen.getByLabelText('Task or part'),{target:{value:'case-1'}});
  await screen.findByText('Full case one notes');
  expect(screen.getByLabelText('Your letter')).toHaveValue(previous.response);
  expect(screen.getByLabelText('Page / task, corrections and next steps')).toHaveValue(previous.notes);
  fireEvent.change(screen.getByLabelText('Task or part'),{target:{value:'case-2'}});
  expect(screen.getByLabelText('Your letter')).toHaveValue('Letter for case two');
});

describe('writing and speaking cards with drafted answers', () => {
  const card = (sha: string, format: string) => ({ ...task, id: `offline-${sha.slice(0, 20)}`, sha256: sha, format, filename: `card.${format}`, relativePath: `card.${format}`, textPath: `${sha}.json`, assetPath: `https://github.com/genododi/OET/releases/download/x/${sha}.${format}`, skills: ['listening', 'reading', 'writing', 'speaking'], excerpt: '', duplicateOf: null });
  const cards = ['pdf', 'jpg', 'docx'].map((format, index) => card(String(index + 1).repeat(64), format));
  const plain = card('9'.repeat(64), 'pdf');
  const answers = { version: 1, answers: { referral: { id: 'referral', kind: 'letter', title: 'Referral to a cardiologist', source: 'Case notes', phrases: [], letter: ['Dear Dr Smith,', 'Re: Mr John Brown'], file: cards[0].sha256 } },
    bySha: Object.fromEntries(cards.map(file => [file.sha256, ['referral']])), writingTasks: Object.fromEntries(cards.map(file => [file.sha256, { pages: 1 }])) };
  const reply = (url: string) => url.includes('model-answers') ? answers : url.includes('catalog.json') ? { files: [plain, ...cards] } : url.includes('/sheets/') ? { version: 0 } : { text: 'Supplied case notes' };
  beforeEach(() => vi.stubGlobal('fetch', vi.fn(async (url: string) => ({ ok: true, json: async () => reply(url) }))));

  it.each(cards.map(file => [file.format, file]))('opens a %s card on Writing with its model letter', async (_format, file) => {
    render(<MaterialsPage itemId={file.id} onNavigate={vi.fn()} />);
    expect(await screen.findByText('Show / hide drafted model letter · Referral to a cardiologist')).toBeInTheDocument();
    expect(screen.getByLabelText('Your letter')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Show the model letter ↓' }));
    expect(screen.getByText('Re: Mr John Brown')).toBeVisible();
  });
  it('lists the answered cards under Writing, puts their files first and opens them there', async () => {
    const navigate = vi.fn();
    render(<MaterialsPage onNavigate={navigate} />);
    fireEvent.click(screen.getByRole('button', { name: /^Writing/ }));
    fireEvent.click(await screen.findByRole('button', { name: /^Referral to a cardiologist/ }));
    expect(navigate).toHaveBeenCalledWith('materials', cards[0].id);
    expect(screen.getAllByText('Model letter').length).toBe(3);
    fireEvent.click(screen.getByLabelText('Only files with a model letter'));
    expect(screen.getByText(/3 files · Originals/)).toBeInTheDocument();
  });
  it('keeps a draft in view when it was saved on the tab the file used to open on', async () => {
    localStorage.setItem(`oet-supplied-v1:${cards[1].id}:listening`, JSON.stringify({ response: 'My saved answer', notes: '', completed: false, checks: [] }));
    render(<MaterialsPage itemId={cards[1].id} onNavigate={vi.fn()} />);
    expect(await screen.findByDisplayValue('My saved answer')).toBeInTheDocument();
  });
});
