import { Component, type ReactNode } from 'react';

interface Props {
  /** Rendered if the lazy chunk fails to load or the component throws. */
  fallback: ReactNode;
  children: ReactNode;
}

/** Keeps a failed decorative chunk (React Bits) from taking the whole app down. */
export default class LazyBoundary extends Component<Props, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  override render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}
