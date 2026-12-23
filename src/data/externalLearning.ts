/**
 * Free outside lessons that support OET Medicine preparation. They are linked,
 * never copied: each opens on its publisher's own site with its own answers.
 * They are general-English practice, not OET papers or OET scores.
 */
export interface ExternalLesson {
  title: string;
  url: string;
  level?: 'Easy' | 'Intermediate' | 'Difficult';
  skill?: 'speaking' | 'listening' | 'writing' | 'vocabulary';
  use: string;
}

/** Randall's ESL Cyber Listening Lab — health and hospital conversations with quizzes. */
export const eslLabListening: ExternalLesson[] = [
  { title: 'Drugs and Medication', level: 'Easy', url: 'https://www.esl-lab.com/easy/drugs-medication/', use: 'Medicine names, doses and instructions said at speed.' },
  { title: 'Medical Advice', level: 'Intermediate', url: 'https://www.esl-lab.com/intermediate/medical-advice/', use: 'A patient describing symptoms; note the advice given, as in Part A.' },
  { title: 'Sleeping Problem', level: 'Intermediate', url: 'https://www.esl-lab.com/intermediate/sleeping-problem/', use: 'History-taking language for a common complaint.' },
  { title: 'A Healthy Lifestyle', level: 'Intermediate', url: 'https://www.esl-lab.com/intermediate/healthy-lifestyle/', use: 'Lifestyle advice and the reasons behind it.' },
  { title: 'Online Medical Information', level: 'Intermediate', url: 'https://www.esl-lab.com/intermediate/online-medical/', use: 'Opinions and attitudes, as in Part C.' },
  { title: 'Hospital Stay', level: 'Difficult', url: 'https://www.esl-lab.com/difficult/hospital-stay/', use: 'A longer hospital conversation; follow who says what.' },
  { title: 'Diet Plan', level: 'Difficult', url: 'https://www.esl-lab.com/difficult/diet-plan/', use: 'Detailed advice with numbers to catch.' },
  { title: '72-Hour Emergency Kit', level: 'Difficult', url: 'https://www.esl-lab.com/difficult/emergency-kit/', use: 'Fast, detailed instructions for note-taking practice.' },
];

/** engVid video lessons chosen for patient-facing and clinical English. */
export const engVidLessons: ExternalLesson[] = [
  { title: 'How to Give Bad News: 6 Easy English Expressions', skill: 'speaking', url: 'https://www.engvid.com/how-to-give-bad-news-6-easy-english-expressions/', use: 'Breaking difficult news gently in a role-play.' },
  { title: 'Polite & Professional English: How to soften your language', skill: 'speaking', url: 'https://www.engvid.com/polite-professional-english-how-to-soften-your-language/', use: 'Softening advice so the patient feels respected.' },
  { title: 'Polite English: Modals for Advice – should, must, have to', skill: 'speaking', url: 'https://www.engvid.com/polite-english-modals-for-advice/', use: 'Giving recommendations at the right strength.' },
  { title: 'Polite English: Ask Better Questions', skill: 'speaking', url: 'https://www.engvid.com/polite-english-ask-better-questions/', use: 'Open questions that draw out the patient’s concerns.' },
  { title: 'Affect or effect? Infer or imply? Sympathy or empathy?', skill: 'writing', url: 'https://www.engvid.com/affect-effect-infer-imply-sympathy-empathy/', use: 'Word pairs that are easy to confuse in letters.' },
  { title: 'Listening, Vocabulary, Comprehension: Medical words in business English', skill: 'listening', url: 'https://www.engvid.com/listening-vocabulary-comprehension-medical-business-english/', use: 'Listening for medical words used in everyday speech.' },
  { title: 'Learn REAL ENGLISH: Going to the hospital', skill: 'listening', url: 'https://www.engvid.com/learn-real-english-going-to-the-hospital/', use: 'Natural hospital conversations at normal speed.' },
  { title: 'Medical Vocabulary for English Learners', skill: 'vocabulary', url: 'https://www.engvid.com/medical-vocabulary-for-english-learners/', use: 'Lay terms patients use for common conditions.' },
  { title: 'English Vocabulary for Visiting the Doctor', skill: 'vocabulary', url: 'https://www.engvid.com/english-vocabulary-visiting-the-doctor/', use: 'What patients say when they describe a problem.' },
  { title: '“I’m Sick!” 40+ Phrases to Talk about Being Sick', skill: 'vocabulary', url: 'https://www.engvid.com/40-english-phrases-to-talk-about-being-sick/', use: 'Everyday symptom language to recognise and use.' },
  { title: '15 Phrasal Verbs about Sickness', skill: 'vocabulary', url: 'https://www.engvid.com/phrasal-verbs-sickness/', use: 'Phrasal verbs such as “come down with” and “pass out”.' },
  { title: 'Learn English Vocabulary: Your Body & Organs', skill: 'vocabulary', url: 'https://www.engvid.com/learn-english-vocabulary-body-organs/', use: 'Plain words for explaining anatomy to a patient.' },
  { title: '10 English Idioms from Health & Medicine', skill: 'vocabulary', url: 'https://www.engvid.com/10-english-idioms-health-medicine/', use: 'Idioms patients may use, so you can respond to them.' },
];
