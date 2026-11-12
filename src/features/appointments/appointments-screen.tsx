"use client";

import { sessionQuery } from "@/api/auth/auth.api";
import { useDesk } from "@/api/desk/desk";
import { invalidateDeskQueries } from "@/api/desk/invalidate";
import {
  doctorsAvailableOnDate,
  doctorsOnLeaveOnDate,
  doctorsQuery,
  type Doctor,
} from "@/api/doctors/doctors.api";
import {
  appointmentsQuery,
  bookAppointment,
  cancelAppointment,
  doctorAvailableDaysQuery,
  rescheduleAppointment,
  type AppointmentItem,
} from "@/api/appointments/appointments.api";
import {
  patientDetailQuery,
  revealPatient,
  type PatientByPhone,
  type PatientVisit,
} from "@/api/patients/patients.api";
import { useRevealedPhone } from "@/api/patients/phone";
import { Page, Panel } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { ListToolbar } from "@/components/ui/list-toolbar";
import { Modal } from "@/components/ui/modal";
import { PaginationBar } from "@/components/ui/pagination-bar";
import { Skeleton } from "@/components/ui/skeleton";
import { PhonePatientLookup, prefillFromPatient } from "@/features/patients/phone-patient-lookup";
import { WhatsAppTicketStatus } from "@/features/settings/whatsapp-ticket-status";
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
import { useClinicToday } from "@/lib/clinic-clock";
import { addDays, formatDateLabel, formatTimeFromMinutes, getClinicToday } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  Calendar,
  CalendarDays,
  CalendarPlus,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Filter,
  History,
  Lock,
  MessageCircle,
  MessageSquare,
  RefreshCw,
  Stethoscope,
  Users,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

type StatusFilter = "all" | "booked" | "arrived" | "in_consultation" | "done" | "cancelled";

