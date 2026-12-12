'use client';
import { useActionState, useEffect, useRef, type ReactNode } from 'react';
import { useFormStatus } from 'react-dom';
import type { ActionResult } from '@/lib/errors';

export function SubmitButton({ children, className = 'btn btn-primary', pendingText }: { children: ReactNode; className?: string; pendingText?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={className} disabled={pending} aria-busy={pending}>
      {pending ? pendingText ?? 'Working…' : children}
    </button>
  );
}

type Action = (prev: ActionResult<unknown> | null, fd: FormData) => Promise<ActionResult<unknown>>;

/**
 * Progressive-enhancement form around a server action. Shows the action's error or success message
 * in a live region and moves focus to it so screen-reader and keyboard users hear the outcome.
 */
export function ActionForm({ action, children, className = 'space-y-5', resetOnSuccess = false, successNode }:
  { action: Action; children: ReactNode; className?: string; resetOnSuccess?: boolean; successNode?: ReactNode }) {
  const [state, formAction] = useActionState(action, null);
  const formRef = useRef<HTMLFormElement>(null);
  const msgRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!state) return;
    if (state.ok && resetOnSuccess) formRef.current?.reset();
    msgRef.current?.focus();
  }, [state, resetOnSuccess]);
  return (
    <form ref={formRef} action={formAction} className={className} noValidate={false}>
      <div ref={msgRef} tabIndex={-1} aria-live="polite" className="outline-none">
        {state && !state.ok && <p className="notice notice-danger" role="alert">{state.error}</p>}
        {state && state.ok && (state.message || successNode) && <div className="notice notice-ok">{state.message ?? successNode}</div>}
      </div>
      {children}
    </form>
  );
}

/** One-button form, e.g. "Accept order". Optional confirmation text uses a reason field instead of a blocking dialog. */
export function ActionButton({ action, fields, label, className = 'btn btn-primary btn-sm', pendingText }:
  { action: Action; fields: Record<string, string>; label: string; className?: string; pendingText?: string }) {
  const [state, formAction] = useActionState(action, null);
  return (
    <form action={formAction} className="inline-flex flex-col gap-1">
      {Object.entries(fields).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <SubmitButton className={className} pendingText={pendingText}>{label}</SubmitButton>
      {state && !state.ok && <span className="field-error" role="alert">{state.error}</span>}
    </form>
  );
}
