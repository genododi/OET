import { lazy, Suspense, useEffect, useState } from 'react';
import { rememberStudyLocation } from './lib/studyResume';
import { Layout } from './components/Layout';
import type { NavSection } from './types';
import { buildHash, isPracticeFilter, parseRoute } from './lib/routing';
import { initPreferredProfession } from './lib/preferredProfession';
const StudyToolsPage = lazy(() => import('./pages/StudyToolsPage').then(m => ({default:m.StudyToolsPage})));
const TestReviewsPage = lazy(() => import('./pages/TestReviewsPage').then(m => ({default:m.TestReviewsPage})));
const WebAppPage = lazy(() => import('./pages/WebAppPage').then(m => ({ default: m.WebAppPage })));

const StartPage = lazy(() => import('./pages/StartPage').then(m => ({ default: m.StartPage })));
const PracticeChoicePage = lazy(() => import('./pages/StartPage').then(m => ({ default: m.PracticeChoicePage })));
const WalkthroughPage = lazy(() => import('./pages/WalkthroughPage').then(m => ({ default: m.WalkthroughPage })));
const NotebookPage = lazy(() => import('./pages/NotebookPage').then(m => ({ default: m.NotebookPage })));
const VirtualPatientPage = lazy(() => import('./pages/VirtualPatientPage').then(m => ({ default: m.VirtualPatientPage })));
const AuthenticListeningPage = lazy(() => import('./pages/AuthenticListeningPage').then(m => ({ default: m.AuthenticListeningPage })));
const RecentMaterialsPage = lazy(() => import('./pages/RecentMaterialsPage').then(module => ({ default: module.RecentMaterialsPage })));
const MaterialsPage = lazy(() => import('./pages/MaterialsPage').then((module) => ({ default: module.MaterialsPage })));
const HomePage = lazy(() => import('./pages/HomePage').then((module) => ({ default: module.HomePage })));
const MentorPage = lazy(() => import('./pages/MentorPage').then((module) => ({ default: module.MentorPage })));
const MistakeNotebookPage = lazy(() => import('./pages/MistakeNotebookPage').then((module) => ({ default: module.MistakeNotebookPage })));
const StudyPlannerPage = lazy(() => import('./pages/StudyPlannerPage').then((module) => ({ default: module.StudyPlannerPage })));
const ResourcesPage = lazy(() => import('./pages/ResourcesPage').then((module) => ({ default: module.ResourcesPage })));
const BenchmarkPage = lazy(() => import('./pages/BenchmarkPage').then(m => ({ default: m.BenchmarkPage })));
const JahshanPage = lazy(() => import('./pages/JahshanPage').then(m => ({ default: m.JahshanPage })));
const OfficialExamPage = lazy(() => import('./pages/OfficialExamPage').then(m => ({ default: m.OfficialExamPage })));
const PracticePage = lazy(() => import('./pages/PracticePage').then((module) => ({ default: module.PracticePage })));
const GuidePage = lazy(() => import('./pages/GuidePage').then((module) => ({ default: module.GuidePage })));
const TipsPage = lazy(() => import('./pages/TipsPage').then((module) => ({ default: module.TipsPage })));
const PearlsPitfallsPage = lazy(() => import('./pages/PearlsPitfallsPage').then((module) => ({ default: module.PearlsPitfallsPage })));
const BooksPage = lazy(() => import('./pages/BooksPage').then((module) => ({ default: module.BooksPage })));
const UsmlePage = lazy(() => import('./pages/UsmlePage').then((module) => ({ default: module.UsmlePage })));

const pageMeta: Record<NavSection, { title: string; subtitle?: string }> = {
  tools: { title: 'More study tools', subtitle: 'Extra practice, guidance and planning' },
  reviews: { title: 'My test reviews', subtitle: 'Mistakes, key points and new learning from your completed tests' },
  app: { title: 'Install & offline study', subtitle: 'iPhone, iPad and your local study profiles' },
  walkthrough: { title: 'Exam walkthroughs', subtitle: 'See the method, try an answer, understand the reasoning' },
  dashboard: { title: 'Detailed dashboard', subtitle: 'Study history and advanced tools' },
  benchmark: { title: 'Benchmark tests', subtitle: 'Reading, Listening, Writing and Speaking practice' },
  jahshan: { title: 'Jahshan Collection', subtitle: 'Reading and Listening books · supplementary Writing and Speaking practice' },
  drills: { title: 'Supplementary learning exercises', subtitle: 'Short coached exercises; not full OET exam papers' },
  notebook: { title: 'NotebookLM Study Notes', subtitle: 'Apply your saved notes to daily practice' },
  listening: { title: 'Real Listening', subtitle: 'Original OET recordings and matching papers' },
  recent: { title: 'Recently added', subtitle: 'New study files from Telegram, local resources and your other collections' },
  materials: { title: 'My OET & AMR Files', subtitle: 'Your supplied materials, with saved practice for every skill' },
  mentor: { title: 'Your OET Mentor', subtitle: 'Interactive lessons, guided answers, and patient conversations' },
  mistakes: {
    title: 'Mistake Notebook',
    subtitle: 'Learn from feedback and make corrections stick',
  },
  home: {
    title: 'Study desk',
    subtitle: 'Your collections, your next test, your learning',
  },
  planner: {
    title: 'Grade A Study Plan',
    subtitle: 'Diagnostic-led Medicine preparation toward 450+',
  },
  resources: {
    title: 'Medicine Resources',
    subtitle: 'Curated, traceable, and rights-aware preparation material',
  },
  mock: {
    title: 'Mock Exams',
    subtitle: 'Official OET on Paper samples · full written sittings and individual sections',
  },
  practice: {
    title: 'Official exam practice',
    subtitle: 'Original OET papers · paper-test timing and instructions',
  },
  guide: {
    title: 'Study Guide',
    subtitle: 'Format, scoring, and profession-specific guidance',
  },
  tips: {
    title: 'Tips & Tricks',
    subtitle: 'Source-governed strategies aligned with official OET criteria',
  },
  pearls: {
    title: 'Pearls & Pitfalls',
    subtitle: 'What to do — and what to avoid',
  },
  experiences: {
    title: 'Medicine Resources',
    subtitle: 'Curated, traceable, and rights-aware preparation material',
  },
  books: {
    title: 'Book PDFs',
    subtitle: 'Study books and compilations',
  },
  'experience-pdfs': {
    title: 'Medicine Resources',
    subtitle: 'Curated, traceable, and rights-aware preparation material',
  },
  usmle: {
    title: 'USMLE Study',
    subtitle: 'Step 1 and Step 2 CK sources, with your own saved study progress',
  },
  patient: { title: 'Live virtual patient', subtitle: 'Timed OET Speaking role-plays with a patient who talks back' },
};

