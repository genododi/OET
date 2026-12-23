import { expect, it } from 'vitest';
import { engVidLessons, eslLabListening } from './externalLearning';

it('links health listening on ESL Lab and clinical-English lessons on engVid without copying them', () => {
  expect(eslLabListening.length).toBeGreaterThanOrEqual(6);
  expect(engVidLessons.length).toBeGreaterThanOrEqual(10);
  for (const item of eslLabListening) expect(item.url).toMatch(/^https:\/\/www\.esl-lab\.com\/(easy|intermediate|difficult)\/[a-z0-9-]+\/$/);
  for (const item of engVidLessons) expect(item.url).toMatch(/^https:\/\/www\.engvid\.com\/[a-z0-9-]+\/$/);
  const urls = [...eslLabListening, ...engVidLessons].map(item => item.url);
  expect(new Set(urls).size).toBe(urls.length);
  expect(new Set(engVidLessons.map(item => item.skill))).toEqual(new Set(['speaking', 'listening', 'writing', 'vocabulary']));
});
