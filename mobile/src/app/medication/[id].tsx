import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { BatchCheckCard } from '@/components/BatchCheck';
import { useConfirm } from '@/components/Confirm';
import { MedForm, MedFormValue, expiryForForm, toInput, validate } from '@/components/MedForm';
import { Button, Card, GroupLabel, Notice, Pill, Row, Screen, T, useLoad } from '@/components/ui';
import { Medication, api } from '@/lib/api';
import { syncReminders } from '@/lib/reminders';
import { OUTCOME_LABEL, amount, cap, fmtDate, space, useColors } from '@/lib/theme';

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
    expiry_date: expiryForForm(m.expiry_date) });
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
    <Screen testID="medication-screen" back="Medicines" title={m.product.brand_name}>
      <T v="callout" color={c.fg2}>
        {active ? `Since ${fmtDate(m.start_date)}` : `${fmtDate(m.start_date)} – ${m.end_date ? fmtDate(m.end_date) : ''}`}
        {m.check_outcome ? ` · Safety check on add: ${OUTCOME_LABEL[m.check_outcome]}` : ''}
      </T>
      {m.product.verification_status === 'UNVERIFIED' ? <Pill text="Unverified · waiting for review" color={c.gray} soft={c.graySoft} /> : null}

      <GroupLabel>Contains</GroupLabel>
      <Card style={{ paddingVertical: 0 }}>
        {m.product.ingredients.length === 0 ? <T v="callout" style={{ paddingVertical: 14 }}>{m.product.composition_text}</T>
          : m.product.ingredients.map((i, n) => (
            <Row key={i.ingredient_id} title={cap(i.name)} sub={i.part_used} last={n === m.product.ingredients.length - 1}
              right={<T v="callout" color={c.fg2}>{amount(i.amount, i.unit)}</T>} />
          ))}
      </Card>

      <GroupLabel>Batch check</GroupLabel>
      <BatchCheckCard b={m.batch_check} />

      {active ? (
        <>
          <GroupLabel>Schedule</GroupLabel>
          <MedForm value={form} onChange={setForm} />
          {msg ? <Notice text={msg} tone={msg === 'Saved.' ? 'info' : 'error'} testID="medication-msg" /> : null}
          <View style={{ marginTop: space.lg, gap: space.sm }}>
            <Button title="Save" testID="medication-save" busy={busy} onPress={save} />
            <Button title="Mark as finished" kind="plain" testID="medication-stop" onPress={stop} />
          </View>
        </>
      ) : msg ? <Notice text={msg} tone="error" testID="medication-msg" /> : null}
      {/* Destructive action set apart from the form's actions. */}
      <View style={{ marginTop: space.xl }}>
        <Button title="Delete medicine" kind="danger" icon="trash" testID="medication-delete" onPress={remove} />
      </View>
    </Screen>
  );
}
