import type { Metadata } from "next";
import { changePolicy, createAsset, deleteAsset, importFeed } from "@/app/actions";
import { ActionForm } from "@/components/action-form";
import { getDb } from "@/lib/db/client";
import { can } from "@/lib/domain/containment";
import { ASSET_KINDS } from "@/lib/domain/types";
import { ASSET_LABEL, formatNumber } from "@/lib/format";
import { listAssets } from "@/lib/services/queries";
import { isAutoContainOn } from "@/lib/services/shared";
import { getActor } from "@/lib/session";

export const metadata: Metadata = { title: "Assets" };

export default async function AssetsPage() {
  const db = await getDb();
  const [assets, actor, autoContain] = await Promise.all([listAssets(db), getActor(), isAutoContainOn(db)]);
  const canRemove = can(actor.role, "asset.remove");
  const canChangePolicy = can(actor.role, "policy.change");

  return (
    <>
      <h1 className="text-5xl font-extrabold tracking-tight sm:text-7xl">Assets</h1>
      <p className="mt-3 text-lg text-muted">What we watch for. Records that match nothing here never become incidents.</p>

      <section aria-labelledby="add" className="lit plate mt-10 px-7 pt-9 pb-7 sm:pl-16">
        <h2 id="add" className="text-2xl font-extrabold">Watch something new</h2>
        <ActionForm action={createAsset} label="Add asset" busy="Adding" variant="primary" className="mt-5 grid items-end gap-4 md:grid-cols-[13rem_1fr_auto]">
          <label className="block">
            <span className="mb-1 block font-semibold">Type</span>
            <select name="kind" className="field">{ASSET_KINDS.map((kind) => <option key={kind} value={kind}>{ASSET_LABEL[kind]}</option>)}</select>
          </label>
          <label className="block">
            <span className="mb-1 block font-semibold">Value</span>
            <input name="value" required maxLength={253} autoComplete="off" spellCheck={false} autoCapitalize="none" placeholder="globex.example" aria-describedby="value-hint" className="field" />
          </label>
        </ActionForm>
        <p id="value-hint" className="mt-3 text-muted">Reserved domains only, such as globex.example or *@team.acme.example. Applies to records that arrive from now on.</p>
      </section>

      <section aria-labelledby="monitored" className="mt-14">
        <h2 id="monitored" className="sr-only">Monitored assets</h2>
        {assets.length === 0 ? (
          <p className="text-lg text-muted">Nothing is monitored, so every record will be ignored. Add a domain above to start.</p>
        ) : (
          <ul className="space-y-7">
            {assets.map((asset) => (
              <li key={asset.id} className="flex flex-wrap items-end justify-between gap-x-8 gap-y-1">
                <div className="min-w-0">
                  <p className="text-2xl leading-tight font-bold break-all sm:text-4xl">{asset.value}</p>
                  <p className="mt-1 text-muted">{ASSET_LABEL[asset.kind]}, {formatNumber(asset.matches)} {asset.matches === 1 ? "record" : "records"} matched</p>
                </div>
                {canRemove && <ActionForm action={deleteAsset} fields={{ id: asset.id }} label="Remove" busy="Removing" variant="quiet" describe={asset.value} confirm={`Stop monitoring ${asset.value}? Existing incidents stay.`} />}
              </li>
            ))}
          </ul>
        )}
        {!canRemove && <p className="mt-8 text-muted">Removing an asset reduces coverage, so only an approver can do it.</p>}
      </section>

      <div className="mt-20 grid gap-x-20 gap-y-14 md:grid-cols-2">
        <section aria-labelledby="import">
          <h2 id="import" className="text-2xl font-extrabold">Bring your own feed</h2>
          <p className="mt-2 max-w-[48ch] text-muted">
            A CSV of synthetic records, up to 1,000. <a href="/sample-feed.csv" download className="textlink text-bone">Download a sample</a> to see the columns.
          </p>
          <ActionForm action={importFeed} label="Import records" busy="Importing" className="mt-5 max-w-md space-y-4">
            <label className="block">
              <span className="mb-1 block font-semibold">CSV file</span>
              <input type="file" name="file" accept=".csv,text/csv" required className="field file:mr-3 file:rounded file:border-0 file:bg-raised file:px-3 file:py-1 file:font-semibold file:text-bone" />
            </label>
          </ActionForm>
        </section>

        <section aria-labelledby="policy">
          <h2 id="policy" className="text-2xl font-extrabold">Automatic containment is {autoContain ? "on" : "off"}</h2>
          <p className="mt-2 max-w-[48ch] text-muted">
            When on, new high, medium and low incidents are contained without waiting. Critical incidents always need an approver.
          </p>
          {canChangePolicy ? (
            <ActionForm action={changePolicy} fields={{ enabled: String(!autoContain) }} label={autoContain ? "Turn off" : "Turn on"} busy="Saving" className="mt-5" />
          ) : (
            <p className="mt-3 text-muted">Only an approver can change this.</p>
          )}
        </section>
      </div>
    </>
  );
}
