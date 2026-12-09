import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import './main.css';
import './components/controls/controls.css';
import './components/scene/scene.css';
import './components/controls/ball-preview.css';
import './components/profiler/physics-readout.css';

import App from './App';
import ErrorBoundary from './components/fatal/ErrorBoundary';
import FatalError from './components/fatal/FatalError';
import { createSimulation, type Simulation } from './engine/simulation';
import { SimulationContext } from './simulation-context';

function hideLoader(): void {
  const loaderEl = document.getElementById('loader');
  if (!loaderEl) return;
  requestAnimationFrame(() => {
    loaderEl.classList.add('hide');
  });
  setTimeout(() => {
    loaderEl.remove();
  }, 400);
}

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
hideLoader();
