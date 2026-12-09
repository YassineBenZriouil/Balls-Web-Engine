import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import './main.css';
// Applies the saved theme and starts following the OS before the first render.
import './components/theme/theme';

import App from './App';
import ErrorBoundary from './components/fatal/ErrorBoundary';
import FatalError from './components/fatal/FatalError';
import { createSimulation, type Simulation } from './engine/simulation';
import { SimulationContext } from './simulation-context';

const rootEl = document.getElementById('root');
if (!rootEl) throw new Error('Missing #root element.');
const root = createRoot(rootEl);

let sim: Simulation | null = null;
let startError: unknown = null;
try {
  sim = createSimulation();
} catch (err) {
  startError = err;
}

// Not in an effect cleanup (StrictMode would run it on the dev double-mount).
import.meta.hot?.dispose(() => {
  sim?.destroy();
});

root.render(
  <StrictMode>
    {sim ? (
      <ErrorBoundary>
        <SimulationContext value={sim}>
          <App />
        </SimulationContext>
      </ErrorBoundary>
    ) : (
      <FatalError error={startError} />
    )}
  </StrictMode>,
);
