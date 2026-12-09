import { createContext, useContext, useSyncExternalStore } from 'react';
import type { Simulation } from './engine/simulation';
import type { UiState } from './types/ui';

export const SimulationContext = createContext<Simulation | null>(null);

export function useSimulation(): Simulation {
  const sim = useContext(SimulationContext);
  if (!sim) throw new Error('useSimulation must be used inside <SimulationContext>.');
  return sim;
}

/** Subscribes to the simulation's UI snapshot (config, pause, tool, hint, toasts). */
export function useUiState(): UiState {
  const sim = useSimulation();
  return useSyncExternalStore(sim.subscribe, sim.getState);
}