const monthNames = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export function AppointmentsScreen() {
  const queryClient = useQueryClient();
  const { setDesk } = useDesk();
  const session = useQuery(sessionQuery);
  const doctors = useQuery(doctorsQuery);

  const clinic = session.data?.clinic;
  const timezone = clinic?.timezone || "Asia/Kolkata";
  const dateFormat = clinic?.dateFormat || "DD/MM/YYYY";
  const todayStr = useClinicToday(timezone);
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const todayAnchor = useRef(todayStr);

  // If the desk was sitting on "today" overnight, roll with the clinic calendar.
  // Do not yank the user off a manually chosen past/future day.
  useEffect(() => {
    if (todayAnchor.current === todayStr) return;
    const previousToday = todayAnchor.current;
    todayAnchor.current = todayStr;
    setSelectedDate((prev) => (prev === previousToday ? todayStr : prev));
  }, [todayStr]);
  const [viewYearMonth, setViewYearMonth] = useState<{ year: number; month: number }>(() => {
    const [y, m] = todayStr.split("-").map(Number);
    return { year: y || 2026, month: m || 10 };
  });
  const [selectedDoctorId, setSelectedDoctorId] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");

  // Month appointments for entire month calendar badges
  const monthStart = `${viewYearMonth.year}-${String(viewYearMonth.month).padStart(2, "0")}-01`;
  // Day 0 of the next month is this month's last day. The API rejects dates such as 30 Feb.
  const lastDayOfMonth = new Date(viewYearMonth.year, viewYearMonth.month, 0).getDate();
  const monthEnd = `${viewYearMonth.year}-${String(viewYearMonth.month).padStart(2, "0")}-${String(lastDayOfMonth).padStart(2, "0")}`;

  const monthAppointments = useQuery(
    appointmentsQuery({
      fromDate: monthStart,
      toDate: monthEnd,
      doctorId: selectedDoctorId,
    }),
  );

  const monthAppointmentsList = monthAppointments.data;

  const liveMonthAppointments = useMemo(
    () => (monthAppointmentsList ?? []).filter((appt) => appt.status !== "rescheduled"),
    [monthAppointmentsList],
  );

  const countByDate = useMemo(() => {
    const map: Record<string, number> = {};
    for (const appt of liveMonthAppointments) {
      map[appt.visitDate] = (map[appt.visitDate] || 0) + 1;
    }
    return map;
  }, [liveMonthAppointments]);

  const appointmentsByDate = useMemo(() => {
    const map: Record<string, typeof liveMonthAppointments> = {};
    for (const appt of liveMonthAppointments) {
      if (!map[appt.visitDate]) map[appt.visitDate] = [];
      map[appt.visitDate].push(appt);
    }
    return map;
  }, [liveMonthAppointments]);

  const handlePrevMonth = () => {
    setViewYearMonth((curr) => {
      if (curr.month === 1) return { year: curr.year - 1, month: 12 };
      return { year: curr.year, month: curr.month - 1 };
    });
  };

  const handleNextMonth = () => {
    setViewYearMonth((curr) => {
      if (curr.month === 12) return { year: curr.year + 1, month: 1 };
      return { year: curr.year, month: curr.month + 1 };
    });
  };

  const handleToday = () => {
    setSelectedDate(todayStr);
    const [y, m] = todayStr.split("-").map(Number);
    setViewYearMonth({ year: y || 2026, month: m || 10 });
  };

  // Full Month Days Grid (7 columns: Sun to Sat)
  const monthGridCells = useMemo(() => {
    const { year, month } = viewYearMonth;
    const firstDayWeekday = new Date(Date.UTC(year, month - 1, 1)).getUTCDay(); // 0 = Sun
    const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const daysInPrevMonth = new Date(Date.UTC(year, month - 1, 0)).getUTCDate();

    const cells: Array<{ dateStr: string; dayNumber: number; isCurrentMonth: boolean }> = [];

    // Trailing days from previous month
    for (let i = firstDayWeekday - 1; i >= 0; i--) {
      const d = daysInPrevMonth - i;
      const prevMonth = month === 1 ? 12 : month - 1;
      const prevYear = month === 1 ? year - 1 : year;
      const dateStr = `${prevYear}-${String(prevMonth).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      cells.push({ dateStr, dayNumber: d, isCurrentMonth: false });
    }

    // Days of current month
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${year}-${String(month).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      cells.push({ dateStr, dayNumber: d, isCurrentMonth: true });
    }

    // Leading days from next month to complete 7-day row
    const remaining = (7 - (cells.length % 7)) % 7;
    for (let d = 1; d <= remaining; d++) {
      const nextMonth = month === 12 ? 1 : month + 1;
      const nextYear = month === 12 ? year + 1 : year;
      const dateStr = `${nextYear}-${String(nextMonth).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      cells.push({ dateStr, dayNumber: d, isCurrentMonth: false });
    }

    return cells;
  }, [viewYearMonth]);

  // Modals
  const [isBookModalOpen, setIsBookModalOpen] = useState(false);
  const [rescheduleItem, setRescheduleItem] = useState<AppointmentItem | null>(null);
  const [historyItem, setHistoryItem] = useState<AppointmentItem | null>(null);
  const [cancelItem, setCancelItem] = useState<AppointmentItem | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4500);
  };

  // Fetch appointments for selected date & doctor
  const appointments = useQuery(
    appointmentsQuery({
      visitDate: selectedDate,
      doctorId: selectedDoctorId,
    }),
  );

  const rows = useMemo(() => appointments.data ?? [], [appointments.data]);

  // Live desk rows only — never show a visit that was replaced by reschedule.
  const deskRows = useMemo(
    () => rows.filter((a) => a.status !== "rescheduled"),
    [rows],
  );

  // Client side filtering for search & status
  const filteredAppointments = useMemo(() => {
    let result = [...deskRows];
    if (statusFilter !== "all") {
      result = result.filter((a) => a.status === statusFilter);
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      result = result.filter(
        (a) =>
          a.patientName.toLowerCase().includes(q) ||
          (a.patientPhoneMasked ? a.patientPhoneMasked.toLowerCase().includes(q) : false) ||
          String(a.tokenNo).includes(q) ||
          a.doctorName.toLowerCase().includes(q),
      );
    }
    return result;
  }, [deskRows, statusFilter, searchQuery]);

  // KPIs for the selected date
  const stats = useMemo(() => {
    const total = deskRows.length;
    const booked = deskRows.filter((r) => r.status === "booked").length;
    const active = deskRows.filter((r) => r.status === "arrived" || r.status === "in_consultation").length;
    const completed = deskRows.filter((r) => r.status === "done").length;
    return { total, booked, active, completed };
  }, [deskRows]);

  const [viewMode, setViewMode] = useState<"calendar" | "table">("table");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Reset pagination on filter or date change
  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, statusFilter, selectedDate, selectedDoctorId, pageSize]);

  // Active doctors list
  const activeDoctors = useMemo(() => (doctors.data ?? []).filter((d) => d.isActive), [doctors.data]);

  // Pagination calculation
  const totalFiltered = filteredAppointments.length;
  const totalPages = Math.max(1, Math.ceil(totalFiltered / pageSize));
  const startIndex = (currentPage - 1) * pageSize;
  const endIndex = Math.min(startIndex + pageSize, totalFiltered);

  const paginatedAppointments = useMemo(() => {
    return filteredAppointments.slice(startIndex, endIndex);
  }, [filteredAppointments, startIndex, endIndex]);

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

  const dateNavigator = (
    <div className="flex items-center gap-0.5 rounded-xl border border-border/70 bg-card p-0.5 text-xs shadow-2xs">
      <button
        type="button"
        onClick={() => setSelectedDate(addDays(selectedDate, -1))}
        className="grid size-7 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        aria-label="Previous day"
      >
        <ChevronLeft className="size-3.5" />
      </button>
      <input
        type="date"
        value={selectedDate}
        onChange={(e) => setSelectedDate(e.target.value)}
        className="cursor-pointer bg-transparent px-1 text-xs font-bold text-foreground outline-none"
        aria-label="Select date"
      />
      <button
        type="button"
        onClick={() => setSelectedDate(addDays(selectedDate, 1))}
        className="grid size-7 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        aria-label="Next day"
      >
        <ChevronRight className="size-3.5" />
      </button>
      {selectedDate !== todayStr && (
        <button
          type="button"
          onClick={handleToday}
          className="rounded-lg px-2 py-1 text-[11px] font-semibold text-primary transition-colors hover:bg-primary/10"
        >
          Today
        </button>
      )}
    </div>
  );

  const switcher = (active: "table" | "calendar") => (
    <div className="inline-flex shrink-0 items-center rounded-xl border border-border/80 bg-muted/30 p-0.5 text-xs">
      {(
        [
          { mode: "table", label: "Table", icon: Users, count: filteredAppointments.length },
          { mode: "calendar", label: "Calendar", icon: CalendarDays, count: liveMonthAppointments.length },
        ] as const
      ).map(({ mode, label, icon: Icon, count }) => (
        <button
          key={mode}
          type="button"
          onClick={() => setViewMode(mode)}
          aria-label={`${label} view`}
          aria-pressed={active === mode}
          className={cn(
            "flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-bold transition-all sm:h-auto sm:py-1",
            active === mode
              ? "border border-border/50 bg-card text-foreground shadow-2xs"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          <Icon className="size-3.5" />
          <span className="hidden sm:inline">{label}</span>
          <span
            className={cn(
              "hidden rounded-full px-1.5 py-0.5 font-mono text-[10px] sm:inline",
              active === mode ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground",
            )}
          >
            {count}
          </span>
        </button>
      ))}
    </div>
  );

  return (
    <Page className="h-full max-h-full flex flex-col min-h-0 overflow-hidden">
      <h1 className="sr-only">Appointments</h1>
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-16 right-3 left-3 z-50 flex items-center gap-2.5 sm:top-5 sm:right-5 sm:left-auto rounded-2xl border border-success/20 bg-success/90 text-white px-4 py-3 shadow-xl backdrop-blur-md animate-in fade-in slide-in-from-top-3">
          <CheckCircle2 className="size-5 shrink-0" />
          <p className="text-xs font-semibold">{toastMessage}</p>
        </div>
      )}

      {viewMode === "table" ? (
        <Panel className="flex min-h-0 flex-1 flex-col overflow-hidden p-0">
          <ListToolbar
            className="shrink-0 border-b border-border/60 bg-card p-2 sm:p-2.5"
            search={searchQuery}
            onSearch={setSearchQuery}
            placeholder="Search name, phone or token"
            filterTitle="Filter appointments"
            activeCount={(statusFilter !== "all" ? 1 : 0) + (selectedDoctorId !== "all" ? 1 : 0)}
            onReset={() => {
              setStatusFilter("all");
              setSelectedDoctorId("all");
            }}
            quick={
              <>
                {dateNavigator}
                {switcher("table")}
              </>
            }
            filters={
              <>
                <div className="flex items-center gap-1.5 rounded-xl border border-border/70 bg-card px-2.5 py-1 text-xs font-semibold shadow-2xs">
                  <Filter className="size-3 shrink-0 text-muted-foreground" />
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
                    className="cursor-pointer bg-transparent pr-1 text-xs font-bold text-foreground outline-none"
                    aria-label="Filter appointments by status"
                  >
                    <option value="all">All statuses ({deskRows.length})</option>
                    <option value="booked">Booked ({stats.booked})</option>
                    <option value="arrived">Arrived</option>
                    <option value="in_consultation">With doctor ({stats.active})</option>
                    <option value="done">Done ({stats.completed})</option>
                    <option value="cancelled">Cancelled</option>
                  </select>
                </div>
                <div className="flex items-center gap-1.5 rounded-xl border border-border/70 bg-card px-2.5 py-1 text-xs font-semibold shadow-2xs">
                  <Stethoscope className="size-3.5 shrink-0 text-primary" />
                  <select
                    value={selectedDoctorId}
                    onChange={(e) => setSelectedDoctorId(e.target.value)}
                    className="cursor-pointer bg-transparent pr-1 text-xs font-bold text-foreground outline-none"
                    aria-label="Filter by doctor"
                  >
                    <option value="all">All doctors ({activeDoctors.length})</option>
                    {activeDoctors.map((doc) => (
                      <option key={doc.id} value={doc.id}>
                        {doc.name}
                      </option>
                    ))}
                  </select>
                </div>
              </>
            }
            primary={
              <Button
                size="sm"
                onClick={() => setIsBookModalOpen(true)}
                aria-label="Book appointment"
                className="size-9 shrink-0 gap-1.5 rounded-xl p-0 text-xs font-semibold shadow-brand sm:h-8.5 sm:w-auto sm:px-3.5"
              >
                <CalendarPlus className="size-4 sm:size-3.5" />
                <span className="hidden sm:inline">Book</span>
              </Button>
            }
          />

          {/* Middle Body: Scrollable Table Data or States */}
          {appointments.isPending ? (
            <div className="flex flex-1 flex-col gap-2.5 p-3 sm:p-4">
              {[0, 1, 2, 3, 4, 5].map((row) => (
                <div key={row} className="flex items-center gap-3 rounded-xl border border-border/70 bg-background/60 p-3">
                  <Skeleton className="h-10 w-14 shrink-0 rounded-lg" />
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <Skeleton className="h-4 w-40 max-w-full" />
                    <Skeleton className="h-3 w-28 max-w-[70%]" />
                  </div>
                  <Skeleton className="hidden h-7 w-20 sm:block" />
                  <Skeleton className="h-8 w-16 shrink-0" />
                </div>
              ))}
            </div>
          ) : filteredAppointments.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-muted/5">
              <div className="grid size-12 place-items-center rounded-2xl bg-primary/10 text-primary">
                <Calendar className="size-6" />
              </div>
              <p className="mt-3 font-display text-base font-bold text-foreground">No appointments found</p>
              <p className="mt-1 text-xs text-muted-foreground max-w-sm">
                {searchQuery || statusFilter !== "all"
                  ? "No matching bookings found for these filters."
                  : `No appointments scheduled for ${formatDateLabel(selectedDate, dateFormat)}. Book one below.`}
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <Button
                  size="sm"
                  onClick={() => setIsBookModalOpen(true)}
                  className="text-xs font-semibold rounded-xl bg-primary text-primary-foreground cursor-pointer"
                >
                  <CalendarPlus className="size-3.5 mr-1" />
                  Book New Appointment
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setViewMode("calendar")}
                  className="text-xs font-semibold rounded-xl border-border/80 cursor-pointer"
                >
                  View Month Calendar
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex-1 min-h-0 overflow-x-auto overflow-y-auto">
              <table className="w-full min-w-0 text-left border-collapse text-xs">
                <thead className="sticky top-0 z-10 bg-muted/60 backdrop-blur-xs">
                  <tr className="border-b border-border/60 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                    <th className="hidden w-12 px-2 py-2 text-center font-mono sm:table-cell sm:px-3 sm:py-3">No.</th>
                    <th className="px-2 py-2 sm:px-4 sm:py-3">Token</th>
                    <th className="px-2 py-2 sm:px-4 sm:py-3">Patient</th>
                    <th className="hidden px-4 py-3 sm:table-cell">Doctor</th>
                    <th className="hidden px-4 py-3 md:table-cell">Contact</th>
                    <th className="hidden px-4 py-3 md:table-cell">Source</th>
                    <th className="px-2 py-2 sm:px-4 sm:py-3">Status</th>
                    <th className="px-2 py-2 text-right sm:px-4 sm:py-3">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50">
                  {paginatedAppointments.map((appt, i) => (
                    <AppointmentTableRow
                      key={appt.id}
                      index={startIndex + i + 1}
                      appointment={appt}
                      onReschedule={() => setRescheduleItem(appt)}
                      onHistory={() => setHistoryItem(appt)}
                      onCancel={() => setCancelItem(appt)}
                      onSuccessAction={(msg) => {
                        queryClient.invalidateQueries({ queryKey: ["appointments"] });
                        void invalidateDeskQueries(queryClient);
                        showToast(msg);
                      }}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <PaginationBar
            noun="appointments"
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
      ) : (
        /* ========================================================================= */
        /* VIEW 2: FULL MONTH CALENDAR (Full Height Screen Fit, No Bottom Panel)    */
        /* ========================================================================= */
        <Panel className="flex min-h-0 flex-1 flex-col overflow-hidden p-2 sm:p-3">
          {/* Calendar header */}
          <div className="flex shrink-0 flex-col gap-2 border-b border-border/60 pb-2 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <CalendarDays className="size-4 shrink-0 text-primary sm:size-5" />
                <h2 className="truncate font-display text-base font-bold tracking-tight text-foreground sm:text-lg">
                  {monthNames[viewYearMonth.month - 1]} {viewYearMonth.year}
                </h2>
                <span className="hidden rounded-full border border-primary/20 bg-primary/10 px-2.5 py-0.5 text-[11px] font-bold tabular-nums text-primary sm:inline">
                  {liveMonthAppointments.length} booked
                </span>
              </div>

              <div className="flex shrink-0 items-center gap-0.5 rounded-xl border border-border/70 bg-card p-0.5 text-xs shadow-2xs">
                <button
                  type="button"
                  onClick={handlePrevMonth}
                  className="grid size-7 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                  aria-label="Previous month"
                >
                  <ChevronLeft className="size-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleToday}
                  className={cn(
                    "rounded-lg px-2 py-1 text-[11px] font-semibold transition-colors",
                    selectedDate === todayStr
                      ? "bg-primary/10 font-bold text-primary"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={handleNextMonth}
                  className="grid size-7 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                  aria-label="Next month"
                >
                  <ChevronRight className="size-3.5" />
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <div className="flex min-w-0 flex-1 items-center gap-1.5 rounded-xl border border-border/70 bg-card px-2.5 py-1 text-xs font-semibold shadow-2xs lg:flex-none">
                <Stethoscope className="size-3.5 shrink-0 text-primary" />
                <select
                  value={selectedDoctorId}
                  onChange={(e) => setSelectedDoctorId(e.target.value)}
                  className="min-w-0 flex-1 cursor-pointer truncate bg-transparent pr-1 text-xs font-bold text-foreground outline-none"
                  aria-label="Filter by doctor"
                >
                  <option value="all">All doctors ({activeDoctors.length})</option>
                  {activeDoctors.map((doc) => (
                    <option key={doc.id} value={doc.id}>
                      {doc.name}
                    </option>
                  ))}
                </select>
              </div>
              {switcher("calendar")}
              <Button
                size="sm"
                onClick={() => setIsBookModalOpen(true)}
                aria-label="Book appointment"
                className="size-9 shrink-0 gap-1.5 rounded-xl p-0 text-xs font-semibold shadow-brand sm:h-8.5 sm:w-auto sm:px-3.5"
              >
                <CalendarPlus className="size-4 sm:size-3.5" />
                <span className="hidden sm:inline">Book</span>
              </Button>
            </div>
          </div>

          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain sm:overflow-hidden">

          {/* Weekday Names Header */}
          <div className="grid grid-cols-7 gap-1 sm:gap-1.5 text-center shrink-0 pt-2 pb-1">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((dayName, idx) => (
              <div
                key={dayName}
                className={cn(
                  "text-[11px] font-bold uppercase tracking-wider py-1 rounded-lg bg-muted/20 text-muted-foreground",
                  (idx === 0 || idx === 6) && "text-muted-foreground/60",
                )}
              >
                {dayName}
              </div>
            ))}
          </div>

          {/* Month Days Grid - Full Space Coverage (Each cell covers space with header + appointment cards) */}
          <div className="grid grid-cols-7 gap-1 sm:min-h-0 sm:flex-1 sm:grid-rows-6 sm:gap-1.5 sm:overflow-hidden">
            {monthGridCells.map((cell) => {
              const isSelected = cell.dateStr === selectedDate;
              const isToday = cell.dateStr === todayStr;
              const count = countByDate[cell.dateStr] || 0;
              const dayAppts = appointmentsByDate[cell.dateStr] || [];

              return (
                <div
                  key={cell.dateStr}
                  role="button"
                  tabIndex={0}
                  aria-label={`${cell.dateStr}, ${count} appointments`}
                  aria-pressed={isSelected}
                  aria-current={isToday ? "date" : undefined}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      event.currentTarget.click();
                    }
                  }}
                  onClick={() => {
                    setSelectedDate(cell.dateStr);
                    if (!cell.isCurrentMonth) {
                      const [y, m] = cell.dateStr.split("-").map(Number);
                      setViewYearMonth({ year: y || 2026, month: m || 10 });
                    }
                  }}
                  className={cn(
                    "group relative flex min-w-0 flex-col justify-center sm:justify-between p-0.5 sm:p-1.5 rounded-xl border transition-all cursor-pointer overflow-hidden h-11 sm:h-full sm:min-h-0",
                    isSelected
                      ? "bg-primary/10 border-primary shadow-xs ring-2 ring-primary/25"
                      : isToday
                      ? "border-primary/60 bg-primary/5 hover:bg-primary/10"
                      : cell.isCurrentMonth
                      ? "border-border/70 bg-card hover:bg-muted/30 hover:border-border"
                      : "border-transparent bg-muted/5 opacity-35 hover:opacity-65",
                  )}
                >
                  {/* Cell Top Header: Date number + Today tag + Count Badge */}
                  <div className="flex w-full flex-1 flex-col items-center justify-center gap-0.5 shrink-0 sm:flex-none sm:flex-row sm:justify-between">
                    <div className="flex items-center gap-1">
                      <span
                        className={cn(
                          "grid size-5.5 sm:size-6 place-items-center rounded-lg text-xs font-mono font-bold transition-colors",
                          isSelected
                            ? "bg-primary text-primary-foreground font-black shadow-xs"
                            : isToday
                            ? "bg-primary text-primary-foreground font-bold"
                            : "text-foreground",
                        )}
                      >
                        {cell.dayNumber}
                      </span>
                      {isToday && (
                        <span className="hidden sm:inline-block text-[8px] font-black px-1 py-0.5 rounded-md tracking-wider uppercase bg-primary/15 text-primary border border-primary/25">
                          TODAY
                        </span>
                      )}
                    </div>

                    {count > 0 && (
                      <span
                        className={cn(
                          "rounded-full px-1 text-[9px] leading-3.5 sm:px-1.5 sm:py-0.5 sm:text-[10px] font-bold font-mono tracking-tight",
                          isSelected
                            ? "bg-primary text-primary-foreground"
                            : "bg-primary/15 text-primary border border-primary/25",
                        )}
                      >
                        {count}
                      </span>
                    )}
                  </div>

                  {/* Cell Body: Appointment Chips Covering the Middle Space */}
                  <div className="hidden sm:flex flex-1 min-h-0 w-full flex-col gap-1 overflow-hidden my-1">
                    {dayAppts.slice(0, 2).map((appt) => {
                      const isDone = appt.status === "done";
                      const isActive = appt.status === "in_consultation" || appt.status === "arrived";
                      return (
                        <div
                          key={appt.id}
                          className={cn(
                            "w-full flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-medium border truncate transition-all",
                            isDone
                              ? "bg-success/10 text-success border-success/20"
                              : isActive
                              ? "bg-info/10 text-info border-info/20"
                              : "bg-warning/10 text-warning border-warning/20",
                          )}
                          title={`Token #${appt.tokenNo} · ${appt.patientName} (${appt.doctorName})`}
                        >
                          <span
                            className={cn(
                              "size-1.5 rounded-full shrink-0",
                              isDone ? "bg-success" : isActive ? "bg-info" : "bg-warning",
                            )}
                          />
                          <span className="font-mono font-bold shrink-0 text-[9px]">
                            #{appt.tokenNo}
                          </span>
                          <span className="truncate">{appt.patientName}</span>
                        </div>
                      );
                    })}

                    {dayAppts.length > 2 && (
                      <div className="text-[9px] font-bold text-muted-foreground px-1 truncate">
                        +{dayAppts.length - 2} more
                      </div>
                    )}

                    {dayAppts.length === 0 && cell.isCurrentMonth && (
                      <div className="flex-1 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                        <span className="text-[10px] text-muted-foreground/60 font-medium">+ Add</span>
                      </div>
                    )}
                  </div>

                  {/* Cell Bottom Indicator */}
                  <div className="hidden sm:flex w-full items-center justify-end shrink-0">
                    <span className="text-[9px] text-muted-foreground/40 group-hover:text-muted-foreground/80 font-mono">
                      {isSelected ? "selected" : ""}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          </div>
        </Panel>
      )}

      {/* MODAL 1: Book New Appointment */}
      <BookAppointmentModal
        open={isBookModalOpen}
        initialDate={selectedDate}
        initialDoctorId={selectedDoctorId !== "all" ? selectedDoctorId : activeDoctors[0]?.id}
        doctors={activeDoctors}
        onClose={() => setIsBookModalOpen(false)}
        onSuccess={(tokenNo, docName, date, doctorId) => {
          setIsBookModalOpen(false);
          setSelectedDate(date);
          if (doctorId) setDesk({ doctorId, date });
          queryClient.invalidateQueries({ queryKey: ["appointments"] });
          void invalidateDeskQueries(queryClient);
          showToast(`Token #${tokenNo} booked for ${docName} on ${date}!`);
        }}
      />

      {/* MODAL 2: Reschedule Appointment */}
      {rescheduleItem && (
        <RescheduleAppointmentModal
          appointment={rescheduleItem}
          doctors={activeDoctors}
          onClose={() => setRescheduleItem(null)}
          onSuccess={(newDate, mode) => {
            setRescheduleItem(null);
            setSelectedDate(newDate);
            queryClient.invalidateQueries({ queryKey: ["appointments"] });
            void invalidateDeskQueries(queryClient);
            queryClient.invalidateQueries({ queryKey: ["patient-detail"] });
            showToast(
              mode === "next"
                ? `Next appointment booked for ${newDate}!`
                : `Appointment rescheduled to ${newDate} successfully!`,
            );
          }}
        />
      )}

      {historyItem && (
        <AppointmentHistoryModal appointment={historyItem} onClose={() => setHistoryItem(null)} />
      )}

      {/* MODAL 3: Cancel Appointment */}
      {cancelItem && (
        <CancelAppointmentModal
          appointment={cancelItem}
          onClose={() => setCancelItem(null)}
          onSuccess={() => {
            setCancelItem(null);
            queryClient.invalidateQueries({ queryKey: ["appointments"] });
            void invalidateDeskQueries(queryClient);
            showToast("Appointment cancelled. Next patients notified.");
          }}
        />
      )}
    </Page>
  );
}

// ------------------------------------------------------------------------------------------------
// Appointment Row
// ------------------------------------------------------------------------------------------------
function AppointmentTableRow({
  appointment,
  index,
  onReschedule,
  onHistory,
  onCancel,
  onSuccessAction: _onSuccessAction,
}: {
  appointment: AppointmentItem;
  index?: number;
  onReschedule: () => void;
  onHistory: () => void;
  onCancel: () => void;
  onSuccessAction: (msg: string) => void;
}) {
  const showNextAppointment = canBookNextAppointment(appointment.status);
  const showReschedule = canRescheduleAppointment(appointment.status);
  const revealed = useRevealedPhone(appointment.patientId);

  const estTimeFormatted = useMemo(() => {
    // Starting clinic standard 09:00 AM (540 mins) + estWaitMinutes
    const startMinutes = 9 * 60;
    const estMinutes = startMinutes + appointment.estWaitMinutes;
    return formatTimeFromMinutes(estMinutes);
  }, [appointment.estWaitMinutes]);

  const initials = useMemo(() => {
    const parts = appointment.patientName.trim().split(" ");
    if (parts.length >= 2) return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
    return appointment.patientName.slice(0, 2).toUpperCase();
  }, [appointment.patientName]);

  return (
    <tr className="hover:bg-muted/30 transition-colors">
      {/* Serial No. */}
      {index !== undefined && (
        <td className="hidden w-12 px-2 py-2 text-center font-mono text-xs font-bold text-muted-foreground sm:table-cell sm:px-3 sm:py-3.5">
          {index}
        </td>
      )}

      {/* Token & EST */}
      <td className="px-2 py-2 sm:px-4 sm:py-3.5 sm:px-5">
        <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
          <span className="rounded-lg border border-primary/20 bg-primary/10 px-1.5 py-0.5 font-mono text-xs font-bold text-primary sm:rounded-xl sm:px-2.5 sm:py-1 sm:text-sm">
            #{appointment.tokenNo}
          </span>
          <div>
            <p className="hidden font-semibold text-xs text-foreground sm:flex sm:items-center sm:gap-1">
              <Clock className="size-3 text-muted-foreground" />
              <span title="Estimated time">≈ {estTimeFormatted}</span>
            </p>
            <p className="hidden text-[10px] text-muted-foreground sm:block">
              {appointment.estWaitMinutes > 0 ? `+${appointment.estWaitMinutes}m queue time` : "First in chamber"}
            </p>
          </div>
        </div>
      </td>

      {/* Patient */}
      <td className="px-2 py-2 sm:px-4 sm:py-3.5">
        <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
          <div
            className={cn(
              "hidden size-9 shrink-0 place-items-center rounded-xl font-display text-xs font-bold ring-1 sm:grid",
              appointment.patientGender === "female"
                ? "bg-destructive/10 text-destructive ring-destructive/20"
                : appointment.patientGender === "male"
                ? "bg-info/10 text-info ring-info/20"
                : "bg-primary/10 text-primary ring-primary/20",
            )}
          >
            {initials}
          </div>
          <div className="min-w-0">
            <button
              type="button"
              onClick={onHistory}
              className="max-w-[120px] truncate text-left font-semibold text-xs text-foreground hover:text-primary hover:underline sm:max-w-[140px]"
              title="Open patient visits"
            >
              {appointment.patientName}
            </button>
            <div className="flex items-center gap-1 text-[11px] text-muted-foreground">
              {appointment.patientGender && <span className="capitalize">{appointment.patientGender} · </span>}
              <span>{appointment.patientAge ? `${appointment.patientAge}y` : "Age —"}</span>
            </div>
          </div>
        </div>
      </td>

      {/* Doctor */}
      <td className="hidden px-4 py-3.5 sm:table-cell">
        <div className="flex items-center gap-1.5">
          <Stethoscope className="size-3.5 text-primary shrink-0" />
          <span className="font-medium text-xs text-foreground truncate">{appointment.doctorName}</span>
        </div>
      </td>

      {/* Contact */}
      <td className="hidden px-4 py-3.5 md:table-cell">
        <div className="flex items-center gap-1.5">
          {revealed.phone ? (
            <>
              <span className="font-mono text-xs font-medium text-foreground">{revealed.phone}</span>
              <a
                href={`https://wa.me/${revealed.phone.replace(/\D/g, "")}`}
                target="_blank"
                rel="noopener noreferrer"
                className="size-6 grid place-items-center rounded-md bg-success/10 text-success hover:bg-success/20 transition-colors"
                title="Chat on WhatsApp"
              >
                <MessageSquare className="size-3" />
              </a>
            </>
          ) : (
            <>
              <span className="font-mono text-xs text-muted-foreground">{appointment.patientPhoneMasked}</span>
              <button
                type="button"
                onClick={() => revealed.reveal.mutate()}
                className="size-6 grid place-items-center rounded-md text-muted-foreground hover:bg-muted"
                title="Reveal phone"
              >
                <Lock className="size-3" />
              </button>
            </>
          )}
        </div>
      </td>

      {/* Source */}
      <td className="hidden px-4 py-3.5 md:table-cell">
        <span
          className={cn(
            "inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider",
            appointment.source === "walkin"
              ? "bg-warning/10 text-warning border border-warning/20"
              : appointment.source === "whatsapp"
              ? "bg-success/10 text-success border border-success/20"
              : "bg-info/10 text-info border border-info/20",
          )}
        >
          {appointment.source === "walkin" ? "Walk-in" : appointment.source === "whatsapp" ? "WhatsApp" : "Reception"}
        </span>
      </td>

      {/* Status */}
      <td className="px-2 py-2 sm:px-4 sm:py-3.5">
        <span
          className={cn(
            "inline-block rounded-md px-2 py-0.5 text-[11px] font-semibold capitalize",
            appointment.status === "done"
              ? "bg-success/10 text-success"
              : appointment.status === "in_consultation"
              ? "bg-info/10 text-info"
              : appointment.status === "arrived"
              ? "bg-warning/10 text-warning"
              :             appointment.status === "cancelled"
              ? "bg-destructive/10 text-destructive"
              : appointment.status === "rescheduled"
              ? "bg-primary/10 text-primary"
              : "bg-muted text-muted-foreground",
          )}
        >
          {appointment.status.replace("_", " ")}
        </span>
      </td>

      {/* Actions */}
      <td className="px-2 py-2 text-right sm:px-4 sm:py-3.5">
        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
          <button
            type="button"
            onClick={onHistory}
            className="inline-flex h-10 items-center gap-1 rounded-lg border border-border/80 bg-card px-2.5 text-[11px] font-semibold text-foreground transition-all hover:bg-muted"
            title="Appointment history for this number"
          >
            <History className="size-3.5 text-muted-foreground" />
            <span>History</span>
          </button>
          {showNextAppointment ? (
            <button
              type="button"
              onClick={onReschedule}
              className="inline-flex h-10 items-center gap-1 rounded-lg border border-primary/30 bg-primary/5 px-2.5 text-[11px] font-semibold text-primary transition-all hover:bg-primary/10"
              title="Book the patient's next visit — completed visit stays on record"
            >
              <CalendarPlus className="size-3.5" />
              <span>Next appointment</span>
            </button>
          ) : null}
          {showReschedule ? (
            <>
              <button
                type="button"
                onClick={onReschedule}
                className="inline-flex h-10 items-center gap-1 rounded-lg border border-border/80 bg-card px-2.5 text-[11px] font-semibold text-foreground transition-all hover:bg-muted"
                title={
                  appointment.status === "no_show"
                    ? "Move this missed visit to a new date"
                    : "Reschedule appointment"
                }
              >
                <RefreshCw className="size-3.5 text-muted-foreground" />
                <span>Reschedule</span>
              </button>
              {appointment.status !== "no_show" ? (
                <button
                  type="button"
                  onClick={onCancel}
                  className="grid size-10 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
                  title="Cancel booking"
                >
                  <X className="size-3.5" />
                </button>
              ) : null}
            </>
          ) : null}
        </div>
      </td>
    </tr>
  );
}

// ------------------------------------------------------------------------------------------------
// TIME HELPERS & SLOTS FOR START-TO-END APPOINTMENT BOOKING
// ------------------------------------------------------------------------------------------------
const TIME_OPTIONS = [
  "08:00 AM", "08:15 AM", "08:30 AM", "08:45 AM",
  "09:00 AM", "09:15 AM", "09:30 AM", "09:45 AM",
  "10:00 AM", "10:15 AM", "10:30 AM", "10:45 AM",
  "11:00 AM", "11:15 AM", "11:30 AM", "11:45 AM",
  "12:00 PM", "12:15 PM", "12:30 PM", "12:45 PM",
  "01:00 PM", "01:15 PM", "01:30 PM", "01:45 PM",
  "02:00 PM", "02:15 PM", "02:30 PM", "02:45 PM",
  "03:00 PM", "03:15 PM", "03:30 PM", "03:45 PM",
  "04:00 PM", "04:15 PM", "04:30 PM", "04:45 PM",
  "05:00 PM", "05:15 PM", "05:30 PM", "05:45 PM",
  "06:00 PM", "06:15 PM", "06:30 PM", "06:45 PM",
  "07:00 PM", "07:15 PM", "07:30 PM", "07:45 PM",
  "08:00 PM", "08:15 PM", "08:30 PM", "08:45 PM",
  "09:00 PM",
];

function parseTimeMinutes(str: string): number | null {
  if (!str) return null;
  const match = str.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
  if (!match) return null;
  let hours = parseInt(match[1], 10);
  const minutes = parseInt(match[2], 10);
  const period = match[3]?.toUpperCase();
  if (period === "PM" && hours < 12) hours += 12;
  if (period === "AM" && hours === 12) hours = 0;
  return hours * 60 + minutes;
}

function formatMinutesToTime(totalMinutes: number): string {
  const m = totalMinutes % 60;
  let h = Math.floor(totalMinutes / 60) % 24;
  const period = h >= 12 ? "PM" : "AM";
  if (h > 12) h -= 12;
  if (h === 0) h = 12;
  const hh = h < 10 ? `0${h}` : `${h}`;
  const mm = m < 10 ? `0${m}` : `${m}`;
  return `${hh}:${mm} ${period}`;
}

function parseSlotRange(slotStr: string): [number, number] | null {
  if (!slotStr) return null;
  const parts = slotStr.split("-").map((s) => s.trim());
  if (parts.length >= 2) {
    const start = parseTimeMinutes(parts[0]);
    const end = parseTimeMinutes(parts[1]);
    if (start !== null && end !== null) return [start, end];
  }
  const single = parseTimeMinutes(parts[0]);
  if (single !== null) return [single, single + 15];
  return null;
}

// ------------------------------------------------------------------------------------------------
// MODAL 1: Book New Appointment Modal (Start Time to End Time + Automated Conflict Engine)
// ------------------------------------------------------------------------------------------------
function BookAppointmentModal({
  open,
  initialDate,
  initialDoctorId,
  doctors,
  onClose,
  onSuccess,
}: {
  open: boolean;
  initialDate: string;
  initialDoctorId?: string;
  doctors: Doctor[];
  onClose: () => void;
  onSuccess: (tokenNo: number, doctorName: string, date: string, doctorId: string) => void;
}) {
  const session = useQuery(sessionQuery);
  const clinic = session.data?.clinic;
  const timezone = clinic?.timezone || "Asia/Kolkata";
  const phoneCountryCode = clinic?.phoneCountryCode || "+91";
  const dateFormat = clinic?.dateFormat || "DD/MM/YYYY";
  const today = getClinicToday(timezone);

  const [visitDate, setVisitDate] = useState(initialDate || today);
  const availableDoctors = useMemo(
    () => doctorsAvailableOnDate(doctors, visitDate),
    [doctors, visitDate],
  );
  const leaveDoctors = useMemo(
    () => doctorsOnLeaveOnDate(doctors, visitDate),
    [doctors, visitDate],
  );

  const [selectedDoctorId, setSelectedDoctorId] = useState(
    initialDoctorId && doctorsAvailableOnDate(doctors, initialDate || today).some((d) => d.id === initialDoctorId)
      ? initialDoctorId
      : doctorsAvailableOnDate(doctors, initialDate || today)[0]?.id || "",
  );
  const [startTime, setStartTime] = useState<string>("10:00 AM");
  const [endTime, setEndTime] = useState<string>("10:15 AM");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [gender, setGender] = useState<"male" | "female" | "other">("male");
  const [age, setAge] = useState("");
  const [phone, setPhone] = useState("");
  const [guardianName, setGuardianName] = useState("");
  const [selectedPatient, setSelectedPatient] = useState<PatientByPhone | null>(null);
  const selectedPatientId = selectedPatient?.id ?? null;
  const [error, setError] = useState<string | null>(null);
  const wasOpenRef = useRef(false);

  // Initialize only when the modal transitions closed → open (do not reset while open)
  useEffect(() => {
    const justOpened = open && !wasOpenRef.current;
    wasOpenRef.current = open;
    if (!justOpened) return;

    const nextDate = initialDate || today;
    setVisitDate(nextDate);
    const bookable = doctorsAvailableOnDate(doctors, nextDate);
    if (initialDoctorId && bookable.some((d) => d.id === initialDoctorId)) {
      setSelectedDoctorId(initialDoctorId);
    } else {
      setSelectedDoctorId(bookable[0]?.id || "");
    }
    setStartTime("10:00 AM");
    setEndTime("10:15 AM");
    setFirstName("");
    setLastName("");
    setGender("male");
    setAge("");
    setPhone("");
    setGuardianName("");
    setSelectedPatient(null);
    setError(null);
  }, [open, initialDoctorId, initialDate, doctors, today]);

  // Keep selection valid when leave filter / date changes — never force first doctor on user pick
  useEffect(() => {
    if (!open) return;
    setSelectedDoctorId((current) => {
      if (availableDoctors.length === 0) return "";
      if (current && availableDoctors.some((d) => d.id === current)) return current;
      return availableDoctors[0]?.id || "";
    });
  }, [open, availableDoctors]);

  // Current bookable doctor for selected visit date
  const currentDoctor = useMemo(
    () => availableDoctors.find((d) => d.id === selectedDoctorId) || availableDoctors[0],
    [availableDoctors, selectedDoctorId],
  );

  // Fetch all existing booked appointments for this doctor on visitDate (Conflict Engine)
  const dayAppointments = useQuery(
    appointmentsQuery({
      doctorId: selectedDoctorId,
      visitDate,
    }),
  );

  // Calculate parsed time range
  const startMin = useMemo(() => parseTimeMinutes(startTime) ?? 600, [startTime]);
  const endMin = useMemo(() => parseTimeMinutes(endTime) ?? 615, [endTime]);
  const durationMins = Math.max(0, endMin - startMin);

  // Real-time Automated Conflict Detection (Guarantees zero double-booking)
  const conflictInfo = useMemo(() => {
    if (!startTime || !endTime || endMin <= startMin) return null;
    const targetRange: [number, number] = [startMin, endMin];

    for (const appt of dayAppointments.data ?? []) {
      if (
        appt.status === "cancelled" ||
        appt.status === "rescheduled" ||
        appt.status === "no_show" ||
        !appt.timeSlot
      ) {
        continue;
      }
      const apptRange = parseSlotRange(appt.timeSlot);
      if (apptRange) {
        if (Math.max(targetRange[0], apptRange[0]) < Math.min(targetRange[1], apptRange[1])) {
          return {
            patientName: appt.patientName,
            tokenNo: appt.tokenNo,
            timeSlot: appt.timeSlot,
          };
        }
      }
    }
    return null;
  }, [startTime, endTime, startMin, endMin, dayAppointments.data]);

  // Same person already holding an open visit with this doctor on this date (matched by id when selected).
  const duplicateVisit = useMemo(() => {
    const open = (dayAppointments.data ?? [])
      .filter((appt) => appt.status === "booked" || appt.status === "arrived" || appt.status === "in_consultation")
      .map((appt) => ({ ...appt, phoneMasked: appt.patientPhoneMasked ?? null }));
    return findOpenVisitDuplicate(open, {
      selectedPatientId,
      cleanPhone: phone.replace(/\D/g, ""),
      firstName,
      lastName,
    });
  }, [dayAppointments.data, selectedPatientId, phone, firstName, lastName]);

  const mutation = useMutation({
    mutationFn: async () => {
      setError(null);
      const cleanPhone = phone.replace(/\D/g, "");
      if (cleanPhone.length < 10) {
        throw new Error("Please enter a valid 10-digit WhatsApp number");
      }
      if (!selectedPatientId || !selectedPatient) {
        throw new Error(
          "Only registered patients can book. Register the patient first, then select them here.",
        );
      }
      if (!firstName.trim()) throw new Error("First name is required");
      if (!selectedDoctorId) throw new Error("Please select a doctor to assign the appointment");
      if (!visitDate) throw new Error("Please select a visit date");
      if (endMin <= startMin) throw new Error("End time must be after start time");
      if (
        needsGuardianName({
          age,
          guardianName,
          onFileGuardianName: selectedPatient.guardianName,
        })
      ) {
        throw new Error(GUARDIAN_REQUIRED_MESSAGE);
      }

      // Strict Conflict Check: Same date and time cannot overlap for multiple patients
      if (conflictInfo) {
        throw new Error(
          `Conflict detected: Time ${startTime} to ${endTime} overlaps with an existing appointment (${conflictInfo.timeSlot} · Token #${conflictInfo.tokenNo} ${conflictInfo.patientName}). Same date and time cannot be double-booked.`,
        );
      }

      const finalTimeSlot = `${startTime} - ${endTime}`;

      const res = await bookAppointment({
        doctorId: selectedDoctorId,
        patientId: selectedPatientId,
        visitDate,
        timeSlot: finalTimeSlot,
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        gender,
        age: parseAgeYears(age),
        phone: cleanPhone,
        guardianName: guardianName.trim() || null,
        source: "web",
        consent: true,
      });

      return res;
    },
    onSuccess: (res) => {
      onSuccess(res.tokenNo, res.doctorName, res.visitDate, selectedDoctorId);
    },
    onError: (err: any) => {
      setError(err?.message || "Failed to book appointment. Check slot availability.");
    },
  });

  function handlePhoneChange(value: string) {
    const next = value.replace(/\D/g, "");
    setPhone(next);
    // A different number means a different family — drop any person picked from the old one.
    if (selectedPatient && next !== phone) {
      setSelectedPatient(null);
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
      setSelectedPatient(null);
      return;
    }
    const fields = prefillFromPatient(patient);
    setSelectedPatient(patient);
    setFirstName(fields.firstName);
    setLastName(fields.lastName);
    setGender(fields.gender);
    setAge(fields.age);
    setGuardianName(fields.guardianName);
  }

  const canSubmit =
    !mutation.isPending &&
    !conflictInfo &&
    endMin > startMin &&
    Boolean(selectedDoctorId) &&
    Boolean(selectedPatientId) &&
    availableDoctors.length > 0;

  return (
    <Modal
      open={open}
      title="Book Appointment"
      description="Select a registered patient, then pick doctor and slot. WhatsApp ticket goes out after booking."
      onClose={onClose}
      size="lg"
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-center text-[11px] text-muted-foreground sm:text-left">
            {conflictInfo
              ? "Choose a free slot to continue"
              : `${formatDateLabel(visitDate, dateFormat)} · ${startTime} – ${endTime}`}
          </p>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="ghost" onClick={onClose} className="h-10 text-xs font-semibold">
              Cancel
            </Button>
            <Button
              type="submit"
              form="book-appointment-form"
              disabled={!canSubmit}
              loading={mutation.isPending}
              loadingText="Booking…"
              className="h-10 min-w-[10.5rem] px-5 text-xs font-semibold"
            >
              Book Appointment
            </Button>
          </div>
        </div>
      }
    >
      <form
        id="book-appointment-form"
        onSubmit={(e) => {
          e.preventDefault();
          mutation.mutate();
        }}
        className="flex flex-col gap-4"
      >
        {error ? (
          <div className="flex items-start gap-2 rounded-xl border border-destructive/20 bg-destructive/10 p-3 text-xs text-destructive">
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            <span>{error}</span>
          </div>
        ) : null}

        {leaveDoctors.length > 0 ? (
          <div className="flex items-start gap-2 rounded-xl border border-warning/30 bg-warning/10 p-3 text-xs text-warning">
            <AlertCircle className="mt-0.5 size-4 shrink-0 text-warning" />
            <div className="min-w-0">
              <p className="font-semibold">
                {leaveDoctors.length === 1
                  ? `${leaveDoctors[0].name} is on leave for this date`
                  : `${leaveDoctors.length} doctors are on leave for this date`}
              </p>
              <p className="mt-0.5 text-[11px] text-warning/80">
                {leaveDoctors.length === 1
                  ? "They are hidden from the doctor list. Pick another doctor or date."
                  : `${leaveDoctors.map((d) => d.name).join(", ")} — hidden from the doctor list. Pick another doctor or date.`}
              </p>
            </div>
          </div>
        ) : null}

        <section className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 flex items-center justify-between text-xs font-semibold text-foreground">
              <span className="flex items-center gap-1.5">
                <Stethoscope className="size-3.5 text-primary" />
                Doctor *
              </span>
              <span className="text-[10px] font-normal text-muted-foreground">
                {availableDoctors.length === 0
                  ? "None on this date"
                  : availableDoctors.length === 1
                    ? "Assigned"
                    : `${availableDoctors.length} available`}
              </span>
            </label>

            {availableDoctors.length === 0 ? (
              <div className="flex h-10 items-center gap-2 rounded-xl border border-warning/30 bg-warning/10 px-3 text-xs font-semibold text-warning">
                <AlertCircle className="size-3.5 shrink-0" />
                All doctors are on leave for this date
              </div>
            ) : availableDoctors.length === 1 ? (
              <div className="flex h-10 items-center justify-between gap-2 rounded-xl border border-primary/25 bg-primary/5 px-3">
                <div className="flex min-w-0 items-center gap-2">
                  <div className="grid size-7 shrink-0 place-items-center rounded-lg bg-primary font-mono text-[10px] font-bold text-primary-foreground">
                    Dr
                  </div>
                  <div className="min-w-0 truncate">
                    <span className="text-xs font-semibold text-foreground">
                      {currentDoctor?.name || "Doctor"}
                    </span>
                    <span className="ml-1.5 rounded-md bg-primary/15 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                      {currentDoctor?.roomNumber ? `Chamber ${currentDoctor.roomNumber}` : "OPD"}
                    </span>
                  </div>
                </div>
                <CheckCircle2 className="size-4 shrink-0 text-primary" />
              </div>
            ) : (
              <select
                value={selectedDoctorId}
                onChange={(e) => setSelectedDoctorId(e.target.value)}
                className="field h-10 text-xs font-semibold text-foreground"
                aria-label="Select doctor"
              >
                {availableDoctors.map((doc) => (
                  <option key={doc.id} value={doc.id}>
                    {doc.name} — {doc.specialty || "OPD"}
                    {doc.roomNumber ? ` (Room ${doc.roomNumber})` : ""}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div>
            <label className="mb-1.5 flex items-center justify-between text-xs font-semibold text-foreground">
              <span className="flex items-center gap-1.5">
                <Calendar className="size-3.5 text-primary" />
                Visit date *
              </span>
              <span className="text-[10px] font-normal text-muted-foreground">
                {formatDateLabel(visitDate, dateFormat)}
              </span>
            </label>
            <input
              type="date"
              required
              min={today}
              aria-label="Visit date"
              value={visitDate}
              onChange={(e) => setVisitDate(e.target.value)}
              className="field h-10 text-xs font-semibold text-foreground"
            />
          </div>
        </section>

        <section className="flex flex-col gap-3 rounded-2xl border border-border/80 bg-muted/15 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Clock className="size-3.5 text-primary" />
              <span className="text-xs font-semibold text-foreground">Consultation time *</span>
            </div>
            <div className="flex items-center gap-1">
              {[15, 30, 45, 60].map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() => setEndTime(formatMinutesToTime(startMin + mins))}
                  className={cn(
                    "h-7 rounded-lg border px-2 text-[11px] font-semibold transition-colors",
                    durationMins === mins
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                >
                  {mins}m
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1.5 block text-[11px] font-semibold text-muted-foreground">Start</span>
              <select
                value={startTime}
                onChange={(e) => {
                  const newStart = e.target.value;
                  setStartTime(newStart);
                  const newStartMin = parseTimeMinutes(newStart) ?? 600;
                  const currentEndMin = parseTimeMinutes(endTime) ?? 615;
                  if (currentEndMin <= newStartMin) {
                    setEndTime(formatMinutesToTime(newStartMin + 15));
                  }
                }}
                className="field h-10 font-mono text-xs font-semibold text-foreground"
                aria-label="Start time"
              >
                {TIME_OPTIONS.map((time) => (
                  <option key={`start-${time}`} value={time}>
                    {time}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="mb-1.5 block text-[11px] font-semibold text-muted-foreground">End</span>
              <select
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="field h-10 font-mono text-xs font-semibold text-foreground"
                aria-label="End time"
              >
                {TIME_OPTIONS.filter((time) => (parseTimeMinutes(time) ?? 0) > startMin).map((time) => (
                  <option key={`end-${time}`} value={time}>
                    {time}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {endMin <= startMin ? (
            <div className="flex items-center gap-2 rounded-xl border border-warning/30 bg-warning/10 px-3 py-2 text-xs text-warning">
              <AlertCircle className="size-4 shrink-0 text-warning" />
              <span>End time must be after start time.</span>
            </div>
          ) : conflictInfo ? (
            <div className="flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              <AlertCircle className="mt-0.5 size-4 shrink-0 text-destructive" />
              <span>
                Slot overlaps <strong>{conflictInfo.timeSlot}</strong> ({conflictInfo.patientName} · Token #
                {conflictInfo.tokenNo}). Pick another time.
              </span>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-success/30 bg-success/10 px-3 py-2 text-xs text-success">
              <div className="flex items-center gap-1.5 font-medium">
                <CheckCircle2 className="size-3.5 shrink-0 text-success" />
                <span>
                  Available · <strong>{startTime} – {endTime}</strong> · {durationMins} mins
                </span>
              </div>
              <span className="rounded-md bg-success/20 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-success">
                Free slot
              </span>
            </div>
          )}
        </section>

        {duplicateVisit ? (
          <div className="flex items-start gap-2 rounded-xl border border-warning/30 bg-warning/10 p-3 text-xs text-warning">
            <AlertCircle className="mt-0.5 size-4 shrink-0 text-warning" />
            <span>
              <span className="font-semibold">{duplicateVisit.patientName}</span> already has an open visit with this
              doctor on this date (Token #{duplicateVisit.tokenNo}). Booking again will be rejected — finish or cancel
              it first.
            </span>
          </div>
        ) : null}

        <section className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <p className="sm:col-span-2 text-xs font-semibold text-foreground">Registered patient</p>
          <p className="sm:col-span-2 text-[11px] text-muted-foreground">
            Enter WhatsApp number, select the patient on file, then confirm details. New patients must be registered
            first (Patients → Register Patient or Walk-in).
          </p>

          <label className="label sm:col-span-2">
            <span className="flex items-center gap-1.5">
              <MessageCircle className="size-3 text-success" />
              {"WhatsApp (10 digits) *"}
            </span>
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-xs font-semibold text-muted-foreground">
                {phoneCountryCode}
              </span>
              <input
                type="tel"
                required
                maxLength={10}
                className="field h-10 pl-11 font-mono text-xs"
                placeholder={"9876543210"}
                inputMode="numeric"
                value={phone}
                onChange={(e) => handlePhoneChange(e.target.value)}
              />
            </div>
          </label>

          <WhatsAppTicketStatus className="sm:col-span-2" />

          <PhonePatientLookup
            className="sm:col-span-2"
            phone={phone}
            phoneCountryCode={phoneCountryCode}
            selectedPatientId={selectedPatientId}
            onSelect={handleLookupSelect}
            disabled={mutation.isPending}
            autoSelectSingle
            allowNewPerson={false}
          />

          {!selectedPatientId && phone.replace(/\D/g, "").length >= 10 ? (
            <div className="sm:col-span-2 flex items-start gap-2 rounded-xl border border-warning/30 bg-warning/10 px-3 py-2 text-xs text-warning">
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              <span>
                Select a registered patient above to book. Random details will not create a patient from this screen.
              </span>
            </div>
          ) : null}

          <label className="label">
            First name *
            <input
              type="text"
              required
              className="field h-10 text-xs"
              placeholder="e.g. Ramesh"
              value={firstName}
              onChange={(e) => handleNameChange("first", e.target.value)}
              readOnly={Boolean(selectedPatientId)}
            />
          </label>
          <label className="label">
            Last name
            <input
              type="text"
              className="field h-10 text-xs"
              placeholder="e.g. Patel"
              value={lastName}
              onChange={(e) => handleNameChange("last", e.target.value)}
              readOnly={Boolean(selectedPatientId)}
            />
          </label>

          <div>
            <span className="label mb-1.5 block">Gender *</span>
            <div className="grid grid-cols-3 gap-1.5">
              {(["male", "female", "other"] as const).map((g) => {
                const isSelected = gender === g;
                return (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setGender(g)}
                    disabled={Boolean(selectedPatientId)}
                    className={cn(
                      "h-10 rounded-xl border text-xs font-semibold capitalize transition-colors disabled:opacity-70",
                      isSelected
                        ? "border-primary bg-primary/10 text-primary ring-1 ring-primary"
                        : "border-border/70 bg-card text-muted-foreground hover:bg-muted hover:text-foreground",
                    )}
                  >
                    {g}
                  </button>
                );
              })}
            </div>
          </div>

          <label className="label">
            Age (years) *
            <input
              type="number"
              min="0"
              max="125"
              required
              className="field h-10 text-xs"
              placeholder="e.g. 35"
              value={age}
              onChange={(e) => setAge(e.target.value)}
            />
          </label>

          {isMinorAge(age) ? (
            <label className="label sm:col-span-2">
              Parent or guardian (required under 18) *
              <input
                type="text"
                className="field h-10 text-xs"
                placeholder="Parent or guardian name"
                value={guardianName}
                onChange={(e) => setGuardianName(e.target.value)}
                required
                aria-required
              />
            </label>
          ) : (
            <label className="label sm:col-span-2">
              Guardian / caregiver (optional)
              <input
                type="text"
                className="field h-10 text-xs"
                placeholder="If elderly or needs a caregiver"
                value={guardianName}
                onChange={(e) => setGuardianName(e.target.value)}
              />
            </label>
          )}
        </section>
      </form>
    </Modal>
  );
}

function visitLogLine(visit: PatientVisit) {
  const bits = [
    visit.timeSlot || null,
    visit.source === "walkin" ? "Walk-in" : visit.source === "whatsapp" ? "WhatsApp" : visit.source === "web" ? "Reception" : null,
    visit.paymentStatus || null,
    visit.consultationFee != null ? `₹${visit.consultationFee}` : null,
  ].filter(Boolean);
  const moved = visit.rescheduledToDate
    ? `Moved to ${visit.rescheduledToDate}${visit.rescheduledToToken ? ` · #${visit.rescheduledToToken}` : ""}`
    : visit.rescheduledFromDate
      ? `Moved from ${visit.rescheduledFromDate}${visit.rescheduledFromToken ? ` · #${visit.rescheduledFromToken}` : ""}`
      : null;
  return [moved, bits.join(" · ")].filter(Boolean).join(" · ");
}

function AppointmentHistoryModal({
  appointment,
  onClose,
}: {
  appointment: AppointmentItem;
  onClose: () => void;
}) {
  const detail = useQuery(patientDetailQuery(appointment.patientId));
  const visits = detail.data?.visits ?? [];
  const mixedPeople = hasHouseholdVisits(visits, appointment.patientId);

  return (
    <Modal
      open
      title="Appointment history"
      description={`Every visit saved on ${appointment.patientPhoneMasked || "this number"}.`}
      onClose={onClose}
      size="lg"
    >
      <div className="mt-1 flex flex-col gap-3">
        <div className="rounded-2xl border border-border/70 bg-muted/20 p-3.5">
          <p className="text-sm font-bold text-foreground">{appointment.patientName}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {appointment.patientPhoneMasked} · same mobile number, including older bookings
          </p>
        </div>
        {mixedPeople ? (
          <p className="rounded-xl border border-amber-200/80 bg-amber-50 px-3 py-2 text-[11px] font-medium text-amber-900 dark:border-amber-900/40 dark:bg-amber-950/40 dark:text-amber-100">
            Shared mobile — other people on this number are labelled by name below.
          </p>
        ) : null}
        {detail.isPending ? (
          <Skeleton className="h-24 rounded-2xl" />
        ) : visits.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-border/80 p-6 text-center text-xs text-muted-foreground">
            No visits are saved for this number yet.
          </p>
        ) : (
          <div className="max-h-[50vh] overflow-auto rounded-2xl border border-border/70">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-muted/70 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="px-3 py-2">Date</th>
                  <th className="px-3 py-2">Doctor</th>
                  <th className="px-3 py-2">Token</th>
                  <th className="px-3 py-2 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {visits.map((visit, index) => (
                  <tr key={`${visit.visitDate}-${visit.tokenNo}-${index}`}>
                    <td className="px-3 py-2.5 font-mono text-muted-foreground">
                      <div>{visit.visitDate}</div>
                      {mixedPeople &&
                      visit.patientName &&
                      (visit.patientId ?? appointment.patientId) !== appointment.patientId ? (
                        <p className="mt-0.5 font-sans text-[11px] font-semibold text-foreground">
                          {visit.patientName}
                          <span className="ml-1 font-medium text-muted-foreground">(same number)</span>
                        </p>
                      ) : null}
                      {visitLogLine(visit) ? (
                        <p className="mt-0.5 max-w-[240px] font-sans text-[10px] font-medium normal-case tracking-normal">
                          {visitLogLine(visit)}
                        </p>
                      ) : null}
                    </td>
                    <td className="px-3 py-2.5 font-medium text-foreground">{visit.doctorName || "Doctor"}</td>
                    <td className="px-3 py-2.5 font-mono font-bold">#{visit.tokenNo}</td>
                    <td className="px-3 py-2.5 text-right capitalize">{visit.status.replaceAll("_", " ")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="flex justify-end border-t border-border/60 pt-3">
          <Button type="button" variant="ghost" onClick={onClose} className="h-10 text-xs font-semibold">
            Close
          </Button>
        </div>
      </div>
    </Modal>
  );
}

function canRescheduleAppointment(status: string) {
  // Done visits use "Next appointment" (new booking). Do not move/cancel a completed visit.
  return status === "booked" || status === "arrived" || status === "in_consultation" || status === "no_show";
}

function canBookNextAppointment(status: string) {
  return status === "done";
}

// ------------------------------------------------------------------------------------------------
// MODAL 2: Reschedule / Next Appointment Modal
// ------------------------------------------------------------------------------------------------
function RescheduleAppointmentModal({
  appointment,
  doctors: _doctors,
  onClose,
  onSuccess,
}: {
  appointment: AppointmentItem;
  doctors: Doctor[];
  onClose: () => void;
  onSuccess: (newDate: string, mode: "reschedule" | "next") => void;
}) {
  const session = useQuery(sessionQuery);
  const clinic = session.data?.clinic;
  const timezone = clinic?.timezone || "Asia/Kolkata";
  const today = getClinicToday(timezone);
  const isNextVisit = appointment.status === "done";
  const priorSlot = appointment.timeSlot ? parseSlotRange(appointment.timeSlot) : null;
  const [newDate, setNewDate] = useState(today);
  const [startTime, setStartTime] = useState(
    priorSlot ? formatMinutesToTime(priorSlot[0]) : "10:00 AM",
  );
  const [endTime, setEndTime] = useState(
    priorSlot ? formatMinutesToTime(priorSlot[1]) : "10:15 AM",
  );
  const [error, setError] = useState<string | null>(null);
  const closedVisit =
    appointment.status === "cancelled" || appointment.status === "rescheduled";

  const availableSlots = useQuery(doctorAvailableDaysQuery(appointment.doctorId));
  const history = useQuery(patientDetailQuery(appointment.patientId));
  const dayAppointments = useQuery({
    ...appointmentsQuery({ doctorId: appointment.doctorId, visitDate: newDate }),
    enabled: Boolean(appointment.doctorId && newDate),
  });

  const startMin = useMemo(() => parseTimeMinutes(startTime) ?? 600, [startTime]);
  const endMin = useMemo(() => parseTimeMinutes(endTime) ?? 615, [endTime]);
  const durationMins = Math.max(0, endMin - startMin);
  const finalTimeSlot = `${startTime} - ${endTime}`;

  const conflictInfo = useMemo(() => {
    if (!startTime || !endTime || endMin <= startMin) return null;
    const rows = dayAppointments.data ?? [];
    for (const appt of rows) {
      if (
        appt.id === appointment.id ||
        appt.status === "cancelled" ||
        appt.status === "rescheduled" ||
        appt.status === "no_show" ||
        !appt.timeSlot
      ) {
        continue;
      }
      const apptRange = parseSlotRange(appt.timeSlot);
      if (!apptRange) continue;
      if (startMin < apptRange[1] && endMin > apptRange[0]) {
        return {
          timeSlot: appt.timeSlot,
          tokenNo: appt.tokenNo,
          patientName: appt.patientName,
        };
      }
    }
    return null;
  }, [appointment.id, dayAppointments.data, endMin, endTime, startMin, startTime]);

  const mutation = useMutation({
    mutationFn: async () => {
      setError(null);
      if (closedVisit) {
        throw new Error("This visit is closed and cannot be moved. Book a new appointment instead.");
      }
      if (!newDate) throw new Error("Please select a valid date");
      if (newDate < today) throw new Error("Choose today or a future date");
      if (endMin <= startMin) throw new Error("End time must be after start time");
      if (conflictInfo) {
        throw new Error(
          `Slot overlaps ${conflictInfo.timeSlot} (${conflictInfo.patientName} · Token #${conflictInfo.tokenNo}). Pick another time.`,
        );
      }

      if (isNextVisit) {
        // Completed visits stay on record — book a fresh next appointment with a chosen slot.
        const revealed = await revealPatient(appointment.patientId);
        const phone = revealed.phone.replace(/\D/g, "");
        if (phone.length < 10) {
          throw new Error("Could not load patient phone to book the next visit.");
        }
        const nameParts = appointment.patientName.trim().split(/\s+/);
        const firstName =
          appointment.patientFirstName?.trim() || nameParts[0] || appointment.patientName;
        const lastName =
          appointment.patientLastName?.trim() ||
          (nameParts.length > 1 ? nameParts.slice(1).join(" ") : "");
        await bookAppointment({
          doctorId: appointment.doctorId,
          patientId: appointment.patientId,
          visitDate: newDate,
          firstName,
          lastName,
          gender: appointment.patientGender ?? null,
          phone,
          age: appointment.patientAge ?? null,
          source: "web",
          consent: true,
          timeSlot: finalTimeSlot,
        });
        return { date: newDate, mode: "next" as const };
      }

      await rescheduleAppointment(appointment.id, newDate, finalTimeSlot);
      return { date: newDate, mode: "reschedule" as const };
    },
    onSuccess: (result) => {
      onSuccess(result.date, result.mode);
    },
    onError: (err: any) => {
      setError(
        err?.message ||
          (isNextVisit
            ? "Failed to book next appointment. Doctor may be unavailable."
            : "Failed to reschedule. Doctor may be unavailable."),
      );
    },
  });

  const canSubmit =
    !closedVisit && !mutation.isPending && endMin > startMin && !conflictInfo && Boolean(newDate);

  return (
    <Modal
      open={true}
      title={isNextVisit ? "Book Next Appointment" : "Reschedule Appointment"}
      description={
        isNextVisit
          ? `Schedule the next visit for "${appointment.patientName}" with ${appointment.doctorName}. The completed visit stays on record.`
          : `Move appointment for "${appointment.patientName}" with ${appointment.doctorName}.`
      }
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
            <AlertCircle className="size-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="rounded-2xl border border-border/70 bg-muted/20 p-3.5 flex items-center justify-between gap-3 text-xs">
          <div className="min-w-0">
            <p className="font-bold text-foreground text-sm">{appointment.patientName}</p>
            <p className="text-muted-foreground mt-0.5">
              Token #{appointment.tokenNo} · {appointment.visitDate} ·{" "}
              <span className="capitalize">{appointment.status.replaceAll("_", " ")}</span>
              {appointment.timeSlot ? ` · ${appointment.timeSlot}` : ""}
            </p>
          </div>
          <span className="shrink-0 rounded-full bg-primary/10 border border-primary/20 px-2.5 py-1 text-[11px] font-bold text-primary">
            {appointment.doctorName}
          </span>
        </div>

        {appointment.status === "no_show" ? (
          <p className="rounded-xl border border-warning/30 bg-warning/10 px-3 py-2 text-xs text-warning">
            This visit was marked no-show. Confirming moves the patient to a new date with a fresh token.
          </p>
        ) : null}

        {isNextVisit ? (
          <p className="rounded-xl border border-success/30 bg-success/10 px-3 py-2 text-xs text-success">
            This visit is already done. Booking a next appointment keeps the completed visit on the patient history
            and issues a new token for the selected date.
          </p>
        ) : null}

        {closedVisit ? (
          <p className="rounded-xl border border-destructive/20 bg-destructive/10 px-3 py-2 text-xs text-destructive">
            This visit is closed and cannot be moved.
          </p>
        ) : null}

        {history.data && history.data.visits.length > 0 && (
          <div className="max-h-36 overflow-auto rounded-2xl border border-border/70">
            {history.data.visits.slice(0, 6).map((visit, index) => (
              <div key={`${visit.visitDate}-${visit.tokenNo}-${index}`} className="flex items-start justify-between gap-3 border-b border-border/50 px-3 py-2 text-xs last:border-0">
                <div>
                  <p className="font-semibold text-foreground">{visit.visitDate} · #{visit.tokenNo}</p>
                  <p className="text-[10px] text-muted-foreground">{visitLogLine(visit) || visit.doctorName}</p>
                </div>
                <span className="capitalize text-muted-foreground">{visit.status.replaceAll("_", " ")}</span>
              </div>
            ))}
          </div>
        )}

        <div>
          <label className="text-xs font-semibold text-foreground mb-1 block">
            {isNextVisit ? "Next visit date *" : "Select new visit date *"}
          </label>
          <input
            type="date"
            required
            min={today}
            aria-label={isNextVisit ? "Next visit date" : "New visit date"}
            value={newDate}
            onChange={(e) => setNewDate(e.target.value)}
            className="field h-10 text-sm bg-card"
          />
        </div>

        {availableSlots.data && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {availableSlots.data.slice(0, 5).map((s) => (
              <button
                key={s.date}
                type="button"
                onClick={() => setNewDate(s.date)}
                className={cn(
                  "px-2.5 py-1 rounded-xl text-xs font-semibold border flex items-center gap-1",
                  s.date === newDate
                    ? "bg-primary text-primary-foreground border-primary"
                    : "border-border/80 bg-card hover:bg-muted text-muted-foreground",
                )}
              >
                <span>{s.date}</span>
                <span className="text-[10px] opacity-80">({s.remaining} left)</span>
              </button>
            ))}
          </div>
        )}

        <section className="rounded-2xl border border-border/70 bg-card p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Clock className="size-3.5 text-primary" />
              <span className="text-xs font-semibold text-foreground">Consultation time *</span>
            </div>
            <div className="flex items-center gap-1">
              {[15, 30, 45, 60].map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() => setEndTime(formatMinutesToTime(startMin + mins))}
                  className={cn(
                    "h-7 rounded-lg border px-2 text-[11px] font-semibold transition-colors",
                    durationMins === mins
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                >
                  {mins}m
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1.5 block text-[11px] font-semibold text-muted-foreground">Start</span>
              <select
                value={startTime}
                onChange={(e) => {
                  const nextStart = e.target.value;
                  setStartTime(nextStart);
                  const nextStartMin = parseTimeMinutes(nextStart) ?? 600;
                  const currentEndMin = parseTimeMinutes(endTime) ?? 615;
                  if (currentEndMin <= nextStartMin) {
                    setEndTime(formatMinutesToTime(nextStartMin + 15));
                  }
                }}
                className="field h-10 font-mono text-xs font-semibold text-foreground"
                aria-label="Start time"
              >
                {TIME_OPTIONS.map((time) => (
                  <option key={`reschedule-start-${time}`} value={time}>
                    {time}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="mb-1.5 block text-[11px] font-semibold text-muted-foreground">End</span>
              <select
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="field h-10 font-mono text-xs font-semibold text-foreground"
                aria-label="End time"
              >
                {TIME_OPTIONS.filter((time) => (parseTimeMinutes(time) ?? 0) > startMin).map((time) => (
                  <option key={`reschedule-end-${time}`} value={time}>
                    {time}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {endMin <= startMin ? (
            <div className="flex items-center gap-2 rounded-xl border border-warning/30 bg-warning/10 px-3 py-2 text-xs text-warning">
              <AlertCircle className="size-4 shrink-0 text-warning" />
              <span>End time must be after start time.</span>
            </div>
          ) : conflictInfo ? (
            <div className="flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              <AlertCircle className="mt-0.5 size-4 shrink-0 text-destructive" />
              <span>
                Slot overlaps <strong>{conflictInfo.timeSlot}</strong> ({conflictInfo.patientName} · Token #
                {conflictInfo.tokenNo}). Pick another time.
              </span>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-success/30 bg-success/10 px-3 py-2 text-xs text-success">
              <div className="flex items-center gap-1.5 font-medium">
                <CheckCircle2 className="size-3.5 shrink-0 text-success" />
                <span>
                  Available · <strong>{startTime} – {endTime}</strong> · {durationMins} mins
                </span>
              </div>
              <span className="rounded-md bg-success/20 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-success">
                Free slot
              </span>
            </div>
          )}
        </section>

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 border-t border-border/60 pt-3">
          <Button type="button" variant="ghost" onClick={onClose} className="h-10 text-xs font-semibold">
            {isNextVisit ? "Not now" : "Keep Existing Date"}
          </Button>
          <Button
            type="submit"
            disabled={!canSubmit}
            loading={mutation.isPending}
            loadingText={isNextVisit ? "Booking…" : "Rescheduling…"}
            className="h-10 px-5 text-xs font-semibold bg-primary text-primary-foreground hover:bg-primary/90 shadow-sm"
          >
            {isNextVisit ? "Book Next Appointment" : "Confirm New Date"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

// ------------------------------------------------------------------------------------------------
// MODAL 3: Cancel Appointment Modal
// ------------------------------------------------------------------------------------------------
function CancelAppointmentModal({
  appointment,
  onClose,
  onSuccess,
}: {
  appointment: AppointmentItem;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const mutation = useMutation({
    mutationFn: () => cancelAppointment(appointment.id),
    onSuccess: () => onSuccess(),
  });

  return (
    <Modal
      open={true}
      title="Cancel Appointment?"
      description={`Are you sure you want to cancel the booking for "${appointment.patientName}"?`}
      onClose={onClose}
      size="md"
    >
      <div className="flex flex-col gap-4 mt-2">
        <div className="rounded-2xl border border-destructive/20 bg-destructive/10 p-3.5 text-xs text-destructive">
          <p className="font-semibold">Patient will be notified via WhatsApp</p>
          <p className="mt-1 opacity-90">
            Token #{appointment.tokenNo} for {appointment.doctorName} on {appointment.visitDate} will be cancelled.
          </p>
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row sm:justify-end border-t border-border/50 pt-3">
          <Button className="action w-full sm:w-fit" type="button" variant="ghost" onClick={onClose}>
            Keep Appointment
          </Button>
          <Button
            className="action w-full sm:w-fit font-semibold bg-destructive hover:bg-destructive/90 text-destructive-foreground shadow-sm"
            type="button"
            loading={mutation.isPending}
            loadingText="Cancelling…"
            onClick={() => mutation.mutate()}
          >
            Confirm Cancellation
          </Button>
        </div>
      </div>
    </Modal>
  );
}
