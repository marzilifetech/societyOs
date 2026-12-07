'use client';

import { PageHeader } from '@marzi/ui-web';

import { MenuEditor } from '@/components/canteen/MenuEditor';

/** The same editor as the Canteen page's Menu tab, on a page of its own. */
export default function MenuEditorPage() {
  return (
    <div className="flex flex-col gap-6 p-6 lg:p-8">
      <PageHeader title="Menu editor" description="Set each day’s meals." />
      <MenuEditor />
    </div>
  );
}
