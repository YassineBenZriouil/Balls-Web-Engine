import { Component, type ReactNode } from 'react';
import FatalError from './FatalError';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  error: unknown;
  failed: boolean;
}

/** Shows the "failed to start" card if the app or engine throws while rendering or mounting. */
export default class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  override state: ErrorBoundaryState = { error: null, failed: false };

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return { error, failed: true };
  }

  override render() {
    if (this.state.failed) return <FatalError error={this.state.error} />;
    return this.props.children;
  }
}
