/**
 * The design system's class merger, so the console merges classes the way
 * @marzi/ui-web does. Plain tailwind-merge did not know the token roles: it
 * read `text-title-1` beside `text-tone-success-ink` as two colours and
 * dropped the size. The subpath keeps the component barrel out of anything
 * that only needs this function.
 */
export { cn } from '@marzi/ui-web/cn';
