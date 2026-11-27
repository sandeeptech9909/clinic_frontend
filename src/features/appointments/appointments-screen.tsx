"use client";

import { Select } from "@/components/ui/select";
import dynamic from "next/dynamic";

import { sessionQuery } from "@/api/auth/auth.api";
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
import { cn } from "@/lib/utils";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { PanelHead } from "@/components/ui/panel-kit";
import { Calendar, CalendarDays, CalendarPlus, ChevronLeft, ChevronRight, Filter, Stethoscope, Users } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { StatusFilter, monthNames } from "./appointment-helpers";
import { AppointmentTableRow } from "./components/appointment-table-row";

// Opened on demand: loaded when first shown, not with the page.
const BookAppointmentModal = dynamic(() => import("./components/book-appointment-modal").then((mod) => mod.BookAppointmentModal), { ssr: false });
const RescheduleAppointmentModal = dynamic(() => import("./components/reschedule-appointment-modal").then((mod) => mod.RescheduleAppointmentModal), { ssr: false });
const AppointmentHistoryModal = dynamic(() => import("./components/appointment-history-modal").then((mod) => mod.AppointmentHistoryModal), { ssr: false });
const CancelAppointmentModal = dynamic(() => import("./components/cancel-appointment-modal").then((mod) => mod.CancelAppointmentModal), { ssr: false });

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

      {viewMode === "table" ? (
        <Panel className="flex min-h-0 flex-1 flex-col overflow-hidden p-0">
          <PanelHead
            icon={CalendarDays}
            title="Bookings"
            hint={`${rows.length} on ${selectedDate === todayStr ? "today" : formatDateLabel(selectedDate, dateFormat)}`}
            className="hidden shrink-0 border-b border-border/60 px-5 py-4 sm:flex"
          />
          <ListToolbar
            className="shrink-0 border-b border-border/60 bg-card p-2 sm:p-2.5"
            search={searchQuery}
            onSearch={setSearchQuery}
            placeholder="Search name, phone or token"
            filterTitle="Filter appointments"
            activeCount={(statusFilter !== "all" ? 1 : 0) + (sourceFilter !== "all" ? 1 : 0) + (selectedDoctorId !== "all" ? 1 : 0)}
            onReset={() => {
              setStatusFilter("all");
              setSourceFilter("all");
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
                <Select
                  variant="pill"
                  icon={<Filter className="size-3 shrink-0 text-muted-foreground" />}
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
                    aria-label="Filter appointments by status"
                  >
                    <option value="all">All statuses ({deskRows.length})</option>
                    <option value="booked">Booked ({stats.booked})</option>
                    <option value="arrived">Arrived</option>
                    <option value="in_consultation">With doctor ({stats.active})</option>
                    <option value="done">Done ({stats.completed})</option>
                    <option value="cancelled">Cancelled</option>
                  </Select>
                <Select
                  variant="pill"
                  value={sourceFilter}
                  onChange={(e) => setSourceFilter(e.target.value as typeof sourceFilter)}
                  aria-label="Filter appointments by how they were booked"
                >
                  <option value="all">All sources</option>
                  <option value="walkin">Walk-in ({stats.walkin})</option>
                  <option value="whatsapp">WhatsApp ({stats.whatsapp})</option>
                  <option value="web">QR / online ({stats.web})</option>
                </Select>
                <Select
                  variant="pill"
                  icon={<Stethoscope className="size-3.5 shrink-0 text-primary" />}
                    value={selectedDoctorId}
                    onChange={(e) => setSelectedDoctorId(e.target.value)}
                    aria-label="Filter by doctor"
                  >
                    <option value="all">All doctors ({activeDoctors.length})</option>
                    {activeDoctors.map((doc) => (
                      <option key={doc.id} value={doc.id}>
                        {doc.name}
                      </option>
                    ))}
                  </Select>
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
                      onBookNext={() => {
                        setBookNextFor(true);
                        setRescheduleItem(appt);
                      }}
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
              <Select
                variant="pill"
                icon={<Stethoscope className="size-3.5 shrink-0 text-primary" />}
                wrapperClassName="min-w-0 flex-1 lg:flex-none"
                  value={selectedDoctorId}
                  onChange={(e) => setSelectedDoctorId(e.target.value)}
                  className="min-w-0 flex-1"
                  aria-label="Filter by doctor"
                >
                  <option value="all">All doctors ({activeDoctors.length})</option>
                  {activeDoctors.map((doc) => (
                    <option key={doc.id} value={doc.id}>
                      {doc.name}
                    </option>
                  ))}
                </Select>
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
          bookNext={bookNextFor}
          onClose={() => {
            setRescheduleItem(null);
            setBookNextFor(false);
          }}
          onSuccess={(newDate, mode) => {
            setRescheduleItem(null);
            setBookNextFor(false);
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
