import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { BatchCheckCard } from '@/components/BatchCheck';

import { MedForm, MedFormValue, toInput, validate } from '@/components/MedForm';
import { Button, Card, GroupLabel, Icon, Notice, Pill, Screen, T } from '@/components/ui';
import { BatchCheck, api } from '@/lib/api';
import { syncReminders } from '@/lib/reminders';
import { flow } from '@/lib/store';
import { amount, cap, space, useColors } from '@/lib/theme';

export default function Confirm() {
  const c = useColors();
  const p = flow.product;
  const [confirmed, setConfirmed] = useState(false);
  const [showComp, setShowComp] = useState(true); // folds away once confirmed, so the schedule is easier to reach
  const [form, setForm] = useState<MedFormValue>({ dose_text: '', times: [], batch_no: '', expiry_date: '', doses_left: '' });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [batch, setBatch] = useState<{ for: string; b: BatchCheck } | null>(null);
  const batchNo = form.batch_no.trim();
  // Check the batch as it is typed (debounced): exact brand + batch match against stored regulator alerts.
  useEffect(() => {
    if (!p || !batchNo) return;
    let live = true;
    const t = setTimeout(() => { api.batchCheck(p.id, batchNo).then((b) => live && setBatch({ for: batchNo, b })).catch(() => {}); }, 400);
    return () => { live = false; clearTimeout(t); };
  }, [p, batchNo]);
  if (!p) return <Screen back="Search"><Notice text="Pick a medicine first." /></Screen>;
  const unverified = p.verification_status === 'UNVERIFIED';
  const fromCatalogue = unverified && !!p.source;

  async function add() {
    const bad = validate(form);
    if (bad) { setError(bad); return; }
    setBusy(true);
    try {
      await api.addMedication({ product_id: p!.id, ...toInput(form) });
      syncReminders();
      router.dismissTo('/');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen testID="confirm-screen" back="Search" title={p.brand_name}>
      <T v="callout" color={c.fg2} style={{ marginTop: -6 }}>{[p.strength_text, p.dosage_form, p.route, p.manufacturer].filter(Boolean).join(' · ')}</T>

      <GroupLabel>{fromCatalogue ? 'Composition listed online' : unverified ? 'Composition you entered' : 'Confirm ingredients'}</GroupLabel>
      <Card style={{ paddingVertical: 12, gap: 0 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 4 }}>
          <T v="headline" style={{ flex: 1 }}>{p.brand_name}</T>
          {unverified ? <Pill text="Unverified" /> : <Pill text="Verified" tone="mint" />}
        </View>
        {confirmed ? (
          <Pressable testID="toggle-composition" accessibilityRole="button" onPress={() => setShowComp(!showComp)}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44 }}>
            <T v="callout" color={c.red2}>{showComp ? 'Hide composition' : 'Show composition'}</T>
            <Icon name={showComp ? 'chevron-up' : 'chevron-down'} size={16} color={c.red2} />
          </Pressable>
        ) : null}
        {!showComp ? null : unverified ? <T v="callout" style={{ paddingVertical: 9 }}>{p.composition_text}</T>
          : p.ingredients.map((i, n) => (
            <View key={i.ingredient_id} style={[st.ing, n > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.sep }]}>
              <T v="callout" style={{ flex: 1 }}>
                {cap(i.name)}{i.part_used || i.system !== 'allopathic'
                  ? <T v="callout" color={c.fg2}> · {[i.system !== 'allopathic' ? cap(i.system) : null, i.part_used].filter(Boolean).join(' · ')}</T> : null}
              </T>
              <T v="mono" color={c.fg2}>{amount(i.amount, i.unit)}</T>
            </View>
          ))}
        {showComp ? <T v="footnote" color={c.fg2} style={{ marginTop: 6 }}>Does this match the composition printed on your pack?</T> : null}
      </Card>
      {fromCatalogue ? <Notice testID="catalogue-notice" text="From a public online catalogue that MedBuddy has not verified. It may be wrong or incomplete (it lists at most two ingredients). Compare it with your pack." />
        : unverified ? <Notice text="This product is not in the catalogue yet. It is saved as you typed it, unverified until reviewed." /> : null}

      <Pressable testID="confirm-ingredients" accessibilityRole="checkbox" accessibilityState={{ checked: confirmed }}
        accessibilityLabel="This matches the composition printed on my pack" onPress={() => { setConfirmed(!confirmed); setShowComp(confirmed); }}
        style={{ flexDirection: 'row', gap: 10, alignItems: 'center', paddingVertical: 10, minHeight: 44 }}>
        <View style={[st.box, confirmed ? { backgroundColor: c.red, borderColor: c.red } : { borderColor: c.fg3 }]}>
          {confirmed ? <Icon name="check" size={16} color="#FFFFFF" strokeWidth={2.6} /> : null}
        </View>
        <T style={{ flex: 1 }}>This matches the composition printed on my pack</T>
      </Pressable>
      {!confirmed ? (
        <Button kind="plain" title="It doesn’t match — enter it myself" testID="does-not-match"
          onPress={() => router.replace({ pathname: '/add/unlisted', params: { name: p.brand_name } })} />
      ) : null}

      <GroupLabel>Schedule</GroupLabel>
      <MedForm value={form} onChange={setForm} />
      {/* Only the result for what is typed now: a stale answer for an earlier batch is never shown. */}
      {batch && batch.for === batchNo ? <BatchCheckCard b={batch.b} /> : null}
      {error ? <Notice tone="error" text={error} testID="confirm-error" /> : null}
      <View style={{ marginTop: space.lg }}>
        <Button title="Add medicine" testID="add-and-check" disabled={!confirmed} busy={busy} onPress={add} />
      </View>
    </Screen>
  );
}

const st = StyleSheet.create({
  ing: { flexDirection: 'row', justifyContent: 'space-between', gap: 10, paddingVertical: 9 },
  box: { width: 24, height: 24, borderRadius: 7, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
});
