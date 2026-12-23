import { lazy, Suspense, useEffect } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import {captureReferral} from './lib/referrals.js';
import ProtectedRoute from './routes/ProtectedRoute.jsx';
import RouteLoadBoundary from './components/RouteLoadBoundary.jsx';
import WorkoutRecoveryPrompt from './components/ui/WorkoutRecoveryPrompt.jsx';
import AiConsentDialog from './components/ui/AiConsentDialog.jsx';
import WorkoutUpdateGuard from './components/ui/WorkoutUpdateGuard.jsx';
// Finishing must not depend on downloading another route after the save.
import {HistoryDetail as Detail} from './pages/mf/HistoryDetail.jsx';
import { useAuth } from './context/AuthContext.jsx';
import PlanPage from './pages/PlanPage.jsx';
import './pages/planPage.css';
import Landing from './pages/Landing.jsx';
import './pages/homePage.css';
import './pages/guest.css';
import './components/ui/appleInstall.css';
const Login = lazy(() => import('./pages/Login.jsx'));
const Privacy = lazy(() => import('./pages/Privacy.jsx'));
const Terms = lazy(() => import('./pages/TermsOfService.jsx'));
const Glossary = lazy(() => import('./pages/Glossary.jsx'));
const SkillProgress = lazy(() => import('./pages/mf/SkillProgress.jsx'));
const Run = lazy(() => import('./run/Run.jsx'));
const Workout = lazy(() => import('./pages/mf/WorkoutTab.jsx'));
const Bank = lazy(() => import('./pages/mf/BankTab.jsx'));
const HealthActivity = lazy(() => import('./pages/mf/HealthActivity.jsx'));
const Account = lazy(() => import('./pages/mf/MoreMenu.jsx'));
const Insight = lazy(() => import('./pages/mf/Insight.jsx'));
const Onboard = lazy(() => import('./pages/onboarding/Onboard.jsx'));
const Exercises = lazy(() => import('./pages/mf/ExercisesBrowse.jsx'));
const Session = lazy(() => import('./pages/mf/SessionPlayer.jsx'));
const Summary = lazy(() => import('./pages/mf/WorkoutSummary.jsx'));
const History = lazy(() => import('./pages/mf/HistoryList.jsx').then(m => ({ default: m.HistoryList })));
const Stats = lazy(() => import('./pages/mf/ExerciseStats.jsx'));
const Achievements = lazy(() => import('./pages/mf/Achievements.jsx'));
const TrainingPatterns = lazy(() => import('./pages/mf/TrainingPatterns.jsx'));
const Readiness = lazy(() => import('./pages/mf/Readiness.jsx'));
const TrainingPartners = lazy(() => import('./pages/mf/TrainingPartners.jsx'));
const ProgressReviews = lazy(() => import('./pages/mf/ProgressReviews.jsx'));
const WeeklyReport = lazy(() => import('./pages/mf/WeeklyReport.jsx'));
const Analytics = lazy(() => import('./pages/mf/TrainingAnalytics.jsx'));
const AdaptiveCoach = lazy(() => import('./pages/mf/AdaptiveCoach.jsx'));
const PersonalCoach = lazy(() => import('./pages/mf/PersonalCoach.jsx'));
const Tour = lazy(() => import('./pages/mf/Tour.jsx'));
const OwnerDashboard = lazy(() => import('./pages/mf/OwnerDashboard.jsx'));
const secure = page => <ProtectedRoute>{page}</ProtectedRoute>;
function PublicPlan({ variant }) {
  const { session } = useAuth();
  return <PlanPage variant={variant} signedIn={!!session}/>;
}

export default function App() {
  useEffect(()=>{captureReferral();},[]);
  return <RouteLoadBoundary><Suspense fallback={<div className="app-loading" role="status">Opening GymIQ…</div>}>
    <Routes>
      <Route path="/" element={<Landing />} />
      {['free','premium','compare'].map(variant =>
        <Route key={variant} path={'/start/'+variant} element={<PublicPlan variant={variant}/>}/>
      )}
      <Route path="/login" element={<Login />} />
      <Route path="/privacy" element={<Privacy />} />
      <Route path="/terms" element={<Terms />} />
      <Route path="/glossary" element={<Glossary />} />
      <Route path="/skills" element={secure(<SkillProgress />)} />
      <Route path="/onboarding" element={secure(<Onboard />)} />
      <Route path="/workout/run" element={secure(<WorkoutUpdateGuard><Run /></WorkoutUpdateGuard>)} />
      <Route path="/workout" element={secure(<Workout />)} />
      <Route path="/bank" element={secure(<Bank />)} />
      <Route path="/more" element={secure(<Account />)} />
      <Route path="/more/health" element={secure(<HealthActivity />)} />
      <Route path="/insight" element={secure(<Insight />)} />
      <Route path="/owner" element={secure(<OwnerDashboard />)} />
      <Route path="/coach/adaptive" element={secure(<AdaptiveCoach />)} />
      <Route path="/coach" element={secure(<PersonalCoach />)} />
      <Route path="/tour" element={secure(<Tour />)} />
      <Route path="/exercises" element={secure(<Exercises />)} />
      <Route path="/workout/day/:dayId" element={secure(<Summary />)} />
      <Route path="/workout/session/free" element={secure(<WorkoutUpdateGuard><Session /></WorkoutUpdateGuard>)} />
      <Route path="/workout/session/:dayId" element={secure(<WorkoutUpdateGuard><Session /></WorkoutUpdateGuard>)} />
      <Route path="/workout/history" element={secure(<History />)} />
      <Route path="/workout/stats" element={secure(<Stats />)} />
      <Route path="/workout/achievements" element={secure(<Achievements />)} />
      <Route path="/workout/patterns" element={secure(<TrainingPatterns />)} />
      <Route path="/workout/readiness" element={secure(<Readiness />)} />
      <Route path="/workout/partners" element={secure(<TrainingPartners />)} />
      <Route path="/workout/reviews" element={secure(<ProgressReviews />)} />
      <Route path="/workout/report" element={secure(<WeeklyReport />)} />
      <Route path="/workout/analytics" element={secure(<Analytics />)} />
      <Route path="/workout/progress-story" element={<Navigate to="/workout/analytics" replace />} />
      <Route path="/workout/check-in" element={<Navigate to="/workout/analytics" replace />} />
      <Route path="/workout/history/:logId" element={secure(<Detail />)} />
      <Route path="/customer/calorie-bank" element={<Navigate to="/bank" replace />} />
      <Route path="*" element={<Navigate to="/workout" replace />} />
    </Routes>
  </Suspense><WorkoutRecoveryPrompt/><AiConsentDialog/></RouteLoadBoundary>;
}
