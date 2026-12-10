import type React from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, TextInput, View } from 'react-native';

import { Card, GroupLabel, Icon, IconBubble, LoadState, MedToken, Notice, Pill, Rise, Row, Screen, Segmented, T, Token, formOf, useLoad } from '@/components/ui';
import { Medication, ProductMatch, api } from '@/lib/api';
import { useSettings } from '@/lib/settings';
import { setFlow } from '@/lib/store';
import { amount, clock, fmtDate, fmtExpiry, radius, scaled, type, useColors } from '@/lib/theme';

type Filter = 'current' | 'past' | 'expiry';

export default function MedicinesScreen() {
  const c = useColors();
  const { textScale, lowStock } = useSettings().settings;
  const { data, error, loading, reload } = useLoad(useCallback(() => api.medications('all'), []));
  const [filter, setFilter] = useState<Filter>('current');
  const [q, setQ] = useState('');
  // Home's "Add medicine" lands here with ?focus=<n>; a new value focuses the field again.
  const focus = useLocalSearchParams<{ focus?: string }>().focus;
  const input = useRef<React.ComponentRef<typeof TextInput>>(null);
  useEffect(() => { if (focus) input.current?.focus(); }, [focus]);
  const catalogue = useCatalogue(q);
  const match = (m: Medication) => m.product.brand_name.toLowerCase().includes(q.trim().toLowerCase());
  const current = data?.filter((m) => m.status === 'active' && match(m)) ?? [];
  const past = data?.filter((m) => m.status === 'stopped' && match(m)) ?? [];
  // Expiry: the first to run out on top, the rest by date; medicines without a date say so once at the end.
  const dated = current.filter((m) => m.expiry_date).sort((a, b) => a.expiry_date!.localeCompare(b.expiry_date!));
  const undated = current.length - dated.length;

  return (
    <Screen title="Medicines" loading={loading} onRefresh={reload} testID="medicines-screen">
      <View style={[st.search, { backgroundColor: c.fill, borderColor: c.edge }]}>
        <Icon name="search" size={18} color={c.fg2} />
        <TextInput ref={input} testID="medicines-search" accessibilityLabel="Search or add a medicine" placeholder="Search or add a medicine"
          placeholderTextColor={c.fg3} value={q} onChangeText={setQ} selectionColor={c.red2} cursorColor={c.red2}
          autoCorrect={false} returnKeyType="search" style={[st.input, scaled(type.body, textScale), { color: c.fg }]} maxLength={100} />
        {catalogue.busy ? <ActivityIndicator color={c.red2} /> : null}
      </View>
      <Segmented testID="med-filter" value={filter} onChange={setFilter}
        options={[['current', 'Current'], ['past', 'Past'], ['expiry', 'Expiry']]} />
      <LoadState loading={loading} error={error} hasData={!!data} onRetry={reload} />

      {data && filter === 'current' && (
        <View>
          {current.length === 0 && !q ? <T v="callout" color={c.fg2} style={st.empty}>No current medicines. Search above to add one.</T>
            : current.map((m, i) => (
              <Rise key={m.id} i={i}><Row testID={`med-${m.product.brand_name}`} title={m.product.brand_name} last={i === current.length - 1 && !q.trim()}
                label={m.product.brand_name} left={<MedToken id={m.id} form={m.product.dosage_form} size={40} />}
                sub={m.times.length ? m.times.map(clock).join(' · ') : 'When needed'}
                right={m.batch_check.status === 'ALERT_FOUND' ? <Pill text="Batch alert" tone="red" />
                  : m.doses_left != null && lowStock && m.doses_left <= lowStock ? <Pill text={`${m.doses_left} left`} tone="amber" /> : null}
                onPress={() => router.push(`/medication/${m.id}`)} /></Rise>
            ))}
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

      {q.trim().length >= 2 ? <AddFromCatalogue q={q.trim()} {...catalogue} /> : null}
    </Screen>
  );
}

/** Catalogue matches for what is typed, debounced; only from 2 letters. */
function useCatalogue(q: string) {
  // Each answer remembers its query, so the last query's products never show under new text.
  const [answer, setAnswer] = useState<{ q: string; results?: ProductMatch[]; error?: string } | null>(null);
  const typed = q.trim().length >= 2;
  useEffect(() => {
    if (!typed) return;
    let live = true;
    const t = setTimeout(async () => {
      try {
        const results = await api.search(q);
        if (live) setAnswer({ q, results });
      } catch (e) {
        if (live) setAnswer({ q, error: (e as Error).message });
      }
    }, 250);
    return () => { live = false; clearTimeout(t); };
  }, [q, typed]);
  const current = answer?.q === q ? answer : null;
  return { results: current?.results ?? null, error: current?.error ?? null, busy: typed && !current };
}

/** Under the user's own medicines: catalogue rows to add, then Not listed. Picking one opens Confirm. */
function AddFromCatalogue({ q, results, error, busy }: { q: string; results: ProductMatch[] | null; error: string | null; busy: boolean }) {
  const c = useColors();
  function pick(p: ProductMatch) {
    setFlow({ product: p });
    router.push('/add/confirm');
  }
  return (
    <View style={{ gap: 8 }}>
      <GroupLabel>Add from the catalogue</GroupLabel>
      {error ? <Notice tone="error" text={error} /> : null}
      <T v="footnote" color={c.fg2} style={{ marginHorizontal: 4 }}>
        Pick the exact product printed on your strip. Names that look alike can contain different ingredients.
      </T>
      <View>
        {results?.map((p) => (
          <Row key={p.id} testID={`result-${p.brand_name}`} title={p.brand_name}
            label={`${p.brand_name}, ${p.dosage_form}`}
            sub={`${p.ingredients.map((x) => `${x.name} ${amount(x.amount, x.unit)}`.trim()).join(' + ') || p.composition_text || ''}\n${p.dosage_form} · ${p.route}${p.manufacturer ? ` · ${p.manufacturer}` : ''}`}
            left={<Token form={formOf(p.dosage_form)} color={c.fg2} size={40} />}
            right={p.verification_status === 'UNVERIFIED' ? <Pill text="Unverified" />
              : p.match_type === 'fuzzy' ? <Pill text="Similar" tone="amber" /> : <Icon name="add" size={20} color={c.red2} />}
            onPress={() => pick(p)} />
        ))}
        {busy && !results?.length ? <Row testID="searching" title="Searching the catalogue…" sub={`Looking for “${q}”`} /> : null}
        {!busy && results && !results.length ? <Row testID="no-match" title="No matching product" sub="Check the spelling, or use Not listed below" /> : null}
        <Row testID="not-listed" title="Not listed" sub={`Type “${q}” from the strip`} last label="Not listed"
          left={<IconBubble icon="add" color={c.red2} />}
          onPress={() => router.push({ pathname: '/add/unlisted', params: { name: q } })} />
      </View>
      {results?.length ? <T v="footnote" color={c.fg2} style={{ marginHorizontal: 4 }}>
        Results are suggestions. Check the name and strength on your pack. “Unverified” compositions come from an online catalogue and may be incomplete.
      </T> : null}
    </View>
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
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: radius.button, borderWidth: 1, paddingHorizontal: 16, minHeight: 48 },
  input: { flex: 1, paddingVertical: 10 },
  empty: { paddingVertical: 14 },
  bar: { height: 5, borderRadius: 4, overflow: 'hidden', marginTop: 4 },
});
