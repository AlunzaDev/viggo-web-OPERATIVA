// Every key the web keeps in the browser. Changing a value loses what users already saved under it.
export const storageKeys = {
  theme: "theme",
  sidebarOpen: "sikk_sidebar_open",
  authToken: "viggo.auth.token",
  authUser: "viggo.auth.user",
  backendOutageReloadAttempts: "sikk:backend-outage-reload-attempts",
  backendOutageCooldownUntil: "sikk:backend-outage-cooldown-until",
  backendOutageFailedBatches: "sikk:backend-outage-failed-batches",
  sessionExpiredHighScore: "viggo-operative-barrier-blaster-high-score",
  installationOfflineAck: "viggo.installation.offlineAck",
  cashierSelectedPos: "viggo.cash-payments.selected-pos",
  cashPaymentFlowPrefix: "viggo.cash-payments.flow",
} as const;

type StorageArea = {
  get: (key: string) => string | null;
  /** False when the browser blocks storage or it is full. */
  set: (key: string, value: string) => boolean;
  remove: (key: string) => void;
};

const area = (pick: () => Storage): StorageArea => {
  const storage = (): Storage | null => {
    try {
      return typeof window === "undefined" ? null : pick();
    } catch {
      return null;
    }
  };
  return {
    get: (key) => {
      try {
        return storage()?.getItem(key) ?? null;
      } catch {
        return null;
      }
    },
    set: (key, value) => {
      try {
        const target = storage();
        if (!target) return false;
        target.setItem(key, value);
        return true;
      } catch {
        return false;
      }
    },
    remove: (key) => {
      try {
        storage()?.removeItem(key);
      } catch {
        // Storage blocked: nothing to remove.
      }
    },
  };
};

/** The only access to localStorage (`local`) and sessionStorage (`session`). */
export const browserStorage = {
  local: area(() => window.localStorage),
  session: area(() => window.sessionStorage),
};
