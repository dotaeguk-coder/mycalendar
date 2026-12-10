import { MESSAGES } from '../lib/labels.ts';

export function PlaceholderPage({ title }: { title: string }) {
  return (
    <section>
      <h1>{title}</h1>
      <p>{MESSAGES.PLACEHOLDER_NOTE}</p>
    </section>
  );
}
