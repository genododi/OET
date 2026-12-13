import published from '../../public/material-practice/model-answers.json';
import index from '../../public/material-practice/index.json';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MaterialModelAnswer } from './MaterialModelAnswer';
import { resetModelAnswersForTests } from '../lib/modelAnswers';


afterEach(() => { cleanup(); vi.unstubAllGlobals(); resetModelAnswersForTests(); });

describe('drafted model answers for Telegram speaking cards', () => {
  it('shows the doctor-led model dialogue and useful phrases for a matching card', async () => {
    const sha = Object.keys(published.bySha)[0];
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => published }));
    render(<MaterialModelAnswer sha256={sha} />);
    const answers = published.answers as Record<string, { title: string; turns: { text: string }[] }>;
    const answer = answers[(published.bySha as Record<string, string[]>)[sha][0]];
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
    expect(Object.keys(published.answers).length).toBeGreaterThanOrEqual(39);
  });
});
