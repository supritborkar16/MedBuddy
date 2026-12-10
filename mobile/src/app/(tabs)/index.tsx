import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { ReactNode, useCallback, useEffect, useState } from 'react';
import { LayoutAnimation, Modal, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, FeGaussianBlur, Filter, G, Path, RadialGradient, Stop } from 'react-native-svg';

import { useConfirm } from '@/components/Confirm';
import { CLOCK } from '@/components/MedForm';
import { useTabInset } from '@/components/TabBar';
import { PickerSheet } from '@/components/WheelPicker';
import { Button, Card, GroupLabel, Icon, LoadState, MedToken, Pill, Rise, Screen, Segmented, T, Tap, Token, useLoad } from '@/components/ui';
import { Dose, api } from '@/lib/api';
import { answered } from '@/lib/reminders';
import { useSettings } from '@/lib/settings';
import { ALERT_LABEL, clock, Colors, fmtLongDay, radius, type, useColors } from '@/lib/theme';

/** "in 2 h 15 min" until a HH:MM later today. */
function until(hhmm: string) {
  const [h, m] = hhmm.split(':').map(Number);
  const now = new Date();
  const mins = h * 60 + m - (now.getHours() * 60 + now.getMinutes());
  if (mins <= 0) return 'now';
  return `in ${mins >= 60 ? `${Math.floor(mins / 60)} h ` : ''}${mins % 60 ? `${mins % 60} min` : ''}`.trim();
}
const nowHHMM = () => { const d = new Date(); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const keyOf = (d: Dose) => `${d.medication_id}-${d.time}`;
const hhmm = (iso: string | null) => (iso ? iso.slice(11, 16) : ''); // API times are already in the dose's zone

/** Today's doses as a ring of segments, the taken ones lit and glowing (after Whoop's recovery ring: the number leads,
 * centred on the ring). Sized from the screen width so it fits small phones and never crowds big ones. */
function Dial({ taken, total, c }: { taken: number; total: number; c: Colors }) {
  const width = useWindowDimensions().width;
  const size = Math.round(Math.min(Math.max(width - 120, 180), 260));
  const n = Math.max(total, 1), cx = size / 2, cy = size / 2, sw = size * 0.055, r = size / 2 - sw * 1.6;
  const sweep = 270, start = 135;
  const gap = n > 1 ? 4 + ((sw / r) * 180) / Math.PI : 0; // degrees; round caps eat half the stroke at each end
  const pt = (deg: number) => [cx + r * Math.cos((deg * Math.PI) / 180), cy + r * Math.sin((deg * Math.PI) / 180)];
  const arc = (i: number) => {
    const a0 = start + (sweep / n) * i + gap / 2, a1 = start + (sweep / n) * (i + 1) - gap / 2;
    const [x0, y0] = pt(a0), [x1, y1] = pt(a1);
    return `M${x0} ${y0} A${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1} ${y1}`;
  };
  const lit = total ? Math.min(taken / total, 1) : 0;
  const h = size * 0.86;
  return (
    <View style={{ width: size, height: h }} accessible accessibilityLabel={`${taken} of ${total} doses taken today`}>
      <Svg width={size} height={h} viewBox={`0 0 ${size} ${h}`}>
        <Defs>
          <RadialGradient id="core" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={c.red} stopOpacity={0.08 + 0.22 * lit} />
            <Stop offset="1" stopColor={c.red} stopOpacity={0} />
          </RadialGradient>
          {/* A real blur, so the light falls off smoothly instead of in two hard-edged bands. */}
          <Filter id="glow" filterUnits="userSpaceOnUse" x={0} y={0} width={size} height={h}>
            <FeGaussianBlur stdDeviation={sw * 0.9} />
          </Filter>
        </Defs>
        <Circle cx={cx} cy={cy} r={r} fill="url(#core)" />
        <G filter="url(#glow)">
          {Array.from({ length: Math.min(taken, n) }, (_, i) => (
            <Path key={i} d={arc(i)} fill="none" strokeLinecap="round" strokeWidth={sw * 1.5} stroke={c.red} strokeOpacity={0.6} />
          ))}
        </G>
        {Array.from({ length: n }, (_, i) => (
          <Path key={i} d={arc(i)} fill="none" strokeLinecap="round" strokeWidth={sw} stroke={i < taken ? c.red2 : c.fill2} />
        ))}
      </Svg>
      <View pointerEvents="none" style={[st.dialMid, { height: size }]}>
        <T style={[type.hero, { fontSize: size * 0.3, lineHeight: size * 0.34 }]} numberOfLines={1}>
          {taken}<T v="title2" color={c.fg2}> / {total}</T>
        </T>
        <T v="footnote" color={c.fg2} numberOfLines={1}>taken today</T>
      </View>
    </View>
  );
}

export default function HomeScreen() {
  const c = useColors();
  const { data, error, loading, reload } = useLoad(api.summary);
  const meds = useLoad(useCallback(() => api.medications('active'), []));
  const [picked, setView] = useState<'next' | 'today' | null>(null);
  const [open, setOpen] = useState<Dose | null>(null);
  const [takenAt, setTakenAt] = useState<Dose | null>(null); // "Taken at another time" picker
  const [toast, setToast] = useState<string | null>(null);
  const { settings } = useSettings();
  const snooze = settings.snoozeMinutes;
  const view = picked ?? settings.homeView; // Settings → Home opens on, until switched here
  // "08:30" / "8:00 AM" on one line at every text size (#25); icon rows stay aligned
  const timeWide = { width: (settings.clock24 ? 46 : 78) * settings.textScale };
  const inset = useTabInset();
  const confirm = useConfirm();
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 2400); return () => clearTimeout(t); }, [toast]);

  async function log(d: Dose, status: 'taken' | 'skipped' | 'snoozed', at?: string) {
    setOpen(null);
    try {
      // at is HH:MM on the dose's own day, in its offset: "2026-12-03T08:00:00+05:30" → "2026-12-03T07:40:00+05:30".
      const taken_at = at ? `${d.scheduled_for.slice(0, 11)}${at}:00${d.scheduled_for.slice(19)}` : undefined;
      await api.logDose({ medication_id: d.medication_id, scheduled_for: d.scheduled_for, status, snooze_minutes: snooze, taken_at });
      answered(d.medication_id, d.time);
      if (settings.haptics && status === 'taken') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setToast(status === 'taken' ? `${d.brand_name} logged at ${at ?? nowHHMM()}` : status === 'skipped' ? `${d.brand_name} skipped`
        : `${d.brand_name}: reminding you in ${snooze} min`);
      reload();
    } catch (e) {
      await confirm({ title: 'Could not log the dose', message: (e as Error).message, cancel: null, icon: 'alert-circle' });
    }
  }

  const doses = data?.doses ?? [];
  const missed = doses.filter((d) => d.status === 'missed');
  const next = data?.next_dose ?? null;
  // Every dose still to come today, the next one included, so the whole day reads as one list.
  const later = doses.filter((d) => d.status === 'pending' || d.status === 'snoozed');
  const taken = data?.taken_today ?? 0;
  const takenDoses = doses.filter((d) => d.status === 'taken');
  const runsOut = data?.expiry && data.expiry.status !== 'ok' ? data.expiry : null;
  const empty = data?.medication_count === 0;
  const skipped = doses.filter((d) => d.status === 'skipped');
  // Medicines with no dose today (no times, or "when needed") still belong on Home.
  const noDose = (meds.data ?? []).filter((m) => !doses.some((d) => d.medication_id === m.id));
  let n = 0; // running index so rows rise one after another across groups
  const line = (d: Dose, testID: string, label: string, lead: ReactNode, right?: ReactNode) => (
    <Rise key={keyOf(d)} i={n++}>
      <Tap testID={testID} accessibilityRole="button" accessibilityLabel={`${label}. Show options`} onPress={() => setOpen(d)}
        style={[st.line, { borderBottomColor: c.sep }]}>
        <View style={[st.time, timeWide]}>{lead}</View>
        <MedToken id={d.medication_id} form={d.dosage_form} size={34} />
        <T v="headline" style={{ flex: 1 }} numberOfLines={1}>{d.brand_name}</T>
        {right}
      </Tap>
    </Rise>
  );
  const at = (d: Dose, color: string) => <T v="mono" color={color}>{clock(d.time)}</T>;
  const chevron = <Icon name="chevron-forward" size={16} color={c.fg3} />;

  return (
    <Screen title="Home" eyebrow={data ? fmtLongDay(data.date) : ' '} loading={loading} onRefresh={() => { reload(); meds.reload(); }} testID="summary-screen"
      footer={toast ? (
        <View pointerEvents="none" testID="toast" style={[st.toast, { backgroundColor: 'rgba(36,24,24,0.97)', borderColor: c.edge, bottom: inset }]}>
          <View style={[st.toastIc, { backgroundColor: c.mintSoft }]}><Icon name="check" size={14} color={c.mint} strokeWidth={2.4} /></View>
          <T v="callout" style={{ flex: 1 }}>{toast}</T>
        </View>
      ) : null}>
      <LoadState loading={loading} error={error} hasData={!!data} onRetry={reload} />

      {empty ? (
        <View style={st.empty} testID="home-empty">
          <Token form="tablet" color={c.red} size={74} />
          <T v="title2">Add your first medicine</T>
          <T v="footnote" color={c.fg2} style={{ textAlign: 'center' }}>
            Find it by the name on the strip, then set when you take it. MedBuddy reminds you from then on.
          </T>
          <Button small title="Add medicine" testID="summary-add" onPress={() => router.push({ pathname: '/medicines', params: { focus: String(Date.now()) } })} />
          <T v="footnote" color={c.fg3} style={{ textAlign: 'center', marginTop: 8 }}>No account needed. Everything stays on this phone.</T>
        </View>
      ) : null}

      {data && !empty ? (
        <Card testID="doses-card" style={{ gap: 12, boxShadow: `0 24px 48px -28px ${c.glow}` }}>
          <View style={st.cardTop}>
            <Segmented compact testID="home-view" value={view} onChange={(v) => { if (!settings.reduceMotion) LayoutAnimation.easeInEaseOut(); setView(v); }} options={[['next', 'Next dose'], ['today', 'Today']]} />
            {view === 'next' && next ? <T v="headline" color={c.red2}>{until(next.time)}</T> : null}
          </View>
          {view === 'today' ? (
            <View style={{ alignItems: 'center' }}>
              <Dial taken={taken} total={data.total_today} c={c} />
              <T v="footnote" color={c.fg2} testID="next-dose">
                {next ? `Next: ${next.brand_name} at ${clock(next.time)}` : data.total_today ? (missed.length ? 'No upcoming doses.' : 'Nothing left for today.') : 'No doses scheduled today.'}
              </T>
            </View>
          ) : next ? (
            <>
              <T style={[type.hero, { color: c.fg }]} testID="next-dose">{clock(next.time)}</T>
              <Pressable testID={`dose-${next.brand_name}-${next.time}`} accessibilityRole="button" onPress={() => setOpen(next)}
                accessibilityLabel={`${next.brand_name} at ${clock(next.time)}. Show options`} style={st.doseRow}>
                <MedToken id={next.medication_id} form={next.dosage_form} size={40} />
                <View style={{ flex: 1 }}>
                  <T v="headline">{next.brand_name}</T>
                  {next.dose_text ? <T v="footnote" color={c.fg2}>{next.dose_text}</T> : null}
                </View>
                {next.status === 'snoozed' ? <Pill text="Snoozed" tone="amber" /> : null}
              </Pressable>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <View style={{ flex: 1 }}><Button title="Taken" testID="next-taken" onPress={() => log(next, 'taken')} /></View>
                <View style={{ flex: 1 }}><Button kind="plain" title="Skip" testID="next-skip" onPress={() => log(next, 'skipped')} /></View>
              </View>
            </>
          ) : (
            <View style={{ gap: 2 }} testID="next-dose">
              <T v="title2">{data.total_today ? (missed.length ? 'No upcoming doses' : 'Nothing left for today') : 'No doses scheduled today'}</T>
              <T v="footnote" color={c.fg2}>{data.total_today ? `${taken} of ${data.total_today} doses taken.` : 'Add reminder times on a medicine’s page.'}</T>
            </View>
          )}
        </Card>
      ) : null}

      {data && !empty && missed.slice(0, 1).map((d) => (
        <Card key={keyOf(d)} testID="missed-card">
          <T v="caption" color={c.amber}>Not marked yet</T>
          <Pressable testID={`dose-${d.brand_name}-${d.time}`} accessibilityRole="button" onPress={() => setOpen(d)}
            accessibilityLabel={`${d.brand_name}, due at ${clock(d.time)}, not marked yet. Show options`} style={st.doseRow}>
            <MedToken id={d.medication_id} form={d.dosage_form} size={40} />
            <View style={{ flex: 1 }}>
              <T v="headline">{d.brand_name}</T>
              <T v="footnote" color={c.fg2}>Due at <T v="mono" color={c.fg2}>{clock(d.time)}</T></T>
            </View>
          </Pressable>
          <Button title="I took it" testID="missed-taken" onPress={() => log(d, 'taken')} />
          <Button kind="plain" title="Skip today" testID="missed-skip" onPress={() => log(d, 'skipped')} />
          <T v="footnote" color={c.fg2}>
            {missed.length > 1 ? `${missed.length} doses missed today. ` : '1 dose missed today. '}
            Not sure what to do about a late dose? Ask your doctor or pharmacist.
          </T>
        </Card>
      ))}

      {data?.batch_alerts.map((b) => (
        <Pressable key={b.medication_id} testID="pinned-batch" accessibilityRole="button" accessibilityLabel={`Batch alert, ${b.brand_name}`}
          onPress={() => router.push(`/medication/${b.medication_id}`)}
          style={({ pressed }) => [st.alert, pressed && { opacity: 0.75 }]}>
          <Pill text="Batch alert" tone="red" />
          <T v="headline" style={{ flex: 1 }} numberOfLines={1}>{b.brand_name}</T>
          <T v="caption" color={c.fg2}>{ALERT_LABEL[b.alerts[0].alert_type]}</T>
          <Icon name="chevron-forward" size={16} color={c.fg3} />
        </Pressable>
      ))}

      {data && !empty ? (
        <View>
          {missed.length > 1 ? <GroupLabel>Not marked yet</GroupLabel> : null}
          {missed.slice(1).map((d) => line(d, `notmarked-${d.brand_name}-${d.time}`, `${d.brand_name}, due at ${clock(d.time)}, not marked yet`,
            at(d, c.amber), chevron))}
          {later.length ? <GroupLabel>Later today</GroupLabel> : null}
          {later.map((d) => line(d, `later-${d.brand_name}-${d.time}`, `${clock(d.time)} ${d.brand_name}${d.status === 'snoozed' ? ', snoozed' : ''}`,
            at(d, c.fg2), <>{d.status === 'snoozed' ? <Pill text="Snoozed" tone="amber" /> : null}{chevron}</>))}
          {takenDoses.length ? <GroupLabel>Taken today</GroupLabel> : null}
          {takenDoses.map((d) => line(d, `taken-${d.brand_name}-${d.time}`, `${d.brand_name}, taken at ${hhmm(d.taken_at)}`,
            <Icon name="check" size={16} color={c.mint} strokeWidth={2.2} />, <T v="mono" color={c.mint}>{hhmm(d.taken_at)}</T>))}
          {skipped.length ? <GroupLabel>Skipped today</GroupLabel> : null}
          {skipped.map((d) => line(d, `skipped-${d.brand_name}-${d.time}`, `${d.brand_name}, ${clock(d.time)}, skipped`,
            at(d, c.fg3), <T v="footnote" color={c.fg3}>Skipped</T>))}
          {noDose.length ? <GroupLabel>No dose today</GroupLabel> : null}
          {noDose.map((m) => (
            <Rise key={`med-${m.id}`} i={n++}>
              <Tap testID={`home-med-${m.product.brand_name}`} accessibilityRole="button" accessibilityLabel={`${m.product.brand_name}. Open`}
                onPress={() => router.push(`/medication/${m.id}`)} style={[st.line, { borderBottomColor: c.sep }]}>
                <View style={[st.time, timeWide]}><T v="mono" color={c.fg3}>—</T></View>
                <MedToken id={m.id} form={m.product.dosage_form} size={34} />
                <T v="headline" style={{ flex: 1 }} numberOfLines={1}>{m.product.brand_name}</T>
                <T v="footnote" color={c.fg3}>{m.times.length ? 'Not today' : 'When needed'}</T>
                {chevron}
              </Tap>
            </Rise>
          ))}
          {runsOut ? (
            <Pressable testID="pinned-expiry" accessibilityRole="button" onPress={() => router.push(`/medication/${runsOut.medication_id}`)}
              style={({ pressed }) => [st.line, { borderBottomColor: 'transparent' }, pressed && { opacity: 0.6 }]}>
              <View style={[st.time, timeWide]}><Icon name="hourglass" size={18} color={runsOut.status === 'expired' ? c.red2 : c.amber} /></View>
              <T v="callout" style={{ flex: 1 }}>{runsOut.brand_name} {runsOut.status === 'expired' ? 'has expired' : 'runs out'}</T>
              <T v="headline" color={runsOut.status === 'expired' ? c.red2 : c.amber}>
                {runsOut.status === 'expired' ? 'Expired' : `${runsOut.days_left} days`}
              </T>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      <DoseSheet dose={open} snooze={snooze} onClose={() => setOpen(null)} onLog={log}
        onTakenAt={(d) => { setOpen(null); setTakenAt(d); }} />
      <PickerSheet visible={!!takenAt} testID="taken-picker" title="Taken at" columns={CLOCK}
        value={nowHHMM().split(':')} onCancel={() => setTakenAt(null)}
        onDone={([h, m]) => { const d = takenAt!; setTakenAt(null); log(d, 'taken', `${h}:${m}`); }} />
    </Screen>
  );
}

/** Any dose on Home opens this: taken now, taken earlier, later, skip, or open the medicine. */
function DoseSheet({ dose, snooze, onClose, onLog, onTakenAt }: {
  dose: Dose | null; snooze: number; onClose: () => void; onLog: (d: Dose, s: 'taken' | 'skipped' | 'snoozed') => void;
  onTakenAt: (d: Dose) => void;
}) {
  const c = useColors();
  const bottom = useSafeAreaInsets().bottom;
  const d = dose;
  return (
    <Modal visible={!!d} transparent animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      <Pressable style={st.scrim} onPress={onClose} accessibilityLabel="Close" />
      {d ? (
        <View testID="dose-sheet" style={[st.sheet, { backgroundColor: c.sheet, borderColor: c.edge, paddingBottom: bottom + 16 }]}>
          <View style={[st.grabber, { backgroundColor: c.edge }]} />
          <View style={st.doseRow}>
            <MedToken id={d.medication_id} form={d.dosage_form} size={44} />
            <View style={{ flex: 1 }}>
              <T v="title2">{d.brand_name}</T>
              <T v="footnote" color={c.fg2}>Due <T v="mono" color={c.fg2}>{clock(d.time)}</T>{d.dose_text ? ` · ${d.dose_text}` : ''}</T>
            </View>
          </View>
          {d.status !== 'taken' ? <Button title="Taken now" testID="dose-action-taken" onPress={() => onLog(d, 'taken')} /> : null}
          <Act testID="dose-action-taken-at" text={d.status === 'taken' ? 'Change when I took it' : 'Taken at another time'} note="Pick ›"
            onPress={() => onTakenAt(d)} />
          <Act testID="dose-action-snooze" text="Remind me later" note={`${snooze} min`} onPress={() => onLog(d, 'snoozed')} />
          <Act testID="dose-action-skip" text="Skip this dose" onPress={() => onLog(d, 'skipped')} />
          <Pressable testID="dose-action-open" accessibilityRole="button" style={st.openLink}
            onPress={() => { onClose(); router.push(`/medication/${d.medication_id}`); }}>
            <T v="headline" color={c.red2}>Open {d.brand_name}</T>
          </Pressable>
        </View>
      ) : null}
    </Modal>
  );
}

function Act({ text, note, onPress, testID }: { text: string; note?: string; onPress: () => void; testID: string }) {
  const c = useColors();
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={note ? `${text}, ${note}` : text} onPress={onPress}
      style={({ pressed }) => [st.act, { backgroundColor: c.fill, borderColor: c.sep }, pressed && { opacity: 0.7 }]}>
      <T v="body" style={{ flex: 1 }}>{text}</T>
      {note ? <T v="footnote" color={c.fg2}>{note}</T> : null}
    </Pressable>
  );
}

const st = StyleSheet.create({
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  doseRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  dialMid: { position: 'absolute', top: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center' },
  alert: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, paddingHorizontal: 14, borderRadius: radius.lg,
    borderWidth: 1, backgroundColor: 'rgba(150,26,40,0.18)', borderColor: 'rgba(255,120,120,0.14)' },
  line: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, minHeight: 56, borderBottomWidth: StyleSheet.hairlineWidth },
  time: { width: 46, alignItems: 'flex-start' },
  empty: { alignItems: 'center', gap: 12, paddingTop: 80, paddingHorizontal: 12 },
  toast: { position: 'absolute', left: 18, right: 18, flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1,
    borderRadius: 18, paddingHorizontal: 14, paddingVertical: 12, boxShadow: '0 16px 30px -12px rgba(0,0,0,0.9)' },
  toastIc: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  scrim: { flex: 1, backgroundColor: 'rgba(5,2,2,0.6)' },
  sheet: { borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, borderTopWidth: 1, paddingHorizontal: 18, paddingTop: 8, gap: 10 },
  grabber: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, marginBottom: 6 },
  act: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, paddingHorizontal: 16, borderRadius: 18, borderWidth: 1 },
  openLink: { alignItems: 'center', justifyContent: 'center', minHeight: 44 },
});
