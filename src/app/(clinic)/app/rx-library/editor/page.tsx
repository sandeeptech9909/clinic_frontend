import { Suspense } from "react";
import { RoleGate } from "@/components/shell/role-gate";
import { ROUTE_ROLES } from "@/lib/roles";
import { PrescriptionEditorPage } from "@/features/rx/rx-presets-section";

export const metadata = { title: "Prescription editor" };

export default function EditorPage() {
  return (
    <RoleGate allow={ROUTE_ROLES.rxLibrary} permission="doctorDesk" requireRole>
      <Suspense fallback={<p className="p-4">Loading editor…</p>}>
        <PrescriptionEditorPage />
      </Suspense>
    </RoleGate>
  );
}
