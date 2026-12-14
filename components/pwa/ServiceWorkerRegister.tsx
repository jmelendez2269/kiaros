"use client";

import { useEffect } from "react";

/**
 * Registers `public/sw.js` so the app can be installed and shows an offline
 * page instead of a browser error. Production only: in development a service
 * worker gets in the way of hot reload.
 */
export function ServiceWorkerRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;

    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
      // Not being installable is not worth surfacing to the user.
    });
  }, []);

  return null;
}
