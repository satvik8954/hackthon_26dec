/** An email or service identifier that prefers to wrap after its "@" or "/" on narrow screens. */
export function Identifier({ value }: { value: string }) {
  const split = value.search(/[@/]/) + 1;
  if (split === 0) return value;
  return (
    <>
      {value.slice(0, split)}
      <wbr />
      {value.slice(split)}
    </>
  );
}
