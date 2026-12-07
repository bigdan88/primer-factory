import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { PrimerApp } from "./PrimerApp";
import type { Primer } from "./types";

/** One-liner entry point for every app in the factory. */
export function mountPrimer(primer: Primer, el = document.getElementById("root")!) {
  createRoot(el).render(
    <StrictMode>
      <PrimerApp primer={primer} />
    </StrictMode>,
  );
}
