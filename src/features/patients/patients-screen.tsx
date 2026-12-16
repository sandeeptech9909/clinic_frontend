"use client";

import { Input, actionClass } from "@/components/ui/field";
import { bookingSourceLabel } from "@/lib/booking-source";
import { Select } from "@/components/ui/select";
import dynamic from "next/dynamic";

import { sessionQuery } from "@/api/auth/auth.api";
import {
  doctorsForWalkInOnDate,
  doctorsQuery,
  type Doctor,
} from "@/api/doctors/doctors.api";
import {
  createPatient,
  deletePatient,
  patientDetailQuery,
  fetchPatientsPage,
  PATIENTS_PAGE_SIZE,
  patientsPageQuery,
  revealPatient,
  type Patient,
  type PatientByPhone,
  type PatientVisit,
  setPatientRecall,
  savePatientAddress,
} from "@/api/patients/patients.api";
import { queueQuery } from "@/api/queue/queue.api";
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
import {
  PhonePatientLookup,
  prefillFromPatient,
} from "@/features/patients/phone-patient-lookup";
import { PatientPrivacyPanel } from "@/features/patients/components/patient-privacy-panel";
import { PatientHistoryView } from "@/features/patients/components/patient-history";
import { RegisterImportModal } from "@/features/patients/components/register-import";
import { PatientCardRow, PatientTableRow } from "@/features/patients/components/patient-row";
import { Page, Panel } from "@/components/shell/page";
import { BirthDateField, ageFromBirthDate } from "@/features/patients/birth-date-field";
import { Button } from "@/components/ui/button";
import { ListToolbar } from "@/components/ui/list-toolbar";
import { Modal } from "@/components/ui/modal";
import { toast } from "@/components/ui/toaster";
import { PaginationBar } from "@/components/ui/pagination-bar";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowUpDown,
  Banknote,
  BookOpen,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  Filter,
  IndianRupee,
  Phone,
  Search,
  Smartphone,
  UserPlus,
  Wallet,
  X,
  Zap,
} from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

// Opened on demand: loaded when first shown, not with the page.
const WalkInModal = dynamic(
  () => import("@/features/queue/walk-in-modal").then((mod) => mod.WalkInModal),
  { ssr: false },
);

type GenderFilter = "all" | "male" | "female" | "other";
type SortOption = "default" | "name-asc" | "name-desc" | "age-asc" | "age-desc" | "recent";

