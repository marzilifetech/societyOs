import { Banknote, Megaphone, PartyPopper, Siren } from 'lucide-react';
import Link from 'next/link';

import { Button } from '@marzi/ui-web';

const ACTIONS = [
  { label: 'Post a notice', href: '/notices', Icon: Megaphone },
  { label: 'Create an event', href: '/events', Icon: PartyPopper },
  { label: 'Send a broadcast', href: '/sos', Icon: Siren },
  { label: 'Generate bills', href: '/maintenance', Icon: Banknote },
] as const;

/** The four things an admin most often comes here to start. Links, not buttons: they go somewhere. */
export function QuickActions() {
  return (
    <nav aria-label="Quick actions" className="flex flex-wrap gap-3">
      {ACTIONS.map(({ label, href, Icon }) => (
        <Button key={href + label} asChild tone="outline">
          <Link href={href}>
            <Icon aria-hidden="true" className="size-5" />
            {label}
          </Link>
        </Button>
      ))}
    </nav>
  );
}
