"use client";

import { sessionQuery } from "@/api/auth/auth.api";
import { useDesk } from "@/api/desk/desk";
import { invalidateDeskQueries } from "@/api/desk/invalidate";
import { doctorsAvailableOnDate, doctorsQuery, type Doctor } from "@/api/doctors/doctors.api";
import {
  createPatient,
  deletePatient,
  patientDetailQuery,
  patientsQuery,
  revealPatient,
  type Patient,
  type PatientByPhone,
  type PatientVisit,
  setPatientRecall,
} from "@/api/patients/patients.api";
import { useRevealedPhone } from "@/api/patients/phone";
import { addWalkIn, queueQuery } from "@/api/queue/queue.api";
import {
  GUARDIAN_REQUIRED_MESSAGE,
  isMinorAge,
  needsGuardianName,
  parseAgeYears,
} from "@/features/patients/guardian";
import {
  findOpenVisitDuplicate,
  hasHouseholdVisits,
  typedNameMatchesPatient,
} from "@/features/patients/patient-match";
import { getClinicToday } from "@/lib/dates";
import { PhonePatientLookup, prefillFromPatient } from "@/features/patients/phone-patient-lookup";
import { PatientPrivacyPanel } from "@/features/patients/components/patient-privacy-panel";
import { Page, Panel } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { ListToolbar } from "@/components/ui/list-toolbar";
import { Modal } from "@/components/ui/modal";
import { PaginationBar } from "@/components/ui/pagination-bar";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  Banknote,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  Filter,
  History,
  IndianRupee,
  Lock,
  MessageSquare,
  Phone,
  Search,
  Smartphone,
  Trash2,
  UserPlus,
  Wallet,
  X,
  Zap,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";

type GenderFilter = "all" | "male" | "female" | "other";
type SortOption = "default" | "name-asc" | "name-desc" | "age-asc" | "age-desc";

