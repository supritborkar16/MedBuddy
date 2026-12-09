import { useCallback } from 'react';
import { View } from 'react-native';

import { LoadState, Screen, T, useLoad } from '@/components/ui';
import { api } from '@/lib/api';
import { fmtDate, useColors } from '@/lib/theme';

const NAMES: Record<string, string> = {
  MEDBUDDY_SEED: 'MedBuddy starter list and test batch alerts (not yet checked by a pharmacist)',
  IN_MEDICINE_DATASET: 'Indian brand list: an unofficial online dataset, shown as unverified',
};

/** Settings → Where medicine names come from: what the server has actually imported (issue #14), not a fixed sentence. */
export default function SourcesScreen() {
  const c = useColors();
  const { data, error, loading, reload } = useLoad(useCallback(() => api.sources(), []));
  return (
    <Screen testID="sources-screen" back="Settings" title="Where medicine names come from">
      <LoadState loading={loading} error={error} hasData={!!data} onRetry={reload} />
      {data?.map((d) => (
        <View key={`${d.source}-${d.version}`} style={{ gap: 2 }}>
          <T v="headline">{NAMES[d.source] ?? d.source}</T>
          <T v="footnote" color={c.fg2}>Version {d.version} · imported {fmtDate(d.imported_at)}</T>
          {d.licence_note ? <T v="footnote" color={c.fg2}>{d.licence_note}</T> : null}
        </View>
      ))}
      <T v="footnote" color={c.fg2}>Medicines from these lists are shown as unverified until a pharmacist checks them. Always check against your pack.</T>
    </Screen>
  );
}
