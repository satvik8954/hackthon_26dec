import { tryStolenCopy } from "@/app/actions";
import { describeAttempt, readAttempt, thiefGotIn, type ThiefAttempt } from "@/lib/domain/thief";
import type { AuditEvent } from "@/lib/domain/events";
import type { CredentialType } from "@/lib/domain/types";
import { CREDENTIAL_LABEL, formatTime } from "@/lib/format";
import { ActionForm } from "./action-form";

interface Props {
  incidentId: number;
  credentialType: CredentialType;
  serviceName: string;
  /** Newest first. */
  history: AuditEvent[];
  /** What a try would find right now, used only to say when the last result is out of date. */
  now: ThiefAttempt;
}

/** Shows whether the lockdown worked from the thief's side of the door. */
export function ThiefTest({ incidentId, credentialType, serviceName, history, now }: Props) {
  const thing = CREDENTIAL_LABEL[credentialType].replace(/^[A-Z](?=[a-z])/, (letter) => letter.toLowerCase());
  const tries = history.flatMap((entry) => {
    const attempt = entry.action === "leak.tested" ? readAttempt(entry.detail) : null;
    return attempt ? [{ at: entry.at, attempt }] : [];
  });
  const [latest] = tries;
  const before = tries.find(({ attempt }) => latest && describeAttempt(attempt) !== describeAttempt(latest.attempt));
  const outOfDate = latest && describeAttempt(latest.attempt) !== describeAttempt(now);

  return (
    <section aria-labelledby="thief" className="tile order-2">
      <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-4">
        <div className="max-w-[46ch]">
          <h2 id="thief">{!latest ? "Can the thief get in?" : outOfDate ? "Can the thief still get in?" : thiefGotIn(latest.attempt) ? "The thief got in." : "The thief is locked out."}</h2>
          <p className="mt-1.5 text-muted">
            {outOfDate
              ? "The lockdown has moved on since this try. Try again to see what changed."
              : latest
                ? thiefGotIn(latest.attempt) ? "Lock it down, then try again." : "The same try that a thief would make no longer works."
                : `Play the thief and use the stolen ${thing} on ${serviceName}.`}{" "}
            Simulated: no real sign-in is made.
          </p>
        </div>
        <ActionForm action={tryStolenCopy} fields={{ incidentId }} label={latest ? "Try again as the thief" : `Try the stolen ${thing}`} busy="Trying" />
      </div>
      {latest && (
        <ul className="mt-5 divide-y divide-line">
          <Door name={`Sign in with the stolen ${thing}`} open={latest.attempt.credentialWorks} was={before?.attempt.credentialWorks} />
          {latest.attempt.sessionWorks !== null && <Door name="Carry on in a session that is already open" open={latest.attempt.sessionWorks} was={before?.attempt.sessionWorks ?? undefined} />}
        </ul>
      )}
      {latest && <p className="mt-2 text-[0.9375rem] text-muted">Tried at {formatTime(latest.at, true)} UTC and written to the audit log.</p>}
    </section>
  );
}

function Door({ name, open, was }: { name: string; open: boolean; was?: boolean }) {
  return (
    <li className="flex items-center justify-between gap-6 py-4">
      <span>
        <span className="font-bold">{name}</span>
        {was !== undefined && was !== open && <span className="block text-[0.9375rem] text-muted">{was ? "Got in" : "Refused"} on an earlier try</span>}
      </span>
      <span className="inline-flex items-center gap-2 text-xl font-bold whitespace-nowrap">
        <svg key={String(open)} width="22" height="22" viewBox="0 0 22 22" fill="none" strokeWidth="2.5" className={`pop ${open ? "stroke-critical" : "stroke-ok"}`} aria-hidden>
          {/* An open door for "got in", a barred circle for "refused". */}
          <path d={open ? "M4 11H15M11 6.5L15.5 11L11 15.5M12 3H19V19H12" : "M5.5 16.5L16.5 5.5"} />
          {!open && <circle cx="11" cy="11" r="8" />}
        </svg>
        {open ? "Got in" : "Refused"}
      </span>
    </li>
  );
}