function App() {
  const [route, setRoute] = useState(parseRoute);
  const [preferredProfession] = useState(() => initPreferredProfession());
  const meta = pageMeta[route.section];
  useEffect(() => { rememberStudyLocation(route); }, [route]);

  useEffect(() => {
    const onRouteChange = () => setRoute(parseRoute());
    window.addEventListener('hashchange', onRouteChange);
    window.addEventListener('popstate', onRouteChange);
    return () => {
      window.removeEventListener('hashchange', onRouteChange);
      window.removeEventListener('popstate', onRouteChange);
    };
  }, []);

  const navigate = (section: NavSection, itemId?: string, returnTo?: 'recent') => {
    setRoute({ section, itemId, returnTo });
    const hash = buildHash(section, itemId, returnTo);
    if (hash) {
      window.history.pushState(null, '', hash);
    } else {
      window.history.pushState(null, '', window.location.pathname);
    }
    window.scrollTo({ top: 0, behavior: section === 'recent' ? 'instant' : 'smooth' });
  };

  const practiceFilter = route.section === 'practice' && isPracticeFilter(route.itemId)
    ? route.itemId
    : undefined;

  const renderPage = () => {
    switch (route.section) {
      case 'tools': return <StudyToolsPage onNavigate={navigate} />;
      case 'reviews': return <TestReviewsPage />;
      case 'app': return <WebAppPage />;
      case 'notebook': return <NotebookPage />;
      case 'listening': return <AuthenticListeningPage />;
      case 'recent': return <RecentMaterialsPage onNavigate={navigate} />;
      case 'materials':
        return <MaterialsPage key={route.itemId ?? 'library'} itemId={route.itemId} returnTo={route.returnTo} onNavigate={navigate} />;
      case 'mentor':
        return <MentorPage onNavigate={navigate} />;
      case 'mistakes':
        return <MistakeNotebookPage onNavigate={navigate} />;
      case 'home': return <StartPage onNavigate={navigate} />;
      case 'walkthrough': return <WalkthroughPage itemId={route.itemId} onNavigate={navigate} />;
      case 'dashboard':
        return <HomePage onNavigate={navigate} preferredProfession={preferredProfession} />;
      case 'planner':
        return <StudyPlannerPage onNavigate={navigate} />;
      case 'resources':
        return <ResourcesPage onNavigate={navigate} />;
      case 'benchmark': return <BenchmarkPage key={route.itemId ?? 'listening-1'} itemId={route.itemId} onNavigate={navigate} />;
      case 'jahshan':
        return <JahshanPage key={route.itemId ?? 'listening'} initialSkill={route.itemId === 'reading' || route.itemId === 'writing' || route.itemId === 'speaking' ? route.itemId : 'listening'} />;
      case 'mock':
        return <OfficialExamPage key={route.itemId ?? 'mock'} initialSkill={isPracticeFilter(route.itemId) ? route.itemId : undefined} />;
      case 'practice':
        if (!route.itemId) return <PracticeChoicePage onNavigate={navigate} />;
        return <OfficialExamPage key={practiceFilter ?? 'all'} initialSkill={practiceFilter} />;
      case 'drills':
        return <PracticePage initialFilter={isPracticeFilter(route.itemId) ? route.itemId : undefined} defaultProfession={preferredProfession} onFilterChange={filter => navigate('drills', filter === 'all' ? undefined : filter)} />;
      case 'guide':
        return (
          <GuidePage
            defaultExpandedId="guide-medicine"
            focusAshgan={route.itemId === 'ashgan'}
          />
        );
      case 'tips':
        return <TipsPage />;
      case 'pearls':
        return <PearlsPitfallsPage />;
      case 'books':
        return (
          <BooksPage
            initialItemId={route.itemId}
            defaultProfession={preferredProfession}
            onItemChange={(id) => navigate('books', id)}
          />
        );
      case 'experiences':
      case 'experience-pdfs':
        return <ResourcesPage onNavigate={navigate} />;
      case 'usmle':
        return <UsmlePage />;
      case 'patient': return <VirtualPatientPage key={route.itemId ?? 'card'} itemId={route.itemId} />;
    }
  };

  return (
    <Layout active={route.section} onNavigate={navigate} title={meta.title} subtitle={meta.subtitle}>
      <Suspense fallback={<div className="card loading-card">Loading study tools…</div>}>
        {renderPage()}
      </Suspense>
    </Layout>
  );
}

export default App;
