const REALITY = [
  { title: "Works for real", text: "Matching, merging repeats, scoring, two-person approval, retries after a failure and the audit log. All of it runs on the server against a database. Full passwords are never saved, only a masked preview and a one-way fingerprint." },
  { title: "Simulated", text: "The leaked records, the company, the sign-in and the systems being locked. No real breach data is used, and no outside system is touched." },
];

/** The one place that spells out what is simulated. The bar at the top of every page links here. */
export function WhatsReal() {
  return (
    <section id="whats-real" aria-labelledby="real-title" className="mt-24 grid gap-x-10 gap-y-8 border-t border-line pt-8 lg:grid-cols-12">
      <h2 id="real-title" className="lg:col-span-4">What’s real</h2>
      <dl className="grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:col-span-8">
        {REALITY.map(({ title, text }) => (
          <div key={title}>
            <dt className="font-semibold">{title}</dt>
            <dd className="mt-1.5 max-w-[60ch] text-muted">{text}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
