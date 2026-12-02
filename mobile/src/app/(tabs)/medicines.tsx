import { router } from 'expo-router';
import { useCallback } from 'react';
import { Text } from 'react-native';

import { Button, Card, GroupLabel, IconBubble, Notice, Pill, Row, Screen, useLoad } from '@/components/ui';
import { Medication, api } from '@/lib/api';
import { amount, fmtDate, useColors } from '@/lib/theme';

function ingredientsLine(m: Medication) {
  return m.product.ingredients.map((i) => `${i.name} ${amount(i.amount, i.unit)}`.trim()).join(' + ')
    || m.product.composition_text || '';
}

export default function MedicinesScreen() {
  const c = useColors();
  const { data, error, loading, reload } = useLoad(useCallback(() => api.medications('all'), []));
  const current = data?.filter((m) => m.status === 'active') ?? [];
  const past = data?.filter((m) => m.status === 'stopped') ?? [];

  const badge = (m: Medication) =>
    m.product.verification_status === 'UNVERIFIED' ? <Pill text="Unverified" color={c.gray} soft={c.graySoft} />
      : m.expiry.status === 'expired' ? <Pill text="Expired" color={c.red} soft={c.redSoft} />
      : m.expiry.status === 'expires_soon' ? <Pill text={`${m.expiry.days_left}d left`} color={c.orange} soft={c.orangeSoft} />
      : null;

  return (
    <Screen title="Medicines" loading={loading} onRefresh={reload} testID="medicines-screen">
      <Button title="Add Medicine" testID="add-medicine" onPress={() => router.push('/add')} />
      {error ? <Notice tone="error" text={error} /> : null}
      <GroupLabel>Current</GroupLabel>
      <Card style={{ paddingVertical: 0 }}>
        {current.length === 0 ? <Text style={{ color: c.fg2, paddingVertical: 14 }}>No current medicines.</Text> : current.map((m, i) => (
          <Row key={m.id} testID={`med-${m.product.brand_name}`} title={m.product.brand_name} last={i === current.length - 1}
            sub={[ingredientsLine(m), m.times.length ? m.times.join(', ') : 'No reminder times'].filter(Boolean).join('\n')}
            left={<IconBubble icon="medical" color={c.med} soft={c.medSoft} />} right={badge(m)}
            onPress={() => router.push(`/medication/${m.id}`)} />
        ))}
      </Card>
      {past.length > 0 && <GroupLabel>Past</GroupLabel>}
      {past.length > 0 && (
        <Card style={{ paddingVertical: 0 }}>
          {past.map((m, i) => (
            <Row key={m.id} title={m.product.brand_name} last={i === past.length - 1}
              sub={`${fmtDate(m.start_date)} – ${m.end_date ? fmtDate(m.end_date) : ''}`}
              left={<IconBubble icon="archive" color={c.gray} soft={c.graySoft} />}
              onPress={() => router.push(`/medication/${m.id}`)} />
          ))}
        </Card>
      )}
    </Screen>
  );
}
