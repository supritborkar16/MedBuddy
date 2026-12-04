import { router } from 'expo-router';

import { SafetyReport } from '@/components/SafetyReport';
import { Button, LoadState, Notice, Screen, useLoad } from '@/components/ui';
import { api } from '@/lib/api';

export default function SafetyScreen() {
  const { data, error, loading, reload } = useLoad(api.safety);
  return (
    <Screen title="Safety Check" loading={loading} onRefresh={reload} testID="safety-screen">
      <LoadState loading={loading} error={error} hasData={!!data} onRetry={reload} />
      {data && data.checked_products.length === 0 ? (
        <>
          <Notice text="Add your medicines and MedBuddy checks them against each other for interactions and duplicate ingredients." />
          <Button title="Add Medicine" onPress={() => router.push('/add')} />
        </>
      ) : data ? <SafetyReport r={data} context="All current medicines" onChange={reload} /> : null}
    </Screen>
  );
}
