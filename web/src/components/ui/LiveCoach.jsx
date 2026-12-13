import { lazy, Suspense } from 'react';

// Keep the voice SDK and camera UI out of both text chat and the app shell.
const GeminiLiveCoach = lazy(() => import('./GeminiLiveCoach.jsx'));

export default function LiveCoach({ open, onClose, appContext }) {
  if (!open) return null;
  return (
    <Suspense fallback={<div className="coach-launcher-loading" role="status">Opening your coach…</div>}>
      <GeminiLiveCoach open onClose={onClose} appContext={appContext} />
    </Suspense>
  );
}
