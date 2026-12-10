import { Redirect } from 'expo-router';
import { useState } from 'react';
import { StyleSheet } from 'react-native';

import { SettingRow } from '@/components/SettingRow';
import { Card, Screen, T } from '@/components/ui';
import { API_URL, api } from '@/lib/api';
import { useColors } from '@/lib/theme';

/** Hidden: tap Version 7 times in Settings. The server address users never need to see. */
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
      await api.health();
      setConn({ ok: true, text: `Connected · ${Date.now() - t0} ms` });
    } catch {
      setConn({ ok: false, text: 'Not reachable' });
    }
  }

  return (
    <Screen testID="developer-screen" back="Profile" title="Developer">
      <Card style={st.group}>
        <SettingRow icon="server" title="MedBuddy server" sub={API_URL}
          right={conn ? <T testID="connection-status" v="caption" color={conn.ok ? c.mint : c.red2}>{conn.text}</T> : null} />
        <SettingRow icon="server" title="Check connection" testID="check-connection" onPress={check} last />
      </Card>
    </Screen>
  );
}

const st = StyleSheet.create({ group: { paddingVertical: 0, gap: 0 } });
