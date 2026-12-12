import { Redirect } from 'expo-router';
import { useState } from 'react';
import { StyleSheet } from 'react-native';

import { SettingRow } from '@/components/SettingRow';
import { Card, Screen, T } from '@/components/ui';
import { api } from '@/lib/api';
import { useColors } from '@/lib/theme';

/** Hidden: tap Version 7 times in Settings. Checks the on-phone databases open and answer. */
export default function DeveloperScreen() {
  if (!__DEV__) return <Redirect href="/" />; // a deep link must not open it in a release build
  return <Developer />;
}

function Developer() {
  const c = useColors();
  const [conn, setConn] = useState<{ ok: boolean; text: string } | null>(null);

  async function check() {
    setConn({ ok: true, text: 'Checking…' });
    const t0 = Date.now();
    try {
      const h = await api.health();
      setConn({ ok: true, text: `${h.cipher ? `Encrypted (SQLCipher ${h.cipher})` : 'Not encrypted'} · ${Date.now() - t0} ms` });
    } catch (e) {
      setConn({ ok: false, text: (e as Error).message });
    }
  }

  return (
    <Screen testID="developer-screen" back="Profile" title="Developer">
      <Card style={st.group}>
        <SettingRow icon="server" title="Databases" sub="catalogue.db + personal.db on this phone" />
        {conn ? <T testID="connection-status" v="caption" color={conn.ok ? c.mint : c.red2} style={st.status}>{conn.text}</T> : null}
        <SettingRow icon="server" title="Check databases" testID="check-connection" onPress={check} last />
      </Card>
    </Screen>
  );
}

const st = StyleSheet.create({ group: { paddingVertical: 0, gap: 0 }, status: { paddingHorizontal: 16, paddingBottom: 12 } });
