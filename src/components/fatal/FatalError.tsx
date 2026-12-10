interface FatalErrorProps {
  error: unknown;
}

function messageOf(err: unknown): string {
  if (err instanceof Error) return err.message;
  return String(err);
}

export default function FatalError({ error }: FatalErrorProps) {
  return (
    <div className="flex h-dvh items-center justify-center p-5">
      <div role="alert" className="w-full max-w-panel rounded-card border border-border-subtle bg-surface-card p-6">
        <h2 className="text-heading text-text-primary">Balls could not start</h2>
        <p className="mt-2 text-body text-error-text">{messageOf(error)}</p>
        <p className="mt-3 text-body text-text-muted">Reload the page. If it keeps failing, try another browser: Balls needs WebGL 2 and WebAssembly.</p>
      </div>
    </div>
  );
}
