import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { BatchCheckCard } from '@/components/BatchCheck';
import { useConfirm } from '@/components/Confirm';
import { MedForm, MedFormValue, expiryForForm, toInput, validate } from '@/components/MedForm';
import { Button, Card, GroupLabel, Icon, MedToken, Notice, Pill, Row, Screen, T, useLoad } from '@/components/ui';
import { Medication, api } from '@/lib/api';
import { syncReminders } from '@/lib/reminders';
import { useSettings } from '@/lib/settings';
import { MED_COLORS, amount, cap, fmtDate, medColor, space, useColors } from '@/lib/theme';

export default function MedicationDetail() {
  const c = useColors();
  const id = Number(useLocalSearchParams<{ id: string }>().id);
  const { data: all, error, setData } = useLoad(useCallback(() => api.medications('all'), []));
  const m = all?.find((x) => x.id === id);
  if (error) return <Screen back="Back"><Notice tone="error" text={error} /></Screen>;
  if (!m) return <Screen back="Back"><T v="callout" color={c.fg2}>{all ? 'Medicine not found.' : 'Loading…'}</T></Screen>;
  return <Detail m={m} onSaved={(u) => setData((xs) => xs && xs.map((x) => (x.id === u.id ? u : x)))} />;
}

function Detail({ m, onSaved }: { m: Medication; onSaved: (m: Medication) => void }) {
  const c = useColors();
  const [form, setForm] = useState<MedFormValue>({ dose_text: m.dose_text ?? '', times: m.times, batch_no: m.batch_no ?? '',
    expiry_date: expiryForForm(m.expiry_date), doses_left: m.doses_left == null ? '' : String(m.doses_left) });
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const confirm = useConfirm();
  const active = m.status === 'active';

  async function save() {
    const bad = validate(form);
    if (bad) { setMsg(bad); return; }
    setBusy(true);
    try {
      onSaved(await api.updateMedication(m.id, toInput(form))); // refreshes the batch check below
      await syncReminders();
      setMsg('Saved.');
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function stop() {
    if (!(await confirm({ title: `Mark ${m.product.brand_name} as finished?`, icon: 'archive', confirm: 'Mark as finished',
      message: 'It moves to Past and its reminders stop. Only do this if you have finished the course or your doctor told you to stop.' }))) return;
    try {
      await api.stopMedication(m.id);
      await syncReminders();
      router.back();
    } catch (e) { setMsg((e as Error).message); }
  }

  /** For a medicine added by mistake. Always asks first; a finished one keeps its history unless deleted. */
  async function remove() {
    const name = m.product.brand_name;
    if (!(await confirm({ title: `Delete ${name}?`, destructive: true, confirm: 'Delete', message: active
      ? `${name} is removed from your medicines with its schedule, reminders and dose history. Use “Mark as finished” instead if you really took it and want to keep the record.`
      : `${name} is removed from Past and from your timeline, with its dose history. This cannot be undone.` }))) return;
    try {
      await api.deleteMedication(m.id);
      await syncReminders();
      router.back();
    } catch (e) { setMsg((e as Error).message); }
  }

  return (
    <Screen testID="medication-screen" back="Medicines">
      <View style={st.head}>
        <MedToken id={m.id} form={m.product.dosage_form} size={84} />
        <View style={{ flex: 1, gap: 4 }}>
          <T v="title" accessibilityRole="header">{m.product.brand_name}</T>
          <T v="footnote" color={c.fg2}>{[m.product.strength_text, m.product.dosage_form].filter(Boolean).join(' · ')}</T>
          {m.product.verification_status === 'UNVERIFIED' ? <Pill text="Unverified · waiting for review" /> : null}
        </View>
      </View>
      <T v="footnote" color={c.fg2}>
        {active ? `Since ${fmtDate(m.start_date)}` : `${fmtDate(m.start_date)} – ${m.end_date ? fmtDate(m.end_date) : ''}`}
      </T>
      {/* An alert comes first; "no alert" sits lower, with the rest of the facts. */}
      {m.batch_check.status === 'ALERT_FOUND' ? <BatchCheckCard b={m.batch_check} /> : null}

      <GroupLabel>Contains</GroupLabel>
      <Card style={{ paddingVertical: 0 }}>
        {m.product.ingredients.length === 0 ? <T v="callout" style={{ paddingVertical: 14 }}>{m.product.composition_text}</T>
          : m.product.ingredients.map((i, n) => (
            <Row key={i.ingredient_id} title={cap(i.name)} sub={i.part_used} last={n === m.product.ingredients.length - 1}
              right={<T v="callout" color={c.fg2}>{amount(i.amount, i.unit)}</T>} />
          ))}
      </Card>

      {m.batch_check.status !== 'ALERT_FOUND' ? <><GroupLabel>Batch check</GroupLabel><BatchCheckCard b={m.batch_check} /></> : null}

      <GroupLabel>Colour</GroupLabel>
      <ColorPicker id={m.id} />

      {active ? (
        <>
          <GroupLabel>Schedule</GroupLabel>
          <MedForm value={form} onChange={setForm} />
          {msg ? <Notice text={msg} tone={msg === 'Saved.' ? 'info' : 'error'} testID="medication-msg" /> : null}
        </>
      ) : msg ? <Notice text={msg} tone="error" testID="medication-msg" /> : null}
      {/* One stack, one gap: Delete is told apart by its red label and the confirm step, not by distance. */}
      <View style={{ marginTop: space.lg, gap: space.sm }}>
        {active ? <Button title="Save" testID="medication-save" busy={busy} onPress={save} /> : null}
        {active ? <Button title="Mark as finished" kind="plain" testID="medication-stop" onPress={stop} /> : null}
        <Button title="Delete medicine" kind="danger" icon="trash" testID="medication-delete" onPress={remove} />
      </View>
    </Screen>
  );
}

/** The token colour for this medicine, kept on this phone (Settings → medColors). */
function ColorPicker({ id }: { id: number }) {
  const c = useColors();
  const { settings, update } = useSettings();
  const now = medColor(id, settings.medColors);
  return (
    <View style={st.swatches} accessibilityRole="radiogroup" accessibilityLabel="Medicine colour">
      {MED_COLORS.map((col) => {
        const on = col === now;
        return (
          <Pressable key={col} testID={`med-color-${col.slice(1)}`} accessibilityRole="radio" accessibilityState={{ checked: on }}
            accessibilityLabel={`Colour ${col}`} hitSlop={4} onPress={() => update({ medColors: { ...settings.medColors, [id]: col } })}
            style={[st.swatch, { backgroundColor: `${col}33`, borderColor: on ? c.fg : `${col}66` }]}>
            <View style={[st.swatchDot, { backgroundColor: col }]}>{on ? <Icon name="check" size={12} color={c.bg} strokeWidth={3} /> : null}</View>
          </Pressable>
        );
      })}
    </View>
  );
}

const st = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 4 },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  swatch: { width: 36, height: 36, borderRadius: 13, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  swatchDot: { width: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
});
