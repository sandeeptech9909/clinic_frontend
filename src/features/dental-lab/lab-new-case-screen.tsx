"use client";

import { ApiError } from "@/api/client";
import { addLabCase, labClientsQuery, labRatesQuery, type CaseInput } from "@/api/dental-lab/dental-lab.api";
import { Page, Panel } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Skeleton } from "@/components/ui/skeleton";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CaseForm, caseBody, invalidUnits, emptyCase } from "./case-parts";
import { DetailHeader } from "./detail-header";

/** Full page to enter a case that arrived by hand, courier or phone. */
export function LabNewCaseScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const clients = useQuery(labClientsQuery);
  const rates = useQuery(labRatesQuery);
  const [clientId, setClientId] = useState("");
  const [form, setForm] = useState<CaseInput>(emptyCase);
  const [error, setError] = useState("");
  const add = useMutation({
    mutationFn: () => addLabCase({ ...caseBody(form, rates.data?.rates ?? []), clientId }),
    onSuccess: async (row) => {
      await queryClient.invalidateQueries({ queryKey: ["dental-lab"] });
      router.push(`/dental-lab/cases/${row.id}`);
    },
    onError: (reason) => setError(reason instanceof ApiError ? reason.message : "Could not add the order."),
  });
  const activeClients = (clients.data?.clients ?? []).filter((row) => row.active);
  const submit = () => {
    if (!clientId) return setError("Pick the clinic.");
    if (form.patientName.trim().length < 2) return setError("Enter the patient ref: the name the clinic uses for this order.");
    if (!form.rateId && !form.workName?.trim()) return setError("Pick or type the item.");
    const blankItem = (form.moreItems ?? []).findIndex((item) => !item.rateId && !item.workName?.trim());
    if (blankItem >= 0) return setError(`Item ${blankItem + 2}: pick or type the item, or remove it.`);
    setError("");
    add.mutate();
  };

  return (
    <Page>
      <DetailHeader
        back={{ href: "/dental-lab/cases", label: "Orders" }}
        title="New order"
        facts="An order a clinic sent you: by hand, courier or phone."
        action={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => router.push("/dental-lab/cases")}>
              Cancel
            </Button>
            <Button onClick={submit} disabled={add.isPending || clients.isPending || rates.isPending || invalidUnits(form)}>
              {add.isPending ? "Adding…" : "Add order"}
            </Button>
          </div>
        }
      />

      <Panel>
        {clients.isPending || rates.isPending ? (
          <div className="flex flex-col gap-3">
            <Skeleton className="h-11 w-full rounded-xl" />
            <Skeleton className="h-11 w-full rounded-xl" />
            <Skeleton className="h-40 w-full rounded-xl" />
          </div>
        ) : (
          <CaseForm
            value={form}
            onChange={setForm}
            rates={(rates.data?.rates ?? []).filter((row) => row.active)}
            allowMore
            head={
              <Field
                label="Clinic"
                hint={
                  activeClients.length ? undefined : (
                    <Link href="/dental-lab/clinics" className="text-primary underline">
                      Add your clinics first
                    </Link>
                  )
                }
              >
                <select className="h-11 rounded-xl border border-border bg-card px-3 text-sm" value={clientId} onChange={(event) => setClientId(event.target.value)}>
                  <option value="">Pick a clinic</option>
                  {activeClients.map((row) => (
                    <option key={row.id} value={row.id}>
                      {row.name}
                    </option>
                  ))}
                </select>
              </Field>
            }
          />
        )}
      </Panel>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-3">
        <p className="text-sm text-destructive">{error}</p>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => router.push("/dental-lab/cases")}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={add.isPending || clients.isPending || rates.isPending || invalidUnits(form)}>
            {add.isPending ? "Adding…" : "Add order"}
          </Button>
        </div>
      </div>
    </Page>
  );
}
