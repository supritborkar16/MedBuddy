import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TextInput, View } from 'react-native';

import { GroupLabel, Icon, IconBubble, Notice, Pill, Row, Screen, Token, formOf } from '@/components/ui';
import { ProductMatch, api } from '@/lib/api';
import { setFlow } from '@/lib/store';
import { amount, radius, type, useColors } from '@/lib/theme';

export default function AddSearch() {
  const c = useColors();
  const [q, setQ] = useState(useLocalSearchParams<{ q?: string }>().q ?? '');
  const [results, setResults] = useState<ProductMatch[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const typed = q.trim().length >= 2;
  useEffect(() => {
    if (!typed) return;
    let live = true;
    const t = setTimeout(async () => {
      setBusy(true);
      try {
        const r = await api.search(q);
        if (live) { setResults(r); setError(null); }
      } catch (e) {
        if (live) setError((e as Error).message);
      } finally {
        if (live) setBusy(false);
      }
    }, 250); // debounce typing
    return () => { live = false; clearTimeout(t); };
  }, [q, typed]);

  function pick(p: ProductMatch) {
    setFlow({ product: p });
    router.push('/add/confirm');
  }

  return (
    <Screen testID="add-screen" close title="Add medicine">
      <View style={[s.search, { backgroundColor: c.fill, borderColor: c.edge }]}>
        <Icon name="search" size={18} color={c.fg2} />
        <TextInput testID="search-input" accessibilityLabel="Search medicines" autoFocus autoCorrect={false}
          placeholder="Brand or ingredient, e.g. Dolo 650" placeholderTextColor={c.fg3} value={q} onChangeText={setQ}
          selectionColor={c.red2} cursorColor={c.red2}
          style={[s.input, type.body, { color: c.fg }]} maxLength={100} returnKeyType="search" />
        {busy ? <ActivityIndicator color={c.red2} /> : null}
      </View>
      <Text style={[s.hint, { color: c.fg2 }]}>
        Pick the exact product printed on your strip. Names that look alike can contain different ingredients.
      </Text>
      {error ? <Notice tone="error" text={error} /> : null}

      {typed && results && (
        <>
          <GroupLabel>{results.length ? 'Matches' : 'No matches'}</GroupLabel>
          <View>
            {results.length ? results.map((p, i) => (
              <Row key={p.id} testID={`result-${p.brand_name}`} title={p.brand_name} last={i === results.length - 1}
                label={`${p.brand_name}, ${p.dosage_form}`}
                sub={`${p.ingredients.map((x) => `${x.name} ${amount(x.amount, x.unit)}`.trim()).join(' + ') || p.composition_text || ''}\n${p.dosage_form} · ${p.route}${p.manufacturer ? ` · ${p.manufacturer}` : ''}`}
                left={<Token form={formOf(p.dosage_form)} color={c.fg2} size={40} />}
                right={p.verification_status === 'UNVERIFIED' ? <Pill text="Unverified" />
                  : p.match_type === 'fuzzy' ? <Pill text="Similar" tone="amber" /> : <Icon name="add" size={20} color={c.red2} />}
                onPress={() => pick(p)} />
            )) : <Row title="No matching product" sub="Check the spelling, or use Not listed below" last />}
          </View>
          {results.length > 0 && (
            <Text style={[s.hint, { color: c.fg2 }]}>
              Results are suggestions. Check the name and strength on your pack. “Unverified” compositions come from an online catalogue and may be incomplete.
            </Text>
          )}
        </>
      )}

      <Row testID="not-listed" title="Not listed" sub="Type it from the strip" last label="Not listed"
        left={<IconBubble icon="add" color={c.red2} />}
        onPress={() => router.push({ pathname: '/add/unlisted', params: { name: q } })} />
    </Screen>
  );
}

const s = StyleSheet.create({
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: radius.pill, borderWidth: 1, paddingHorizontal: 16, minHeight: 48 },
  input: { flex: 1, paddingVertical: 10 },
  hint: { ...type.footnote, marginHorizontal: 4 },
});
