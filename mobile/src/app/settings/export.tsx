import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useConfirm } from '@/components/Confirm';
import { SettingRow, Toggle } from '@/components/SettingRow';
import { Button, Card, LoadState, Screen, Segmented, T, useLoad } from '@/components/ui';
import { Timeline, api } from '@/lib/api';
import { clock, fmtDate, useColors } from '@/lib/theme';

const RANGES: [string, string][] = [['7', '7 days'], ['30', '30 days'], ['90', '90 days']];
const esc = (s: string) => s.replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]!));

/** Settings → Timeline for your doctor: the timeline as a one-page PDF, shared from the phone's share sheet. */
export default function ExportScreen() {
  const c = useColors();
  const confirm = useConfirm();
  const [days, setDays] = useState('30');
  const [notes, setNotes] = useState(true);
  const [busy, setBusy] = useState(false);
  const { data, error, loading, reload } = useLoad(useCallback(() => api.timeline(Number(days)), [days]));

  async function share() {
    if (!data) return;
    setBusy(true);
    try {
      const { uri } = await Print.printToFileAsync({ html: html(data, notes) });
      await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: 'Medicine timeline', UTI: 'com.adobe.pdf' });
    } catch (e) {
      await confirm({ title: 'Could not make the PDF', message: (e as Error).message, cancel: null, icon: 'alert-circle' });
    }
    setBusy(false);
  }

  return (
    <Screen testID="export-screen" back="Settings" title="Timeline for your doctor">
      <Segmented testID="export-range" value={days} onChange={setDays} options={RANGES} />
      <Card style={st.group}>
        <SettingRow icon="document-text" title="Include journal notes" sub="Visits, lab tests and pharmacy notes" last
          right={<Toggle testID="export-notes" label="Include journal notes" value={notes} onChange={setNotes} />} />
      </Card>
      <LoadState loading={loading} error={error} hasData={!!data} onRetry={reload} />
      {data ? (
        <View testID="export-preview" style={[st.paper, { backgroundColor: '#EFE3DC' }]}>
          <T v="headline" color="#2A1A17">Medicine timeline · {fmtDate(data.start)} – {fmtDate(data.end)}</T>
          {data.current.length === 0 ? <T v="footnote" color="#5A4440">No current medicines.</T> : data.current.map((m) => (
            <View key={m.id} style={st.line}>
              <T v="footnote" color="#2A1A17" style={{ flex: 1 }}>{m.product.brand_name}{m.times.length ? ` · ${m.times.map(clock).join(', ')}` : ''}</T>
              <T v="footnote" color="#2A1A17">{m.adherence.taken} / {m.adherence.due} taken</T>
            </View>
          ))}
        </View>
      ) : null}
      <Button title="Share PDF" testID="export-share" busy={busy} disabled={!data} onPress={share} />
      <T v="footnote" color={c.fg2} style={{ marginHorizontal: 2 }}>The PDF goes only to the app you pick. Nothing is sent anywhere else.</T>
    </Screen>
  );
}

function html(t: Timeline, notes: boolean) {
  const rows = t.current.map((m) => `<tr><td>${esc(m.product.brand_name)}</td><td>${esc(m.dose_text ?? '')}</td>`
    + `<td>${m.times.map(clock).join(', ') || 'When needed'}</td><td>${m.adherence.taken} / ${m.adherence.due}</td></tr>`).join('');
  const events = t.events.filter((e) => notes || !['visit', 'lab', 'pharmacy', 'note'].includes(e.kind)).map((e) =>
    `<tr><td>${fmtDate(e.date)}${e.time ? ` ${clock(e.time)}` : ''}</td><td>${esc(e.title)}${e.subtitle ? ` · ${esc(e.subtitle)}` : ''}`
    + `${e.detail ? `<br><small>${esc(e.detail)}</small>` : ''}</td></tr>`).join('');
  const overall = t.overall.percent == null ? 'No doses due' : `${t.overall.taken} of ${t.overall.due} doses taken (${t.overall.percent}%)`;
  return `<html><head><meta charset="utf-8"><style>
    body { font-family: sans-serif; color: #2a1a17; padding: 24px; font-size: 12px; }
    h1 { font-size: 18px; margin: 0 0 4px; } h2 { font-size: 14px; margin: 20px 0 6px; }
    table { width: 100%; border-collapse: collapse; } td, th { text-align: left; padding: 5px 6px; border-bottom: 1px solid #ddd; vertical-align: top; }
    th { font-size: 11px; color: #6b5550; } small { color: #6b5550; } footer { margin-top: 24px; font-size: 10px; color: #6b5550; }
  </style></head><body>
    <h1>Medicine timeline</h1><div>${fmtDate(t.start)} – ${fmtDate(t.end)} · ${overall}</div>
    <h2>Current medicines</h2><table><tr><th>Medicine</th><th>Dose</th><th>Times</th><th>Taken / due</th></tr>${rows}</table>
    <h2>Changes${notes ? ', visits and notes' : ''}</h2><table>${events}</table>
    <footer>Made with MedBuddy from doses logged by the patient. Medicine details may be unverified; check them against the packs.</footer>
  </body></html>`;
}

const st = StyleSheet.create({
  group: { paddingVertical: 0, gap: 0 },
  paper: { borderRadius: 14, padding: 14, gap: 6 },
  line: { flexDirection: 'row', gap: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'rgba(42,26,23,0.2)', paddingTop: 6 },
});
