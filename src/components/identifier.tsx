/** An email or service identifier that prefers to wrap at its "@" or "/" on narrow screens. */
export function Identifier({ value }: { value: string }) {
  const split = value.search(/[@/]/);
  if (split === -1) return value;
  return (
    <>
      {value.slice(0, split)}
      <wbr />
      {value.slice(split)}
    </>
  );
}
