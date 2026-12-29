"use client";

import type { FormEvent } from "react";
import { AlertCircle } from "lucide-react";
import AccessShell from "@/components/access-shell";

interface WorkspaceLoginScreenProps {
  authError: string;
  awaitingTwoFactor: boolean;
  isRegistering: boolean;
  authName: string;
  authOrgName: string;
  authEmail: string;
  authPassword: string;
  twoFactorLoginCode: string;
  onAuthNameChange: (value: string) => void;
  onAuthOrgNameChange: (value: string) => void;
  onAuthEmailChange: (value: string) => void;
  onAuthPasswordChange: (value: string) => void;
  onTwoFactorCodeChange: (value: string) => void;
  onCancelTwoFactor: () => void;
  onSubmitLogin: (event: FormEvent) => void;
  onSubmitTwoFactor: () => void;
  onSubmitRegister: (event: FormEvent) => void;
}

export default function WorkspaceLoginScreen({
  authError,
  awaitingTwoFactor,
  isRegistering,
  authName,
  authOrgName,
  authEmail,
  authPassword,
  twoFactorLoginCode,
  onAuthNameChange,
  onAuthOrgNameChange,
  onAuthEmailChange,
  onAuthPasswordChange,
  onTwoFactorCodeChange,
  onCancelTwoFactor,
  onSubmitLogin,
  onSubmitTwoFactor,
  onSubmitRegister,
}: WorkspaceLoginScreenProps) {
  return (
    <AccessShell
      title={
        awaitingTwoFactor
          ? "Anmeldung bestätigen"
          : isRegistering
            ? "Konto erstellen"
            : "Willkommen zurück"
      }
      description={
        awaitingTwoFactor
          ? "Gib den sechsstelligen Code deiner Authenticator-App ein."
          : "Melde dich an und öffne deinen Relvona-Arbeitsbereich."
      }
    >
      {authError && (
        <div
          role="alert"
          className="mb-4 p-3 bg-red-950/80 border border-red-800 text-red-200 text-sm rounded-lg flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{authError}</span>
        </div>
      )}

      {isRegistering ? (
        <form onSubmit={onSubmitRegister} className="space-y-4">
          <div>
            <label
              htmlFor="support-field-1"
              className="block text-xs font-semibold text-slate-300 uppercase mb-1"
            >
              Dein Name
            </label>
            <input
              id="support-field-1"
              type="text"
              required
              className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-lg text-sm focus:outline-none focus:border-blue-500"
              value={authName}
              onChange={(e) => onAuthNameChange(e.target.value)}
              placeholder="Jane Doe"
            />
          </div>
          <div>
            <label
              htmlFor="support-field-2"
              className="block text-xs font-semibold text-slate-300 uppercase mb-1"
            >
              Organisation
            </label>
            <input
              id="support-field-2"
              type="text"
              required
              className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-lg text-sm focus:outline-none focus:border-blue-500"
              value={authOrgName}
              onChange={(e) => onAuthOrgNameChange(e.target.value)}
              placeholder="Acme Corp"
            />
          </div>
          <div>
            <label
              htmlFor="support-field-3"
              className="block text-xs font-semibold text-slate-300 uppercase mb-1"
            >
              E-Mail-Adresse
            </label>
            <input
              id="support-field-3"
              type="email"
              required
              className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-lg text-sm focus:outline-none focus:border-blue-500"
              value={authEmail}
              onChange={(e) => onAuthEmailChange(e.target.value)}
              placeholder="jane@acme.com"
            />
          </div>
          <div>
            <label
              htmlFor="support-field-4"
              className="block text-xs font-semibold text-slate-300 uppercase mb-1"
            >
              Password
            </label>
            <input
              id="support-field-4"
              type="password"
              required
              className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-lg text-sm focus:outline-none focus:border-blue-500"
              value={authPassword}
              onChange={(e) => onAuthPasswordChange(e.target.value)}
              placeholder="••••••••"
            />
          </div>
          <button
            type="submit"
            className="w-full py-2.5 bg-blue-600 hover:bg-blue-500 text-white font-semibold rounded-lg text-sm shadow-md transition-colors"
          >
            Konto und Organisation erstellen
          </button>
        </form>
      ) : (
        <form
          onSubmit={
            awaitingTwoFactor
              ? (event) => {
                  event.preventDefault();
                  onSubmitTwoFactor();
                }
              : onSubmitLogin
          }
          className="space-y-4"
        >
          {awaitingTwoFactor ? (
            <>
              <label
                htmlFor="two-factor-login"
                className="block text-xs font-semibold uppercase text-slate-300"
              >
                Authenticator-Code
              </label>
              <input
                id="two-factor-login"
                inputMode="numeric"
                autoComplete="one-time-code"
                value={twoFactorLoginCode}
                onChange={(event) =>
                  onTwoFactorCodeChange(
                    event.target.value.replace(/\D/g, "").slice(0, 6),
                  )
                }
                placeholder="123456"
                required
                className="w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-sm"
              />
              <button
                type="button"
                disabled={twoFactorLoginCode.length !== 6}
                onClick={onSubmitTwoFactor}
                className="w-full rounded-lg bg-blue-600 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
              >
                Anmeldung bestätigen
              </button>
              <button
                type="button"
                onClick={onCancelTwoFactor}
                className="w-full text-xs text-slate-400"
              >
                Zurück zur Anmeldung
              </button>
            </>
          ) : (
            <>
              <div>
                <label
                  htmlFor="support-field-5"
                  className="block text-xs font-semibold text-slate-300 uppercase mb-1"
                >
                  E-Mail-Adresse
                </label>
                <input
                  id="support-field-5"
                  type="email"
                  required
                  className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-lg text-sm focus:outline-none focus:border-blue-500"
                  value={authEmail}
                  onChange={(e) => onAuthEmailChange(e.target.value)}
                  placeholder="admin@company.com"
                />
              </div>
              <div>
                <label
                  htmlFor="support-field-6"
                  className="block text-xs font-semibold text-slate-300 uppercase mb-1"
                >
                  Passwort
                </label>
                <input
                  id="support-field-6"
                  type="password"
                  required
                  className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-lg text-sm focus:outline-none focus:border-blue-500"
                  value={authPassword}
                  onChange={(e) => onAuthPasswordChange(e.target.value)}
                  placeholder="••••••••"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2.5 bg-blue-600 hover:bg-blue-500 text-white font-semibold rounded-lg text-sm shadow-md transition-colors"
              >
                Anmelden
              </button>
            </>
          )}
        </form>
      )}

      <p className="rv-access-note">
        Konten werden durch eine Organisationseinladung bereitgestellt.
      </p>
    </AccessShell>
  );
}
