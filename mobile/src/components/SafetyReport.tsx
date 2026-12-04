import { router } from 'expo-router';
import { ReactNode } from 'react';
import { Linking, Pressable, Share, StyleSheet, Text, View } from 'react-native';

import { api, type CheckResult, type Interaction, type Outcome } from '@/lib/api';
import { Colors, OUTCOME_LABEL, amount, cap, elevation, fmtDate, outcomeColor, radius, severityColor, type, useColors } from '@/lib/theme';

import { useConfirm } from './Confirm';
import { GroupLabel, Icon, IconName, Notice, Pill, T } from './ui';

const soft = (c: Colors, o: Outcome) =>
  o === 'INTERACTION_FOUND' ? c.redSoft : o === 'UNABLE_TO_ASSESS' ? c.graySoft : c.greenSoft;

const side = (s: Interaction['a']) => `${cap(s.ingredient)} in ${s.brand_name}${s.route !== 'oral' ? ` (${s.route})` : ''}`;

function shareFinding(f: Interaction, disclaimer: string) {
  const src = [f.source.source, f.source.source_record_id, `dataset ${f.source.dataset_version}`, f.source.citation_text,
    f.source.pmid && `PMID ${f.source.pmid}`, f.source.licence && `licence ${f.source.licence}`, f.source.citation_url];
  return Share.share({ message: [
    'MedBuddy interaction warning', '', `${side(f.a)} + ${side(f.b)}`, f.mechanism, f.management, '',
    `Severity: ${cap(f.severity)} · Evidence: ${cap(f.evidence_level)} · Relevance: ${cap(f.clinical_relevance)}`,
    `Source: ${src.filter(Boolean).join(' · ')}`,
    f.source.review_status !== 'REVIEWED' ? 'Not yet clinically reviewed.' : null, '', disclaimer,
  ].filter((l) => l !== null).join('\n') });
}

/** Renders a check result. Every finding shows its stored source record. Never says "safe".
 * `onChange` (Safety tab) turns on "Mark as reviewed with my doctor"; it runs after a note is removed. */
