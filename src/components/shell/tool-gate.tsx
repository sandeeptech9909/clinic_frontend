"use client";

import { EmptyNote } from "@/components/ui/panel-kit";
import { Page } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { useCareTools, type CareToolKey } from "@/lib/care-tools";
import { Sparkles } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

/** A specialty page shows only when its tool is on for the clinic (Settings → Care tools). */
export function ToolGate({ tool, label, children }: { tool: CareToolKey; label: string; children: ReactNode }) {
  const tools = useCareTools();
  if (!tools.ready) return null;
  if (!tools.has(tool)) {
    return (
      <Page>
        <section className="rounded-2xl border border-border/60 bg-card shadow-card">
          <EmptyNote
            icon={Sparkles}
            title={`${label} is off for this clinic`}
            hint="It is not part of your specialty's tools. The owner can switch it on in Settings → Care tools."
            action={
              <Button render={<Link href="/app/settings#care-tools" />} nativeButton={false} size="sm" className="mt-2 rounded-xl">
                Open Care tools
              </Button>
            }
          />
        </section>
      </Page>
    );
  }
  return <>{children}</>;
}
