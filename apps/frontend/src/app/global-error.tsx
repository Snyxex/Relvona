"use client";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="de">
      <body className="flex min-h-screen items-center justify-center bg-slate-950 p-6 text-slate-100">
        <main className="w-full max-w-md rounded-xl border border-slate-800 bg-slate-900 p-6 text-center">
          <h1 className="text-lg font-semibold">Relvona ist vorübergehend nicht verfügbar</h1>
          <p role="alert" className="mt-2 text-sm text-slate-400">
            Bitte lade die Ansicht neu, um fortzufahren.
          </p>
          <button
            type="button"
            onClick={reset}
            className="mt-4 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white"
          >
            Neu laden
          </button>
        </main>
      </body>
    </html>
  );
}
