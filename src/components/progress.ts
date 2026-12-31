// Tiny global progress store shared by the top loader, links and forms.

type Listener = (active: number) => void;
let active = 0;
const listeners = new Set<Listener>();

function emit() {
  for (const l of listeners) l(active);
}

export const progress = {
  start() {
    active++;
    emit();
  },
  done() {
    active = Math.max(0, active - 1);
    emit();
  },
  reset() {
    active = 0;
    emit();
  },
  subscribe(l: Listener) {
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  },
};
