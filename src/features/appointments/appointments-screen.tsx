"use client";

import { usePreload } from "@/lib/use-preload";
import { Select } from "@/components/ui/select";
import dynamic from "next/dynamic";

import { sessionQuery } from "@/api/auth/auth.api";
import { canUse } from "@/lib/permissions";
import { useDesk } from "@/api/desk/desk";
import { invalidateDeskQueries } from "@/api/desk/invalidate";
import { doctorsQuery } from "@/api/doctors/doctors.api";
import { appointmentsQuery, type AppointmentItem } from "@/api/appointments/appointments.api";
import { Page, Panel } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toaster";
import { ListToolbar } from "@/components/ui/list-toolbar";
import { PaginationBar } from "@/components/ui/pagination-bar";
import { Skeleton } from "@/components/ui/skeleton";
import { useClinicToday } from "@/lib/clinic-clock";
import { addDays, formatDateLabel } from "@/lib/dates";
import { useIsMobile } from "@/lib/use-is-mobile";
import { cn } from "@/lib/utils";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Calendar, CalendarDays, CalendarPlus, ChevronLeft, ChevronRight, Stethoscope, Users } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { StatusFilter, monthNames } from "./appointment-helpers";
import { AppointmentCardRow, AppointmentTableRow, statusMeta } from "./components/appointment-table-row";

// Opened on demand: loaded when first shown, not with the page.
const BookAppointmentModal = dynamic(() => import("./components/book-appointment-modal").then((mod) => mod.BookAppointmentModal), { ssr: false });
const RescheduleAppointmentModal = dynamic(() => import("./components/reschedule-appointment-modal").then((mod) => mod.RescheduleAppointmentModal), { ssr: false });
const AppointmentHistoryModal = dynamic(() => import("./components/appointment-history-modal").then((mod) => mod.AppointmentHistoryModal), { ssr: false });
const CancelAppointmentModal = dynamic(() => import("./components/cancel-appointment-modal").then((mod) => mod.CancelAppointmentModal), { ssr: false });

/** The pop-ups above, fetched while the page is idle so the first tap opens at once. */
const loadPopups = () =>
  Promise.all([
    import("./components/book-appointment-modal"),
    import("./components/reschedule-appointment-modal"),
    import("./components/appointment-history-modal"),
    import("./components/cancel-appointment-modal"),
  ]);

