'use client';

import type { ReactNode } from 'react';

import { Banner, Button, Skeleton } from '@marzi/ui-web';

type PanelLoadProps = {
  query: { isPending: boolean; isError: boolean; refetch: () => unknown };
  errorTitle: string;
  errorBody?: string;
  children: ReactNode;
};

/**
 * A panel's own loading and failure, kept small: a page of panels should not
 * become a page of full-height empty states. Children render only once the
 * data is there, so nothing can be edited on top of a list that never loaded.
 */
export function PanelLoad({ query, errorTitle, errorBody, children }: PanelLoadProps) {
  if (query.isPending) return <Skeleton height={56} />;
  if (query.isError) {
    return (
      <div className="flex flex-col items-start gap-3">
        <Banner tone="danger" title={errorTitle} body={errorBody} />
        <Button tone="outline" size="sm" onPress={() => void query.refetch()}>
          Try again
        </Button>
      </div>
    );
  }
  return <>{children}</>;
}
