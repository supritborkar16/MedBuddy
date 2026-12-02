import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Text } from 'react-native';

import { MedForm, MedFormValue, toInput, validate } from '@/components/MedForm';
import { Button, Card, GroupLabel, Notice, Pill, Row, Screen, useLoad } from '@/components/ui';
import { Medication, api } from '@/lib/api';
import { syncReminders } from '@/lib/reminders';
import { OUTCOME_LABEL, amount, cap, fmtDate, useColors } from '@/lib/theme';

export default function MedicationDetail() {
  const c = useColors();
  const id = Number(useLocalSearchParams<{ id: string }>().id);
  const { data: all, error } = useLoad(useCallback(() => api.medications('all'), []));
  const m = all?.find((x) => x.id === id);
  if (error) return <Screen><Notice tone="error" text={error} /></Screen>;
  if (!m) return <Screen><Text style={{ color: c.fg2 }}>{all ? 'Medicine not found.' : 'Loading…'}</Text></Screen>;
  return <Detail m={m} />;
}

function Detail({ m }: { m: Medication }) {
  const c = useColors();
  const [form, setForm] = useState<MedFormValue>({ dose_text: m.dose_text ?? '', times: m.times, batch_no: m.batch_no ?? '', expiry_date: m.expiry_date ?? '' });
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const active = m.status === 'active';

  async function save() {
    const bad = validate(form);
    if (bad) { setMsg(bad); return; }
    setBusy(true);
    try {
      await api.updateMedication(m.id, toInput(form));
      await syncReminders();
      setMsg('Saved.');
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function stop() {
    Alert.alert(`Mark ${m.product.brand_name} as finished?`,
      'It moves to Past and its reminders stop. Only do this if you have finished the course or your doctor told you to stop.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Mark finished', style: 'destructive', onPress: async () => {
          try {
            await api.stopMedication(m.id);
            await syncReminders();
            router.back();
          } catch (e) { setMsg((e as Error).message); }
        } },
      ]);
  }

  return (
    <Screen testID="medication-screen">
      <Text style={{ color: c.fg, fontSize: 28, fontWeight: '700' }}>{m.product.brand_name}</Text>
      <Text style={{ color: c.fg2 }}>
        {active ? `Since ${fmtDate(m.start_date)}` : `${fmtDate(m.start_date)} – ${m.end_date ? fmtDate(m.end_date) : ''}`}
        {m.check_outcome ? ` · Safety check on add: ${OUTCOME_LABEL[m.check_outcome]}` : ''}
      </Text>
      {m.product.verification_status === 'UNVERIFIED' ? <Pill text="Unverified · waiting for review" color={c.gray} soft={c.graySoft} /> : null}

      <GroupLabel>Contains</GroupLabel>
      <Card style={{ paddingVertical: 0 }}>
        {m.product.ingredients.length === 0 ? <Text style={{ color: c.fg, paddingVertical: 14 }}>{m.product.composition_text}</Text>
          : m.product.ingredients.map((i, n) => (
            <Row key={i.ingredient_id} title={cap(i.name)} sub={i.part_used} last={n === m.product.ingredients.length - 1}
              right={<Text style={{ color: c.fg }}>{amount(i.amount, i.unit)}</Text>} />
          ))}
      </Card>

      {active ? (
        <>
          <GroupLabel>Schedule</GroupLabel>
          <MedForm value={form} onChange={setForm} />
          {msg ? <Notice text={msg} tone={msg === 'Saved.' ? 'info' : 'error'} testID="medication-msg" /> : null}
          <Button title="Save" testID="medication-save" busy={busy} onPress={save} />
          <Button title="Mark as finished" kind="danger" testID="medication-stop" onPress={stop} />
        </>
      ) : null}
    </Screen>
  );
}
