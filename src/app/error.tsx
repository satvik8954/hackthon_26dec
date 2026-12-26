"use client";

export default function ErrorPage({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <div className="tile max-w-xl" role="alert">
      <h1>This page could not load</h1>
      <p className="mt-3 mb-6 text-muted">
        The database may be waking up or unreachable. Try again in a few seconds.
        {error.digest && ` If it keeps happening, look for ${error.digest} in the server logs.`}
      </p>
      <button type="button" onClick={() => retry()} className="btn btn-primary">Try again</button>
    </div>
  );
}
