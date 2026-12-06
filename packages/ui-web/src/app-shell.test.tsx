/**
 * The admin console's frame: AppShell, SidebarNav, TopBar.
 *
 * The rules being pinned: a keyboard user can skip straight to the content;
 * the content is the page's main landmark; the navigation is a named nav of
 * real links that says which page you are on (not by colour alone) and puts a
 * count's meaning into the link's name; on a narrow screen the navigation is
 * one Menu button away, in a drawer that closes like every other overlay; the
 * app's own link component (Next's <Link>) renders the links.
 */

import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { AppShell } from './AppShell';
import { SidebarNav, type NavSection } from './SidebarNav';
import { TopBar } from './TopBar';

const sections: NavSection[] = [
  {
    items: [
      { href: '/dashboard', label: 'Dashboard', active: true },
      {
        href: '/residents',
        label: 'Residents',
        badge: { count: 3, label: 'waiting for approval' },
      },
    ],
  },
  { title: 'Money', items: [{ href: '/maintenance', label: 'Maintenance' }] },
];

describe('SidebarNav', () => {
  it('is a named navigation of real links that marks the current page', () => {
    render(<SidebarNav sections={sections} />);
    const nav = screen.getByRole('navigation', { name: 'Main' });
    const current = within(nav).getByRole('link', { name: 'Dashboard' });
    expect(current).toHaveAttribute('aria-current', 'page');
    // Not colour alone: the current page is also bold.
    expect(current).toHaveClass('font-semibold');
    expect(within(nav).getByRole('link', { name: 'Maintenance' })).toHaveAttribute(
      'href',
      '/maintenance',
    );
  });

  it('puts what a count means into the link’s name', () => {
    render(<SidebarNav sections={sections} />);
    expect(
      screen.getByRole('link', { name: 'Residents 3 waiting for approval' }),
    ).toBeInTheDocument();
  });

  it('labels each titled section’s list by its title', () => {
    render(<SidebarNav sections={sections} />);
    expect(screen.getByRole('list', { name: 'Money' })).toBeInTheDocument();
  });

  it('renders links with the app’s own link component', () => {
    function AppLink({ href, children, ...rest }: { href: string; children?: ReactNode }) {
      return (
        <a href={href} data-app-link="" {...rest}>
          {children}
        </a>
      );
    }
    render(<SidebarNav sections={sections} linkComponent={AppLink} />);
    expect(screen.getByRole('link', { name: 'Maintenance' })).toHaveAttribute('data-app-link');
  });

  it('renders two links to the same place without confusing React', () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    render(
      <SidebarNav
        sections={[
          {
            items: [
              { href: '/residents', label: 'Residents' },
              { href: '/residents', label: 'Pending approvals' },
            ],
          },
        ]}
      />,
    );
    expect(screen.getAllByRole('link')).toHaveLength(2);
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
  });

  it('keeps every link at the 48px target', () => {
    render(<SidebarNav sections={sections} />);
    for (const link of screen.getAllByRole('link')) expect(link).toHaveClass('min-h-12');
  });
});

describe('AppShell', () => {
  function Shell() {
    return (
      <AppShell
        sidebar={<SidebarNav sections={sections} />}
        topBar={<TopBar>Green Meadows</TopBar>}
      >
        <h1>Dashboard</h1>
      </AppShell>
    );
  }

  it('lets a keyboard user skip straight to the content, the page’s main landmark', async () => {
    render(<Shell />);
    await userEvent.tab();
    const skip = screen.getByRole('link', { name: 'Skip to content' });
    expect(skip).toHaveFocus();
    const main = screen.getByRole('main');
    expect(skip).toHaveAttribute('href', `#${main.id}`);
    expect(main).toHaveTextContent('Dashboard');
  });

  it('shows the top bar’s content', () => {
    render(<Shell />);
    expect(screen.getByText('Green Meadows')).toBeInTheDocument();
  });

  it('on a narrow screen, opens the navigation from a Menu button, in a drawer that closes', async () => {
    render(<Shell />);
    const menu = screen.getByRole('button', { name: 'Menu' });
    expect(menu).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(menu);
    const drawer = screen.getByRole('dialog', { name: 'Menu' });
    expect(within(drawer).getByRole('navigation', { name: 'Main' })).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(menu).toHaveFocus();
  });

  it('closes the drawer once a link in it is chosen, so the page it opened is not hidden', async () => {
    render(<Shell />);
    await userEvent.click(screen.getByRole('button', { name: 'Menu' }));
    const drawer = screen.getByRole('dialog', { name: 'Menu' });
    const link = within(drawer).getAllByRole('link')[0];
    link.addEventListener('click', (e) => e.preventDefault());
    await userEvent.click(link);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('leaves the spacing to pages that bring their own, when asked', () => {
    render(
      <AppShell sidebar={<SidebarNav sections={sections} />} contentPadding="none">
        <h1>Dashboard</h1>
      </AppShell>,
    );
    expect(screen.getByRole('main').className).not.toMatch(/\bp[xy]-/);
  });

  it('pads the content by default', () => {
    render(<Shell />);
    expect(screen.getByRole('main').className).toMatch(/\bpx-/);
  });
});
