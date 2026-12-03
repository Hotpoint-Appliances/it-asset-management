"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { useMounted } from "@/lib/hooks/useMounted";

export function Portal({ children }: { children: React.ReactNode }) {
  const mounted = useMounted();

  if (!mounted) return null;

  return createPortal(children, document.body);
}
