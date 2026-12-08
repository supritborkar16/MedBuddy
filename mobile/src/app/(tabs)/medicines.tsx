import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { Button, Card, Icon, IconBubble, LoadState, MedToken, Pill, Row, Screen, Segmented, T, useLoad } from '@/components/ui';
import { Medication, api } from '@/lib/api';
import { fmtDate, fmtExpiry, radius, type, useColors } from '@/lib/theme';

type Filter = 'current' | 'past' | 'expiry';

export default function MedicinesScreen() {
  const c = useColors();
  const { data, error, loading, reload } = useLoad(useCallback(() => api.medications('all'), []));
  const [filter, setFilter] = useState<Filter>('current');
  const [q, setQ] = useState('');
  const match = (m: Medication) => m.product.brand_name.toLowerCase().includes(q.trim().toLowerCase());
  const current = data?.filter((m) => m.status === 'active' && match(m)) ?? [];
  const past = data?.filter((m) => m.status === 'stopped' && match(m)) ?? [];
  // Expiry: the first to run out on top, the rest by date; medicines without a date say so once at the end.
  const dated = current.filter((m) => m.expiry_date).sort((a, b) => a.expiry_date!.localeCompare(b.expiry_date!));
  const undated = current.length - dated.length;

  return (
    <Screen title="Medicines" loading={loading} onRefresh={reload} testID="medicines-screen"
      right={<Button small title="Add" icon="add" testID="add-medicine" onPress={() => router.push('/add')} />}>
      <View style={[st.search, { backgroundColor: c.fill, borderColor: c.edge }]}>
        <Icon name="search" size={18} color={c.fg2} />
        <TextInput testID="medicines-search" accessibilityLabel="Search your medicines" placeholder="Search your medicines"
          placeholderTextColor={c.fg3} value={q} onChangeText={setQ} selectionColor={c.red2} cursorColor={c.red2}
          style={[st.input, type.body, { color: c.fg }]} maxLength={60} />
      </View>
      <Segmented testID="med-filter" value={filter} onChange={setFilter}
        options={[['current', 'Current'], ['past', 'Past'], ['expiry', 'Expiry']]} />
      <LoadState loading={loading} error={error} hasData={!!data} onRetry={reload} />

      {data && filter === 'current' && (
        <View>
          {current.length === 0 && !q ? <T v="callout" color={c.fg2} style={st.empty}>No current medicines.</T>
            : current.map((m, i) => (
              <Row key={m.id} testID={`med-${m.product.brand_name}`} title={m.product.brand_name} last={i === current.length - 1 && !q.trim()}
                label={m.product.brand_name} left={<MedToken id={m.id} form={m.product.dosage_form} size={40} />}
                sub={m.times.length ? m.times.join(' · ') : 'When needed'}
                right={m.batch_check.status === 'ALERT_FOUND' ? <Pill text="Batch alert" tone="red" /> : null}
                onPress={() => router.push(`/medication/${m.id}`)} />
            ))}
          {/* Add straight from the search: opens Add with the name already typed. */}
          {q.trim() ? <Row testID="search-add" title={`Add “${q.trim()}”`} sub={current.length ? 'Not the one? Find it in the catalogue' : 'Not in your medicines. Find it in the catalogue'}
            last label={`Add ${q.trim()}`} left={<IconBubble icon="add" color={c.red2} />}
            onPress={() => router.push({ pathname: '/add', params: { q: q.trim() } })} /> : null}
        </View>
      )}

      {data && filter === 'past' && (
        <View>
          {past.length === 0 ? <T v="callout" color={c.fg2} style={st.empty}>Medicines you finish move here.</T>
            : past.map((m, i) => (
              <Row key={m.id} testID={`past-${m.product.brand_name}`} title={m.product.brand_name} last={i === past.length - 1}
                left={<MedToken id={m.id} form={m.product.dosage_form} size={40} />}
                sub={`${fmtDate(m.start_date)} – ${m.end_date ? fmtDate(m.end_date) : ''}`}
                onPress={() => router.push(`/medication/${m.id}`)} />
            ))}
        </View>
      )}

      {data && filter === 'expiry' && (
        <View style={{ gap: 4 }}>
          {dated[0] ? <FirstToExpire m={dated[0]} /> : null}
          {dated.slice(1).map((m, i) => (
            <Row key={m.id} testID={`expiry-${m.product.brand_name}`} title={m.product.brand_name} last={i === dated.length - 2}
              left={<MedToken id={m.id} form={m.product.dosage_form} size={36} />}
              right={<T v="mono" color={m.expiry.status === 'ok' ? c.fg2 : m.expiry.status === 'expired' ? c.red2 : c.amber}>{fmtExpiry(m.expiry_date!)}</T>}
              onPress={() => router.push(`/medication/${m.id}`)} />
          ))}
          {undated ? <T v="footnote" color={c.fg3} style={st.empty}>
            {undated} medicine{undated === 1 ? ' has' : 's have'} no expiry date yet. Add it from the pack on the medicine’s page.
          </T> : null}
        </View>
      )}
    </Screen>
  );
}

/** The first to run out, large: days left and a bar that empties over the last 90 days. */
function FirstToExpire({ m }: { m: Medication }) {
  const c = useColors();
  const days = m.expiry.days_left ?? 0;
  const color = m.expiry.status === 'expired' ? c.red2 : m.expiry.status === 'expires_soon' ? c.amber : c.mint;
  return (
    <Card testID="expiry-first" onPress={() => router.push(`/medication/${m.id}`)} label={`${m.product.brand_name}, expires ${fmtExpiry(m.expiry_date!)}`}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <MedToken id={m.id} form={m.product.dosage_form} size={44} />
        <View style={{ flex: 1 }}>
          <T v="headline">{m.product.brand_name}</T>
          <T v="mono" color={c.fg2}>{fmtExpiry(m.expiry_date!)}</T>
        </View>
        {m.expiry.status === 'expired' ? <T v="title" color={c.red2}>Expired</T>
          : <T v="big" color={color}>{days}<T v="footnote" color={c.fg2}> days</T></T>}
      </View>
      <View style={[st.bar, { backgroundColor: c.fill }]}>
        <View style={{ width: `${Math.max(4, Math.min(100, (days / 90) * 100))}%`, height: '100%', borderRadius: 4, backgroundColor: color }} />
      </View>
    </Card>
  );
}

const st = StyleSheet.create({
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: radius.pill, borderWidth: 1, paddingHorizontal: 16, minHeight: 48 },
  input: { flex: 1, paddingVertical: 10 },
  empty: { paddingVertical: 14 },
  bar: { height: 5, borderRadius: 4, overflow: 'hidden', marginTop: 4 },
});
