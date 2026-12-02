"use client";

import * as React from "react";

function subscribe() {
  return () => {};
}

/** `false` on the server and while hydrating, `true` once the client has taken over.
 * `useSyncExternalStore` (server snapshot `false`, client snapshot `true`) rather than a
 * mount-effect + `setState`, so no cascading re-render is needed just to flip a mounted flag. */
export function useMounted() {
  return React.useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}
