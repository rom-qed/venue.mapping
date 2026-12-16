"use client";

import { useActionState } from "react";
import { unlock, type UnlockState } from "./actions";

export default function PasswordForm({ slug }: { slug: string }) {
  const [state, action, pending] = useActionState<UnlockState, FormData>(unlock, { error: null });

  return (
    <form action={action} className="lock-form">
      <input type="hidden" name="slug" value={slug} />
      <label htmlFor="password">Password</label>
      <input
        id="password"
        name="password"
        type="password"
        autoComplete="current-password"
        required
        autoFocus
        aria-invalid={state.error ? true : undefined}
        aria-describedby={state.error ? "password-error" : undefined}
      />
      {state.error && (
        <p id="password-error" className="lock-error" role="alert">{state.error}</p>
      )}
      <button type="submit" className="btn-primary" disabled={pending}>
        {pending ? "Checking…" : "View proposal"}
      </button>
    </form>
  );
}
