import { publicEnv } from "./env";

export type SnapResult = "success" | "pending" | "error" | "closed";

type SnapApi = {
  pay: (
    token: string,
    callbacks: {
      onSuccess?: () => void;
      onPending?: () => void;
      onError?: () => void;
      onClose?: () => void;
    },
  ) => void;
};

declare global {
  interface Window {
    snap?: SnapApi;
  }
}

let loading: Promise<SnapApi> | null = null;

export function snapScriptUrl(production: boolean): string {
  return production
    ? "https://app.midtrans.com/snap/snap.js"
    : "https://app.sandbox.midtrans.com/snap/snap.js";
}

export function loadSnap(nonce: string | undefined): Promise<SnapApi> {
  if (typeof window === "undefined") return Promise.reject(new Error("snap needs a browser"));
  if (window.snap) return Promise.resolve(window.snap);
  if (!publicEnv.midtransClientKey) return Promise.reject(new Error("midtrans client key missing"));
  loading ??= new Promise<SnapApi>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = snapScriptUrl(publicEnv.midtransIsProduction);
    script.async = true;
    script.dataset.clientKey = publicEnv.midtransClientKey;
    if (nonce) script.nonce = nonce;
    script.onload = () => (window.snap ? resolve(window.snap) : reject(new Error("snap missing")));
    script.onerror = () => {
      loading = null;
      reject(new Error("snap failed to load"));
    };
    document.head.appendChild(script);
  });
  return loading;
}

export async function paySnap(token: string, nonce: string | undefined): Promise<SnapResult> {
  const snap = await loadSnap(nonce);
  return new Promise<SnapResult>((resolve) => {
    snap.pay(token, {
      onSuccess: () => resolve("success"),
      onPending: () => resolve("pending"),
      onError: () => resolve("error"),
      onClose: () => resolve("closed"),
    });
  });
}
