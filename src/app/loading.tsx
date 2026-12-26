export default function Loading() {
  return (
    <div role="status" className="animate-pulse space-y-6 pt-2">
      <span className="sr-only">Loading</span>
      <div className="h-11 w-72 max-w-full rounded-lg bg-raised" />
      <div className="h-6 w-96 max-w-full rounded-lg bg-raised" />
      <div className="h-80 rounded-[1.75rem] bg-raised" />
    </div>
  );
}
