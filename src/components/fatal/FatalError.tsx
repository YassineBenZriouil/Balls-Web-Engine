interface FatalErrorProps {
  error: unknown;
}

function messageOf(err: unknown): string {
  if (err instanceof Error) return err.message;
  return String(err);
}

export default function FatalError({ error }: FatalErrorProps) {
  return (
    <div className="fatal-error">
      <h2>Balls failed to start</h2>
      <p>{messageOf(error)}</p>
      <p className="small">
        Run <code>npm run dev</code> in the project folder and open the URL it prints.
      </p>
    </div>
  );
}
