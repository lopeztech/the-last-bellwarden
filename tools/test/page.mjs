// The few browser things the game's rules touch, so they can be tested in plain Node.
export const store = new Map();
globalThis.matchMedia ??= () => ({ matches: false });
globalThis.location ??= { search: '' };
globalThis.localStorage ??= {
  getItem: k => store.get(k) ?? null,
  setItem: (k, v) => {
    if (store.full) throw new Error('full');
    store.set(k, String(v));
  },
  removeItem: k => store.delete(k),
};
