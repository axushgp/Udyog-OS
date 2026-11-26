import { useEffect } from "react";

const BASE = "UDYOG-OS";

/** Sets the tab title for a page ("UDYOG-OS · Map"); pass nothing to leave the default. */
export function useTitle(title?: string | null) {
  useEffect(() => {
    document.title = title ? `${BASE} · ${title}` : BASE;
  }, [title]);
}
