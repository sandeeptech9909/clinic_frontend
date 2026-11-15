"use client";

import { ApiError } from "@/api/client";
import { resetStaffLogin } from "@/api/staff/staff.api";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { useMutation } from "@tanstack/react-query";
import { Check, Copy, KeyRound } from "lucide-react";
import { useState } from "react";

/**
 * For a doctor or receptionist who forgot their password and cannot use the email link: the owner
 * gives them a new one. Their old password and every signed-in device stop working.
 */
export function ResetLoginButton({ staffId, name, className }: { staffId: string; name: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const reset = useMutation({ mutationFn: () => resetStaffLogin(staffId) });
  const close = () => {
    setOpen(false);
    reset.reset();
    setCopied(false);
  };
  return (
    <>
      <Button type="button" variant="outline" size="sm" className={className} onClick={() => setOpen(true)}>
        <KeyRound className="size-3.5" />
        Reset login
      </Button>
      <Modal
        open={open}
        title={reset.data ? `New password for ${name}` : `Reset ${name}'s login?`}
        description={
          reset.data
            ? "Share it with them now. It is not shown again."
            : "Use this when they forgot their password. They get a new one by email, and every device they are signed in on is signed out."
        }
        onClose={close}
      >
        {reset.data ? (
          <div className="mt-2 flex flex-col gap-3">
            <div className="rounded-xl border border-primary/20 bg-primary/5 p-3 text-sm">
              <p className="text-muted-foreground">Email</p>
              <p className="font-semibold">{reset.data.email}</p>
              <p className="mt-2 text-muted-foreground">New password</p>
              <div className="flex items-center justify-between gap-2">
                <p className="font-mono text-base font-bold tracking-wide">{reset.data.temporaryPassword}</p>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(reset.data.temporaryPassword).then(() => setCopied(true));
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-2 py-1 text-xs font-semibold hover:bg-muted"
                >
                  {copied ? <Check className="size-3.5 text-success" /> : <Copy className="size-3.5" />}
                  {copied ? "Copied" : "Copy"}
                </button>
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              {reset.data.emailed ? "We also emailed it to them." : "The email could not be sent, so please share it yourself."} They should set their
              own password after signing in.
            </p>
            <Button type="button" onClick={close}>
              Done
            </Button>
          </div>
        ) : (
          <div className="mt-3 flex flex-col gap-2">
            {reset.isError ? (
              <p className="text-sm text-destructive">{reset.error instanceof ApiError ? reset.error.message : "Could not reset the login"}</p>
            ) : null}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={close}>
                Cancel
              </Button>
              <Button type="button" disabled={reset.isPending} onClick={() => reset.mutate()}>
                {reset.isPending ? "Resetting…" : "Reset login"}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
