export type Side = { setting: string; role: string; text: string; tasks: string[] };
export function splitCard(text: string): { card: string; patient: string } | null;
export function readCards(text: string): Map<string, { D?: Side; P?: Side; fix: [string, string][] }>;
export function cardText(side: Side, role: string): string;
export function tidy(text: string): string;
export function tasksOf(card: string): string[];
export function backgroundOf(card: string, tasks: string[]): string;
