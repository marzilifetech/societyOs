import { useId, type ElementType, type ReactNode } from 'react';

import { cn } from './cn';

export type NavItem = {
  href: string;
  label: string;
  /** A glyph beside the label; hidden from screen readers. */
  icon?: ReactNode;
  /** The page being shown. Announced, and bold — not marked by colour alone. */
  active?: boolean;
  /** A count, and what it counts: "3 waiting for approval". */
  badge?: { count: number; label: string };
};

export type NavSection = { title?: string; items: NavItem[] };

export type SidebarNavProps = {
  sections: NavSection[];
  accessibilityLabel?: string;
  /** Renders each link — pass Next's `Link` so navigation stays in the app. */
  linkComponent?: ElementType;
  /** Above the links: the logo, the society switcher. */
  header?: ReactNode;
  /** Below the links: who is signed in, sign out. */
  footer?: ReactNode;
  testID?: string;
  className?: string;
};

function Section({
  section,
  Link,
  first,
}: {
  section: NavSection;
  Link: ElementType;
  first: boolean;
}) {
  const titleId = useId();
  return (
    <div className={cn(!first && 'pt-4')}>
      {section.title ? (
        <p id={titleId} className="mb-1.5 px-3 text-overline uppercase text-muted-foreground">
          {section.title}
        </p>
      ) : null}
      <ul aria-labelledby={section.title ? titleId : undefined} className="flex flex-col gap-0.5">
        {section.items.map((item) => (
          // Two entries may point at one page (a list and its filtered view).
          <li key={`${item.href}|${item.label}`}>
            <Link
              href={item.href}
              aria-current={item.active ? 'page' : undefined}
              className={cn(
                'flex min-h-12 items-center gap-3 rounded-control px-3 text-body transition duration-fast ease-out-marzi',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                item.active
                  ? 'bg-band font-semibold text-primary-ink'
                  : 'text-foreground hover:bg-muted',
              )}
            >
              {item.icon ? (
                <span aria-hidden="true" className="inline-flex shrink-0 [&_svg]:size-5">
                  {item.icon}
                </span>
              ) : null}
              <span className="truncate">{item.label}</span>
              {/* A space in the name ("Residents 3 waiting…"); a flex row ignores it. */}{' '}
              {item.badge && item.badge.count > 0 ? (
                <span className="ml-auto rounded-pill bg-tone-warning px-2 py-0.5 text-caption font-bold text-tone-warning-ink">
                  {item.badge.count} <span className="sr-only">{item.badge.label}</span>
                </span>
              ) : null}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * The admin console's navigation: a named nav of real links in sections,
 * each 48px tall, the current page bold and announced. What to show is the
 * app's decision (permissions, counts); this only draws it.
 */
export function SidebarNav({
  sections,
  accessibilityLabel = 'Main',
  linkComponent: Link = 'a',
  header,
  footer,
  testID,
  className,
}: SidebarNavProps) {
  return (
    <div
      data-testid={testID}
      className={cn('flex h-full w-64 shrink-0 flex-col bg-card text-card-foreground', className)}
    >
      {header}
      <nav aria-label={accessibilityLabel} className="flex-1 overflow-y-auto px-3 py-3">
        {sections.map((section, index) => (
          <Section
            key={section.title ?? `section-${section.items[0]?.href ?? index}`}
            section={section}
            Link={Link}
            first={index === 0}
          />
        ))}
      </nav>
      {footer}
    </div>
  );
}
