import published from '../../public/material-practice/model-answers.json';
import index from '../../public/material-practice/index.json';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MaterialModelAnswer } from './MaterialModelAnswer';
import { resetModelAnswersForTests } from '../lib/modelAnswers';


afterEach(() => { cleanup(); vi.unstubAllGlobals(); resetModelAnswersForTests(); });

describe('drafted model answers for Telegram speaking cards', () => {
  it('shows the doctor-led model dialogue and useful phrases for a matching card', async () => {
    const answers = published.answers as unknown as Record<string, { kind: string; title: string; turns: { text: string }[]; pages?: Record<string, number[]> }>;
    const [sha, ids] = Object.entries(published.bySha as Record<string, string[]>).find(([file, ids]) => ids.every(id => answers[id].kind === 'dialogue' && !answers[id].pages?.[file]))!;
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => published }));
    render(<MaterialModelAnswer sha256={sha} skill="speaking" />);
    const answer = answers[ids[0]];
    expect(await screen.findByText(`Show / hide drafted model answer · ${answer.title}`)).toBeInTheDocument();
    expect(screen.getByText(answer.turns[0].text)).toBeInTheDocument();
    expect(screen.getAllByText('Doctor (you)').length).toBeGreaterThan(2);
    expect(screen.getByText('Useful phrases')).toBeInTheDocument();
  });

  it('renders nothing for a file without a drafted answer', async () => {
    const fetcher = vi.fn().mockResolvedValue({ ok: true, json: async () => published });
    vi.stubGlobal('fetch', fetcher);
    const { container } = render(<MaterialModelAnswer sha256={'f'.repeat(64)} />);
    await vi.waitFor(() => expect(fetcher).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });

  it('only links answers to published card files and every linked answer exists', () => {
    for (const [sha, ids] of Object.entries(published.bySha as Record<string, string[]>)) {
      expect((index.files as Record<string, unknown>)[sha], sha).toBeTruthy();
      for (const id of ids) expect((published.answers as Record<string, unknown>)[id], id).toBeTruthy();
    }
    expect(Object.keys(published.answers).length).toBeGreaterThanOrEqual(53);
  });

  it('shows a multi-card file\'s answer on its own card page and lists the others separately, with letters only for writing', async () => {
    const sha = 'a'.repeat(64);
    const file = { version: 1, answers: {
      growth: { id: 'growth', kind: 'dialogue', title: 'Tall 8-year-old', source: 'Card p49', phrases: [], pages: { [sha]: [49] }, turns: [{ role: 'doctor', text: 'Good morning, I am Dr Lee.' }] },
      shingles: { id: 'shingles', kind: 'dialogue', title: 'Post-herpetic neuralgia', source: 'Card p52', phrases: [], pages: { [sha]: [52] }, turns: [{ role: 'doctor', text: 'How is the pain today?' }] },
      referral: { id: 'referral', kind: 'letter', title: 'Referral to cardiology', source: 'Case notes', phrases: [], letter: ['Dear Dr Smith,', 'Re: Mr John Brown'] },
    }, bySha: { [sha]: ['growth', 'shingles', 'referral'] } };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => file }));
    render(<MaterialModelAnswer sha256={sha} skill="speaking" pages={[49]} originalUrl="/OET/original.pdf" />);
    expect(await screen.findByText('Show / hide drafted model answer · Tall 8-year-old')).toBeInTheDocument();
    expect(screen.getByText('Drafted model answers for other cards in this file (1)')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open the card · page 52 ↗' })).toHaveAttribute('href', '/OET/original.pdf#page=52');
    expect(screen.queryByText(/Referral to cardiology/)).toBeNull();
    cleanup(); resetModelAnswersForTests();
    render(<MaterialModelAnswer sha256={sha} skill="writing" />);
    expect(await screen.findByText('Show / hide drafted model letter · Referral to cardiology')).toBeInTheDocument();
    expect(screen.getByText('Re: Mr John Brown')).toBeInTheDocument();
    expect(screen.queryByText(/Tall 8-year-old/)).toBeNull();
  });

  it('uses the answer of the case on screen when it comes from another file of the set', async () => {
    const [opened, source] = ['a'.repeat(64), 'b'.repeat(64)];
    const letter = (id: string) => ({ id, kind: 'letter', title: id, source: '', phrases: [], letter: ['Dear Dr Smith,'] });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ version: 1, answers: { one: letter('one'), two: letter('two') }, bySha: { [opened]: ['one'], [source]: ['two'] } }) }));
    render(<MaterialModelAnswer sha256={opened} sourceSha256={source} skill="writing" pages={[1]} />);
    expect(await screen.findByText('Show / hide drafted model letter · two')).toBeInTheDocument();
    expect(screen.queryByText(/ · one/)).toBeNull();
  });

  it('says honestly when a writing card has no drafted letter, and points to a letter printed in the file', async () => {
    const [printed, nurse, plain, guide] = ['a', 'b', 'c', 'd'].map(letter => letter.repeat(64));
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ version: 1, answers: {}, bySha: {}, writingTasks: { [printed]: { pages: 4, letters: [4] }, [nurse]: { pages: 1, otherProfession: true }, [plain]: { pages: 1 }, [guide]: { pages: 9, guide: true } } }) }));
    render(<MaterialModelAnswer sha256={printed} skill="writing" originalUrl="/OET/card.pdf" />);
    expect(await screen.findByRole('link', { name: 'Open the sample letter ↗' })).toHaveAttribute('href', '/OET/card.pdf#page=4');
    cleanup(); render(<MaterialModelAnswer sha256={nurse} skill="writing" />);
    expect(await screen.findByText(/written for another profession/)).toBeInTheDocument();
    cleanup(); render(<MaterialModelAnswer sha256={plain} skill="writing" />);
    expect(await screen.findByText(/No model letter has been drafted/)).toBeInTheDocument();
    cleanup(); render(<MaterialModelAnswer sha256={guide} skill="writing" />);
    expect(await screen.findByText(/writing guide or a set of corrected letters/)).toBeInTheDocument();
  });

  it('tries again after the answers could not be loaded', async () => {
    const sha = 'a'.repeat(64);
    const file = { version: 1, answers: { one: { id: 'one', kind: 'letter', title: 'one', source: '', phrases: [], letter: ['Dear Dr Smith,'] } }, bySha: { [sha]: ['one'] } };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce({ ok: false }).mockResolvedValue({ ok: true, json: async () => file }));
    render(<MaterialModelAnswer sha256={sha} skill="writing" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Show / hide drafted model letter · one')).toBeInTheDocument();
  });
});