export function PatientsScreen() {
  const session = useQuery(sessionQuery);
  const queryClient = useQueryClient();
  const { setDesk } = useDesk();
  const doctors = useQuery(doctorsQuery);
  const timezone = session.data?.clinic?.timezone || "Asia/Kolkata";
  // Search & Filters
  const [query, setQuery] = useState("");
  const [submitted, setSubmitted] = useState("");
  const [genderFilter, setGenderFilter] = useState<GenderFilter>("all");
  const [sortOption, setSortOption] = useState<SortOption>("default");

  // Query server for patients
  const patients = useQuery({ ...patientsQuery(submitted), placeholderData: keepPreviousData });

  // Search as you type: the server query follows the input after a short pause (Enter still searches now).
  useEffect(() => {
    const next = query.trim();
    if (next === submitted) return;
    const timer = window.setTimeout(() => setSubmitted(next), 350);
    return () => window.clearTimeout(timer);
  }, [query, submitted]);
  const rows = useMemo(() => patients.data ?? [], [patients.data]);
  const isOwner = session.data?.role === "owner";
  const isDesk = session.data?.role === "owner" || session.data?.role === "receptionist";

  // Modal States
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [detailPatientId, setDetailPatientId] = useState<string | null>(null);
  const [tokenPatient, setTokenPatient] = useState<Patient | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  // Delete Mutation
  const remove = useMutation({
    mutationFn: (id: string) => deletePatient(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["patients"] });
      showToast("Patient record successfully removed.");
      setDeleteId(null);
    },
  });

  // KPI Calculations
  const stats = useMemo(() => {
    const total = rows.length;
    const male = rows.filter((p) => p.gender === "male").length;
    const female = rows.filter((p) => p.gender === "female").length;
    const other = rows.filter((p) => !p.gender || p.gender === "other").length;
    return { total, male, female, other };
  }, [rows]);

  // Client Filter & Sort
  const filteredPatients = useMemo(() => {
    let result = [...rows];

    // Local instant query filter (if typing before submit)
    if (query.trim() && query.trim() !== submitted) {
      const q = query.trim().toLowerCase();
      result = result.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.phoneMasked.toLowerCase().includes(q) ||
          (p.firstName && p.firstName.toLowerCase().includes(q)) ||
          (p.lastName && p.lastName.toLowerCase().includes(q)),
      );
    }

    // Gender Filter
    if (genderFilter !== "all") {
      result = result.filter((p) => p.gender === genderFilter);
    }

    // Sort
    if (sortOption === "name-asc") {
      result.sort((a, b) => a.name.localeCompare(b.name));
    } else if (sortOption === "name-desc") {
      result.sort((a, b) => b.name.localeCompare(a.name));
    } else if (sortOption === "age-asc") {
      result.sort((a, b) => (a.age ?? 0) - (b.age ?? 0));
    } else if (sortOption === "age-desc") {
      result.sort((a, b) => (b.age ?? 0) - (a.age ?? 0));
    }

    return result;
  }, [rows, query, submitted, genderFilter, sortOption]);

  // Pagination State
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  useEffect(() => {
    setCurrentPage(1);
  }, [query, submitted, genderFilter, sortOption, pageSize]);

  const totalFiltered = filteredPatients.length;
  const totalPages = Math.max(1, Math.ceil(totalFiltered / pageSize));
  const startIndex = (currentPage - 1) * pageSize;
  const endIndex = Math.min(startIndex + pageSize, totalFiltered);

  const paginatedPatients = useMemo(() => {
    return filteredPatients.slice(startIndex, endIndex);
  }, [filteredPatients, startIndex, endIndex]);

  const pageNumbers = useMemo(() => {
    const pages: number[] = [];
    const maxButtons = 5;
    let startPage = Math.max(1, currentPage - 2);
    const endPage = Math.min(totalPages, startPage + maxButtons - 1);
    if (endPage - startPage < maxButtons - 1) {
      startPage = Math.max(1, endPage - maxButtons + 1);
    }
    for (let p = startPage; p <= endPage; p++) {
      pages.push(p);
    }
    return pages;
  }, [currentPage, totalPages]);

  // CSV Export
  const handleExportCsv = () => {
    if (filteredPatients.length === 0) return;
    const headers = ["Patient ID", "Full Name", "First Name", "Last Name", "Gender", "Age", "Phone (Masked)"];
    const csvRows = filteredPatients.map((p) => [
      `"${p.id}"`,
      `"${p.name.replace(/"/g, '""')}"`,
      `"${(p.firstName || "").replace(/"/g, '""')}"`,
      `"${(p.lastName || "").replace(/"/g, '""')}"`,
      p.gender ?? "unspecified",
      p.age ?? "",
      `"${p.phoneMasked}"`,
    ]);
    const csvContent =
      "data:text/csv;charset=utf-8," + [headers.join(","), ...csvRows.map((e) => e.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `patients_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast(`Exported ${filteredPatients.length} patient records to CSV.`);
  };

  return (
    <Page className="h-full max-h-full flex flex-col min-h-0 overflow-hidden">
      <h1 className="sr-only">Patient directory</h1>
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-16 right-3 left-3 z-50 flex items-center gap-2.5 sm:top-5 sm:right-5 sm:left-auto rounded-2xl border border-success/20 bg-success/90 text-white px-4 py-3 shadow-xl backdrop-blur-md animate-in fade-in slide-in-from-top-3">
          <CheckCircle2 className="size-5 shrink-0" />
          <p className="text-xs font-semibold">{toastMessage}</p>
        </div>
      )}

      <Panel className="flex min-h-0 flex-1 flex-col overflow-hidden p-0">
        <ListToolbar
          className="shrink-0 border-b border-border/60 bg-card p-2 sm:p-2.5"
          search={query}
          onSearch={(value) => {
            setQuery(value);
            if (!value) setSubmitted("");
          }}
          onSubmit={() => setSubmitted(query.trim())}
          placeholder="Search by name or phone"
          filterTitle="Filter patients"
          activeCount={(genderFilter !== "all" ? 1 : 0) + (sortOption !== "default" ? 1 : 0)}
          onReset={() => {
            setGenderFilter("all");
            setSortOption("default");
          }}
          filters={
            <>
              <div className="flex items-center gap-1.5 rounded-xl border border-border/70 bg-card px-2.5 py-1 text-xs font-semibold shadow-2xs">
                <Filter className="size-3 shrink-0 text-muted-foreground" />
                <select
                  value={genderFilter}
                  onChange={(e) => setGenderFilter(e.target.value as GenderFilter)}
                  className="cursor-pointer bg-transparent pr-1 text-xs font-bold text-foreground outline-none"
                  aria-label="Filter by gender"
                >
                  <option value="all">All genders ({stats.total})</option>
                  <option value="male">Male ({stats.male})</option>
                  <option value="female">Female ({stats.female})</option>
                  <option value="other">Other ({stats.other})</option>
                </select>
              </div>
              <div className="flex items-center gap-1.5 rounded-xl border border-border/70 bg-card px-2.5 py-1 text-xs font-semibold shadow-2xs">
                <select
                  value={sortOption}
                  onChange={(e) => setSortOption(e.target.value as SortOption)}
                  className="cursor-pointer bg-transparent pr-1 text-xs font-bold text-foreground outline-none"
                  aria-label="Sort patients"
                >
                  <option value="default">Sort: Default</option>
                  <option value="name-asc">Name (A → Z)</option>
                  <option value="name-desc">Name (Z → A)</option>
                  <option value="age-asc">Age (Low → High)</option>
                  <option value="age-desc">Age (High → Low)</option>
                </select>
              </div>
            </>
          }
          secondary={
            <Button
              variant="outline"
              size="sm"
              onClick={handleExportCsv}
              disabled={filteredPatients.length === 0}
              className="h-9 gap-1.5 rounded-xl border-border/80 px-3 text-xs font-semibold shadow-2xs sm:h-8.5"
            >
              <Download className="size-3.5 text-muted-foreground" />
              Export CSV
            </Button>
          }
          primary={
            isDesk ? (
              <Button
                size="sm"
                onClick={() => setIsAddModalOpen(true)}
                aria-label="Register patient"
                className="size-9 shrink-0 gap-1.5 rounded-xl p-0 text-xs font-semibold shadow-brand sm:h-8.5 sm:w-auto sm:px-3.5"
              >
                <UserPlus className="size-4 sm:size-3.5" />
                <span className="hidden sm:inline">Register Patient</span>
              </Button>
            ) : undefined
          }
        />

        {/* Middle Body: Scrollable Table Data or States */}
        {patients.isPending ? (
          <div className="flex flex-1 flex-col gap-2.5 p-3">
            {[0, 1, 2, 3, 4, 5].map((row) => (
              <div key={row} className="flex items-center gap-3 rounded-xl border border-border/70 p-3">
                <Skeleton className="size-10 shrink-0 rounded-full" />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <Skeleton className="h-4 w-44 max-w-full" />
                  <Skeleton className="h-3 w-32 max-w-[65%]" />
                </div>
                <Skeleton className="hidden h-7 w-16 sm:block" />
                <Skeleton className="h-8 w-20 shrink-0" />
              </div>
            ))}
          </div>
        ) : filteredPatients.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center bg-muted/5 p-6 text-center sm:p-8">
            <div className="grid size-11 place-items-center rounded-2xl bg-primary/10 text-primary sm:size-12">
              <Search className="size-5" />
            </div>
            <p className="mt-3 font-display text-base font-bold text-foreground">No patients found</p>
            <p className="mt-1 max-w-sm text-xs text-muted-foreground">
              {query || genderFilter !== "all"
                ? "Nothing matches right now. Try a different search or clear the filters."
                : "No patients registered yet. Add your first patient to get started."}
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {query || genderFilter !== "all" ? (
                <Button
                  variant="outline"
                  size="sm"
                  className="rounded-xl text-xs font-semibold"
                  onClick={() => {
                    setQuery("");
                    setSubmitted("");
                    setGenderFilter("all");
                  }}
                >
                  Clear filters
                </Button>
              ) : null}
              {isDesk ? (
                <Button size="sm" className="rounded-xl text-xs font-semibold" onClick={() => setIsAddModalOpen(true)}>
                  <UserPlus className="mr-1 size-3.5" />
                  Add first patient
                </Button>
              ) : null}
            </div>
          </div>
        ) : (
          <div className="min-h-0 flex-1 overflow-x-auto overflow-y-auto">
            <table className="w-full min-w-0 border-collapse text-left text-xs">
              <thead className="sticky top-0 z-10 bg-muted/60 backdrop-blur-xs">
                <tr className="border-b border-border/60 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <th className="hidden w-12 px-2 py-2 text-center font-mono sm:table-cell sm:px-3 sm:py-3">No.</th>
                  <th className="px-2 py-2 sm:px-4 sm:py-3">Patient</th>
                  <th className="hidden px-4 py-3 sm:table-cell">Age & gender</th>
                  <th className="hidden px-4 py-3 md:table-cell">Contact</th>
                  <th className="hidden px-4 py-3 sm:table-cell">History</th>
                  <th className="px-2 py-2 text-right sm:px-4 sm:py-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {paginatedPatients.map((patient, i) => (
                  <PatientTableRow
                    key={patient.id}
                    index={startIndex + i + 1}
                    patient={patient}
                    owner={isOwner}
                    desk={isDesk}
                    onDelete={() => setDeleteId(patient.id)}
                    onViewHistory={() => setDetailPatientId(patient.id)}
                    onIssueToken={() => setTokenPatient(patient)}
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}

        <PaginationBar
          noun="patients"
          total={totalFiltered}
          startIndex={startIndex}
          endIndex={endIndex}
          currentPage={currentPage}
          totalPages={totalPages}
          pageNumbers={pageNumbers}
          pageSize={pageSize}
          onPage={setCurrentPage}
          onPageSize={setPageSize}
        />
      </Panel>

      {/* MODAL 1: Add New Patient */}
      <AddPatientModal
        open={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        onSuccess={(name, issuedTokenNo, existing) => {
          setIsAddModalOpen(false);
          queryClient.invalidateQueries({ queryKey: ["patients"] });
          void invalidateDeskQueries(queryClient);
          if (issuedTokenNo) {
            showToast(
              existing
                ? `"${name}" is already registered. Token #${issuedTokenNo} issued for today.`
                : `Patient registered! Token #${issuedTokenNo} issued for today.`,
            );
          } else if (existing) {
            showToast(`"${name}" is already registered on this number. No duplicate was created.`);
          } else {
            showToast(`Patient "${name}" registered successfully.`);
          }
        }}
        doctors={doctors.data ?? []}
      />

      {/* MODAL 2: Patient History / Profile */}
      <PatientHistoryModal
        patientId={detailPatientId}
        desk={isDesk}
        onClose={() => setDetailPatientId(null)}
        onIssueToken={(patient) => {
          setDetailPatientId(null);
          setTokenPatient(patient);
        }}
      />

      {/* MODAL 3: Issue Token Directly for Existing Patient */}
      {tokenPatient && (
        <IssueTokenModal
          patient={tokenPatient}
          doctors={doctors.data ?? []}
          onClose={() => setTokenPatient(null)}
          onSuccess={(tokenNo, doctorName, doctorId) => {
            setTokenPatient(null);
            if (doctorId) setDesk({ doctorId, date: getClinicToday(timezone) });
            void invalidateDeskQueries(queryClient);
            queryClient.invalidateQueries({ queryKey: ["patients"] });
            showToast(`Token #${tokenNo} issued for ${doctorName}!`);
          }}
        />
      )}

      {/* MODAL 4: Delete Patient Confirmation */}
      <Modal
        open={Boolean(deleteId)}
        title="Delete Patient Record?"
        description="Past consultation visits stay on record for reporting. The patient can book again in the future using the same phone number."
        onClose={() => setDeleteId(null)}
      >
        <div className="flex flex-col gap-4 mt-2">
          <div className="rounded-2xl border border-destructive/20 bg-destructive/10 p-3.5 text-xs text-destructive">
            <p className="font-semibold">Confirm removal from active directory</p>
            <p className="mt-1 opacity-90">This action permanently unlinks personal details for this patient.</p>
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row sm:justify-end border-t border-border/50 pt-3">
            <Button className="action w-full sm:w-fit" type="button" variant="ghost" onClick={() => setDeleteId(null)}>
              Keep Patient
            </Button>
            <Button
              className="action w-full sm:w-fit font-semibold bg-destructive hover:bg-destructive/90 text-destructive-foreground shadow-sm"
              type="button"
              disabled={remove.isPending}
              onClick={() => {
                if (!deleteId) return;
                remove.mutate(deleteId);
              }}
            >
              {remove.isPending ? "Removing…" : "Delete Record"}
            </Button>
          </div>
        </div>
      </Modal>
    </Page>
  );
}

