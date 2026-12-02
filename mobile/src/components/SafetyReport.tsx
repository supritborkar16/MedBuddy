import { StyleSheet, Text, View } from 'react-native';

import type { CheckResult } from '@/lib/api';
import { OUTCOME_LABEL, amount, cap, outcomeColor, severityColor, useColors } from '@/lib/theme';

import { Card, CardHeader, Disclaimer, GroupLabel, Pill } from './ui';

/** Renders a check result. Every finding shows its stored source record. */
export function SafetyReport({ r, context }: { r: CheckResult; context?: string }) {
  const c = useColors();
  const col = outcomeColor(c, r.outcome);
  const others = r.checked_products.length - (r.new_product_id ? 1 : 0);
  return (
    <View style={{ gap: 8 }} testID="safety-report">
      <View style={{ gap: 4 }}>
        <Text testID="safety-outcome" accessibilityLabel={`Outcome: ${OUTCOME_LABEL[r.outcome]}`}
          style={[st.outcome, { color: col }]}>{OUTCOME_LABEL[r.outcome]}</Text>
        {context ? <Text style={{ color: c.fg2, fontSize: 15 }}>{context}</Text> : null}
        <Text style={{ color: c.fg2, fontSize: 15, lineHeight: 21 }}>
          {r.new_product_id ? `Checked against your ${others} current medicine${others === 1 ? '' : 's'}.`
            : `Checked ${r.checked_products.length} medicine${r.checked_products.length === 1 ? '' : 's'}, ${r.pairs_checked} pair${r.pairs_checked === 1 ? '' : 's'}.`}{' '}
          Results come only from stored, sourced records.
        </Text>
      </View>

      <View style={st.counts}>
        <Count n={r.interactions.length} label="Interaction found" color={c.red} />
        <Count n={r.duplicates.length} label="Duplicate ingredient" color={c.orange} />
        <Count n={r.unable_to_assess.length} label="Unable to assess" color={c.gray} />
      </View>

      {r.interactions.length > 0 && <GroupLabel>Interactions</GroupLabel>}
      {r.interactions.map((f, i) => (
        <Card key={`i${i}`} testID={`interaction-${i}`}>
          <CardHeader icon="warning" color={severityColor(c, f.severity)} title="Interaction" />
          <Text style={[st.pair, { color: c.fg }]}>
            {cap(f.a.ingredient)} <Text style={{ color: c.fg2, fontWeight: '400' }}>in {f.a.brand_name}{f.a.route !== 'oral' ? ` (${f.a.route})` : ''}</Text>
            {'\n'}+ {cap(f.b.ingredient)} <Text style={{ color: c.fg2, fontWeight: '400' }}>in {f.b.brand_name}{f.b.route !== 'oral' ? ` (${f.b.route})` : ''}</Text>
          </Text>
          {f.mechanism ? <Text style={[st.body, { color: c.fg }]}>{f.mechanism}</Text> : null}
          {f.management ? <Text style={[st.body, { color: c.fg2 }]}>{f.management}</Text> : null}
          <View style={st.facts}>
            <Fact k="Severity" v={cap(f.severity)} color={severityColor(c, f.severity)} />
            <Fact k="Evidence" v={cap(f.evidence_level)} />
            <Fact k="Relevance" v={cap(f.clinical_relevance)} />
          </View>
          <Text style={[st.source, { color: c.fg2 }]} testID={`interaction-${i}-source`}>
            {f.source.source} · {f.source.source_record_id} · dataset {f.source.dataset_version}
            {f.matched_on.some((m) => m.type === 'class') ? ` · rule: ${f.matched_on.map((m) => m.name).join(' + ')}` : ''}
          </Text>
          {f.source.review_status !== 'REVIEWED' ? <Pill text="Not yet clinically reviewed" color={c.gray} soft={c.graySoft} /> : null}
        </Card>
      ))}

      {r.duplicates.length > 0 && <GroupLabel>Duplicate ingredients</GroupLabel>}
      {r.duplicates.map((d, i) => (
        <Card key={`d${i}`} testID={`duplicate-${i}`}>
          <CardHeader icon="copy" color={c.orange} title="Duplicate ingredient" />
          <Text style={[st.pair, { color: c.fg }]}>{cap(d.ingredient)}
            <Text style={{ color: c.fg2, fontWeight: '400' }}> in {d.products.map((p) => p.brand_name).join(' and ')}</Text>
          </Text>
          <Text style={[st.body, { color: c.fg }]}>
            {d.total_per_dose ? `Taking these together adds up to more ${d.ingredient} per dose than either alone.`
              : `The same ingredient appears in more than one of your medicines${d.products.some((p) => p.route !== 'oral') ? ', including a non-oral form' : ''}.`}
          </Text>
          {d.products.map((p) => (
            <View key={p.product_id} style={st.kv}>
              <Text style={{ color: c.fg2 }}>{p.brand_name}{p.route !== 'oral' ? ` (${p.route})` : ''}</Text>
              <Text style={{ color: c.fg }}>{amount(p.amount, p.unit)}</Text>
            </View>
          ))}
          {d.total_per_dose ? (
            <View style={st.kv}>
              <Text style={{ color: c.fg, fontWeight: '600' }}>Per dose</Text>
              <Text testID={`duplicate-${i}-total`} style={{ color: c.orange, fontWeight: '700' }}>{amount(d.total_per_dose.amount, d.total_per_dose.unit)}</Text>
            </View>
          ) : null}
          <Text style={[st.source, { color: c.fg2 }]}>Product compositions · MedBuddy catalogue</Text>
        </Card>
      ))}

      {r.unable_to_assess.length > 0 && <GroupLabel>Unable to assess</GroupLabel>}
      {r.unable_to_assess.map((u) => (
        <Card key={`u${u.product_id}`} testID={`unable-${u.product_id}`}>
          <CardHeader icon="help-circle" color={c.gray} title="Unable to assess" />
          <Text style={[st.pair, { color: c.fg }]}>{u.brand_name}</Text>
          <Text style={[st.body, { color: c.fg2 }]}>{u.reason} It is left out of checks until then.</Text>
          <Pill text="Unverified" color={c.gray} soft={c.graySoft} />
        </Card>
      ))}

      <Text style={[st.source, { color: c.fg2, marginTop: 8 }]}>
        Checked sources: {r.checked_sources.map((s) => `${s.source} ${s.version}`).join(', ') || 'none'}
      </Text>
      <Disclaimer text={r.disclaimer} />
    </View>
  );
}

