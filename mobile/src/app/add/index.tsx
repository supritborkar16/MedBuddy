import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TextInput, View } from 'react-native';

import { Badge, Card, GroupLabel, Icon, Notice, Pill, Row, Screen } from '@/components/ui';
import { ProductMatch, api } from '@/lib/api';
import { setFlow } from '@/lib/store';
import { amount, elevation, radius, type, useColors } from '@/lib/theme';

export default function AddSearch() {
  const c = useColors();
  const [q, setQ] = useState('');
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
    <Screen testID="add-screen" back="Medicines" title="Add Medicine">
      <View style={[s.search, { backgroundColor: c.card }, elevation(c)]}>
        <Icon name="search" size={18} color={c.fg2} />
        <TextInput testID="search-input" accessibilityLabel="Search medicines" autoFocus autoCorrect={false}
          placeholder="Brand or ingredient, e.g. Dolo 650" placeholderTextColor={c.fg3} value={q} onChangeText={setQ}
          style={[s.input, type.body, { color: c.fg }]} maxLength={100} returnKeyType="search" />
        {busy ? <ActivityIndicator color={c.fg2} /> : null}
      </View>
      <Text style={[s.hint, { color: c.fg2 }]}>
        Pick the exact product printed on your strip. Names that look alike can contain different ingredients.
      </Text>
      {error ? <Notice tone="error" text={error} /> : null}

      {typed && results && (
        <>
          <GroupLabel>{results.length ? 'Matches' : 'No matches'}</GroupLabel>
          <Card style={{ paddingVertical: 0 }}>
            {results.length ? results.map((p, i) => (
              <Row key={p.id} testID={`result-${p.brand_name}`} title={p.brand_name} last={i === results.length - 1}
                label={`${p.brand_name}, ${p.dosage_form}`}
                sub={`${p.ingredients.map((x) => `${x.name} ${amount(x.amount, x.unit)}`.trim()).join(' + ') || p.composition_text || ''}\n${p.dosage_form} · ${p.route}${p.manufacturer ? ` · ${p.manufacturer}` : ''}`}
                right={p.verification_status === 'UNVERIFIED' ? <Pill text="Unverified" color={c.gray} soft={c.graySoft} />
                  : p.match_type === 'fuzzy' ? <Pill text="Similar" color={c.orange} soft={c.orangeSoft} /> : null}
                onPress={() => pick(p)} />
            )) : <Row title="No matching product" sub="Check the spelling, or use Not listed below" last />}
          </Card>
          {results.length > 0 && (
            <Text style={[s.hint, { color: c.fg2 }]}>
              Results are suggestions. Check the name and strength on your pack. “Unverified” compositions come from an online catalogue and may be incomplete.
            </Text>
          )}
        </>
      )}

      <Card style={{ paddingVertical: 0, marginTop: 8 }}>
        <Row testID="not-listed" title="Not listed" sub="Type the composition from the pack" last label="Not listed"
          left={<Badge icon="pen" color={c.gray} />}
          onPress={() => router.push({ pathname: '/add/unlisted', params: { name: q } })} />
      </Card>
    </Screen>
  );
}

const s = StyleSheet.create({
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: radius.md, paddingHorizontal: 12, minHeight: 48 },
  input: { flex: 1, paddingVertical: 10 },
  hint: { ...type.footnote, marginHorizontal: 4 },
});
