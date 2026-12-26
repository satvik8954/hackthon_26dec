import type { Metadata } from "next";
import { changePolicy, createAsset, deleteAsset, importFeed } from "@/app/actions";
import { ActionForm } from "@/components/action-form";
import { Identifier } from "@/components/identifier";
import { getDb } from "@/lib/db/client";
import { can } from "@/lib/domain/containment";
import { ASSET_KINDS } from "@/lib/domain/types";
import { ASSET_LABEL, formatNumber } from "@/lib/format";
import { listAssets } from "@/lib/services/queries";
import { isAutoContainOn } from "@/lib/services/shared";
import { getActor } from "@/lib/session";

export const metadata: Metadata = { title: "Watchlist" };

export default async function AssetsPage() {
  const db = await getDb();
  const [assets, actor, autoContain] = await Promise.all([listAssets(db), getActor(), isAutoContainOn(db)]);
  const canRemove = can(actor.role, "asset.remove");
  const canChangePolicy = can(actor.role, "policy.change");

  return (
    <>
      <h1>Watchlist</h1>
      <p className="mt-5 max-w-[60ch] text-muted">The domains and accounts LeakGuard looks for in every leak. Anything else is ignored.</p>

      <section aria-labelledby="add" className="tile mt-10">
        <h2 id="add">Watch something new</h2>
        <ActionForm action={createAsset} label="Add to watchlist" busy="Adding" variant="primary" errorInline className="mt-5 grid items-end gap-4 md:grid-cols-[13rem_1fr_auto]">
          <label className="block">
            <span className="mb-1.5 block text-[0.9375rem] text-muted">Type</span>
            <select name="kind" className="field">{ASSET_KINDS.map((kind) => <option key={kind} value={kind}>{ASSET_LABEL[kind]}</option>)}</select>
          </label>
          <label className="block">
            <span className="mb-1.5 block text-[0.9375rem] text-muted">Value</span>
            <input name="value" required maxLength={253} autoComplete="off" spellCheck={false} autoCapitalize="none" placeholder="globex.example" aria-describedby="value-hint" className="field" />
          </label>
        </ActionForm>
        <p id="value-hint" className="mt-3 max-w-[60ch] text-[1rem] text-muted">This demo takes made-up domains only, such as globex.example or *@team.acme.example. It applies to leaks that arrive from now on.</p>
      </section>

      <section aria-labelledby="monitored" className="mt-2">
        <h2 id="monitored" className="sr-only">Monitored assets</h2>
        {assets.length === 0 ? (
          <p className="text-lg text-muted">Nothing is monitored, so every record will be ignored. Add a domain above to start.</p>
        ) : (
          <ul className="divide-y divide-line border-y border-line">
            {assets.map((asset) => (
              <li key={asset.id} className="flex flex-wrap items-center justify-between gap-x-8 gap-y-1 py-3 text-[1rem]">
                <div className="min-w-0">
                  <p className="font-semibold break-words"><Identifier value={asset.value} /></p>
                  <p className="text-[0.9375rem] text-muted">{ASSET_LABEL[asset.kind]}</p>
                </div>
                <div className="flex items-center gap-6">
                  <p className="text-muted tabular-nums">{formatNumber(asset.matches)} {asset.matches === 1 ? "match" : "matches"}</p>
                  {canRemove && <ActionForm action={deleteAsset} fields={{ id: asset.id }} label="Remove" busy="Removing" variant="quiet" buttonClassName="!min-h-11 !px-0" describe={asset.value} confirm={`Stop monitoring ${asset.value}? Existing incidents stay.`} />}
                </div>
              </li>
            ))}
          </ul>
        )}
        {!canRemove && <p className="mt-5 text-muted">Removing an asset reduces coverage, so only an approver can do it.</p>}
      </section>

      <div className="mt-16 grid gap-x-10 gap-y-6 md:grid-cols-2">
        <section aria-labelledby="import" className="tile">
          <h2 id="import">Import leaked records</h2>
          <p className="mt-2 max-w-[48ch] text-muted">
            A CSV file of fake records, up to 1,000. <a href="/sample-feed.csv" download className="textlink text-bone">Download a sample</a> to see the columns.
          </p>
          <ActionForm action={importFeed} label="Import records" busy="Importing" className="mt-5 max-w-md space-y-4">
            <label className="block">
              <span className="mb-1.5 block text-[0.9375rem] text-muted">CSV file</span>
              <input type="file" name="file" accept=".csv,text/csv" required className="field file:mr-3 file:rounded-[4px] file:border-0 file:bg-raised file:px-3 file:py-1 file:text-bone" />
            </label>
          </ActionForm>
        </section>

        <section aria-labelledby="policy" className="tile">
          <h2 id="policy">Automatic lockdown is {autoContain ? "on" : "off"}</h2>
          <p className="mt-2 max-w-[48ch] text-muted">
            When on, new high, medium and low leaks are locked down (contained) without waiting. Critical ones always need an approver.
          </p>
          {canChangePolicy ? (
            <ActionForm action={changePolicy} fields={{ enabled: String(!autoContain) }} variant="plain" label={autoContain ? "Turn off" : "Turn on"} busy="Saving" className="mt-5" />
          ) : (
            <p className="mt-3 text-muted">Only an approver can change this.</p>
          )}
        </section>
      </div>
    </>
  );
}