export function SafetyReport({ r, context, onChange }: { r: CheckResult; context?: string; onChange?: () => void }) {
  const c = useColors();
  const confirm = useConfirm();
  async function removeNote(id: number) {
    if (!await confirm({ title: 'Remove your note?', message: 'This finding will show as a normal warning again.',
      confirm: 'Remove', destructive: true })) return;
    await api.deleteReview(id).catch(() => null);
    onChange?.();
  }
  const col = outcomeColor(c, r.outcome);
  const others = r.checked_products.length - (r.new_product_id ? 1 : 0);
  return (
    <View style={{ gap: 8 }} testID="safety-report">
      <View style={[st.outcome, { backgroundColor: soft(c, r.outcome) }]}>
        <Text testID="safety-outcome" accessibilityLabel={`Outcome: ${OUTCOME_LABEL[r.outcome]}`}
          style={[st.oLabel, { color: col }]}>{OUTCOME_LABEL[r.outcome]}</Text>
        {context ? <T v="headline">{context}</T> : null}
        <T v="footnote" color={c.fg2}>
          {r.new_product_id ? `Checked against your ${others} current medicine${others === 1 ? '' : 's'}.`
            : `Checked ${r.checked_products.length} medicine${r.checked_products.length === 1 ? '' : 's'}, ${r.pairs_checked} pair${r.pairs_checked === 1 ? '' : 's'}.`}{' '}
          Results come only from stored, sourced records.
        </T>
      </View>

      <View style={st.counts}>
        <Count n={r.interactions.length} label="Interaction found" color={c.red} />
        <Count n={r.duplicates.length} label="Duplicate ingredient" color={c.orange} />
        <Count n={r.unable_to_assess.length} label="Unable to assess" color={c.gray} />
      </View>

      {r.interactions.length > 0 && <GroupLabel>{r.interactions.length > 1 ? 'Interactions' : 'Interaction'}</GroupLabel>}
      {r.interactions.map((f, i) => {
        const rv = f.review;
        const calm = !!rv?.current; // still INTERACTION_FOUND; only shown quieter while nothing has changed
        return (
        <Finding key={`i${i}`} testID={`interaction-${i}`} stripe={calm ? c.gray : severityColor(c, f.severity)}
          facts={[['Severity', cap(f.severity), calm ? c.fg2 : severityColor(c, f.severity)], ['Evidence', cap(f.evidence_level)], ['Relevance', cap(f.clinical_relevance)]]}
          actions={<>
            <Action icon="share-outline" text="Share" testID={`interaction-${i}-share`} onPress={() => shareFinding(f, r.disclaimer)} />
            {calm ? <Action icon="close" text="Remove note" testID={`interaction-${i}-remove-note`} onPress={() => removeNote(rv!.id)} />
              : onChange && f.a.medication_id && f.b.medication_id ? (
                <Action icon="medkit" text="Mark as reviewed with my doctor" testID={`interaction-${i}-mark-reviewed`}
                  onPress={() => router.push({ pathname: '/review/new', params: {
                    rule: String(f.rule_id), a: String(f.a.medication_id), b: String(f.b.medication_id),
                    pair: `${cap(f.a.ingredient)} + ${cap(f.b.ingredient)}` } })} />
              ) : null}
          </>}
          source={<Text testID={`interaction-${i}-source`} style={[st.sourceText, { color: c.fg2 }]}>
            {f.source.source} · <Text style={st.code}>{f.source.source_record_id}</Text> · dataset {f.source.dataset_version}
            {f.matched_on.some((m) => m.type === 'class') ? ` · rule: ${f.matched_on.map((m) => m.name).join(' + ')}` : ''}
            {f.source.citation_text ? ` · ${f.source.citation_text}` : ''}
            {f.source.pmid ? ` · PMID ${f.source.pmid}` : ''}
            {f.source.licence ? ` · licence ${f.source.licence}` : ''}
          </Text>}
          link={f.source.citation_url ? <Text testID={`interaction-${i}-view-source`} accessibilityRole="link"
            style={[st.link, { color: c.fg }]} onPress={() => Linking.openURL(f.source.citation_url!)}>
            View source</Text> : null}>
          <Text style={[st.pair, { color: c.fg }]}>
            {cap(f.a.ingredient)} <Text style={{ color: c.fg2, fontWeight: '400' }}>in {f.a.brand_name}{f.a.route !== 'oral' ? ` (${f.a.route})` : ''}</Text>
            {' '}+ {cap(f.b.ingredient)} <Text style={{ color: c.fg2, fontWeight: '400' }}>in {f.b.brand_name}{f.b.route !== 'oral' ? ` (${f.b.route})` : ''}</Text>
          </Text>
          {calm ? (
            <View testID={`interaction-${i}-noted`} style={{ gap: 2 }}>
              <T v="footnote" color={c.fg2} style={{ fontWeight: '600' }}>You noted</T>
              <T v="callout">Reviewed with {rv!.reviewer_name} ({rv!.reviewer_role}) on {fmtDate(rv!.reviewed_on)}: {rv!.plan_text}</T>
            </View>
          ) : <>
            {f.mechanism ? <Text style={[st.body, { color: c.fg }]}>{f.mechanism}</Text> : null}
            {f.management ? <Text style={[st.body, { color: c.fg2 }]}>{f.management}</Text> : null}
            {rv ? <Notice testID={`interaction-${i}-note-expired`}
              text={`Your note from ${fmtDate(rv.reviewed_on)} no longer applies. ${rv.stale_reason}`} /> : null}
          </>}
          {f.source.reviewed_by ? <T v="footnote" color={c.fg2} testID={`interaction-${i}-reviewer`}>
            Reviewed by {f.source.reviewed_by}{f.source.reviewed_on ? ` on ${fmtDate(f.source.reviewed_on)}` : ''}
          </T> : null}
          {f.source.review_status !== 'REVIEWED' ? <Pill text="Not yet clinically reviewed" color={c.gray} soft={c.graySoft} /> : null}
        </Finding>
        );
      })}

      {r.duplicates.length > 0 && <GroupLabel>Duplicate ingredient</GroupLabel>}
      {r.duplicates.map((d, i) => (
        <Finding key={`d${i}`} testID={`duplicate-${i}`} stripe={c.orange}
          facts={[
            ...d.products.slice(0, d.total_per_dose ? 2 : 3).map((p): [string, string] =>
              [`${p.brand_name}${p.route !== 'oral' ? ` (${p.route})` : ''}`, amount(p.amount, p.unit) || '—']),
            ...(d.total_per_dose ? [['Per dose', amount(d.total_per_dose.amount, d.total_per_dose.unit), c.orange, `duplicate-${i}-total`] as const] : []),
          ]}
          source={<Text style={[st.sourceText, { color: c.fg2 }]}>Product compositions · MedBuddy catalogue</Text>}>
          <Text style={[st.pair, { color: c.fg }]}>{cap(d.ingredient)}
            <Text style={{ color: c.fg2, fontWeight: '400' }}> in </Text>{d.products.map((p) => p.brand_name).join(' and ')}
          </Text>
          <Text style={[st.body, { color: c.fg }]}>
            {d.total_per_dose ? `Taking both adds up to more ${d.ingredient} per dose than either alone.`
              : `The same ingredient appears in more than one of your medicines${d.products.some((p) => p.route !== 'oral') ? ', including a non-oral form' : ''}.`}
          </Text>
        </Finding>
      ))}

      {r.unable_to_assess.length > 0 && <GroupLabel>Unable to assess</GroupLabel>}
      {r.unable_to_assess.map((u) => (
        <Finding key={`u${u.product_id}`} testID={`unable-${u.product_id}`} stripe={c.gray}>
          <Text style={[st.pair, { color: c.fg }]}>{u.brand_name}</Text>
          <Text style={[st.body, { color: c.fg }]}>{u.reason} It is left out of checks until then.</Text>
          <Pill text="Unverified" color={c.gray} soft={c.graySoft} />
        </Finding>
      ))}

      <Text style={[st.sourceText, { color: c.fg2, marginTop: 8, marginHorizontal: 4 }]}>
        Checked sources: {r.checked_sources.map((s) => `${s.source} ${s.version}`).join(', ') || 'none'}
      </Text>
      <View style={st.disclaimer}>
        <Icon name="information-circle" size={18} color={c.gray} />
        <T v="footnote" color={c.fg2} style={{ flex: 1 }}>{r.disclaimer}</T>
      </View>
    </View>
  );
}

