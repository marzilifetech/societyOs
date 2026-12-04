import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { Catalog } from './Catalog';

export const metadata: Metadata = {
  title: 'Design system catalog',
  robots: { index: false, follow: false },
};

/**
 * Every @marzi/ui-web component, in every tone and state, on the design
 * system's own surfaces — the page a reviewer opens to see a component, and
 * the page the visual-regression run photographs.
 *
 * Development only: a production build answers 404 unless DS_CATALOG=1 (set
 * for the visual-regression run, never on the deployed console).
 */
export default function CatalogPage() {
  if (process.env.NODE_ENV === 'production' && process.env.DS_CATALOG !== '1') notFound();
  return <Catalog />;
}
