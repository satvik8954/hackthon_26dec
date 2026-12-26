import Link from "next/link";

export default function NotFound() {
  return (
    <div className="tile max-w-xl">
      <h1>There is nothing here</h1>
      <p className="mt-3 mb-6 text-muted">If this was an incident, the demo may have been reset since the link was made.</p>
      <Link href="/incidents" className="btn btn-primary">See all incidents</Link>
    </div>
  );
}
