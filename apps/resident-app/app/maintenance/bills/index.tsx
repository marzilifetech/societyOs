import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { Share } from 'react-native';

import { radiusRoles } from '@marzi/tokens/native';
import {
  Card,
  EmptyState,
  ErrorState,
  IconButton,
  Screen,
  ScreenHeader,
  Skeleton,
  useToast,
} from '@marzi/ui-native';

import { BillCard } from '../../../src/components/maintenance/BillCard';
import { api, getText } from '../../../src/lib/api';
import { newestFirst, type ResidentBill } from '../../../src/utils/maintenance';

const back = () => (router.canGoBack() ? router.back() : router.replace('/maintenance'));

/** Maintenance → All bills: every bill, newest first, and an export. */
export default function BillsListScreen() {
  const toast = useToast();
  const [exporting, setExporting] = useState(false);

  const query = useQuery<ResidentBill[]>({
    queryKey: ['maintenance-bills'],
    queryFn: () => api.get<ResidentBill[]>('/maintenance/bills'),
  });

  // The export is fetched in-app with the bearer token and handed to the share
  // sheet. It used to open the URL in the browser, which carries no token (401),
  // and read the API base via globalThis.process.env, which is not inlined in
  // release builds, so it pointed at localhost on every real device.
  const handleExport = async () => {
    setExporting(true);
    try {
      const csv = await getText('/maintenance/bills/export?format=csv');
      await Share.share({ title: 'Maintenance bills', message: csv });
    } catch {
      toast.show({ tone: 'danger', message: 'Could not export your bills. Please try again.' });
    } finally {
      setExporting(false);
    }
  };

  const header = (
    <ScreenHeader
      variant="compact"
      title="All bills"
      onBack={back}
      actions={
        <IconButton
          icon="share-outline"
          accessibilityLabel="Export bills"
          disabled={exporting}
          onPress={() => void handleExport()}
        />
      }
    />
  );

  let body;
  if (query.isPending) {
    body = [1, 2, 3].map((i) => <Skeleton key={i} height={104} radius={radiusRoles.card} />);
  } else if (query.isError && !query.data) {
    body = <ErrorState onRetry={() => void query.refetch()} />;
  } else if (!query.data?.length) {
    body = (
      <Card padding="none">
        <EmptyState
          icon="receipt-outline"
          title="No bills yet"
          body="Your maintenance bills will appear here."
        />
      </Card>
    );
  } else {
    body = newestFirst(query.data).map((bill) => <BillCard key={bill.id} bill={bill} />);
  }

  return (
    <Screen header={header} onRefresh={() => void query.refetch()} refreshing={query.isRefetching}>
      {body}
    </Screen>
  );
}
