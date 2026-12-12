"use client";

import { Building2, FlaskConical, Headset, Sparkles, Stethoscope } from "lucide-react";
import { useEffect, useState } from "react";

export interface DevRoleCredential {
  id: string;
  label: string;
  email: string;
  password: string;
  role: "owner" | "receptionist" | "doctor";
  /** Opens a different kind of account (the dental lab desk), not the demo clinic. */
  account?: "dental_lab";
  description: string;
}

export const LOCAL_DEV_ROLES: DevRoleCredential[] = [
  {
    id: "owner",
    label: "Owner",
    email: "owner@cityclinic.test",
    password: "owner12345",
    role: "owner",
    description: "Clinic Owner & Admin",
  },
  {
    id: "reception",
    label: "Reception",
    email: "desk@cityclinic.test",
    password: "desk12345",
    role: "receptionist",
    description: "Front Desk & TV Caller",
  },
  {
    id: "doctor",
    label: "Doctor",
    email: "doctor@cityclinic.test",
    password: "doctor12345",
    role: "doctor",
    description: "Consulting Chamber Lane",
  },
  {
    id: "dental-lab",
    label: "Dental lab",
    email: "lab@citylab.test",
    password: "lab12345",
    role: "owner",
    account: "dental_lab",
    description: "Dental lab desk",
  },
];

function isLocalhost() {
  return (
    process.env.NODE_ENV !== "production" &&
    typeof window !== "undefined" &&
    (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1")
  );
}

export function DevCredentialsHelper({
  onSelectRole,
  onFillDemoRegister,
  mode = "login",
}: {
  onSelectRole?: (role: DevRoleCredential) => void;
  onFillDemoRegister?: (demo: {
    clinicName: string;
    slug: string;
    ownerName: string;
    ownerEmail: string;
    password: string;
    phone: string;
    address: string;
  }) => void;
  mode?: "login" | "register";
}) {
  const [isLocalEnv, setIsLocalEnv] = useState(false);

  useEffect(() => {
    setIsLocalEnv(isLocalhost());
  }, []);

  if (!isLocalEnv) return null;

  return (
    <div className="mt-6">
      <p className="mb-2 text-center text-xs text-muted-foreground">Local login</p>
      {mode === "login" && onSelectRole ? (
        <div className="grid grid-cols-4 gap-2">
          {LOCAL_DEV_ROLES.map((role) => {
            const Icon = role.account === "dental_lab" ? FlaskConical : role.id === "owner" ? Building2 : role.id === "reception" ? Headset : Stethoscope;
            return (
              <button
                key={role.id}
                type="button"
                onClick={() => onSelectRole(role)}
                className="flex flex-col items-center justify-center rounded-lg border border-border bg-muted/60 px-2 py-2.5 text-center hover:border-primary/40 hover:bg-accent"
              >
                <Icon className="mb-1 size-3.5 text-primary" />
                <span className="text-[11px] font-semibold">{role.label}</span>
              </button>
            );
          })}
        </div>
      ) : null}

      {mode === "register" && onFillDemoRegister ? (
        <button
          type="button"
          onClick={() =>
            onFillDemoRegister({
              clinicName: "Apollo Heart & Dental Care",
              slug: "apollo-heart-dental-" + Math.floor(100 + Math.random() * 900),
              ownerName: "Dr. Arvind Sharma, MD",
              ownerEmail: `dr.arvind.${Date.now().toString().slice(-4)}@apollohealth.com`,
              password: "Password12345!",
              phone: "9876543210",
              address: "2nd Floor, Apex Complex, Linking Road, Mumbai",
            })
          }
          className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-lg border border-border bg-muted/60 text-xs font-medium hover:border-primary/40 hover:bg-accent"
        >
          <Sparkles className="size-3.5 text-primary" />
          Fill test clinic
        </button>
      ) : null}
    </div>
  );
}
