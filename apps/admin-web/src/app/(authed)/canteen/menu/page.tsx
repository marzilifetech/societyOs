'use client';

import { PageHeader } from '@marzi/ui-web';

import { MenuEditor } from '@/components/canteen/MenuEditor';

/** The same editor as the Canteen page's Menu tab, on a page of its own. */
export default function MenuEditorPage() {
  return (
    <div className="flex flex-col gap-5 p-5 lg:px-8 lg:py-6">
      <PageHeader title="Menu editor" description="Set each day’s meals." />
      <MenuEditor />
    </div>
  );
}