export function AppointmentsScreen() {
  usePreload(loadPopups);
  const queryClient = useQueryClient();
  const { setDesk } = useDesk();
  const session = useQuery(sessionQuery);
  const doctors = useQuery(doctorsQuery);
  // "doctorId:date" for every doctor's leave day, to tag the visits still open on them.
  const leaveDays = new Set((doctors.data ?? []).flatMap((doctor) => doctor.leaves.map((leave) => `${doctor.id}:${leave.leaveDate.slice(0, 10)}`)));
  const onLeave = (appt: { doctorId: string; visitDate: string; status: string }) =>
    ["booked", "arrived", "in_consultation"].includes(appt.status) && leaveDays.has(`${appt.doctorId}:${appt.visitDate.slice(0, 10)}`);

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
  const [doctorFilter, setSelectedDoctorId] = useState("all");
  const ownDoctor = session.data?.role === "doctor";
  const ownId = ownDoctor ? session.data?.doctorId : undefined;
  const selectedDoctorId = ownDoctor ? ownId || "none" : doctorFilter;
  const filteredByDoctor = !ownDoctor && doctorFilter !== "all";
  const canViewHistory = canUse(session.data, "patients");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  // How the visit was booked: walk-in at the desk, WhatsApp, or the QR / online page.
  const [sourceFilter, setSourceFilter] = useState<"all" | "walkin" | "whatsapp" | "web">("all");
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
  // "Next appointment" on a visit that is still booked: a further booking, not a move.
  const [bookNextFor, setBookNextFor] = useState(false);
  const [historyItem, setHistoryItem] = useState<AppointmentItem | null>(null);
  const [cancelItem, setCancelItem] = useState<AppointmentItem | null>(null);
  const showToast = (message: string) => toast.success(message);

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
    if (sourceFilter !== "all") {
      result = result.filter((a) => a.source === sourceFilter);
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      result = result.filter(
        (a) =>
          a.patientName.toLowerCase().includes(q) ||
          a.caseId?.toLowerCase().includes(q) ||
          (a.patientPhoneMasked ? a.patientPhoneMasked.toLowerCase().includes(q) : false) ||
          String(a.tokenNo).includes(q) ||
          a.doctorName.toLowerCase().includes(q),
      );
    }
    return result;
  }, [deskRows, statusFilter, sourceFilter, searchQuery]);

  // KPIs for the selected date
  const stats = useMemo(() => {
    const total = deskRows.length;
    const booked = deskRows.filter((r) => r.status === "booked").length;
    const active = deskRows.filter((r) => r.status === "arrived" || r.status === "in_consultation").length;
    const completed = deskRows.filter((r) => r.status === "done").length;
    const bySource = (source: "walkin" | "whatsapp" | "web") => deskRows.filter((r) => r.source === source).length;
    return { total, booked, active, completed, walkin: bySource("walkin"), whatsapp: bySource("whatsapp"), web: bySource("web") };
  }, [deskRows]);

  const [viewMode, setViewMode] = useState<"calendar" | "table">("table");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Reset pagination on filter or date change
  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, statusFilter, sourceFilter, selectedDate, selectedDoctorId, pageSize]);

  // Active doctors list
  const activeDoctors = useMemo(() => (doctors.data ?? []).filter(d =>
    d.isActive && (!ownDoctor || d.id === ownId)), [doctors.data, ownDoctor, ownId]);

  // Pagination calculation
  const totalFiltered = filteredAppointments.length;
  const totalPages = Math.max(1, Math.ceil(totalFiltered / pageSize));
  const page = Math.min(currentPage, totalPages);
  const startIndex = (page - 1) * pageSize;
  const endIndex = Math.min(startIndex + pageSize, totalFiltered);

  const paginatedAppointments = useMemo(() => {
    return filteredAppointments.slice(startIndex, endIndex);
  }, [filteredAppointments, startIndex, endIndex]);

  // A new or moved token may be several pages into the day. Wait for the
  // refreshed list and navigate by visit id, since each doctor has a token #1.
  const [revealId, setRevealId] = useState<string | null>(null);
  const directory = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!revealId) return;
    const index = filteredAppointments.findIndex(row => row.id === revealId);
    if (index < 0) return;
    const target = Math.floor(index / pageSize) + 1;
    if (page !== target) {
      setCurrentPage(target);
      return;
    }
    const row = Array.from(directory.current?.querySelectorAll<HTMLElement>("[data-visit-id]") ?? [])
      .find(item => item.dataset.visitId === revealId && item.getClientRects().length);
    if (!row) return;
    row.scrollIntoView({ block: "center", inline: "nearest" });
    setRevealId(null);
  }, [revealId, filteredAppointments, page, pageSize, appointments.isFetching]);

  const rowHandlers = (appt: AppointmentItem) => ({
    onReschedule: () => setRescheduleItem(appt),
    onBookNext: () => {
      setBookNextFor(true);
      setRescheduleItem(appt);
    },
    onHistory: canViewHistory ? () => setHistoryItem(appt) : undefined,
    onCancel: () => setCancelItem(appt),
  });

  const pageNumbers = useMemo(() => {
    const pages: number[] = [];
    const maxButtons = 5;
    let startPage = Math.max(1, page - 2);
    const endPage = Math.min(totalPages, startPage + maxButtons - 1);
    if (endPage - startPage < maxButtons - 1) {
      startPage = Math.max(1, endPage - maxButtons + 1);
    }
    for (let p = startPage; p <= endPage; p++) {
      pages.push(p);
    }
    return pages;
  }, [page, totalPages]);

  const dayWord = selectedDate === todayStr ? "Today" : selectedDate === addDays(todayStr, 1) ? "Tomorrow" : selectedDate === addDays(todayStr, -1) ? "Yesterday" : null;
  const dayLabel = formatDateLabel(selectedDate, dateFormat);
  const dateInput = useRef<HTMLInputElement>(null);
  const mobile = useIsMobile();
  const oneDoctor = selectedDoctorId !== "all" || activeDoctors.length <= 1;
  const filtersOn = (statusFilter !== "all" ? 1 : 0) + (sourceFilter !== "all" ? 1 : 0) + (filteredByDoctor ? 1 : 0) + (searchQuery.trim() ? 1 : 0);
  const clearFilters = () => {
    setStatusFilter("all");
    setSourceFilter("all");
    setSelectedDoctorId("all");
    setSearchQuery("");
  };
  const openDay = (dateStr: string) => {
    setSelectedDate(dateStr);
    setViewYearMonth({year: Number(dateStr.slice(0, 4)), month: Number(dateStr.slice(5, 7))});
    setViewMode("table");
  };

  const statusTabs = (
    [
      { value: "all", label: "All", count: deskRows.length },
      { value: "booked", label: "Booked", count: stats.booked },
      { value: "arrived", label: "Arrived", count: deskRows.filter((r) => r.status === "arrived").length },
      { value: "in_consultation", label: "With doctor", count: deskRows.filter((r) => r.status === "in_consultation").length },
      { value: "done", label: "Done", count: stats.completed },
      { value: "no_show", label: "Missed", count: deskRows.filter((r) => r.status === "no_show").length },
      { value: "cancelled", label: "Cancelled", count: deskRows.filter((r) => r.status === "cancelled").length },
    ] as const
  ).filter((tab) => tab.value === "all" || tab.count > 0 || tab.value === statusFilter);

  const dayNavigator = (
    <div className="flex items-center gap-1">
      <button type="button" onClick={() => setSelectedDate(addDays(selectedDate, -1))} className="grid size-9 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Previous day">
        <ChevronLeft className="size-4" />
      </button>
      <div className="relative">
        <button
          type="button"
          onClick={() => {
            const input = dateInput.current;
            if (!input) return;
            try {
              input.showPicker();
            } catch {
              input.focus();
            }
          }}
          className="flex h-9 items-center gap-2 rounded-lg px-2 text-left hover:bg-muted"
          aria-label={`Pick a day, showing ${dayLabel}`}
        >
          <CalendarDays className="hidden size-4 text-primary sm:block" />
          <span className="text-[15px] font-semibold whitespace-nowrap text-foreground">
            {dayWord ? <span className="sm:hidden">{dayWord}, {dayLabel.replace(/^\w+,\s*/, "")}</span> : null}
            <span className={cn(dayWord && "hidden sm:inline")}>
              {dayWord ? `${dayWord} · ` : ""}
              <span className={cn(dayWord && "font-medium text-muted-foreground")}>{dayLabel}</span>
            </span>
          </span>
        </button>
        <input
          ref={dateInput}
          type="date"
          value={selectedDate}
          onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
          className="pointer-events-none absolute inset-x-0 bottom-0 h-0 opacity-0"
          tabIndex={-1}
          aria-label="Select date"
        />
      </div>
      <button type="button" onClick={() => setSelectedDate(addDays(selectedDate, 1))} className="grid size-9 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Next day">
        <ChevronRight className="size-4" />
      </button>
      {selectedDate !== todayStr ? (
        <button type="button" onClick={handleToday} className="h-8 rounded-lg px-2.5 text-[13px] font-semibold text-primary hover:bg-primary/8">
          Today
        </button>
      ) : null}
    </div>
  );

  const viewSwitch = (
    <div className="inline-flex shrink-0 items-center rounded-lg bg-muted/60 p-0.5" role="group" aria-label="View">
      {(
        [
          { mode: "table", label: "Day list", short: "Day", icon: Users },
          { mode: "calendar", label: "Month", short: "Month", icon: CalendarDays },
        ] as const
      ).map(({ mode, label, short, icon: Icon }) => (
        <button
          key={mode}
          type="button"
          onClick={() => setViewMode(mode)}
          aria-label={mode === "table" ? "Table view" : "Calendar view"}
          aria-pressed={viewMode === mode}
          className={cn(
            "flex h-8 items-center gap-1.5 rounded-md px-2.5 text-[13px] font-semibold transition-colors",
            viewMode === mode ? "bg-card text-foreground shadow-2xs" : "text-muted-foreground hover:text-foreground",
          )}
        >
          <Icon className="size-3.5" />
          <span className="hidden lg:inline">{label}</span>
          <span className="sr-only lg:hidden">{short}</span>
        </button>
      ))}
    </div>
  );

  const bookButton = (where: "header" | "toolbar") => (
    <Button
      size="sm"
      onClick={() => setIsBookModalOpen(true)}
      aria-label="Book appointment"
      disabled={!activeDoctors.length}
      className={cn(
        "h-9 shrink-0 gap-1.5 rounded-lg px-2.5 text-[13px] font-semibold shadow-brand lg:px-3",
        // On a phone the day list puts it beside the search, so the header stays one line.
        where === "header" && viewMode === "table" && "hidden sm:inline-flex",
        where === "toolbar" && "size-[42px] p-0",
      )}
    >
      <CalendarPlus className="size-4" />
      {where === "header" ? <span className="hidden lg:inline">Book appointment</span> : null}
    </Button>
  );

  const doctorSelect = (
    <Select variant="pill" icon={<Stethoscope className="size-3.5 shrink-0 text-primary" />} value={selectedDoctorId} onChange={(e) => setSelectedDoctorId(e.target.value)} aria-label="Filter by doctor">
      <option value="all">All doctors</option>
      {activeDoctors.map((doc) => (
        <option key={doc.id} value={doc.id}>
          {doc.name}
        </option>
      ))}
    </Select>
  );

  return (
    <Page className="h-full max-h-full flex flex-col min-h-0 overflow-hidden">
      <h1 className="sr-only">Appointments</h1>

      <Panel className="directory-panel flex min-h-0 flex-1 flex-col gap-2 overflow-hidden">
        {/* The day (or month) on the left; switching view and booking on the right. */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border/60 pb-2">
          {viewMode === "table" ? (
            dayNavigator
          ) : (
            <div className="flex items-center gap-1">
              <button type="button" onClick={handlePrevMonth} className="grid size-9 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Previous month">
                <ChevronLeft className="size-4" />
              </button>
              <h2 className="px-1 text-[15px] font-semibold whitespace-nowrap text-foreground">
                <span className="sm:hidden">{monthNames[viewYearMonth.month - 1]?.slice(0, 3)}</span>
                <span className="hidden sm:inline">{monthNames[viewYearMonth.month - 1]}</span> {viewYearMonth.year}
              </h2>
              <button type="button" onClick={handleNextMonth} className="grid size-9 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Next month">
                <ChevronRight className="size-4" />
              </button>
              <button type="button" onClick={handleToday} className="h-8 rounded-lg px-2.5 text-[13px] font-semibold text-primary hover:bg-primary/8">
                Today
              </button>
            </div>
          )}
          <div className="flex items-center gap-2">
            {viewSwitch}
            {bookButton("header")}
          </div>
        </div>

        {viewMode === "table" ? (
          <>
            <ListToolbar
              className="shrink-0"
              search={searchQuery}
              onSearch={setSearchQuery}
              placeholder="Name, Case ID, mobile or token"
              filterTitle="Filter appointments"
              primary={mobile ? bookButton("toolbar") : undefined}
              activeCount={(sourceFilter !== "all" ? 1 : 0) + (filteredByDoctor ? 1 : 0)}
              onReset={() => {
                setSourceFilter("all");
                setSelectedDoctorId("all");
              }}
              filters={
                <>
                  {activeDoctors.length > 1 ? doctorSelect : null}
                  <Select variant="pill" value={sourceFilter} onChange={(e) => setSourceFilter(e.target.value as typeof sourceFilter)} aria-label="Filter appointments by how they were booked">
                    <option value="all">Booked any way</option>
                    <option value="walkin">Walk-in ({stats.walkin})</option>
                    <option value="whatsapp">WhatsApp ({stats.whatsapp})</option>
                    <option value="web">Desk or online ({stats.web})</option>
                  </Select>
                </>
              }
            />

            {/* Status tabs double as the day's summary. */}
            <div className="flex shrink-0 items-center gap-1 overflow-x-auto border-b border-border/60 px-3 py-2 scrollbar-none sm:px-4" role="tablist" aria-label="Filter appointments by status">
              {statusTabs.map((tab) => (
                <button
                  key={tab.value}
                  type="button"
                  role="tab"
                  aria-selected={statusFilter === tab.value}
                  onClick={() => setStatusFilter(tab.value)}
                  className={cn(
                    "flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-3 text-[13px] font-semibold transition-colors",
                    statusFilter === tab.value ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                >
                  {tab.label}
                  <span className="tabular-nums opacity-80">{tab.count}</span>
                </button>
              ))}
            </div>

            {appointments.isPending ? (
              <div className="flex flex-1 flex-col gap-2.5 p-3 sm:p-4">
                {[0, 1, 2, 3, 4].map((row) => (
                  <div key={row} className="flex items-center gap-3 rounded-xl p-2">
                    <Skeleton className="h-7 w-10 shrink-0 rounded-lg" />
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <Skeleton className="h-4 w-40 max-w-full" />
                      <Skeleton className="h-3 w-28 max-w-[70%]" />
                    </div>
                    <Skeleton className="h-6 w-16 shrink-0 rounded-full" />
                  </div>
                ))}
              </div>
            ) : filteredAppointments.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
                <div className="grid size-12 place-items-center rounded-2xl bg-primary/10 text-primary">
                  <Calendar className="size-6" />
                </div>
                {deskRows.length > 0 || filtersOn > 0 ? (
                  <>
                    <p className="mt-3 text-[15px] font-semibold text-foreground">Nothing matches</p>
                    <p className="mt-1 max-w-sm text-[13px] text-muted-foreground">No visit on {dayLabel} fits these filters.</p>
                    <Button size="sm" variant="outline" onClick={clearFilters} className="mt-4 rounded-lg text-[13px] font-semibold">
                      Clear filters
                    </Button>
                  </>
                ) : (
                  <>
                    <p className="mt-3 text-[15px] font-semibold text-foreground">No visits on {dayLabel}</p>
                    <p className="mt-1 max-w-sm text-[13px] text-muted-foreground">
                      {liveMonthAppointments.length > 0 ? "Other days this month have bookings. Open the month to see them." : "Book one here; WhatsApp and online bookings show up by themselves."}
                    </p>
                    <div className="mt-4 flex flex-wrap justify-center gap-2">
                      <Button size="sm" variant="outline" onClick={() => setViewMode("calendar")} className="rounded-lg text-[13px] font-semibold">
                        See the month
                      </Button>
                    </div>
                  </>
                )}
              </div>
            ) : (
              <div ref={directory} className="@container/directory min-h-0 flex-1 overflow-auto rounded-lg border border-border">
                {/* Phone: one card per visit. */}
                <ul className="divide-y divide-border/60 @min-[46rem]/directory:hidden">
                  {paginatedAppointments.map((appt) => (
                    <AppointmentCardRow key={appt.id} appointment={appt} showDoctor={!oneDoctor} doctorOnLeave={onLeave(appt)} {...rowHandlers(appt)} />
                  ))}
                </ul>
                <table className="hidden w-full border-collapse text-left @min-[46rem]/directory:table">
                  <thead className="sticky top-0 z-10 bg-muted text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
                    <tr className="border-b border-border/60 text-[12px] font-medium text-muted-foreground">
                      <th className="py-2.5 pr-2 pl-4 font-medium">Token</th>
                      <th className="px-3 py-2.5 font-medium">Patient</th>
                      <th className="hidden px-3 py-2.5 font-medium lg:table-cell">Mobile</th>
                      {!oneDoctor ? <th className="hidden px-3 py-2.5 font-medium md:table-cell">Doctor</th> : null}
                      <th className="hidden px-3 py-2.5 font-medium xl:table-cell">Booked via</th>
                      <th className="px-3 py-2.5 font-medium">Status</th>
                      <th className="py-2.5 pr-4 pl-2 text-right font-medium">
                        <span className="sr-only">Actions</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {paginatedAppointments.map((appt) => (
                      <AppointmentTableRow key={appt.id} appointment={appt} showDoctor={!oneDoctor} doctorOnLeave={onLeave(appt)} {...rowHandlers(appt)} />
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {totalFiltered > 0 ? (
              <PaginationBar
                noun="appointments"
                total={totalFiltered}
                startIndex={startIndex}
                endIndex={endIndex}
                currentPage={page}
                totalPages={totalPages}
                pageNumbers={pageNumbers}
                pageSize={pageSize}
                onPage={setCurrentPage}
                onPageSize={setPageSize}
              />
            ) : null}
          </>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain p-2 sm:overflow-hidden sm:p-3">
            <div className="flex shrink-0 items-center justify-between gap-2 px-1 pb-2">
              <p className="text-[13px] text-muted-foreground">
                <span className="font-semibold text-foreground tabular-nums">{liveMonthAppointments.length}</span> {liveMonthAppointments.length === 1 ? "visit" : "visits"} this month<span className="hidden sm:inline"> · click a day to open it</span>
              </p>
              {activeDoctors.length > 1 ? doctorSelect : null}
            </div>

            <div className="grid shrink-0 grid-cols-7 gap-1 pb-1 text-center sm:gap-1.5">
              {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((dayName) => (
                <div key={dayName} className="py-1 text-[12px] font-medium text-muted-foreground">
                  {dayName}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1 sm:min-h-0 sm:flex-1 sm:auto-rows-fr sm:gap-1.5 sm:overflow-hidden">
              {monthGridCells.map((cell) => {
                const isSelected = cell.dateStr === selectedDate;
                const isToday = cell.dateStr === todayStr;
                const count = countByDate[cell.dateStr] || 0;
                const dayAppts = appointmentsByDate[cell.dateStr] || [];

                return (
                  <button
                    key={cell.dateStr}
                    type="button"
                    aria-label={`${cell.dateStr}, ${count} appointments`}
                    aria-pressed={isSelected}
                    aria-current={isToday ? "date" : undefined}
                    onClick={() => openDay(cell.dateStr)}
                    className={cn(
                      "group flex h-12 min-w-0 flex-col items-center justify-center gap-0.5 overflow-hidden rounded-xl border text-left transition-colors sm:h-full sm:min-h-0 sm:items-stretch sm:justify-start sm:p-1.5",
                      isSelected ? "border-primary bg-primary/5 ring-1 ring-primary/30" : cell.isCurrentMonth ? "border-border/60 bg-card hover:border-border hover:bg-muted/30" : "border-transparent opacity-40 hover:opacity-70",
                    )}
                  >
                    <div className="flex items-center justify-between sm:w-full">
                      <span
                        className={cn(
                          "grid size-6 place-items-center rounded-full text-[13px] font-semibold tabular-nums",
                          isToday ? "bg-primary text-primary-foreground" : "text-foreground",
                        )}
                      >
                        {cell.dayNumber}
                      </span>
                      {count > 0 ? <span className="hidden text-[12px] font-semibold text-primary tabular-nums sm:inline">{count}</span> : null}
                    </div>
                    {count > 0 ? <span className="size-1.5 rounded-full bg-primary sm:hidden" aria-hidden="true" /> : null}

                    <div className="mt-1 hidden min-h-0 w-full flex-1 flex-col gap-1 overflow-hidden sm:flex">
                      {dayAppts.slice(0, dayAppts.length > 3 ? 2 : 3).map((appt) => (
                        <span key={appt.id} className={cn("flex min-w-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-[11.5px]", statusMeta(appt.status).className)} title={`#${appt.tokenNo} · ${appt.patientName} · ${appt.doctorName}`}>
                          <span className="shrink-0 font-semibold tabular-nums">#{appt.tokenNo}</span>
                          <span className="truncate">{appt.patientName}</span>
                        </span>
                      ))}
                      {dayAppts.length > 3 ? <span className="px-1 text-[11.5px] font-medium text-muted-foreground">+{dayAppts.length - 2} more</span> : null}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </Panel>

      {/* MODAL 1: Book New Appointment */}
      <BookAppointmentModal
        open={isBookModalOpen}
        initialDate={selectedDate < todayStr ? todayStr : selectedDate}
        initialDoctorId={selectedDoctorId !== "all" ? selectedDoctorId : activeDoctors[0]?.id}
        doctors={activeDoctors}
        onClose={() => setIsBookModalOpen(false)}
        onSuccess={(tokenNo, docName, date, doctorId, visitId) => {
          setRevealId(visitId);
          setIsBookModalOpen(false);
          openDay(date);
          clearFilters();
          if (doctorId) {
            setDesk({ doctorId, date });
            if (!ownDoctor && activeDoctors.length > 1) setSelectedDoctorId(doctorId);
          }
          queryClient.invalidateQueries({ queryKey: ["appointments"] });
          void invalidateDeskQueries(queryClient);
          showToast(`Booked: #${tokenNo} with ${docName} on ${formatDateLabel(date, dateFormat)}`);
        }}
      />

      {/* MODAL 2: Reschedule Appointment */}
      {rescheduleItem && (
        <RescheduleAppointmentModal
          appointment={rescheduleItem}
          doctors={activeDoctors}
          bookNext={bookNextFor}
          onClose={() => {
            setRescheduleItem(null);
            setBookNextFor(false);
          }}
          onSuccess={(newDate, mode, visitId) => {
            setRevealId(visitId);
            setRescheduleItem(null);
            setBookNextFor(false);
            openDay(newDate);
            clearFilters();
            setDesk({ doctorId: rescheduleItem.doctorId, date: newDate });
            if (!ownDoctor && activeDoctors.length > 1) setSelectedDoctorId(rescheduleItem.doctorId);
            queryClient.invalidateQueries({ queryKey: ["appointments"] });
            void invalidateDeskQueries(queryClient);
            queryClient.invalidateQueries({ queryKey: ["patient-detail"] });
            showToast(
              mode === "next" ? `Next visit booked for ${formatDateLabel(newDate, dateFormat)}` : `Moved to ${formatDateLabel(newDate, dateFormat)}`,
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
            showToast("Booking cancelled. Patients behind were told.");
          }}
        />
      )}
    </Page>
  );
}
