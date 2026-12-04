/**
 * Shared card formatting so every surface renders a record identically.
 *
 * The same rules as Carousel.astro and LivePicks.astro, in one place because a
 * findings text that renders as **literal asterisks** on one page and bold on
 * another is worse than either alone.
 */

/** Convert markdown-style formatting to HTML for clean display. */
export function formatFindings(text?: string): string {
  if (!text) return '';
  return text
    .replace(/\*\*([^*]+)\*\*/g, '<strong class="font-semibold text-neutral-700 dark:text-neutral-200">$1</strong>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>');
}
