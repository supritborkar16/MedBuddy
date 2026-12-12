import { Redirect } from 'expo-router';
import { useEffect, useState } from 'react';

import { api } from '@/lib/api';

/** e2e only (dev builds): each flow opens /--/dev-reset to start from an empty personal.db, as `seed --reset` did. */
export default function DevReset() {
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (__DEV__) api.deleteAll().finally(() => setDone(true));
  }, []);
  if (!__DEV__ || done) return <Redirect href="/" />;
  return null;
}