export function PatientsScreen() {
  const session = useQuery(sessionQuery);
  const queryClient = useQueryClient();
  const doctors = useQuery(doctorsQuery);
  const searchParams = useSearchParams();
  // Search & Filters
  const [query, setQuery] = useState("");
  const [submitted, setSubmitted] = useState("");
  const [genderFilter, setGenderFilter] = useState<GenderFilter>("all");
  const [sortOption, setSortOption] = useState<SortOption>("default");

  // Pagination State
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(PATIENTS_PAGE_SIZE);

  // One page from the server: search, gender, sort, and paging all run in the database.
  const patients = useQuery({
    ...patientsPageQuery({
      q: submitted,
      gender: genderFilter,
      sort: sortOption === "default" ? "name-asc" : sortOption,
      page: currentPage,
      pageSize,
    }),
    placeholderData: keepPreviousData,
  });

  // Search as you type: the server query follows the input after a short pause (Enter still searches now).
  useEffect(() => {
    const next = query.trim();
    if (next === submitted) return;
    const timer = window.setTimeout(() => setSubmitted(next), 350);
    return () => window.clearTimeout(timer);
  }, [query, submitted]);
  const rows = useMemo(() => patients.data?.items ?? [], [patients.data]);
  const isOwner = session.data?.role === "owner";
  const today = getClinicToday(session.data?.clinic?.timezone || "Asia/Kolkata");
  const isDesk =
    session.data?.role === "owner" || session.data?.role === "receptionist";

  // Modal States
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [detailPatientId, setDetailPatientId] = useState<string | null>(null);
  const [tokenPatient, setTokenPatient] = useState<Patient | null>(null);
  const [walkInFor, setWalkInFor] = useState<{
    patientId: string;
    phone: string;
  } | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const showToast = (message: string) => toast.success(message);

  // Deep link from dashboard Patient dues "Open" → /app/patients?patient=…
  useEffect(() => {
    const id = searchParams.get("patient")?.trim();
    if (id) setDetailPatientId(id);
  }, [searchParams]);

  // Delete Mutation
  const remove = useMutation({
    mutationFn: (id: string) => deletePatient(id),
    onSuccess: async () => {
      setDeleteId(null);
      showToast("Patient deleted.");
      await queryClient.invalidateQueries({ queryKey: ["patients"] });
    },
  });

  // Counts for the whole search (not just this page), from the server.
  const stats = patients.data?.counts ?? {
    total: 0,
    male: 0,
    female: 0,
    other: 0,
  };

  useEffect(() => {
    setCurrentPage(1);
  }, [submitted, genderFilter, sortOption, pageSize]);

  const totalFiltered = patients.data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalFiltered / pageSize));
  const startIndex = (currentPage - 1) * pageSize;
  const endIndex = startIndex + rows.length;
  const paginatedPatients = rows;
  const filteredPatients = rows;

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
  const handleExportCsv = async () => {
    if (totalFiltered === 0) return;
    // Every page of the current search, not just the one on screen.
    const all: typeof rows = [];
    const sort = sortOption === "default" ? "name-asc" : sortOption;
    for (let page = 1; all.length < totalFiltered && page <= 100; page += 1) {
      const next = await fetchPatientsPage({
        q: submitted,
        gender: genderFilter,
        sort,
        page,
        pageSize: 100,
      });
      all.push(...next.items);
      if (next.items.length === 0) break;
    }
    const headers = [
      "Patient ID",
      "Full Name",
      "First Name",
      "Last Name",
      "Gender",
      "Age",
      "Phone (Masked)",
    ];
    const csvRows = all.map((p) => [
      `"${p.id}"`,
      `"${p.name.replace(/"/g, '""')}"`,
      `"${(p.firstName || "").replace(/"/g, '""')}"`,
      `"${(p.lastName || "").replace(/"/g, '""')}"`,
      p.gender ?? "unspecified",
      p.age ?? "",
      `"${p.phoneMasked}"`,
    ]);
    const csvContent =
      "data:text/csv;charset=utf-8," +
      [headers.join(","), ...csvRows.map((e) => e.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute(
      "download",
      `patients_${new Date().toISOString().slice(0, 10)}.csv`,
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast(`Exported ${all.length} patient records to CSV.`);
  };

  return (
    <Page className="h-full max-h-full flex flex-col min-h-0 overflow-hidden">
      <h1 className="sr-only">Patient directory</h1>

      <Panel className="directory-panel flex min-h-0 flex-1 flex-col gap-2 overflow-hidden">
        <ListToolbar
          className="shrink-0 bg-card"
          search={query}
          onSearch={(value) => {
            setQuery(value);
            if (!value) setSubmitted("");
          }}
          onSubmit={() => setSubmitted(query.trim())}
          placeholder="Name or mobile"
          filterTitle="Filter patients"
          activeCount={
            (genderFilter !== "all" ? 1 : 0) +
            (sortOption !== "default" ? 1 : 0)
          }
          onReset={() => {
            setGenderFilter("all");
            setSortOption("default");
          }}
          filters={
            <>
              <Select
                variant="pill"
                icon={
                  <Filter className="size-3 shrink-0 text-muted-foreground" />
                }
                value={genderFilter}
                onChange={(e) =>
                  setGenderFilter(e.target.value as GenderFilter)
                }
                aria-label="Filter by gender"
              >
                <option value="all">Everyone ({stats.total})</option>
                <option value="male">Male ({stats.male})</option>
                <option value="female">Female ({stats.female})</option>
                <option value="other">Other ({stats.other})</option>
              </Select>
              <Select
                variant="pill"
                icon={<ArrowUpDown />}
                value={sortOption}
                onChange={(e) => setSortOption(e.target.value as SortOption)}
                aria-label="Sort patients"
              >
                <option value="default">Name A–Z</option>
                <option value="name-desc">Name Z–A</option>
                <option value="recent">Newest added</option>
                <option value="age-asc">Youngest first</option>
                <option value="age-desc">Oldest first</option>
              </Select>
            </>
          }
          secondary={
            <>
              {isDesk ? (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setImportOpen(true)}
                  className="h-9 gap-1.5 rounded-lg border-border/80 px-3 text-[13px] font-semibold"
                  title="Read a photo of the paper register and add those patients (AI, beta)"
                >
                  <BookOpen className="size-3.5 text-primary" />
                  Import from paper
                </Button>
              ) : null}
              <Button
                variant="outline"
                size="sm"
                onClick={handleExportCsv}
                disabled={totalFiltered === 0}
                className="h-9 gap-1.5 rounded-lg border-border/80 px-3 text-[13px] font-semibold"
                title="Download this list as a spreadsheet (CSV)"
              >
                <Download className="size-3.5 text-muted-foreground" />
                Download
              </Button>
            </>
          }
          primary={
            isDesk ? (
              <Button
                size="sm"
                onClick={() => setIsAddModalOpen(true)}
                aria-label="Register patient"
                className="size-[42px] shrink-0 gap-1.5 rounded-lg p-0 text-[13px] font-semibold shadow-brand sm:h-9 sm:w-auto sm:px-3"
              >
                <UserPlus className="size-4" />
                <span className="hidden sm:inline">New patient</span>
              </Button>
            ) : undefined
          }
        />

        {/* Middle Body: Scrollable Table Data or States */}
        {patients.isPending ? (
          <div className="flex flex-1 flex-col gap-2.5 p-3">
            {[0, 1, 2, 3, 4, 5].map((row) => (
              <div
                key={row}
                className="flex items-center gap-3 rounded-xl border border-border/70 p-3"
              >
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
            <p className="mt-3 text-[15px] font-semibold text-foreground">
              {query || genderFilter !== "all" ? "Nobody matches" : "No patients yet"}
            </p>
            <p className="mt-1 max-w-sm text-[13px] text-muted-foreground">
              {query || genderFilter !== "all"
                ? "Try the last 4 digits of the mobile, or clear the filters."
                : "Patients from walk-ins, WhatsApp and bookings show here by themselves. You can also add one, or import your paper register."}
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
                <Button
                  size="sm"
                  className="rounded-lg text-[13px] font-semibold"
                  onClick={() => setIsAddModalOpen(true)}
                >
                  <UserPlus className="mr-1 size-3.5" />
                  New patient
                </Button>
              ) : null}
            </div>
          </div>
        ) : (
          <div className="@container/directory min-h-0 flex-1 overflow-auto rounded-lg border border-border">
            {/* Phone: one card per patient. */}
            <ul className="divide-y divide-border/60 @min-[46rem]/directory:hidden">
              {paginatedPatients.map((patient) => (
                <PatientCardRow
                  key={patient.id}
                  patient={patient}
                  today={today}
                  owner={isOwner}
                  desk={isDesk}
                  onDelete={() => setDeleteId(patient.id)}
                  onOpen={() => setDetailPatientId(patient.id)}
                  onQueue={() => setTokenPatient(patient)}
                />
              ))}
            </ul>
            <table className="hidden w-full border-collapse text-left @min-[46rem]/directory:table">
              <thead className="sticky top-0 z-10 bg-muted text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
                <tr className="border-b border-border/60 text-[12px] text-muted-foreground">
                  <th className="py-2.5 pr-3 pl-4 font-medium">Patient</th>
                  <th className="hidden px-3 py-2.5 font-medium md:table-cell">Mobile</th>
                  <th className="hidden px-3 py-2.5 font-medium lg:table-cell">Visits</th>
                  <th className="py-2.5 pr-4 pl-2 font-medium">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {paginatedPatients.map((patient) => (
                  <PatientTableRow
                    key={patient.id}
                    patient={patient}
                    today={today}
                    owner={isOwner}
                    desk={isDesk}
                    onDelete={() => setDeleteId(patient.id)}
                    onOpen={() => setDetailPatientId(patient.id)}
                    onQueue={() => setTokenPatient(patient)}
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

      <RegisterImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onImported={() =>
          queryClient.invalidateQueries({ queryKey: ["patients"] })
        }
      />

      {/* MODAL 1: Add New Patient */}
      <AddPatientModal
        open={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        onSuccess={(name, existing, walkIn) => {
          setIsAddModalOpen(false);
          queryClient.invalidateQueries({ queryKey: ["patients"] });
          if (walkIn) {
            setWalkInFor(walkIn);
          } else if (existing) {
            showToast(
              `${name} is already on this mobile, so nothing new was added.`,
            );
          } else {
            showToast(`${name} added.`);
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
      {tokenPatient ? (
        <RevealThenWalkIn
          patientId={tokenPatient.id}
          onPhone={(phone) => {
            setWalkInFor({ patientId: tokenPatient.id, phone });
            setTokenPatient(null);
          }}
          onFail={() => setTokenPatient(null)}
        />
      ) : null}

      {/* One walk-in screen everywhere: the fee and payment are always asked. */}
      <WalkInModal
        open={Boolean(walkInFor)}
        doctors={doctors.data ?? []}
        initialPhone={walkInFor?.phone}
        preferPatientId={walkInFor?.patientId ?? null}
        onClose={() => setWalkInFor(null)}
        onCreated={(card, doctorName) => {
          queryClient.invalidateQueries({ queryKey: ["patients"] });
          showToast(`Added to the queue: #${card.tokenNo} with ${doctorName}.`);
        }}
      />

      {/* MODAL 4: Delete Patient Confirmation */}
      <Modal
        open={Boolean(deleteId)}
        title="Delete this patient?"
        description="Their name and details are removed. Past visits stay in your reports, and they can book again on the same mobile."
        onClose={() => setDeleteId(null)}
      >
        <div className="flex flex-col gap-4 mt-2">
          <div className="rounded-2xl border border-destructive/20 bg-destructive/10 p-3.5 text-xs text-destructive">
            <p className="font-semibold">This cannot be undone.</p>
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row sm:justify-end border-t border-border/50 pt-3">
            <Button
              className={cn(actionClass, "w-full sm:w-fit")}
              type="button"
              variant="ghost"
              onClick={() => setDeleteId(null)}
            >
              Keep patient
            </Button>
            <Button
              className={cn(
                actionClass,
                "w-full sm:w-fit font-semibold bg-destructive hover:bg-destructive/90 text-destructive-foreground shadow-sm",
              )}
              type="button"
              disabled={remove.isPending}
              onClick={() => {
                if (!deleteId) return;
                remove.mutate(deleteId);
              }}
            >
              {remove.isPending ? "Deleting…" : "Yes, delete"}
            </Button>
          </div>
        </div>
      </Modal>
    </Page>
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
  /** `walkIn` is set when the desk also wants a token: the walk-in screen (with payment) opens next. */
  onSuccess: (
    name: string,
    existing: boolean,
    walkIn: { patientId: string; phone: string } | null,
  ) => void;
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
  const [birthDate, setBirthDate] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [guardianName, setGuardianName] = useState("");
  const [selectedPatient, setSelectedPatient] = useState<PatientByPhone | null>(
    null,
  );
  const [forceNewPatient, setForceNewPatient] = useState(false);
  const [alsoIssueToken, setAlsoIssueToken] = useState(false);
  const [selectedDoctorId, setSelectedDoctorId] = useState("");
  const [error, setError] = useState<string | null>(null);

  // Token-from-register uses walk-in rules (leave + OPD hours), not appointment booking filters.
  const activeDoctors = useMemo(
    () => doctorsForWalkInOnDate(doctors, today),
    [doctors, today],
  );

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
    return findOpenVisitDuplicate(
      nowServing ? [nowServing, ...waiting] : waiting,
      {
        selectedPatientId: selectedPatient?.id ?? null,
        cleanPhone: phone.replace(/\D/g, ""),
        firstName,
        lastName,
      },
    );
  }, [
    alsoIssueToken,
    todayQueue.data,
    selectedPatient,
    phone,
    firstName,
    lastName,
  ]);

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
        firstName:
          firstName.trim() ||
          selectedPatient?.firstName ||
          selectedPatient?.name ||
          "",
        lastName: lastName.trim() || selectedPatient?.lastName || "",
        gender,
        age: ageYears,
        phone: cleanPhone,
        patientId: selectedPatient?.id ?? null,
        forceNewPatient: !selectedPatient && forceNewPatient ? true : undefined,
        guardianName:
          guardianName.trim() || selectedPatient?.guardianName || null,
        address: address.trim() === (selectedPatient?.address ?? "") ? undefined : address.trim() || null,
        birthDate: birthDate && ageFromBirthDate(birthDate) ? birthDate : null,
      });
      const resolvedPatientId = patientResult.id;

      return {
        name: patientResult.name,
        existing: Boolean(patientResult.existing),
        walkIn: alsoIssueToken
          ? { patientId: resolvedPatientId, phone: cleanPhone }
          : null,
      };
    },
    onSuccess: (res) => {
      // Reset form
      setFirstName("");
      setLastName("");
      setGender("male");
      setAge("");
      setBirthDate("");
      setPhone("");
      setAddress("");
      setGuardianName("");
      setSelectedPatient(null);
      setForceNewPatient(false);
      setAlsoIssueToken(false);
      onSuccess(res.name, res.existing, res.walkIn);
    },
    onError: (err: any) => {
      setError(
        err?.message || "Failed to register patient. Please check the inputs.",
      );
    },
  });

  function handlePhoneChange(value: string) {
    const next = value.replace(/\D/g, "");
    setPhone(next);
    if (selectedPatient && next !== phone) {
      setSelectedPatient(null);
      setForceNewPatient(false);
      setAge("");
      setBirthDate("");
      setAddress("");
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
    if (
      selectedPatient &&
      !typedNameMatchesPatient(nextFirst, nextLast, selectedPatient)
    ) {
      setSelectedPatient(null);
      setForceNewPatient(false);
      setAge("");
      setBirthDate("");
      setAddress("");
      setGuardianName("");
      setGender("male");
    }
  }

  function handleLookupSelect(
    patient: PatientByPhone | null,
    opts?: { clearForm?: boolean },
  ) {
    setError(null);
    if (!patient) {
      if (opts?.clearForm !== false && selectedPatient) {
        setFirstName("");
        setLastName("");
        setGender("male");
        setAge("");
        setBirthDate("");
        setAddress("");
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
    setBirthDate(fields.birthDate);
    setAddress(patient.address ?? "");
    setGuardianName(fields.guardianName);
  }

  return (
    <Modal
      open={open}
      title="New patient"
      description="Type the mobile first. If they are already on it, pick them instead of adding again."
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

        {/* The mobile first: someone already on it fills in by themselves. */}
        <div>
          <div>
            <label className="text-xs font-semibold text-foreground mb-1 flex items-center justify-between">
              <span>{"WhatsApp mobile *"}</span>
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[13px] font-semibold text-muted-foreground">
                {phoneCountryCode}
              </span>
              <Input
                type="tel"
                required
                maxLength={10}
                className="pl-12 h-10 text-sm tabular-nums"
                autoFocus
                placeholder={"9876543210"}
                inputMode="numeric"
                aria-label="Mobile phone"
                value={phone}
                onChange={(e) => handlePhoneChange(e.target.value)}
              />
            </div>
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

        {/* First & Last Name */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="text-xs font-semibold text-foreground mb-1 block">
              First name *
            </label>
            <Input
              type="text"
              required
              className="h-10 text-sm"
              placeholder="e.g. Rahul"
              aria-label="First name"
              value={firstName}
              onChange={(e) => handleNameChange("first", e.target.value)}
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-foreground mb-1 block">
              Last name
            </label>
            <Input
              type="text"
              className="h-10 text-sm"
              placeholder="e.g. Sharma"
              aria-label="Last name"
              value={lastName}
              onChange={(e) => handleNameChange("last", e.target.value)}
            />
          </div>
        </div>

        {/* Gender, date of birth & age */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="sm:col-span-2">
            <label className="text-xs font-semibold text-foreground mb-1 block">
              Gender *
            </label>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                aria-pressed={gender === "male"}
                onClick={() => setGender("male")}
                className={cn(
                  "h-10 rounded-xl text-xs font-semibold border flex items-center justify-center gap-1 transition-all",
                  gender === "male"
                    ? "bg-primary/10 border-primary/40 text-primary"
                    : "border-border/80 bg-card text-muted-foreground hover:bg-muted",
                )}
              >
                Male
              </button>
              <button
                type="button"
                aria-pressed={gender === "female"}
                onClick={() => setGender("female")}
                className={cn(
                  "h-10 rounded-xl text-xs font-semibold border flex items-center justify-center gap-1 transition-all",
                  gender === "female"
                    ? "bg-primary/10 border-primary/40 text-primary"
                    : "border-border/80 bg-card text-muted-foreground hover:bg-muted",
                )}
              >
                Female
              </button>
              <button
                type="button"
                aria-pressed={gender === "other"}
                onClick={() => setGender("other")}
                className={cn(
                  "h-10 rounded-xl text-xs font-semibold border flex items-center justify-center gap-1 transition-all",
                  gender === "other"
                    ? "bg-primary/10 border-primary/40 text-primary"
                    : "border-border/80 bg-card text-muted-foreground hover:bg-muted",
                )}
              >
                Other
              </button>
            </div>
          </div>

          <BirthDateField
            value={birthDate}
            onChange={(next, years) => {
              setBirthDate(next);
              if (years !== null) setAge(String(years));
            }}
            className="h-10"
          />

          <div>
            <label className="text-xs font-semibold text-foreground mb-1 block">
              Age (years)
            </label>
            <Input
              type="number"
              min="0"
              max="125"
              className="h-10 text-sm"
              placeholder="e.g. 28"
              aria-label="Age in years"
              value={age}
              onChange={(e) => {
                setAge(e.target.value);
                setBirthDate("");
              }}
            />
          </div>
        </div>

        <div>
          <label className="text-xs font-semibold text-foreground mb-1 block">
            {isMinorAge(age)
              ? "Parent or guardian (required under 18) *"
              : "Guardian / caregiver (optional)"}
          </label>
          <Input
            type="text"
            className="h-10 text-sm"
            placeholder={
              isMinorAge(age)
                ? "Parent or guardian name"
                : "If elderly or needs a caregiver"
            }
            aria-label="Guardian or caregiver name"
            aria-required={isMinorAge(age)}
            required={isMinorAge(age)}
            value={guardianName}
            onChange={(e) => setGuardianName(e.target.value)}
          />
        </div>

        <label className="block text-xs font-semibold">
          Patient address (optional)
          <Input value={address} onChange={e => setAddress(e.target.value)} maxLength={240}
            className="mt-1 h-10 text-sm font-normal" placeholder="House, street, area, city and PIN code" />
        </label>

        {selectedPatient ? (
          <div className="flex items-start gap-2 rounded-xl border border-primary/25 bg-primary/10 p-3 text-xs text-primary">
            <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
            <p>
              <span className="font-semibold">
                Existing patient: {selectedPatient.name}.
              </span>{" "}
              <span className="text-primary/80">
                No new record will be created
                {alsoIssueToken
                  ? "; they go into today’s queue."
                  : ". Tick the queue option to add them today."}
              </span>
            </p>
          </div>
        ) : null}

        {duplicateWaiting ? (
          <div className="flex items-start gap-2 rounded-xl border border-warning/30 bg-warning/10 p-3 text-xs text-warning">
            <AlertCircle className="mt-0.5 size-4 shrink-0 text-warning" />
            <span>
              <span className="font-semibold">
                {duplicateWaiting.patientName}
              </span>{" "}
              {duplicateWaiting.status === "in_consultation"
                ? `is with the doctor now (#${duplicateWaiting.tokenNo}).`
                : `is already in today’s queue as #${duplicateWaiting.tokenNo}.`}{" "}
              Finish or cancel that visit before adding them again.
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
              Also add to today&apos;s queue (fee and payment next)
            </span>
          </label>
        </div>

        {/* Submit Buttons */}
        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 border-t border-border/60 pt-3">
          <Button
            type="button"
            variant="ghost"
            onClick={onClose}
            className="h-10 text-xs font-semibold"
          >
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={mutation.isPending}
            className="h-10 px-5 text-xs font-semibold bg-primary text-primary-foreground hover:bg-primary/90 shadow-sm"
          >
            {mutation.isPending
              ? selectedPatient
                ? "Saving…"
                : "Registering…"
              : selectedPatient
                ? alsoIssueToken
                  ? "Use patient · add to queue"
                  : "Use existing patient"
                : alsoIssueToken
                  ? "Add · then queue"
                  : "Add patient"}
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
  const [tab, setTab] = useState<"medical" | "visits">("medical");
  const mixedPeople = useMemo(() => {
    if (!data) return false;
    return hasHouseholdVisits(data.visits, data.id);
  }, [data]);
  const queryClient = useQueryClient();
  const recall = useMutation({
    mutationFn: (months: 1 | 3 | 6 | 12 | null) =>
      setPatientRecall(patientId ?? "", months),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ["patient-detail", patientId],
      });
    },
  });

  const ownVisits = useMemo(() => {
    if (!data) return [];
    return data.visits.filter(
      (visit) => (visit.patientId ?? data.id) === data.id,
    );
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
        if (visit.status !== "cancelled" && visit.status !== "rescheduled")
          pendingCount += 1;
      }
    }
    return {
      paidTotal,
      paidCount,
      pendingCount,
      freeCount,
      visitCount: ownVisits.length,
    };
  }, [ownVisits]);

  return (
    <Modal
      open={Boolean(patientId)}
      title={data?.name ? data.name : "Patient details"}
      description="Allergies, medical history, visits and payments."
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
        <div className="p-8 text-center text-xs text-muted-foreground">
          Unable to load patient records.
        </div>
      ) : (
        <div className="mt-1 flex flex-col gap-4">
          <div className="flex flex-col gap-3 rounded-2xl border border-border/70 bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-center gap-3">
              <div className="grid size-12 shrink-0 place-items-center rounded-xl bg-primary/10 text-base font-bold text-primary">
                {data.name.slice(0, 1)}
              </div>
              <div className="min-w-0">
                <h3 className="truncate text-base font-bold text-foreground">
                  {data.name}
                </h3>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
                  {data.gender ? (
                    <span className="font-semibold capitalize text-foreground/80">
                      {data.gender}
                    </span>
                  ) : null}
                  {data.age != null ? <span>{data.age} yrs</span> : null}
                  <span className="inline-flex items-center gap-1">
                    <Phone className="size-3" />
                    {data.phoneMasked}
                  </span>
                  {data.guardianName ? (
                    <span>Guardian: {data.guardianName}</span>
                  ) : null}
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
                Add to queue
              </Button>
            ) : null}
          </div>

          <PatientAddress key={data.id} patientId={data.id} address={data.address ?? ""} />

          <div
            role="tablist"
            aria-label="Patient record"
            className="inline-flex w-full rounded-xl border border-border/70 bg-muted/30 p-1 sm:w-auto"
          >
            {(
              [
                ["medical", "Medical history"],
                ["visits", "Visits & payments"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                role="tab"
                aria-selected={tab === value}
                onClick={() => setTab(value)}
                className={cn(
                  "flex-1 rounded-lg px-4 py-1.5 text-xs font-semibold transition-colors sm:flex-none",
                  tab === value
                    ? "bg-card text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {label}
              </button>
            ))}
          </div>

          {tab === "medical" ? (
            <PatientHistoryView patientId={data.id} />
          ) : (
            <>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <SummaryStat
                  label="Visits"
                  value={String(paymentSummary.visitCount)}
                />
                <SummaryStat
                  label="Collected"
                  value={
                    paymentSummary.paidTotal > 0
                      ? `₹${paymentSummary.paidTotal.toLocaleString("en-IN")}`
                      : "₹0"
                  }
                  tone="success"
                />
                <SummaryStat
                  label="Paid"
                  value={String(paymentSummary.paidCount)}
                  tone="success"
                />
                <SummaryStat
                  label="Due / pending"
                  value={String(paymentSummary.pendingCount)}
                  tone={paymentSummary.pendingCount > 0 ? "warning" : "muted"}
                />
              </div>

              {data.dues && data.dues.totalDueInr > 0 ? (
                <div className="rounded-2xl border border-warning/25 bg-warning/10 px-4 py-3">
                  <p className="text-sm font-semibold text-foreground">
                    Open dues · ₹
                    {Math.round(data.dues.totalDueInr).toLocaleString("en-IN")}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {data.dues.openVisits} visit
                    {data.dues.openVisits === 1 ? "" : "s"} still unpaid or
                    part-paid.
                  </p>
                  <ul className="mt-2 space-y-1.5">
                    {data.dues.items.slice(0, 6).map((row) => (
                      <li
                        key={row.id}
                        className="flex flex-wrap items-center justify-between gap-2 text-xs text-foreground"
                      >
                        <span className="min-w-0 truncate">
                          {row.visitDate} · Token {row.tokenNo}
                          {row.doctorName ? ` · ${row.doctorName}` : ""}
                        </span>
                        <span className="shrink-0 font-semibold tabular-nums">
                          ₹{Math.round(row.dueInr).toLocaleString("en-IN")}
                        </span>
                      </li>
                    ))}
                  </ul>
                  {data.dues.items.length > 6 ? (
                    <p className="mt-1.5 text-[11px] text-muted-foreground">
                      +{data.dues.items.length - 6} more open visit
                      {data.dues.items.length - 6 === 1 ? "" : "s"}
                    </p>
                  ) : null}
                </div>
              ) : null}

              <div className="flex flex-col gap-2 rounded-2xl border border-border/70 bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-foreground">
                    Check-up recall
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    {data.nextRecallDate
                      ? `Next WhatsApp reminder on ${data.nextRecallDate}.`
                      : desk
                        ? "Sends a WhatsApp reminder to book, for example for BP or sugar reviews."
                        : "No check-up reminder is set."}
                  </span>
                </span>
                {desk ? (
                  <Select
                    wrapperClassName="w-auto"
                    className="h-9 text-xs font-semibold sm:h-9"
                    value={data.recallEveryMonths ?? ""}
                    disabled={recall.isPending}
                    onChange={(event) => {
                      const value = event.target.value;
                      recall.mutate(
                        value ? (Number(value) as 1 | 3 | 6 | 12) : null,
                      );
                    }}
                  >
                    <option value="">Off</option>
                    <option value="1">Every month</option>
                    <option value="3">Every 3 months</option>
                    <option value="6">Every 6 months</option>
                    <option value="12">Every year</option>
                  </Select>
                ) : (
                  <span className="text-xs font-semibold text-muted-foreground">
                    {data.recallEveryMonths
                      ? `Every ${data.recallEveryMonths} mo`
                      : "Off"}
                  </span>
                )}
              </div>

              <div>
                <h4 className="mb-2 flex items-center gap-1.5 text-[13.5px] font-semibold text-foreground">
                  <Clock className="size-3.5 text-primary" />
                  Visit history ({data.visits.length})
                </h4>

                {mixedPeople ? (
                  <p className="mb-2 rounded-xl border border-warning/25 bg-warning/10 px-3 py-2 text-[11px] font-medium text-foreground">
                    This mobile is shared. Visits for other people on the same
                    number are labelled with their name.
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
            </>
          )}
          <PatientPrivacyPanel patientId={data.id} patientName={data.name} />
        </div>
      )}
    </Modal>
  );
}

/** The full number is needed for the walk-in; reveal it (audited), then hand over. */
function RevealThenWalkIn({
  patientId,
  onPhone,
  onFail,
}: {
  patientId: string;
  onPhone: (phone: string) => void;
  onFail: () => void;
}) {
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    revealPatient(patientId)
      .then((result) => onPhone(result.phone.replace(/\D/g, "").slice(-10)))
      .catch((reason) => {
        toast.error(
          reason instanceof Error
            ? reason.message
            : "Could not open this patient's number.",
        );
        onFail();
      });
  }, [patientId, onPhone, onFail]);
  return null;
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
      <p className="text-[12px] font-medium text-muted-foreground">
        {label}
      </p>
      <p
        className={cn(
          "mt-1 text-sm font-bold tabular-nums",
          tone === "success"
            ? "text-success"
            : tone === "warning"
              ? "text-warning"
              : "text-foreground",
        )}
      >
        {value}
      </p>
    </div>
  );
}

function visitSourceLabel(source?: string, online?: boolean) {
  return bookingSourceLabel(source, online);
}

function paymentStatusMeta(status: string | null | undefined) {
  const value = (status || "pending").toLowerCase();
  if (value === "paid") {
    return {
      label: "Paid",
      className: "bg-success/10 text-success border-success/20",
    };
  }
  if (value === "free") {
    return {
      label: "Free",
      className: "bg-muted text-muted-foreground border-border",
    };
  }
  return {
    label: "Pending",
    className: "bg-warning/10 text-warning border-warning/20",
  };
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
  if (status === "completed" || status === "done")
    return "bg-success/10 text-success";
  if (status === "rescheduled") return "bg-primary/10 text-primary";
  if (status === "in_consultation") return "bg-info/10 text-info";
  if (status === "waiting" || status === "booked" || status === "arrived")
    return "bg-warning/10 text-warning";
  if (status === "cancelled" || status === "no_show")
    return "bg-destructive/10 text-destructive";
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
  const source = visitSourceLabel(
    visit.source,
    (visit as { online?: boolean }).online,
  );
  const otherPerson =
    showHouseholdName &&
    visit.patientName &&
    (visit.patientId ?? patientId) !== patientId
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
            <span className="font-mono text-[11px] font-bold text-muted-foreground">
              #{index + 1}
            </span>
            <p className="text-sm font-semibold text-foreground">
              {visit.visitDate}
            </p>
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
            <span className="font-medium text-foreground">
              {visit.doctorName || "Doctor"}
            </span>
            <span className="inline-flex items-center rounded-md bg-muted px-1.5 py-0.5 font-mono text-[11px] font-bold text-foreground">
              Token #{visit.tokenNo}
            </span>
            {otherPerson ? (
              <span className="font-semibold text-foreground">
                {otherPerson}
                <span className="ml-1 font-medium text-muted-foreground">
                  (same number)
                </span>
              </span>
            ) : null}
          </div>

          {moved ? (
            <p className="mt-1.5 text-[11px] font-medium text-muted-foreground">
              {moved}
            </p>
          ) : null}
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
          <p className="text-[12px] font-medium text-muted-foreground">
            Fee
          </p>
          <p className="mt-1 flex items-center gap-1 text-sm font-bold tabular-nums text-foreground">
            <IndianRupee className="size-3.5 text-muted-foreground" />
            {visit.consultationFee != null
              ? visit.consultationFee.toLocaleString("en-IN")
              : "—"}
          </p>
        </div>
        <div className="min-w-0">
          <p className="text-[12px] font-medium text-muted-foreground">
            Payment
          </p>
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
          <p className="text-[12px] font-medium text-muted-foreground">
            Method
          </p>
          {mode ? (
            <p className="mt-1 inline-flex items-center gap-1.5 text-xs font-semibold text-foreground">
              <mode.Icon className="size-3.5 text-muted-foreground" />
              {mode.label}
            </p>
          ) : (
            <p className="mt-1 text-xs font-medium text-muted-foreground">
              {pay.label === "Paid"
                ? "Not recorded"
                : pay.label === "Free"
                  ? "—"
                  : "Awaiting payment"}
            </p>
          )}
        </div>
      </div>
    </article>
  );
}

function PatientAddress({ patientId, address }: { patientId: string; address: string }) {
  const [draft, setDraft] = useState<string | null>(null);
  const cache = useQueryClient();
  const save = useMutation({
    mutationFn: (value: string) => savePatientAddress(patientId, value.trim() || null),
    onSuccess: async () => {
      for (const key of ["patients", "queue"]) void cache.invalidateQueries({ queryKey: [key] });
      await cache.invalidateQueries({ queryKey: ["patient-detail"] });
      setDraft(null);
    },
  });
  return (
    <section className="rounded-xl border border-border px-3 py-2.5 text-sm">
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-xs font-semibold text-muted-foreground">Patient address</h4>
        {draft === null && <button type="button" className="text-xs font-semibold text-primary" onClick={() => { save.reset(); setDraft(address); }}>
          {address ? "Edit address" : "Add address"}
        </button>}
      </div>
      {draft === null ? <p className="mt-1 [overflow-wrap:anywhere]">{address || "Not provided"}</p> : (
        <div className="mt-2 space-y-2">
          <Input aria-label="Patient address" value={draft} onChange={e => setDraft(e.target.value)}
            maxLength={240} placeholder="House, street, area, city and PIN code" disabled={save.isPending} />
          <p className="text-xs text-muted-foreground">This address appears on prescription PDFs. Clear it to remove it.</p>
          {save.isError && <p role="alert" className="text-xs text-destructive">Could not save the address. Please try again.</p>}
          <div className="flex justify-end gap-2">
            <Button type="button" size="sm" variant="outline" disabled={save.isPending} onClick={() => setDraft(null)}>Cancel</Button>
            <Button type="button" size="sm" disabled={save.isPending} onClick={() => save.mutate(draft)}>Save address</Button>
          </div>
        </div>
      )}
    </section>
  );
}
