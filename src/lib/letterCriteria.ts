/** Case-note choices recorded by whoever drafted the letter. */
export type LetterChoices = { kept?: string; left?: string };
const CLOSING = /^(yours (sincerely|faithfully)|kind regards)/i;
const REQUEST = /\b(grateful|appreciate[ds]?|please|requires?|needs?)\b/i;
const CONTACT = /\bcontact (me|us)\b|further information|any questions/i;
const sentences = (text: string) => text.match(/[^.!?]+(?:[.!?](?!\s|$)[^.!?]*)*[.!?]?/g)?.map(item => item.trim()).filter(Boolean) ?? [];

/** How a model letter meets the six official OET Writing criteria, worked out from the letter itself so every new letter gets it. */
export function letterCriteria(paragraphs: string[], { kept, left }: LetterChoices = {}) {
  const greetingAt = paragraphs.findIndex(line => /^dear\b/i.test(line));
  const closingAt = paragraphs.findIndex(line => CLOSING.test(line));
  const body = paragraphs.slice(greetingAt + 1, closingAt < 0 ? undefined : closingAt).filter(line => !/^re:/i.test(line));
  const bodyWords = body.join(' ').split(/\s+/).filter(Boolean).length;
  const asks = (line: string) => sentences(line).find(item => REQUEST.test(item) && !CONTACT.test(item));
  const request = body.slice(1).reverse().map(asks).find(Boolean);
  const length = bodyWords < 170 ? ' These case notes are shorter than real exam notes, so this letter is too; nothing was invented to fill it.'
    : bodyWords > 210 ? ' In the exam, aim for a slightly shorter letter.' : '';
  return {
    bodyWords,
    criteria: [
      { name: 'Purpose', max: 3, note: `The reason for writing is clear at once: “${sentences(body[0] ?? '')[0] ?? ''}”${request ? ` The request is just as clear: “${request}”` : ''}` },
      { name: 'Content', max: 7, note: kept ? `Kept: ${kept}` : 'The letter uses only facts from the case notes and keeps those the reader needs in order to act.' },
      { name: 'Conciseness & Clarity', max: 7, note: `The body is ${bodyWords} words; the exam guide is about 180–200.${length}${left ? ` Left out: ${left}` : ''}` },
      { name: 'Genre & Style', max: 7, note: `${greetingAt >= 0 && closingAt >= 0 ? `“${paragraphs[greetingAt]}” is matched with “${paragraphs[closingAt]}” ` : ''}The tone is polite and professional, and the wording suits the person reading it.` },
      { name: 'Organisation & Layout', max: 7, note: `${body.length} paragraphs, each with its own job: the purpose comes first, the supporting details follow in groups, and the request or follow-up comes near the end.` },
      { name: 'Language', max: 7, note: 'The notes are turned into full sentences with accurate tenses, linking words and clinical vocabulary. Check your own letter for articles, prepositions and spelling.' },
    ],
  };
}
