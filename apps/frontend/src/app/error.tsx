"use client";

import { AlertCircle } from "lucide-react";

export default function AppError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="mx-auto flex min-h-[60vh] max-w-xl items-center justify-center p-6">
      <section className="rv-app-state-card w-full">
        <span className="rv-app-state-icon">
          <AlertCircle size={26} aria-hidden="true" />
        </span>
        <h1>Ansicht derzeit nicht verfügbar</h1>
        <p role="alert">
          Ein unerwarteter Fehler ist aufgetreten. Bitte versuche es erneut.
        </p>
        <button type="button" className="rv-app-button" onClick={reset}>
          Erneut versuchen
        </button>
      </section>
    </main>
  );
}
