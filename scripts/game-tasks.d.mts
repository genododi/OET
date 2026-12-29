export function splitCard(text: string, id: string): { card: string; patient: string } | null;
export function tasksOf(card: string, id?: string): string[];
export function backgroundOf(card: string, tasks: string[]): string;
