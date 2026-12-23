import type { SessionTask } from '../types/session';

/**
 * An offline practice patient for when no live AI is connected. It raises the
 * concerns on the role-play card one at a time and reacts to the doctor's
 * checks and closing. It never invents symptoms, numbers, doses or results.
 */
export interface PatientTurn { doctor: string; patient: string }

const CONCERNS: [RegExp, string][] = [
  [/urgent|seek|warning|red flag|escalat|emergenc|safety/i, 'When should I worry and get help straight away?'],
  [/side effect|medic|drug|tablet|dose|inhaler/i, 'Is the medicine safe for me to keep taking?'],
  [/explain|cause|diagnos|plain language|what is/i, 'Sorry, could you explain what that actually means for me?'],
  [/swap|diet|lifestyle|food|exercise|change|smok|alcohol/i, 'What could I realistically change day to day?'],
  [/step|instruct|technique|how to|demonstrat|teach/i, 'Could you go through the steps again slowly?'],
  [/reassur|concern|anxi|worr|empath|acknowledg|fear/i, 'I’m still quite anxious about all this, to be honest.'],
  [/follow|review|appointment|test|referr|next/i, 'What happens next? Do I need to come back?'],
];
const FILLERS = [
  'Right. And is it serious?',
  'I see. Will it get better on its own?',
  'Okay. Is there anything else I should know?',
  'That helps, thank you. What should I tell my family?',
  'Thank you, doctor. That’s clearer now.',
];
const CHECK = /(can|could|would) you (tell|show|explain|repeat)|does that make sense|any questions|in your own words|what will you|let me check|just to check/i;
const CLOSE = /goodbye|take care|see you|that’s all|that's all|bye/i;
const GREETING = /\b(hello|hi|good (morning|afternoon|evening)|my name|i’m dr|i'm dr|brings you|how can i help)\b/i;

function topicOf(task: SessionTask) {
  return task.title.replace(/\s*\(([^)]+)\)/, ' and the $1').replace(/^./, c => c.toLowerCase());
}

function cardPoints(task: SessionTask) {
  const bullets = (task.prompt ?? '').split('\n').filter(line => line.trim().startsWith('•')).map(line => line.replace(/^\s*•\s*/, ''));
  return [...bullets, ...(task.checklist ?? [])];
}

export function scriptedPatientReply(task: SessionTask, doctor: string, history: PatientTurn[]): string {
  const said = new Set(history.map(turn => turn.patient));
  const fresh = (line: string) => !said.has(line);
  if (!history.length && (GREETING.test(doctor) || doctor.includes('?'))) {
    return `Hello, doctor. I’ve come to talk about ${topicOf(task)}. I’m a bit worried and not sure what I should do.`;
  }
  if (CLOSE.test(doctor)) return [ 'Thank you for your time, doctor. Goodbye.', 'Thanks again. Bye.' ].find(fresh) ?? 'Goodbye.';
  if (CHECK.test(doctor)) {
    return [
      'So, if I’ve understood properly, I should follow what you’ve just explained, and get help if things get worse. I’ll do that.',
      'Yes, I think I’ve got it now. Thank you for explaining it so clearly.',
    ].find(fresh) ?? 'Yes, that all makes sense.';
  }
  const points = cardPoints(task);
  const concerns = CONCERNS.filter(([pattern]) => points.some(point => pattern.test(point))).map(([, line]) => line);
  return [...concerns, ...FILLERS].find(fresh) ?? 'Okay, thank you, doctor.';
}
