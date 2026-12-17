import { letterCriteria, type LetterChoices } from '../lib/letterCriteria';

export function LetterCriteria({ paragraphs, ...choices }: { paragraphs: string[] } & LetterChoices) {
  return <section className="letter-criteria" aria-label="How this letter meets the OET criteria">
    <h4>How this letter meets the OET criteria</h4>
    <dl>{letterCriteria(paragraphs, choices).criteria.map(item => <div key={item.name}><dt><span>{item.name}</span> <small>marked out of {item.max}</small></dt><dd>{item.note}</dd></div>)}</dl>
  </section>;
}
