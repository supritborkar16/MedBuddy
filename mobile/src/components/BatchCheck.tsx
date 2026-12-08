import { StyleSheet, View } from 'react-native';

import type { BatchCheck } from '@/lib/api';
import { ALERT_LABEL, BATCH_LABEL, fmtDate, radius, useColors } from '@/lib/theme';

import { Card, IconBubble, Pill, T } from './ui';

/** Batch check result. An alert always shows its stored source record; no alert is never called "safe". */
export function BatchCheckCard({ b, testID = 'batch-check' }: { b: BatchCheck; testID?: string }) {
  const c = useColors();
  const sources = b.checked_sources.map((s) => `${s.source} ${s.version}`).join(', ') || 'none';
  if (b.status !== 'ALERT_FOUND') {
    const checked = b.status === 'NO_ALERT_FOUND_IN_CHECKED_SOURCES';
    return (
      <Card testID={testID} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <IconBubble icon={checked ? 'check' : 'batch-alert'} color={checked ? c.mint : c.fg2} />
        <View style={{ flex: 1, gap: 2 }}>
          <T v="headline" testID={`${testID}-status`}>{BATCH_LABEL[b.status]}</T>
          {checked ? <T v="mono" color={c.fg2} style={{ fontSize: 11 }}>Checked: {sources}</T> : null}
        </View>
      </Card>
    );
  }
  return (
    <View testID={testID} style={st.alert}>
      <Pill text="Batch alert" tone="red" />
      <T v="headline" testID={`${testID}-status`}>{BATCH_LABEL.ALERT_FOUND}</T>
      {b.alerts.map((a) => (
        <View key={a.source.source_record_id} style={{ gap: 4 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
            <T v="callout">{ALERT_LABEL[a.alert_type]}</T>
            <T v="mono">{a.batch_no}</T>
          </View>
          <T v="footnote" color={c.fg2}>{a.reason}</T>
          <T v="footnote" color={c.fg2}>
            {[a.brand_name, a.manufacturer, a.issued_on && `issued ${fmtDate(a.issued_on)}`].filter(Boolean).join(' · ')}
          </T>
          <T v="mono" color={c.fg2} style={{ fontSize: 11 }}>{a.source.source} · {a.source.source_record_id} · dataset {a.source.dataset_version}</T>
          {a.source.review_status !== 'REVIEWED' ? <Pill text="Not yet reviewed" /> : null}
        </View>
      ))}
      <T v="footnote" color={c.fg}>Talk to your doctor or pharmacist before you change anything. Check that the batch on the pack matches exactly.</T>
    </View>
  );
}

const st = StyleSheet.create({
  alert: { gap: 8, padding: 16, borderRadius: radius.lg, borderWidth: 1, backgroundColor: 'rgba(150,26,40,0.18)', borderColor: 'rgba(255,120,120,0.14)' },
});
