import { View } from 'react-native';

import type { BatchCheck } from '@/lib/api';
import { ALERT_LABEL, BATCH_LABEL, fmtDate, useColors } from '@/lib/theme';

import { Badge, Card, CardHeader, Pill, T } from './ui';

/** Batch check result. An alert always shows its stored source record; no alert is never called "safe". */
export function BatchCheckCard({ b, testID = 'batch-check' }: { b: BatchCheck; testID?: string }) {
  const c = useColors();
  const sources = b.checked_sources.map((s) => `${s.source} ${s.version}`).join(', ') || 'none';
  if (b.status !== 'ALERT_FOUND') {
    const checked = b.status === 'NO_ALERT_FOUND_IN_CHECKED_SOURCES';
    return (
      <Card testID={testID} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Badge icon={checked ? 'shield-checkmark' : 'cube'} color={checked ? c.green : c.gray} />
        <View style={{ flex: 1, gap: 2 }}>
          <T v="subhead" testID={`${testID}-status`}>{BATCH_LABEL[b.status]}</T>
          {checked ? <T v="mono" color={c.fg2}>Checked: {sources}</T> : null}
        </View>
      </Card>
    );
  }
  return (
    <Card testID={testID}>
      <CardHeader icon="batch-alert" color={c.red} title="Batch alert" />
      <T v="headline" testID={`${testID}-status`} color={c.red}>{BATCH_LABEL.ALERT_FOUND}</T>
      {b.alerts.map((a) => (
        <View key={a.source.source_record_id} style={{ gap: 4, marginTop: 2 }}>
          <T v="subhead">{ALERT_LABEL[a.alert_type]} · batch {a.batch_no}</T>
          <T v="callout" color={c.fg2}>{a.reason}</T>
          <T v="footnote" color={c.fg2}>
            {[a.brand_name, a.manufacturer, a.issued_on && `issued ${fmtDate(a.issued_on)}`].filter(Boolean).join(' · ')}
          </T>
          <T v="mono" color={c.fg2}>{a.source.source} · {a.source.source_record_id} · dataset {a.source.dataset_version}</T>
          {a.source.review_status !== 'REVIEWED' ? <Pill text="Not yet reviewed" color={c.gray} soft={c.graySoft} /> : null}
        </View>
      ))}
      <T v="footnote" color={c.fg2}>Show this pack to your pharmacist or doctor and ask what to do. Check that the batch on the pack matches exactly.</T>
    </Card>
  );
}