function Count({ n, label, color }: { n: number; label: string; color: string }) {
  const c = useColors();
  return (
    <View style={[st.count, { backgroundColor: c.card }]} accessibilityLabel={`${n} ${label}`}>
      <Text style={{ fontSize: 28, fontWeight: '700', color: n ? color : c.fg3 }}>{n}</Text>
      <Text style={{ color: c.fg2, fontSize: 12 }}>{label}</Text>
    </View>
  );
}

function Fact({ k, v, color }: { k: string; v: string; color?: string }) {
  const c = useColors();
  return (
    <View style={[st.fact, { backgroundColor: c.fill }]}>
      <Text style={{ color: c.fg2, fontSize: 12 }}>{k}</Text>
      <Text style={{ color: color ?? c.fg, fontSize: 15, fontWeight: '600' }}>{v}</Text>
    </View>
  );
}

const st = StyleSheet.create({
  outcome: { fontSize: 28, fontWeight: '700' },
  counts: { flexDirection: 'row', gap: 8, marginTop: 4 },
  count: { flex: 1, borderRadius: 12, padding: 12, gap: 2 },
  pair: { fontSize: 17, fontWeight: '600', lineHeight: 24 },
  body: { fontSize: 15, lineHeight: 21 },
  facts: { flexDirection: 'row', gap: 6 },
  fact: { flex: 1, borderRadius: 8, padding: 8, gap: 2 },
  source: { fontSize: 12 },
  kv: { flexDirection: 'row', justifyContent: 'space-between' },
});
