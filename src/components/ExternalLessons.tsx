import './externalLessons.css';
import { engVidLessons, eslLabListening, type ExternalLesson } from '../data/externalLearning';

const lessonLink = (lesson: ExternalLesson) => <li key={lesson.url}>
  <a href={lesson.url} target="_blank" rel="noopener noreferrer">{lesson.title} ↗</a>
  {lesson.level && <span className="tag">{lesson.level}</span>} <span className="meta">{lesson.use}</span>
</li>;

/** Randall's ESL Cyber Listening Lab: health conversations with the publisher's own quizzes. */
export function EslLabListening() {
  return <section className="card external-lessons" aria-labelledby="esl-lab-heading">
    <span className="section-kicker">EXTRA LISTENING · RANDALL’S ESL CYBER LISTENING LAB</span>
    <h3 id="esl-lab-heading">Health conversations from ESL Lab</h3>
    <p>Short everyday recordings with quizzes on the ESL Lab site. Listen once, take notes as in OET Part A, then check with the site’s quiz and script. These are general English, not OET papers.</p>
    <ul className="external-lesson-list">{eslLabListening.map(lessonLink)}</ul>
    <p className="meta">Opens esl-lab.com in a new tab and needs internet. More levels: <a href="https://www.esl-lab.com/" target="_blank" rel="noopener noreferrer">esl-lab.com ↗</a></p>
  </section>;
}

/** engVid free video lessons, grouped by the OET skill they help with. */
export function EngVidLessons({ skills = ['speaking', 'listening', 'writing', 'vocabulary'] }: { skills?: NonNullable<ExternalLesson['skill']>[] }) {
  const names = { speaking: 'Speaking role-plays', listening: 'Listening', writing: 'Writing', vocabulary: 'Patient vocabulary' };
  return <section className="card external-lessons" aria-labelledby="engvid-heading">
    <span className="section-kicker">VIDEO LESSONS · ENGVID</span>
    <h3 id="engvid-heading">engVid lessons for clinical English</h3>
    <p>Free video lessons by engVid teachers, chosen for talking with patients and writing to colleagues.</p>
    {skills.map(skill => <div key={skill}><h4>{names[skill]}</h4><ul className="external-lesson-list">{engVidLessons.filter(lesson => lesson.skill === skill).map(lessonLink)}</ul></div>)}
    <p className="meta">Opens engvid.com in a new tab and needs internet. All lessons: <a href="https://www.engvid.com/english-lessons/" target="_blank" rel="noopener noreferrer">engvid.com ↗</a></p>
  </section>;
}