// ------------------------------------------------------------------------------------------------
// Patient Table Row Component
// ------------------------------------------------------------------------------------------------
function PatientTableRow({
  patient,
  index,
  owner,
  desk,
  onDelete,
  onViewHistory,
  onIssueToken,
}: {
  patient: Patient;
  index?: number;
  owner: boolean;
  desk: boolean;
  onDelete: () => void;
  onViewHistory: () => void;
  onIssueToken: () => void;
}) {
  const revealed = useRevealedPhone(patient.id);

  // Avatar initial color based on gender
  const avatarStyle = useMemo(() => {
    if (patient.gender === "female") {
      return "from-destructive/20 to-pink-500/10 text-destructive ring-destructive/20";
    }
    if (patient.gender === "male") {
      return "from-info/20 to-info/10 text-info ring-info/20";
    }
    return "from-primary/20 to-primary/10 text-primary ring-primary/20";
  }, [patient.gender]);

  const initials = useMemo(() => {
    const parts = patient.name.trim().split(" ");
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
    }
    return patient.name.slice(0, 2).toUpperCase();
  }, [patient.name]);

  return (
    <tr className="hover:bg-muted/30 transition-colors group">
      {/* Serial No. */}
      {index !== undefined && (
        <td className="hidden w-12 px-2 py-2 text-center font-mono text-xs font-bold text-muted-foreground sm:table-cell sm:px-3 sm:py-3">
          {index}
        </td>
      )}

      {/* Patient Name & Avatar — opens patient details */}
      <td className="px-2 py-2 sm:px-4 sm:py-3.5 sm:px-5">
        <button
          type="button"
          onClick={onViewHistory}
          className="flex min-w-0 max-w-full items-center gap-2 rounded-xl text-left outline-none transition-colors hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring sm:gap-3 sm:-mx-1 sm:px-1 sm:py-0.5"
          title={`View details for ${patient.name}`}
          aria-label={`View details for ${patient.name}`}
        >
          <div
            className={cn(
              "grid size-8 shrink-0 place-items-center rounded-lg bg-linear-to-br font-display text-[11px] font-bold ring-1 shadow-2xs sm:size-10 sm:rounded-xl sm:text-xs",
              avatarStyle,
            )}
          >
            {initials}
          </div>
          <div className="min-w-0">
            <h4 className="truncate text-sm font-semibold text-foreground underline-offset-2 transition-colors group-hover:text-primary group-hover:underline">
              {patient.name}
            </h4>
            <p className="text-[11px] text-muted-foreground">
              {patient.gender ? <span className="capitalize">{patient.gender}</span> : "Patient"}
              {patient.age ? ` · ${patient.age} yrs` : ""}
              <span className="ml-1.5 text-primary/80 sm:hidden">· Details</span>
            </p>
          </div>
        </button>
      </td>

      {/* Demographics: Age & Gender */}
      <td className="hidden px-4 py-3.5 sm:table-cell">
        <div className="flex items-center gap-2">
          {/* Gender pill */}
          {patient.gender === "male" ? (
            <span className="inline-flex items-center gap-1 rounded-md bg-info/10 border border-info/20 px-2 py-0.5 text-[11px] font-semibold text-info">
              👨 Male
            </span>
          ) : patient.gender === "female" ? (
            <span className="inline-flex items-center gap-1 rounded-md bg-destructive/10 border border-destructive/20 px-2 py-0.5 text-[11px] font-semibold text-destructive">
              👩 Female
            </span>
          ) : patient.gender === "other" ? (
            <span className="inline-flex items-center gap-1 rounded-md bg-purple-500/10 border border-purple-500/20 px-2 py-0.5 text-[11px] font-semibold text-purple-600 dark:text-purple-400">
              🧑 Other
            </span>
          ) : (
            <span className="text-[11px] text-muted-foreground">—</span>
          )}

          {/* Age pill */}
          <span className="text-xs text-foreground/85 font-medium">
            {patient.age ? `${patient.age} yrs` : "Age —"}
          </span>
        </div>
      </td>

      {/* WhatsApp / Phone & Reveal Privacy (desk only for full number) */}
      <td className="hidden px-4 py-3.5 md:table-cell">
        <div className="flex min-w-0 items-center gap-2">
          {desk && revealed.phone ? (
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-semibold text-foreground flex items-center gap-1">
                <Phone className="size-3 text-success" />
                {revealed.phone}
              </span>
              <a
                href={`https://wa.me/${revealed.phone.replace(/\D/g, "")}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-lg bg-success/15 border border-success/30 px-2 py-0.5 text-[11px] font-bold text-success hover:bg-success/25 transition-colors"
                title="Open WhatsApp Chat"
              >
                <MessageSquare className="size-3" />
                <span className="hidden sm:inline">WhatsApp</span>
              </a>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs text-muted-foreground">{patient.phoneMasked}</span>
              {desk ? (
                <button
                  type="button"
                  onClick={() => revealed.reveal.mutate()}
                  disabled={revealed.reveal.isPending}
                  className="inline-flex items-center gap-1 rounded-md border border-border/80 bg-muted/40 hover:bg-muted px-2 py-0.5 text-[11px] font-semibold text-foreground/80 transition-colors"
                  title="Show full phone number"
                >
                  <Lock className="size-2.5 text-muted-foreground" />
                  <span>{revealed.reveal.isPending ? "Loading…" : "Reveal"}</span>
                </button>
              ) : null}
            </div>
          )}
        </div>
      </td>

      {/* History */}
      <td className="hidden px-4 py-3.5 sm:table-cell">
        <button
          type="button"
          onClick={onViewHistory}
          className="inline-flex items-center gap-1 rounded-lg border border-border/80 bg-card hover:bg-muted/50 px-2.5 py-1 text-xs font-medium text-foreground transition-all shadow-2xs"
        >
          <History className="size-3.5 text-primary" />
          <span>Visits Log</span>
        </button>
      </td>

      {/* Quick Actions */}
      <td className="px-2 py-2 text-right sm:px-4 sm:py-3.5">
        <div className="inline-flex items-center justify-end gap-1 sm:gap-1.5">
          <button
            type="button"
            onClick={onViewHistory}
            className="grid size-7 place-items-center rounded-lg border border-border/80 text-primary sm:hidden"
            title="Visits"
          >
            <History className="size-3.5" />
          </button>
          {desk ? (
            <Button
              size="sm"
              onClick={onIssueToken}
              className="h-7 gap-1 rounded-lg border border-primary/20 bg-primary/10 px-2 text-[11px] font-semibold text-primary shadow-2xs hover:bg-primary/20 sm:px-2.5"
              title="Issue OPD Token for Today"
            >
              <Zap className="size-3" />
              <span className="hidden sm:inline">Issue Token</span>
            </Button>
          ) : null}

          {/* Delete Patient button (Owner only) */}
          {owner ? (
            <button
              type="button"
              onClick={onDelete}
              className="size-7 grid place-items-center rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
              title="Delete patient"
            >
              <Trash2 className="size-3.5" />
            </button>
          ) : null}
        </div>
      </td>
    </tr>
  );
}

// ------------------------------------------------------------------------------------------------
// MODAL 1: Register New Patient Modal
// ------------------------------------------------------------------------------------------------
function AddPatientModal({
  open,
  onClose,
  onSuccess,
  doctors,
}: {
  open: boolean;
  onClose: () => void;
  onSuccess: (name: string, issuedTokenNo?: number, existing?: boolean) => void;
  doctors: Doctor[];
}) {
  const session = useQuery(sessionQuery);
  const clinic = session.data?.clinic;
  const phoneCountryCode = clinic?.phoneCountryCode || "+91";
  const today = getClinicToday(clinic?.timezone || "Asia/Kolkata");

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [gender, setGender] = useState<"male" | "female" | "other">("male");
  const [age, setAge] = useState("");
  const [phone, setPhone] = useState("");
  const [guardianName, setGuardianName] = useState("");
  const [selectedPatient, setSelectedPatient] = useState<PatientByPhone | null>(null);
  const [forceNewPatient, setForceNewPatient] = useState(false);
  const [alsoIssueToken, setAlsoIssueToken] = useState(false);
  const [selectedDoctorId, setSelectedDoctorId] = useState("");
  const [error, setError] = useState<string | null>(null);

  const activeDoctors = useMemo(() => doctorsAvailableOnDate(doctors, today), [doctors, today]);

  useEffect(() => {
    if (!open) return;
    if (activeDoctors.length === 0) {
      setSelectedDoctorId("");
      return;
    }
    if (!activeDoctors.some((d) => d.id === selectedDoctorId)) {
      setSelectedDoctorId(activeDoctors[0].id);
    }
  }, [open, activeDoctors, selectedDoctorId]);

  // Only look at today's line when a token is going to be issued.
  const todayQueue = useQuery({
    ...queueQuery(selectedDoctorId, today),
    enabled: open && alsoIssueToken && Boolean(selectedDoctorId),
    refetchInterval: false,
  });
  const duplicateWaiting = useMemo(() => {
    if (!alsoIssueToken || !todayQueue.data) return null;
    const { nowServing, waiting } = todayQueue.data;
    return findOpenVisitDuplicate(nowServing ? [nowServing, ...waiting] : waiting, {
      selectedPatientId: selectedPatient?.id ?? null,
      cleanPhone: phone.replace(/\D/g, ""),
      firstName,
      lastName,
    });
  }, [alsoIssueToken, todayQueue.data, selectedPatient, phone, firstName, lastName]);

  const mutation = useMutation({
    mutationFn: async () => {
      setError(null);
      const cleanPhone = phone.replace(/\D/g, "");
      if (cleanPhone.length < 10) {
        throw new Error("Please enter a valid 10-digit WhatsApp mobile number");
      }
      if (!firstName.trim()) {
        throw new Error("First name is required");
      }
      const ageYears = parseAgeYears(age) ?? selectedPatient?.age ?? null;
      if (
        needsGuardianName({
          age: ageYears,
          guardianName,
          onFileGuardianName: selectedPatient?.guardianName,
        })
      ) {
        throw new Error(GUARDIAN_REQUIRED_MESSAGE);
      }

      // createPatient reuses exact/likely matches (no duplicate) and can fill a missing guardian.
      // When the desk picked a person, pass patientId so a fuzzy sibling match cannot steal the id.
      const patientResult = await createPatient({
        firstName: firstName.trim() || selectedPatient?.firstName || selectedPatient?.name || "",
        lastName: lastName.trim() || selectedPatient?.lastName || "",
        gender,
        age: ageYears,
        phone: cleanPhone,
        patientId: selectedPatient?.id ?? null,
        forceNewPatient: !selectedPatient && forceNewPatient ? true : undefined,
        guardianName: guardianName.trim() || selectedPatient?.guardianName || null,
      });
      const resolvedPatientId = patientResult.id;

      let tokenNo: number | undefined;
      if (alsoIssueToken && selectedDoctorId) {
        const walkInRes = await addWalkIn({
          doctorId: selectedDoctorId,
          patientId: resolvedPatientId,
          forceNewPatient: undefined,
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          gender,
          age: ageYears,
          phone: cleanPhone,
          guardianName: guardianName.trim() || null,
          consent: true,
        });
        tokenNo = walkInRes.tokenNo;
      }

      return { name: patientResult.name, tokenNo, existing: Boolean(patientResult.existing) };
    },
    onSuccess: (res) => {
      // Reset form
      setFirstName("");
      setLastName("");
      setGender("male");
      setAge("");
      setPhone("");
      setGuardianName("");
      setSelectedPatient(null);
      setForceNewPatient(false);
      setAlsoIssueToken(false);
      onSuccess(res.name, res.tokenNo, res.existing);
    },
    onError: (err: any) => {
      setError(err?.message || "Failed to register patient. Please check the inputs.");
    },
  });

  function handlePhoneChange(value: string) {
    const next = value.replace(/\D/g, "");
    setPhone(next);
    if (selectedPatient && next !== phone) {
      setSelectedPatient(null);
      setForceNewPatient(false);
      setAge("");
      setGuardianName("");
      setGender("male");
    }
  }

  /** Editing the name away from the selected patient means someone else — clear the selection, keep what was typed. */
  function handleNameChange(field: "first" | "last", value: string) {
    const nextFirst = field === "first" ? value : firstName;
    const nextLast = field === "last" ? value : lastName;
    if (field === "first") setFirstName(value);
    else setLastName(value);
    if (selectedPatient && !typedNameMatchesPatient(nextFirst, nextLast, selectedPatient)) {
      setSelectedPatient(null);
      setForceNewPatient(false);
      setAge("");
      setGuardianName("");
      setGender("male");
    }
  }

  function handleLookupSelect(patient: PatientByPhone | null, opts?: { clearForm?: boolean }) {
    setError(null);
    if (!patient) {
      if (opts?.clearForm !== false && selectedPatient) {
        setFirstName("");
        setLastName("");
        setGender("male");
        setAge("");
        setGuardianName("");
      }
      setForceNewPatient(opts?.clearForm !== false);
      setSelectedPatient(null);
      return;
    }
    const fields = prefillFromPatient(patient);
    setForceNewPatient(false);
    setSelectedPatient(patient);
    setFirstName(fields.firstName);
    setLastName(fields.lastName);
    setGender(fields.gender);
    setAge(fields.age);
    setGuardianName(fields.guardianName);
  }

  return (
    <Modal
      open={open}
      title="Register New Patient"
      description="Add patient to directory. Phone numbers are automatically verified and formatted for WhatsApp."
      onClose={onClose}
      size="lg"
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          mutation.mutate();
        }}
        className="flex flex-col gap-4 mt-2"
      >
        {error && (
          <div className="rounded-xl border border-destructive/20 bg-destructive/10 p-3 text-xs text-destructive flex items-center gap-2">
            <X className="size-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* First & Last Name */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="text-xs font-semibold text-foreground mb-1 block">First Name *</label>
            <input
              type="text"
              required
              className="field h-10 text-sm"
              placeholder="e.g. Rahul"
              aria-label="First name" value={firstName}
              onChange={(e) => handleNameChange("first", e.target.value)}
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-foreground mb-1 block">Last Name</label>
            <input
              type="text"
              className="field h-10 text-sm"
              placeholder="e.g. Sharma"
              aria-label="Last name" value={lastName}
              onChange={(e) => handleNameChange("last", e.target.value)}
            />
          </div>
        </div>

        {/* Gender & Age */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="text-xs font-semibold text-foreground mb-1 block">Gender *</label>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                aria-pressed={gender === "male"} onClick={() => setGender("male")}
                className={cn(
                  "h-10 rounded-xl text-xs font-semibold border flex items-center justify-center gap-1 transition-all",
                  gender === "male"
                    ? "bg-info/15 border-info/40 text-info shadow-2xs font-bold"
                    : "border-border/80 bg-card text-muted-foreground hover:bg-muted",
                )}
              >
                👨 Male
              </button>
              <button
                type="button"
                aria-pressed={gender === "female"} onClick={() => setGender("female")}
                className={cn(
                  "h-10 rounded-xl text-xs font-semibold border flex items-center justify-center gap-1 transition-all",
                  gender === "female"
                    ? "bg-destructive/15 border-destructive/40 text-destructive shadow-2xs font-bold"
                    : "border-border/80 bg-card text-muted-foreground hover:bg-muted",
                )}
              >
                👩 Female
              </button>
              <button
                type="button"
                aria-pressed={gender === "other"} onClick={() => setGender("other")}
                className={cn(
                  "h-10 rounded-xl text-xs font-semibold border flex items-center justify-center gap-1 transition-all",
                  gender === "other"
                    ? "bg-purple-500/15 border-purple-500/40 text-purple-600 dark:text-purple-400 shadow-2xs font-bold"
                    : "border-border/80 bg-card text-muted-foreground hover:bg-muted",
                )}
              >
                🧑 Other
              </button>
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-foreground mb-1 block">Age (Years)</label>
            <input
              type="number"
              min="0"
              max="125"
              className="field h-10 text-sm"
              placeholder="e.g. 28"
              aria-label="Age in years" value={age}
              onChange={(e) => setAge(e.target.value)}
            />
          </div>
        </div>

        {/* Mobile & Guardian */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="text-xs font-semibold text-foreground mb-1 flex items-center justify-between">
              <span>{"WhatsApp Mobile *"}</span>
              <span className="text-[11px] text-success font-normal">Auto {phoneCountryCode}</span>
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-mono font-bold text-muted-foreground">
                {phoneCountryCode}
              </span>
              <input
                type="tel"
                required
                maxLength={10}
                className="field pl-12 h-10 text-sm font-mono"
                placeholder={"9876543210"}
                inputMode="numeric"
                aria-label="Mobile phone" value={phone}
                onChange={(e) => handlePhoneChange(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-foreground mb-1 block">
              {isMinorAge(age)
                ? "Parent or guardian (required under 18) *"
                : "Guardian / caregiver (optional)"}
            </label>
            <input
              type="text"
              className="field h-10 text-sm"
              placeholder={isMinorAge(age) ? "Parent or guardian name" : "If elderly or needs a caregiver"}
              aria-label="Guardian or caregiver name"
              aria-required={isMinorAge(age)}
              required={isMinorAge(age)}
              value={guardianName}
              onChange={(e) => setGuardianName(e.target.value)}
            />
          </div>
        </div>

        <PhonePatientLookup
          phone={phone}
          phoneCountryCode={phoneCountryCode}
          selectedPatientId={selectedPatient?.id ?? null}
          onSelect={handleLookupSelect}
          disabled={mutation.isPending}
          autoSelectSingle={!firstName.trim() && !lastName.trim()}
        />

        {selectedPatient ? (
          <div className="flex items-start gap-2 rounded-xl border border-primary/25 bg-primary/10 p-3 text-xs text-primary">
            <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
            <p>
              <span className="font-semibold">Existing patient: {selectedPatient.name}.</span>{" "}
              <span className="text-primary/80">
                No new record will be created
                {alsoIssueToken ? "; the token goes to this patient." : ". Tick the token option to queue them today."}
              </span>
            </p>
          </div>
        ) : null}

        {duplicateWaiting ? (
          <div className="flex items-start gap-2 rounded-xl border border-warning/30 bg-warning/10 p-3 text-xs text-warning">
            <AlertCircle className="mt-0.5 size-4 shrink-0 text-warning" />
            <span>
              <span className="font-semibold">{duplicateWaiting.patientName}</span>{" "}
              {duplicateWaiting.status === "in_consultation"
                ? `is with the doctor now (Token #${duplicateWaiting.tokenNo}).`
                : `is already waiting today as Token #${duplicateWaiting.tokenNo}.`}{" "}
              Issuing another token will be rejected — finish or cancel that visit first.
            </span>
          </div>
        ) : null}

        {/* Immediate Token Issuance Option */}
        <div className="rounded-2xl border border-primary/20 bg-primary/5 p-3.5 flex flex-col gap-2.5">
          <label className="flex items-center gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={alsoIssueToken}
              onChange={(e) => setAlsoIssueToken(e.target.checked)}
              className="size-4 rounded text-primary focus:ring-primary/40"
            />
            <span className="text-xs font-bold text-foreground flex items-center gap-1.5">
              <Zap className="size-3.5 text-primary" />
              Also generate OPD walk-in token right now for today?
            </span>
          </label>

          {alsoIssueToken && (
            <div className="pt-2 border-t border-primary/10">
              <label className="text-xs font-semibold text-foreground mb-1 block">Select Doctor for Today:</label>
              <select
                aria-label="Select doctor" value={selectedDoctorId}
                onChange={(e) => setSelectedDoctorId(e.target.value)}
                className="field h-10 text-xs bg-card"
                disabled={activeDoctors.length === 0}
              >
                {activeDoctors.length === 0 ? (
                  <option value="">All doctors are on leave today</option>
                ) : (
                  activeDoctors.map((doc) => (
                    <option key={doc.id} value={doc.id}>
                      {doc.name} {doc.specialty ? `(${doc.specialty})` : ""}
                    </option>
                  ))
                )}
              </select>
              {activeDoctors.length === 0 ? (
                <p className="mt-1.5 text-[11px] text-warning">
                  Patient can still be registered. Turn off token issuance or clear leave to issue a token.
                </p>
              ) : null}
            </div>
          )}
        </div>

        {/* Submit Buttons */}
        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 border-t border-border/60 pt-3">
          <Button type="button" variant="ghost" onClick={onClose} className="h-10 text-xs font-semibold">
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={mutation.isPending || (alsoIssueToken && activeDoctors.length === 0)}
            className="h-10 px-5 text-xs font-semibold bg-primary text-primary-foreground hover:bg-primary/90 shadow-sm"
          >
            {mutation.isPending
              ? selectedPatient
                ? "Saving…"
                : "Registering…"
              : selectedPatient
              ? alsoIssueToken
                ? "Use Patient & Generate Token"
                : "Use Existing Patient"
              : alsoIssueToken
              ? "Register & Generate Token"
              : "Register Patient"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

// ------------------------------------------------------------------------------------------------
// MODAL 2: Patient History & Profile Modal
// ------------------------------------------------------------------------------------------------
function PatientHistoryModal({
  patientId,
  desk,
  onClose,
  onIssueToken,
}: {
  patientId: string | null;
  desk: boolean;
  onClose: () => void;
  onIssueToken: (patient: Patient) => void;
}) {
  const detail = useQuery(patientDetailQuery(patientId));
  const data = detail.data;
  const mixedPeople = useMemo(() => {
    if (!data) return false;
    return hasHouseholdVisits(data.visits, data.id);
  }, [data]);
  const queryClient = useQueryClient();
  const recall = useMutation({
    mutationFn: (months: 1 | 3 | 6 | 12 | null) => setPatientRecall(patientId ?? "", months),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["patient-detail", patientId] });
    },
  });

  const ownVisits = useMemo(() => {
    if (!data) return [];
    return data.visits.filter((visit) => (visit.patientId ?? data.id) === data.id);
  }, [data]);

  const paymentSummary = useMemo(() => {
    let paidTotal = 0;
    let paidCount = 0;
    let pendingCount = 0;
    let freeCount = 0;
    for (const visit of ownVisits) {
      const status = (visit.paymentStatus || "").toLowerCase();
      if (status === "paid") {
        paidCount += 1;
        paidTotal += visit.consultationFee ?? 0;
      } else if (status === "free") {
        freeCount += 1;
      } else if (status === "pending" || !status) {
        if (visit.status !== "cancelled" && visit.status !== "rescheduled") pendingCount += 1;
      }
    }
    return { paidTotal, paidCount, pendingCount, freeCount, visitCount: ownVisits.length };
  }, [ownVisits]);

  return (
    <Modal
      open={Boolean(patientId)}
      title={data?.name ? data.name : "Patient details"}
      description="Profile, visit history, and payment record."
      onClose={onClose}
      size="xl"
    >
      {detail.isPending ? (
        <div className="flex flex-col gap-3 py-4">
          <Skeleton className="h-14 rounded-2xl" />
          <Skeleton className="h-24 rounded-2xl" />
          <Skeleton className="h-40 rounded-2xl" />
        </div>
      ) : !data ? (
        <div className="p-8 text-center text-xs text-muted-foreground">Unable to load patient records.</div>
      ) : (
        <div className="mt-1 flex flex-col gap-4">
          <div className="flex flex-col gap-3 rounded-2xl border border-border/70 bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-center gap-3">
              <div className="grid size-12 shrink-0 place-items-center rounded-xl bg-primary/10 text-base font-bold text-primary">
                {data.name.slice(0, 1)}
              </div>
              <div className="min-w-0">
                <h3 className="truncate text-base font-bold text-foreground">{data.name}</h3>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
                  {data.gender ? <span className="font-semibold capitalize text-foreground/80">{data.gender}</span> : null}
                  {data.age != null ? <span>{data.age} yrs</span> : null}
                  <span className="inline-flex items-center gap-1">
                    <Phone className="size-3" />
                    {data.phoneMasked}
                  </span>
                  {data.guardianName ? <span>Guardian: {data.guardianName}</span> : null}
                </div>
              </div>
            </div>
            {desk ? (
              <Button
                size="sm"
                onClick={() => onIssueToken(data)}
                className="h-9 shrink-0 gap-1.5 px-3 text-xs font-semibold"
              >
                <Zap className="size-3.5" />
                Issue Token for Today
              </Button>
            ) : null}
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <SummaryStat label="Visits" value={String(paymentSummary.visitCount)} />
            <SummaryStat
              label="Collected"
              value={paymentSummary.paidTotal > 0 ? `₹${paymentSummary.paidTotal.toLocaleString("en-IN")}` : "₹0"}
              tone="success"
            />
            <SummaryStat label="Paid" value={String(paymentSummary.paidCount)} tone="success" />
            <SummaryStat
              label="Due / pending"
              value={String(paymentSummary.pendingCount)}
              tone={paymentSummary.pendingCount > 0 ? "warning" : "muted"}
            />
          </div>

          <div className="flex flex-col gap-2 rounded-2xl border border-border/70 bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-foreground">Check-up recall</span>
              <span className="block text-xs text-muted-foreground">
                {data.nextRecallDate
                  ? `Next WhatsApp reminder on ${data.nextRecallDate}.`
                  : desk
                    ? "Sends a WhatsApp reminder to book, for example for BP or sugar reviews."
                    : "No check-up reminder is set."}
              </span>
            </span>
            {desk ? (
              <select
                className="h-9 rounded-xl border border-border bg-background px-3 text-xs font-semibold"
                value={data.recallEveryMonths ?? ""}
                disabled={recall.isPending}
                onChange={(event) => {
                  const value = event.target.value;
                  recall.mutate(value ? (Number(value) as 1 | 3 | 6 | 12) : null);
                }}
              >
                <option value="">Off</option>
                <option value="1">Every month</option>
                <option value="3">Every 3 months</option>
                <option value="6">Every 6 months</option>
                <option value="12">Every year</option>
              </select>
            ) : (
              <span className="text-xs font-semibold text-muted-foreground">
                {data.recallEveryMonths ? `Every ${data.recallEveryMonths} mo` : "Off"}
              </span>
            )}
          </div>

          <div>
            <h4 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted-foreground">
              <Clock className="size-3.5 text-primary" />
              Visit history ({data.visits.length})
            </h4>

            {mixedPeople ? (
              <p className="mb-2 rounded-xl border border-amber-200/80 bg-amber-50 px-3 py-2 text-[11px] font-medium text-amber-900 dark:border-amber-900/40 dark:bg-amber-950/40 dark:text-amber-100">
                This mobile is shared. Visits for other people on the same number are labelled with their name.
              </p>
            ) : null}

            {data.visits.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-border/80 p-8 text-center text-xs text-muted-foreground">
                No previous visits recorded for this patient yet.
              </div>
            ) : (
              <div className="flex flex-col gap-2.5">
                {data.visits.map((visit, index) => (
                  <VisitHistoryCard
                    key={`${visit.visitDate}-${visit.tokenNo}-${visit.patientId ?? data.id}-${index}`}
                    visit={visit}
                    index={index}
                    patientId={data.id}
                    showHouseholdName={mixedPeople}
                  />
                ))}
              </div>
            )}
          </div>
          <PatientPrivacyPanel patientId={data.id} patientName={data.name} />
        </div>
      )}
    </Modal>
  );
}

