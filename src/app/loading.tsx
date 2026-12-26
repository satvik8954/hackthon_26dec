/** Rules where the rows will land, so little moves when the page arrives. */
export default function Loading() {
  return (
    <div role="status">
      <span className="sr-only">Loading</span>
      <div className="h-[clamp(2.75rem,5.2vw,5.5rem)] w-[min(28rem,80%)] rounded-[4px] bg-raised" />
      <div className="mt-6 h-6 w-[min(36rem,100%)] rounded-[4px] bg-raised" />
      <div className="mt-12 border-b border-line">
        {Array.from({ length: 7 }, (_, row) => <div key={row} className="h-16 border-t border-line" />)}
      </div>
    </div>
  );
}
