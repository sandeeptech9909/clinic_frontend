"use client";

import { WaitingAdminApproval as SharedWaitingAdminApproval } from "@/components/shell/waiting-admin-approval";

/** Dental lab wrapper around the shared waiting screen. */
export function WaitingAdminApproval({
  labName,
  ownerName,
  ownerEmail,
  contact,
  canEditProfile = true,
}: {
  labName: string;
  ownerName?: string;
  ownerEmail?: string;
  contact?: { name: string; phone: string; phoneDisplay: string } | null;
  canEditProfile?: boolean;
}) {
  return (
    <SharedWaitingAdminApproval
      accountName={labName}
      accountLabel="dental lab"
      ownerName={ownerName}
      ownerEmail={ownerEmail}
      contact={contact}
      canEditProfile={canEditProfile}
    />
  );
}
