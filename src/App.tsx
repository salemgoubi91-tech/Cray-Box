import { GameViewport } from './client/GameViewport';
import { AppErrorBoundary } from './hub/AppErrorBoundary';

export default function App() {
  return (
    <AppErrorBoundary>
      <GameViewport />
    </AppErrorBoundary>
  );
}