// ------------------------------------------------------------------------------------------------
// MODAL 3: Issue Token Modal for Existing Patient
// ------------------------------------------------------------------------------------------------
function IssueTokenModal({
  patient,
  doctors,
  onClose,
  onSuccess,
}: {
  patient: Patient;
  doctors: Doctor[];
  onClose: () => void;
  onSuccess: (tokenNo: number, doctorName: string, doctorId: string) => void;
}) {
  const session = useQuery(sessionQuery);
  const today = getClinicToday(session.data?.clinic?.timezone || "Asia/Kolkata");
  const activeDoctors = useMemo(() => doctorsAvailableOnDate(doctors, today), [doctors, today]);
  const [selectedDoctorId, setSelectedDoctorId] = useState("");
  const [phone, _setPhone] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (activeDoctors.length === 0) {
      setSelectedDoctorId("");
      return;
    }
    if (!selectedDoctorId || !activeDoctors.some((d) => d.id === selectedDoctorId)) {
      setSelectedDoctorId(activeDoctors[0].id);
    }
  }, [activeDoctors, selectedDoctorId]);

  // If unmasked phone isn't available yet, attempt reveal
  const revealed = useRevealedPhone(patient.id);

  const mutation = useMutation({
    mutationFn: async () => {
      setError(null);
      if (!selectedDoctorId) throw new Error("Please select an active doctor");

      // Determine phone number
      let targetPhone = phone.replace(/\D/g, "");
      if (!targetPhone) {
        if (revealed.phone) {
          targetPhone = revealed.phone.replace(/\D/g, "");
        } else {
          const rev = await revealPatient(patient.id);
          targetPhone = rev.phone.replace(/\D/g, "");
        }
      }

      if (targetPhone.length < 10) {
        throw new Error("Valid phone number required to issue walk-in token.");
      }

      const res = await addWalkIn({
        doctorId: selectedDoctorId,
        patientId: patient.id,
        firstName: patient.firstName || patient.name.split(" ")[0] || "Patient",
        lastName: patient.lastName || patient.name.split(" ").slice(1).join(" ") || "",
        gender: patient.gender,
        phone: targetPhone,
        age: patient.age,
        consent: true,
      });

      const doc = activeDoctors.find((d) => d.id === selectedDoctorId);
      return { tokenNo: res.tokenNo, doctorName: doc?.name || "Doctor", doctorId: selectedDoctorId };
    },
    onSuccess: (res) => {
      onSuccess(res.tokenNo, res.doctorName, res.doctorId);
    },
    onError: (err: any) => {
      setError(err?.message || "Failed to issue token. Please try again.");
    },
  });

  return (
    <Modal
      open={true}
      title="Issue OPD Token"
      description={`Queue "${patient.name}" for consultation today.`}
      onClose={onClose}
      size="md"
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          mutation.mutate();
        }}
        className="flex flex-col gap-4 mt-2"
      >
        {error && (
          <div className="rounded-xl border border-destructive/20 bg-destructive/10 p-3 text-xs text-destructive flex items-center gap-2">
            <X className="size-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Patient Summary Banner */}
        <div className="rounded-2xl border border-border/70 bg-muted/20 p-3.5 flex items-center justify-between text-xs">
          <div>
            <p className="font-bold text-foreground text-sm">{patient.name}</p>
            <p className="text-muted-foreground mt-0.5">
              {patient.gender ? `${patient.gender} · ` : ""}
              {patient.age ? `${patient.age} yrs · ` : ""}
              {revealed.phone ?? patient.phoneMasked}
            </p>
          </div>
          <span className="rounded-full bg-primary/10 border border-primary/20 px-2.5 py-1 text-[11px] font-bold text-primary">
            Walk-in OPD
          </span>
        </div>

        {/* Doctor Selector */}
        <div>
          <label className="text-xs font-semibold text-foreground mb-1 block">Select Doctor *</label>
          <select
            aria-label="Select doctor" value={selectedDoctorId}
            onChange={(e) => setSelectedDoctorId(e.target.value)}
            className="field h-10 text-sm bg-card"
          >
            {activeDoctors.length === 0 ? (
              <option value="">All doctors are on leave today</option>
            ) : (
              activeDoctors.map((doc) => (
                <option key={doc.id} value={doc.id}>
                  {doc.name} {doc.specialty ? `— ${doc.specialty}` : ""}
                </option>
              ))
            )}
          </select>
        </div>

        {/* Submit Buttons */}
        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 border-t border-border/60 pt-3">
          <Button type="button" variant="ghost" onClick={onClose} className="h-10 text-xs font-semibold">
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={mutation.isPending || activeDoctors.length === 0}
            className="h-10 px-5 text-xs font-semibold bg-primary text-primary-foreground hover:bg-primary/90 shadow-sm flex items-center gap-1.5"
          >
            <Zap className="size-3.5" />
            <span>{mutation.isPending ? "Issuing Token…" : "Generate Token Now"}</span>
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function SummaryStat({
  label,
  value,
  tone = "muted",
}: {
  label: string;
  value: string;
  tone?: "muted" | "success" | "warning";
}) {
  return (
    <div className="rounded-xl border border-border/70 bg-muted/15 px-3 py-2.5">
      <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{label}</p>
      <p
        className={cn(
          "mt-1 text-sm font-bold tabular-nums",
          tone === "success" ? "text-success" : tone === "warning" ? "text-warning" : "text-foreground",
        )}
      >
        {value}
      </p>
    </div>
  );
}

function visitSourceLabel(source?: string) {
  if (source === "walkin") return "Walk-in";
  if (source === "whatsapp") return "WhatsApp";
  if (source === "web") return "Reception";
  return source ? source : null;
}

function paymentStatusMeta(status: string | null | undefined) {
  const value = (status || "pending").toLowerCase();
  if (value === "paid") {
    return { label: "Paid", className: "bg-success/10 text-success border-success/20" };
  }
  if (value === "free") {
    return { label: "Free", className: "bg-muted text-muted-foreground border-border" };
  }
  return { label: "Pending", className: "bg-warning/10 text-warning border-warning/20" };
}

function paymentModeMeta(mode: string | null | undefined) {
  const value = (mode || "").toLowerCase();
  if (value === "cash") return { label: "Cash", Icon: Banknote };
  if (value === "upi") return { label: "UPI", Icon: Smartphone };
  if (value === "card") return { label: "Card", Icon: CreditCard };
  if (value === "other") return { label: "Other", Icon: Wallet };
  return null;
}

function visitStatusClass(status: string) {
  if (status === "completed" || status === "done") return "bg-success/10 text-success";
  if (status === "rescheduled") return "bg-primary/10 text-primary";
  if (status === "in_consultation") return "bg-info/10 text-info";
  if (status === "waiting" || status === "booked" || status === "arrived") return "bg-warning/10 text-warning";
  if (status === "cancelled" || status === "no_show") return "bg-destructive/10 text-destructive";
  return "bg-muted text-muted-foreground";
}

function VisitHistoryCard({
  visit,
  index,
  patientId,
  showHouseholdName,
}: {
  visit: PatientVisit;
  index: number;
  patientId: string;
  showHouseholdName: boolean;
}) {
  const pay = paymentStatusMeta(visit.paymentStatus);
  const mode = paymentModeMeta(visit.paymentMode);
  const source = visitSourceLabel(visit.source);
  const otherPerson =
    showHouseholdName && visit.patientName && (visit.patientId ?? patientId) !== patientId
      ? visit.patientName
      : null;
  const moved = visit.rescheduledToDate
    ? `Moved to ${visit.rescheduledToDate}${visit.rescheduledToToken ? ` · #${visit.rescheduledToToken}` : ""}`
    : visit.rescheduledFromDate
      ? `Moved from ${visit.rescheduledFromDate}${visit.rescheduledFromToken ? ` · #${visit.rescheduledFromToken}` : ""}`
      : null;

  return (
    <article className="overflow-hidden rounded-2xl border border-border/70 bg-card">
      <div className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[11px] font-bold text-muted-foreground">#{index + 1}</span>
            <p className="text-sm font-semibold text-foreground">{visit.visitDate}</p>
            {visit.timeSlot ? (
              <span className="rounded-md bg-muted px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground">
                {visit.timeSlot}
              </span>
            ) : null}
            {source ? (
              <span className="rounded-md border border-border/70 px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground">
                {source}
              </span>
            ) : null}
          </div>

          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            <span className="font-medium text-foreground">{visit.doctorName || "Doctor"}</span>
            <span className="inline-flex items-center rounded-md bg-muted px-1.5 py-0.5 font-mono text-[11px] font-bold text-foreground">
              Token #{visit.tokenNo}
            </span>
            {otherPerson ? (
              <span className="font-semibold text-foreground">
                {otherPerson}
                <span className="ml-1 font-medium text-muted-foreground">(same number)</span>
              </span>
            ) : null}
          </div>

          {moved ? <p className="mt-1.5 text-[11px] font-medium text-muted-foreground">{moved}</p> : null}
        </div>

        <span
          className={cn(
            "inline-flex shrink-0 self-start rounded-md px-2 py-0.5 text-[11px] font-semibold capitalize",
            visitStatusClass(visit.status),
          )}
        >
          {visit.status.replace(/_/g, " ")}
        </span>
      </div>

      <div className="grid gap-2 border-t border-border/60 bg-muted/15 px-3.5 py-3 sm:grid-cols-3">
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Fee</p>
          <p className="mt-1 flex items-center gap-1 text-sm font-bold tabular-nums text-foreground">
            <IndianRupee className="size-3.5 text-muted-foreground" />
            {visit.consultationFee != null ? visit.consultationFee.toLocaleString("en-IN") : "—"}
          </p>
        </div>
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Payment</p>
          <span
            className={cn(
              "mt-1 inline-flex rounded-md border px-2 py-0.5 text-[11px] font-semibold",
              pay.className,
            )}
          >
            {pay.label}
          </span>
        </div>
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Method</p>
          {mode ? (
            <p className="mt-1 inline-flex items-center gap-1.5 text-xs font-semibold text-foreground">
              <mode.Icon className="size-3.5 text-muted-foreground" />
              {mode.label}
            </p>
          ) : (
            <p className="mt-1 text-xs font-medium text-muted-foreground">
              {pay.label === "Paid" ? "Not recorded" : pay.label === "Free" ? "—" : "Awaiting payment"}
            </p>
          )}
        </div>
      </div>
    </article>
  );
}