type Fact = readonly [label: string, value: string, color?: string, testID?: string];

function Action({ icon, text, onPress, testID }: { icon: IconName; text: string; onPress: () => void; testID: string }) {
  const c = useColors();
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={text} onPress={onPress} hitSlop={6}
      style={({ pressed }) => [st.action, { opacity: pressed ? 0.6 : 1 }]}>
      <Icon name={icon} size={16} color={c.fg} />
      <T v="footnote" style={{ fontWeight: '600', flexShrink: 1 }}>{text}</T>
    </Pressable>
  );
}

function Finding({ stripe, facts, source, link, actions, children, testID }: {
  stripe: string; facts?: Fact[]; source?: ReactNode; link?: ReactNode; actions?: ReactNode; children: ReactNode; testID: string;
}) {
  const c = useColors();
  return (
    <View testID={testID} style={[st.finding, { backgroundColor: c.card }, elevation(c)]}>
      <View style={[st.fHead, { borderLeftColor: stripe }]}>{children}</View>
      {facts?.length ? (
        <View style={[st.facts, { borderTopColor: c.sep }]}>
          {facts.map(([k, v, color, id], i) => (
            <View key={k} style={[st.fact, i > 0 && { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: c.sep }]}>
              <Text style={[st.factK, { color: c.fg2 }]} numberOfLines={1}>{k}</Text>
              <Text testID={id} style={{ color: color ?? c.fg, fontSize: 13, fontWeight: '600' }}>{v}</Text>
            </View>
          ))}
        </View>
      ) : null}
      {source ? (
        <View style={[st.source, { borderTopColor: c.sep }]}>
          <Icon name="information-circle" size={14} color={c.fg2} />
          <View style={{ flex: 1 }}>{source}</View>
          {link}
        </View>
      ) : null}
      {actions ? <View style={[st.actions, { borderTopColor: c.sep }]}>{actions}</View> : null}
    </View>
  );
}

function Count({ n, label, color }: { n: number; label: string; color: string }) {
  const c = useColors();
  return (
    <View style={[st.count, { backgroundColor: c.card }, elevation(c)]} accessibilityLabel={`${n} ${label}`}>
      <T v="statSm" color={n ? color : c.fg3}>{n}</T>
      <T v="caption" color={c.fg2} style={{ fontWeight: '500' }}>{label}</T>
    </View>
  );
}

const st = StyleSheet.create({
  outcome: { borderRadius: radius.lg, paddingHorizontal: 16, paddingVertical: 14, gap: 4 },
  oLabel: { ...type.eyebrow },
  counts: { flexDirection: 'row', gap: 8, marginTop: 2 },
  count: { flex: 1, borderRadius: radius.lg, padding: 12, gap: 2 },
  finding: { borderRadius: radius.lg, overflow: 'hidden' },
  fHead: { borderLeftWidth: 4, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 10, gap: 6 },
  pair: { ...type.headline },
  body: { ...type.callout },
  facts: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth },
  fact: { flex: 1, paddingHorizontal: 12, paddingVertical: 8, gap: 1 },
  factK: { ...type.eyebrow, fontSize: 10, lineHeight: 14 },
  source: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 10, borderTopWidth: StyleSheet.hairlineWidth },
  sourceText: { ...type.mono },
  code: { ...type.mono },
  link: { ...type.footnote, fontWeight: '600', textDecorationLine: 'underline', paddingVertical: 4, paddingLeft: 8 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 18, paddingHorizontal: 16, paddingVertical: 8, borderTopWidth: StyleSheet.hairlineWidth },
  action: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36, flexShrink: 1 },
  disclaimer: { flexDirection: 'row', gap: 10, marginTop: 10, marginHorizontal: 4 },
});
