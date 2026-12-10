/** Background jobs whose last run failed. Profile lists them at the top until they next succeed (#31: they used to
 * reach only console.warn, so nobody learned a reminder was not scheduled). */
export const failed: Partial<Record<'sync' | 'stock' | 'settings', true>> = {};
