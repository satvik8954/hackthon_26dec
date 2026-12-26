"use client";

export default function ErrorPage({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <div className="max-w-[46rem]" role="alert">
      <h1>This page could not load</h1>
      <p className="mt-5 mb-8 max-w-[60ch] text-muted">
        The database may be waking up or unreachable. Try again in a few seconds.
        {error.digest && ` If it keeps happening, look for ${error.digest} in the server logs.`}
      </p>
      <button type="button" onClick={() => retry()} className="btn btn-primary">Try again</button>
    </div>
  );
}
