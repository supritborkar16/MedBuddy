import { createContext, ReactNode, useCallback, useContext, useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { radius, space, useColors } from '@/lib/theme';

import { Badge, Button, IconName, T } from './ui';

/** A themed replacement for Alert.alert (design/medbuddy-style.md): bottom sheet, red destructive action. */
export type Ask = {
  title: string; message?: string; confirm?: string; destructive?: boolean; icon?: IconName;
  /** null hides Cancel (an error notice with a single OK). */
  cancel?: string | null;
};

const Ctx = createContext<(a: Ask) => Promise<boolean>>(async () => false);
/** `if (await confirm({ title, destructive: true })) …` — resolves true only when the user taps the confirm button. */
export const useConfirm = () => useContext(Ctx);

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [ask, setAsk] = useState<(Ask & { resolve: (ok: boolean) => void }) | null>(null);
  const confirm = useCallback((a: Ask) => new Promise<boolean>((resolve) => setAsk({ ...a, resolve })), []);
  const close = (ok: boolean) => { ask?.resolve(ok); setAsk(null); };
  return (
    <Ctx.Provider value={confirm}>
      {children}
      <Modal visible={!!ask} transparent animationType="slide" statusBarTranslucent onRequestClose={() => close(false)}>
        <Pressable style={st.scrim} onPress={() => close(false)} accessibilityLabel="Close" />
        {ask ? <Sheet ask={ask} onClose={close} /> : null}
      </Modal>
    </Ctx.Provider>
  );
}

function Sheet({ ask, onClose }: { ask: Ask; onClose: (ok: boolean) => void }) {
  const c = useColors();
  const bottom = useSafeAreaInsets().bottom;
  const cancel = ask.cancel === undefined ? 'Cancel' : ask.cancel;
  return (
    <View testID="confirm-sheet" accessibilityViewIsModal style={[st.sheet, { backgroundColor: c.card, paddingBottom: bottom + space.lg }]}>
      <View style={[st.grabber, { backgroundColor: c.fg3 }]} />
      <View style={st.head}>
        <Badge icon={ask.icon ?? (ask.destructive ? 'trash' : 'information-circle')} color={ask.destructive ? c.red : c.indigo} size={44} />
        <View style={{ flex: 1, gap: 4 }}>
          <T v="title2" accessibilityRole="header">{ask.title}</T>
          {ask.message ? <T v="callout" color={c.fg2}>{ask.message}</T> : null}
        </View>
      </View>
      <View style={{ gap: space.sm }}>
        <Button title={ask.confirm ?? 'OK'} kind={ask.destructive ? 'destructive' : 'primary'} testID="confirm-sheet-confirm"
          onPress={() => onClose(true)} />
        {cancel ? <Button title={cancel} kind="plain" testID="confirm-sheet-cancel" onPress={() => onClose(false)} /> : null}
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  scrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)' },
  sheet: { borderTopLeftRadius: radius.bar, borderTopRightRadius: radius.bar, paddingHorizontal: space.lg, paddingTop: space.sm, gap: space.lg },
  grabber: { alignSelf: 'center', width: 38, height: 5, borderRadius: 3, opacity: 0.6 },
  head: { flexDirection: 'row', gap: 14, alignItems: 'flex-start', paddingTop: space.sm },
});
