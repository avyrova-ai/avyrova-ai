"use client";
import { useEffect, useMemo, useState } from "react";
import {
  addDays,
  addMonths,
  addWeeks,
  format,
  startOfMonth,
  startOfWeek,
  subMonths,
  subDays,
  subWeeks,
} from "date-fns";
import {
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Edit3,
  MoreHorizontal,
  Search,
  Trash2,
  Wrench,
} from "lucide-react";
import { useAppStore } from "@/store/app-store";
import {
  AddLeadModal,
  AddServiceModal,
  AppointmentModal,
} from "@/components/forms";
import {
  Avatar,
  Badge,
  Button,
  Card,
  Drawer,
  EmptyState,
  Field,
  Modal,
} from "@/components/ui";
import type { Appointment, Customer, Lead, Service, Status } from "@/types";
import {
  createCustomerAction,
  deleteCustomerAction,
  deleteServiceAction,
  updateServiceAction,
} from "@/actions/data";
import { useBackend } from "@/components/backend-provider";
import { formatCurrency } from "@/lib/localization";
import { useSessionPreference } from "@/components/use-session-preference";

const tone = (status: string) =>
  status === "Converted" ||
  status === "Qualified" ||
  status === "Confirmed" ||
  status === "Completed" ||
  status === "Active"
    ? "green"
    : status === "Contacted" || status === "Pending"
      ? "amber"
      : status === "Lost" || status === "Cancelled" || status === "Inactive"
        ? "red"
        : "blue";
const csvCell = (value: unknown) => `"${String(value).replaceAll('"', '""')}"`;
const downloadCsv = (name: string, rows: unknown[][]) => {
  const csv = rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
  const url = URL.createObjectURL(
    new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
};
const pageAction = (path: string, action: () => void) => {
  const handler = (event: Event) => {
    if ((event as CustomEvent).detail === path) action();
  };
  window.addEventListener("page-action", handler);
  return () => window.removeEventListener("page-action", handler);
};
const useMoney = () => {
  const { payload } = useBackend();
  return (value: number) =>
    formatCurrency(
      value,
      payload?.localization.currencyCode ?? "USD",
      payload?.localization.locale ?? "en-US",
    );
};

export function LeadsPage() {
  const money = useMoney();
  const leads = useAppStore((s) => s.leads);
  const update = useAppStore((s) => s.updateLead);
  const remove = useAppStore((s) => s.deleteLead);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("All");
  const [source, setSource] = useState("All");
  const [sort, setSort] = useState<keyof Lead>("activity");
  const [direction, setDirection] = useState<"asc" | "desc">("asc");
  const [selected, setSelected] = useState<Lead | null>(null);
  const [checked, setChecked] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const pageSize = 8;
  useEffect(() => pageAction("/leads", () => setOpen(true)), []);
  const filtered = useMemo(
    () =>
      leads
        .filter(
          (l) =>
            `${l.name} ${l.email} ${l.service} ${l.location}`
              .toLowerCase()
              .includes(query.toLowerCase()) &&
            (status === "All" || l.status === status) &&
            (source === "All" || l.source === source),
        )
        .sort(
          (a, b) =>
            String(a[sort]).localeCompare(String(b[sort]), undefined, {
              numeric: true,
            }) * (direction === "asc" ? 1 : -1),
        ),
    [leads, query, status, source, sort, direction],
  );
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const visible = filtered.slice((page - 1) * pageSize, page * pageSize);
  const toggleSort = (key: keyof Lead) => {
    if (sort === key) setDirection((x) => (x === "asc" ? "desc" : "asc"));
    else {
      setSort(key);
      setDirection("asc");
    }
  };
  const exportCsv = () =>
    downloadCsv("avyrova-leads.csv", [
      [
        "Name",
        "Email",
        "Phone",
        "Service",
        "Location",
        "Source",
        "Status",
        "Value",
        "Assignee",
      ],
      ...filtered.map((l) => [
        l.name,
        l.email,
        l.phone,
        l.service,
        l.location,
        l.source,
        l.status,
        l.value,
        l.assignee,
      ]),
    ]);
  return (
    <div className="page">
      <div className="page-heading">
        <div>
          <h2>Leads</h2>
          <p>Qualify and convert every opportunity Ava captures.</p>
        </div>
      </div>
      <Card className="data-card">
        <div className="data-toolbar">
          <div className="search-box">
            <Search size={16} />
            <input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search leads"
              aria-label="Search leads"
            />
          </div>
          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
            aria-label="Lead status"
          >
            <option>All</option>
            <option>New</option>
            <option>Qualified</option>
            <option>Contacted</option>
            <option>Converted</option>
            <option>Lost</option>
          </select>
          <select
            value={source}
            onChange={(e) => {
              setSource(e.target.value);
              setPage(1);
            }}
            aria-label="Lead source"
          >
            <option>All</option>
            <option>Website</option>
            <option>WhatsApp</option>
            <option>Instagram</option>
            <option>Referral</option>
            <option>Manual</option>
          </select>
          <Button variant="secondary" onClick={exportCsv}>
            <Download size={15} />
            Export CSV
          </Button>
        </div>
        {checked.length > 0 && (
          <div className="bulk-bar">
            <b>{checked.length} selected</b>
            <Button
              variant="secondary"
              onClick={() => {
                checked.forEach((id) => update(id, { status: "Contacted" }));
                setChecked([]);
              }}
            >
              Mark contacted
            </Button>
            <Button variant="danger" onClick={() => setDeleteId(checked[0])}>
              Delete selected
            </Button>
          </div>
        )}
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>
                  <input
                    type="checkbox"
                    aria-label="Select visible leads"
                    checked={
                      visible.length > 0 &&
                      visible.every((l) => checked.includes(l.id))
                    }
                    onChange={(e) =>
                      setChecked(
                        e.target.checked
                          ? [
                              ...new Set([
                                ...checked,
                                ...visible.map((l) => l.id),
                              ]),
                            ]
                          : checked.filter(
                              (id) => !visible.some((l) => l.id === id),
                            ),
                      )
                    }
                  />
                </th>
                {[
                  ["name", "Lead"],
                  ["service", "Service"],
                  ["location", "Location"],
                  ["source", "Source"],
                  ["status", "Status"],
                  ["value", "Value"],
                  ["activity", "Last activity"],
                  ["assignee", "Assigned"],
                ].map(([key, label]) => (
                  <th key={key}>
                    <button
                      className="sort-button"
                      onClick={() => toggleSort(key as keyof Lead)}
                    >
                      {label}
                      {sort === key && (
                        <ChevronDown
                          size={13}
                          className={direction === "asc" ? "sort-up" : ""}
                        />
                      )}
                    </button>
                  </th>
                ))}
                <th>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {visible.map((l) => (
                <tr key={l.id} onClick={() => setSelected(l)}>
                  <td onClick={(e) => e.stopPropagation()}>
                    <input
                      type="checkbox"
                      aria-label={`Select ${l.name}`}
                      checked={checked.includes(l.id)}
                      onChange={(e) =>
                        setChecked(
                          e.target.checked
                            ? [...checked, l.id]
                            : checked.filter((id) => id !== l.id),
                        )
                      }
                    />
                  </td>
                  <td>
                    <span className="table-person">
                      <Avatar name={l.name} small />
                      <span>
                        <b>{l.name}</b>
                        <small>{l.email}</small>
                      </span>
                    </span>
                  </td>
                  <td>{l.service}</td>
                  <td>{l.location}</td>
                  <td>{l.source}</td>
                  <td>
                    <Badge tone={tone(l.status)}>{l.status}</Badge>
                  </td>
                  <td>
                    <b>{money(l.value)}</b>
                  </td>
                  <td>{l.activity}</td>
                  <td>{l.assignee}</td>
                  <td onClick={(e) => e.stopPropagation()}>
                    <button
                      className="icon-button"
                      aria-label={`Actions for ${l.name}`}
                      onClick={() => setSelected(l)}
                    >
                      <MoreHorizontal size={16} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!visible.length && (
            <EmptyState
              title="No leads found"
              body="Adjust your search or filters to see more results."
            />
          )}
        </div>
        <div className="pagination">
          <span>
            Showing {visible.length} of {filtered.length}
          </span>
          <div>
            <Button
              variant="secondary"
              disabled={page === 1}
              onClick={() => setPage((p) => p - 1)}
            >
              Previous
            </Button>
            <span>
              Page {page} of {pages}
            </span>
            <Button
              variant="secondary"
              disabled={page === pages}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      </Card>
      <Drawer
        open={Boolean(selected)}
        title={selected?.name ?? "Lead details"}
        onClose={() => setSelected(null)}
      >
        {selected && (
          <div className="drawer-content">
            <div className="profile-hero">
              <Avatar name={selected.name} />
              <div>
                <h3>{selected.name}</h3>
                <p>{selected.service}</p>
              </div>
              <Badge tone={tone(selected.status)}>{selected.status}</Badge>
            </div>
            <dl className="detail-list">
              <div>
                <dt>Email</dt>
                <dd>{selected.email}</dd>
              </div>
              <div>
                <dt>Phone</dt>
                <dd>{selected.phone}</dd>
              </div>
              <div>
                <dt>Location</dt>
                <dd>{selected.location}</dd>
              </div>
              <div>
                <dt>Source</dt>
                <dd>{selected.source}</dd>
              </div>
              <div>
                <dt>Estimated value</dt>
                <dd>{money(selected.value)}</dd>
              </div>
              <div>
                <dt>Assigned to</dt>
                <dd>{selected.assignee}</dd>
              </div>
            </dl>
            <Field label="Lead status">
              <select
                value={selected.status}
                onChange={(e) => {
                  const next = e.target.value as Status;
                  update(selected.id, { status: next });
                  setSelected({ ...selected, status: next });
                }}
              >
                <option>New</option>
                <option>Qualified</option>
                <option>Contacted</option>
                <option>Converted</option>
                <option>Lost</option>
              </select>
            </Field>
            <Button variant="danger" onClick={() => setDeleteId(selected.id)}>
              <Trash2 size={15} />
              Delete lead
            </Button>
          </div>
        )}
      </Drawer>
      <AddLeadModal open={open} onClose={() => setOpen(false)} />
      <Modal
        open={Boolean(deleteId)}
        title="Delete lead?"
        onClose={() => setDeleteId(null)}
      >
        <p>This removes the lead from the local demo workspace.</p>
        <div className="modal-actions">
          <Button variant="secondary" onClick={() => setDeleteId(null)}>
            Cancel
          </Button>
          <Button
            variant="danger"
            onClick={() => {
              if (deleteId) {
                if (checked.includes(deleteId)) checked.forEach(remove);
                else remove(deleteId);
              }
              setChecked([]);
              setSelected(null);
              setDeleteId(null);
            }}
          >
            Delete
          </Button>
        </div>
      </Modal>
    </div>
  );
}

const timeMinutes = (value: string) => {
  const [clock, period] = value.split(" ");
  const parts = clock.split(":").map(Number);
  let hour = parts[0];
  const minute = parts[1];
  if (period === "PM" && hour !== 12) hour += 12;
  if (period === "AM" && hour === 12) hour = 0;
  return hour * 60 + minute;
};
const isCalendarView = (value: string): value is "calendar" | "list" =>
  value === "calendar" || value === "list";
const isCalendarMode = (value: string): value is "Day" | "Week" | "Month" =>
  value === "Day" || value === "Week" || value === "Month";
export function AppointmentsPage() {
  const { payload } = useBackend();
  const timezone = payload?.localization.timezone ?? "UTC";
  const locale = payload?.localization.locale ?? "en-US";
  const dateParts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    })
      .formatToParts(new Date())
      .map((part) => [part.type, part.value]),
  );
  const todayKey = `${dateParts.year}-${dateParts.month}-${dateParts.day}`;
  const today = new Date(`${todayKey}T12:00:00`);
  const openings =
    payload?.training.availability.map(
      (row) =>
        Number(row.startTime.slice(0, 2)) * 60 +
        Number(row.startTime.slice(3, 5)),
    ) ?? [];
  const closings =
    payload?.training.availability.map(
      (row) =>
        Number(row.endTime.slice(0, 2)) * 60 + Number(row.endTime.slice(3, 5)),
    ) ?? [];
  const earliestHour = Math.floor(
    (openings.length ? Math.min(...openings) : 480) / 60,
  );
  const latestHour = Math.ceil(
    (closings.length ? Math.max(...closings) : 1140) / 60,
  );
  const earliestMinutes = earliestHour * 60;
  const appointments = useAppStore((s) => s.appointments);
  const update = useAppStore((s) => s.updateAppointment);
  const [view, setView] = useSessionPreference<"calendar" | "list">(
    "avyrova:calendar-view",
    "calendar",
    isCalendarView,
  );
  const [mode, setMode] = useSessionPreference<"Day" | "Week" | "Month">(
    "avyrova:calendar-mode",
    "Week",
    isCalendarMode,
  );
  const [anchor, setAnchor] = useState(today);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Appointment | null>(null);
  const [technician, setTechnician] = useState("All");
  useEffect(() => pageAction("/appointments", () => setOpen(true)), []);
  const week = Array.from({ length: 7 }, (_, i) =>
    addDays(startOfWeek(anchor, { weekStartsOn: 1 }), i),
  );
  const filtered = appointments.filter(
    (a) =>
      `${a.customer} ${a.service}`
        .toLowerCase()
        .includes(query.toLowerCase()) &&
      (technician === "All" || a.technician === technician),
  );
  const hours = Array.from(
    { length: Math.max(1, latestHour - earliestHour + 1) },
    (_, i) => i + earliestHour,
  );
  const move = (direction: number) =>
    setAnchor((date) =>
      mode === "Month"
        ? direction > 0
          ? addMonths(date, 1)
          : subMonths(date, 1)
        : mode === "Day"
          ? direction > 0
            ? addDays(date, 1)
            : subDays(date, 1)
          : direction > 0
            ? addWeeks(date, 1)
            : subWeeks(date, 1),
    );
  const rangeTitle =
    mode === "Month"
      ? new Intl.DateTimeFormat(locale, {
          month: "long",
          year: "numeric",
        }).format(anchor)
      : mode === "Day"
        ? new Intl.DateTimeFormat(locale, { dateStyle: "long" }).format(anchor)
        : `${new Intl.DateTimeFormat(locale, { month: "short", day: "numeric" }).format(week[0])}–${new Intl.DateTimeFormat(locale, { month: "short", day: "numeric", year: "numeric" }).format(week[6])}`;
  const hourLabel = (hour: number) =>
    payload?.localization.timeFormat === "24h"
      ? `${String(hour).padStart(2, "0")}:00`
      : `${hour % 12 || 12} ${hour < 12 ? "AM" : "PM"}`;
  const eventCard = (a: Appointment) => (
    <button
      key={a.id}
      className={`appointment-event event-${a.status.toLowerCase()}`}
      onClick={() => setSelected(a)}
    >
      <time>{a.time}</time>
      <b>{a.customer}</b>
      <small>{a.service}</small>
      <span>{a.technician}</span>
    </button>
  );
  return (
    <div className="page">
      <div className="page-heading">
        <div>
          <h2>Appointments</h2>
          <p>Manage your team’s schedule and upcoming jobs.</p>
        </div>
      </div>
      <div className="appointment-controls">
        <div className="segmented">
          <button
            className={view === "calendar" ? "active" : ""}
            onClick={() => setView("calendar")}
          >
            <CalendarDays size={15} />
            Calendar
          </button>
          <button
            className={view === "list" ? "active" : ""}
            onClick={() => setView("list")}
          >
            List
          </button>
        </div>
        <div className="search-box">
          <Search size={16} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search appointments"
            aria-label="Search appointments"
          />
        </div>
        <select
          value={technician}
          onChange={(e) => setTechnician(e.target.value)}
          aria-label="Staff member"
        >
          <option>All</option>
          {payload?.members.map((member) => (
            <option key={member.userId}>{member.name}</option>
          ))}
        </select>
      </div>
      {view === "calendar" ? (
        <Card className="calendar-card">
          <div className="calendar-heading">
            <div>
              <button aria-label="Previous period" onClick={() => move(-1)}>
                <ChevronLeft size={16} />
              </button>
              <button aria-label="Next period" onClick={() => move(1)}>
                <ChevronRight size={16} />
              </button>
              <h3>{rangeTitle}</h3>
              <button className="today" onClick={() => setAnchor(today)}>
                Today
              </button>
            </div>
            <div className="segmented">
              {(["Day", "Week", "Month"] as const).map((x) => (
                <button
                  className={mode === x ? "active" : ""}
                  onClick={() => setMode(x)}
                  key={x}
                >
                  {x}
                </button>
              ))}
            </div>
          </div>
          <p className="calendar-timezone">Times shown in {timezone}</p>
          {mode === "Week" && (
            <div className="calendar-scroll">
              <div className="schedule-grid">
                <div className="time-axis">
                  <span />
                  {hours.map((h) => (
                    <time key={h}>{hourLabel(h)}</time>
                  ))}
                </div>
                {week.map((day) => (
                  <div className="schedule-day" key={day.toISOString()}>
                    <header>
                      <small>{format(day, "EEE")}</small>
                      <b
                        className={
                          format(day, "yyyy-MM-dd") === todayKey
                            ? "today-number"
                            : ""
                        }
                      >
                        {format(day, "d")}
                      </b>
                    </header>
                    <div className="time-slots">
                      {hours.map((h) => (
                        <i key={h} />
                      ))}
                      {filtered
                        .filter((a) => a.date === format(day, "yyyy-MM-dd"))
                        .map((a) => (
                          <div
                            className="positioned-event"
                            key={a.id}
                            style={{
                              top: `${((timeMinutes(a.time) - earliestMinutes) / 60) * 64}px`,
                              height: `${Math.max(48, (a.durationMinutes / 60) * 64 - 4)}px`,
                            }}
                          >
                            {eventCard(a)}
                          </div>
                        ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
          {mode === "Day" && (
            <div className="day-schedule">
              <div className="day-title">
                <b>{format(anchor, "EEEE")}</b>
                <span>{format(anchor, "MMMM d")}</span>
              </div>
              {hours.map((h) => (
                <div className="day-hour" key={h}>
                  <time>{hourLabel(h)}</time>
                  <div>
                    {filtered
                      .filter(
                        (a) =>
                          a.date === format(anchor, "yyyy-MM-dd") &&
                          Math.floor(timeMinutes(a.time) / 60) === h,
                      )
                      .map(eventCard)}
                  </div>
                </div>
              ))}
            </div>
          )}
          {mode === "Month" && (
            <div className="month-grid">
              {Array.from({ length: 42 }, (_, i) =>
                addDays(
                  startOfWeek(startOfMonth(anchor), { weekStartsOn: 1 }),
                  i,
                ),
              ).map((day) => (
                <div
                  key={day.toISOString()}
                  className={`${day.getMonth() !== anchor.getMonth() ? "muted-month" : ""} ${format(day, "yyyy-MM-dd") === todayKey ? "today-number" : ""}`}
                >
                  <b>{format(day, "d")}</b>
                  {filtered
                    .filter((a) => a.date === format(day, "yyyy-MM-dd"))
                    .slice(0, 3)
                    .map((a) => (
                      <button key={a.id} onClick={() => setSelected(a)}>
                        <span />
                        {a.time} {a.customer}
                      </button>
                    ))}
                </div>
              ))}
            </div>
          )}
        </Card>
      ) : (
        <Card className="data-card">
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Customer</th>
                  <th>Date & time</th>
                  <th>Service</th>
                  <th>Location</th>
                  <th>Staff member</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((a) => (
                  <tr key={a.id} onClick={() => setSelected(a)}>
                    <td>
                      <b>{a.customer}</b>
                    </td>
                    <td>
                      {a.date} · {a.time}
                    </td>
                    <td>{a.service}</td>
                    <td>{a.location}</td>
                    <td>{a.technician}</td>
                    <td>
                      <Badge tone={tone(a.status)}>{a.status}</Badge>
                    </td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <select
                        value={a.status}
                        onChange={(e) =>
                          update(a.id, {
                            status: e.target.value as Appointment["status"],
                          })
                        }
                      >
                        <option>Confirmed</option>
                        <option>Pending</option>
                        <option>Completed</option>
                        <option>Cancelled</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!filtered.length && (
              <EmptyState
                icon={<CalendarDays size={22} />}
                title="No appointments"
                body="Try another search, or create an appointment to fill the calendar."
                action={
                  <Button
                    onClick={() =>
                      window.dispatchEvent(
                        new CustomEvent("page-action", {
                          detail: "/appointments",
                        }),
                      )
                    }
                  >
                    Create appointment
                  </Button>
                }
              />
            )}
          </div>
        </Card>
      )}
      <AppointmentModal open={open} onClose={() => setOpen(false)} />
      <Modal
        open={Boolean(selected)}
        title="Appointment details"
        onClose={() => setSelected(null)}
      >
        {selected && (
          <form
            className="form-grid"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              update(selected.id, {
                date: String(f.get("date")),
                time: String(f.get("time")),
                technician: String(f.get("technician")),
                status: String(f.get("status")) as Appointment["status"],
              });
              setSelected(null);
              window.dispatchEvent(
                new CustomEvent("toast", { detail: "Appointment updated" }),
              );
            }}
          >
            <div className="profile-hero">
              <Avatar name={selected.customer} />
              <div>
                <h3>{selected.customer}</h3>
                <p>
                  {selected.service} · {selected.location}
                </p>
              </div>
            </div>
            <div className="form-row">
              <Field label="Date">
                <input name="date" type="date" defaultValue={selected.date} />
              </Field>
              <Field label="Time">
                <input
                  name="time"
                  type="time"
                  defaultValue={format(
                    new Date(
                      2026,
                      6,
                      16,
                      Math.floor(timeMinutes(selected.time) / 60),
                      timeMinutes(selected.time) % 60,
                    ),
                    "HH:mm",
                  )}
                />
              </Field>
            </div>
            <Field label="Assigned team member">
              <select name="technician" defaultValue={selected.technician}>
                <option>Omar Khan</option>
                <option>Sam Reed</option>
                <option>Maya Singh</option>
              </select>
            </Field>
            <Field label="Status">
              <select name="status" defaultValue={selected.status}>
                <option>Confirmed</option>
                <option>Pending</option>
                <option>Completed</option>
                <option>Cancelled</option>
              </select>
            </Field>
            <Button type="submit">Save appointment</Button>
          </form>
        )}
      </Modal>
    </div>
  );
}

export function CustomersPage() {
  const money = useMoney();
  const items = useAppStore((s) => s.customers),
    addCustomer = useAppStore((s) => s.addCustomer),
    removeCustomer = useAppStore((s) => s.deleteCustomer),
    backend = useAppStore((s) => s.backendConnected);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("All");
  const [sort, setSort] = useState<keyof Customer>("name");
  const [direction, setDirection] = useState<"asc" | "desc">("asc");
  const [selected, setSelected] = useState<Customer | null>(null);
  const [checked, setChecked] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const pageSize = 8;
  useEffect(() => pageAction("/customers", () => setOpen(true)), []);
  const filtered = useMemo(
    () =>
      items
        .filter(
          (c) =>
            `${c.name} ${c.email} ${c.location}`
              .toLowerCase()
              .includes(query.toLowerCase()) &&
            (filter === "All" || c.status === filter),
        )
        .sort(
          (a, b) =>
            String(a[sort]).localeCompare(String(b[sort]), undefined, {
              numeric: true,
            }) * (direction === "asc" ? 1 : -1),
        ),
    [items, query, filter, sort, direction],
  );
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const visible = filtered.slice((page - 1) * pageSize, page * pageSize);
  const toggleSort = (key: keyof Customer) => {
    if (sort === key) setDirection((x) => (x === "asc" ? "desc" : "asc"));
    else {
      setSort(key);
      setDirection("asc");
    }
  };
  return (
    <div className="page">
      <div className="page-heading">
        <div>
          <h2>Customers</h2>
          <p>A complete view of every customer relationship.</p>
        </div>
      </div>
      <Card className="data-card">
        <div className="data-toolbar">
          <div className="search-box">
            <Search size={16} />
            <input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search customers"
              aria-label="Search customers"
            />
          </div>
          <select value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option>All</option>
            <option>Active</option>
            <option>Inactive</option>
          </select>
          <Button
            variant="secondary"
            onClick={() =>
              downloadCsv("avyrova-customers.csv", [
                [
                  "Name",
                  "Email",
                  "Phone",
                  "Location",
                  "Conversations",
                  "Appointments",
                  "Value",
                  "Status",
                ],
                ...filtered.map((c) => [
                  c.name,
                  c.email,
                  c.phone,
                  c.location,
                  c.conversations,
                  c.appointments,
                  c.value,
                  c.status,
                ]),
              ])
            }
          >
            <Download size={15} />
            Export CSV
          </Button>
        </div>
        {checked.length > 0 && (
          <div className="bulk-bar">
            <b>{checked.length} selected</b>
            <Button variant="danger" onClick={() => setDeleteId(checked[0])}>
              Delete selected
            </Button>
          </div>
        )}
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>
                  <input
                    type="checkbox"
                    aria-label="Select visible customers"
                    checked={
                      visible.length > 0 &&
                      visible.every((c) => checked.includes(c.id))
                    }
                    onChange={(e) =>
                      setChecked(
                        e.target.checked ? visible.map((c) => c.id) : [],
                      )
                    }
                  />
                </th>
                {[
                  ["name", "Customer"],
                  ["email", "Email"],
                  ["phone", "Phone"],
                  ["location", "Location"],
                  ["conversations", "Conversations"],
                  ["appointments", "Appointments"],
                  ["value", "Lifetime value"],
                  ["lastContact", "Last contact"],
                  ["status", "Status"],
                ].map(([key, label]) => (
                  <th key={key}>
                    <button
                      className="sort-button"
                      onClick={() => toggleSort(key as keyof Customer)}
                    >
                      {label}
                      {sort === key && <ChevronDown size={13} />}
                    </button>
                  </th>
                ))}
                <th>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {visible.map((c) => (
                <tr key={c.id} onClick={() => setSelected(c)}>
                  <td onClick={(e) => e.stopPropagation()}>
                    <input
                      type="checkbox"
                      aria-label={`Select ${c.name}`}
                      checked={checked.includes(c.id)}
                      onChange={(e) =>
                        setChecked(
                          e.target.checked
                            ? [...checked, c.id]
                            : checked.filter((id) => id !== c.id),
                        )
                      }
                    />
                  </td>
                  <td>
                    <span className="table-person">
                      <Avatar name={c.name} small />
                      <b>{c.name}</b>
                    </span>
                  </td>
                  <td>{c.email}</td>
                  <td>{c.phone}</td>
                  <td>{c.location}</td>
                  <td>{c.conversations}</td>
                  <td>{c.appointments}</td>
                  <td>
                    <b>{money(c.value)}</b>
                  </td>
                  <td>{c.lastContact}</td>
                  <td>
                    <Badge tone={tone(c.status)}>{c.status}</Badge>
                  </td>
                  <td>
                    <button
                      className="icon-button"
                      aria-label={`Actions for ${c.name}`}
                    >
                      <MoreHorizontal size={16} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!visible.length && (
            <EmptyState
              title="No customers found"
              body="Adjust your search or add a new customer."
            />
          )}
        </div>
        <div className="pagination">
          <span>
            Showing {visible.length} of {filtered.length}
          </span>
          <div>
            <Button
              variant="secondary"
              disabled={page === 1}
              onClick={() => setPage((p) => p - 1)}
            >
              Previous
            </Button>
            <span>
              Page {page} of {pages}
            </span>
            <Button
              variant="secondary"
              disabled={page === pages}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      </Card>
      <Drawer
        open={Boolean(selected)}
        title={selected?.name ?? "Customer"}
        onClose={() => setSelected(null)}
      >
        {selected && (
          <div className="drawer-content">
            <div className="profile-hero">
              <Avatar name={selected.name} />
              <div>
                <h3>{selected.name}</h3>
                <p>Customer since July 2026</p>
              </div>
              <Badge tone={tone(selected.status)}>{selected.status}</Badge>
            </div>
            <div className="customer-stats">
              <div>
                <b>{selected.conversations}</b>
                <small>Conversations</small>
              </div>
              <div>
                <b>{selected.appointments}</b>
                <small>Appointments</small>
              </div>
              <div>
                <b>{money(selected.value)}</b>
                <small>Lead value</small>
              </div>
            </div>
            <dl className="detail-list">
              <div>
                <dt>Email</dt>
                <dd>{selected.email}</dd>
              </div>
              <div>
                <dt>Phone</dt>
                <dd>{selected.phone}</dd>
              </div>
              <div>
                <dt>Location</dt>
                <dd>{selected.location}</dd>
              </div>
            </dl>
            <Field label="Customer note">
              <textarea rows={4} placeholder="Add a customer note" />
            </Field>
            <Button
              onClick={() =>
                window.dispatchEvent(
                  new CustomEvent("toast", { detail: "Customer note saved" }),
                )
              }
            >
              Save note
            </Button>
            <Button variant="danger" onClick={() => setDeleteId(selected.id)}>
              Delete customer
            </Button>
          </div>
        )}
      </Drawer>
      <Modal open={open} title="Add customer" onClose={() => setOpen(false)}>
        <form
          className="form-grid"
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const values = {
              full_name: String(f.get("name")),
              email: String(f.get("email")),
              phone: String(f.get("phone")),
              location: String(f.get("location")),
            };
            try {
              const row = backend ? await createCustomerAction(values) : null;
              addCustomer({
                id: row?.id ?? crypto.randomUUID(),
                name: row?.full_name ?? values.full_name,
                email: row?.email ?? values.email,
                phone: row?.phone ?? values.phone,
                location: row?.location ?? values.location,
                conversations: 0,
                appointments: 0,
                value: 0,
                lastContact: "Just now",
                status: "Active",
              });
              setOpen(false);
            } catch (error) {
              window.dispatchEvent(
                new CustomEvent("toast", {
                  detail:
                    error instanceof Error
                      ? error.message
                      : "Unable to add customer",
                }),
              );
            }
          }}
        >
          <Field label="Full name">
            <input name="name" required minLength={2} />
          </Field>
          <Field label="Email">
            <input name="email" type="email" required />
          </Field>
          <div className="form-row">
            <Field label="Phone">
              <input name="phone" type="tel" required />
            </Field>
            <Field label="Location">
              <input name="location" required />
            </Field>
          </div>
          <Button type="submit">Add customer</Button>
        </form>
      </Modal>
      <Modal
        open={Boolean(deleteId)}
        title="Delete customer?"
        onClose={() => setDeleteId(null)}
      >
        <p>This action removes the customer and related tenant records.</p>
        <div className="modal-actions">
          <Button variant="secondary" onClick={() => setDeleteId(null)}>
            Cancel
          </Button>
          <Button
            variant="danger"
            onClick={async () => {
              const ids = checked.includes(deleteId ?? "")
                ? checked
                : [deleteId!];
              try {
                if (backend) await Promise.all(ids.map(deleteCustomerAction));
                ids.forEach(removeCustomer);
                setChecked([]);
                setSelected(null);
                setDeleteId(null);
              } catch (error) {
                window.dispatchEvent(
                  new CustomEvent("toast", {
                    detail:
                      error instanceof Error
                        ? error.message
                        : "Unable to delete customer",
                  }),
                );
              }
            }}
          >
            Delete
          </Button>
        </div>
      </Modal>
    </div>
  );
}

export function ServicesPage() {
  const money = useMoney();
  const services = useAppStore((s) => s.services);
  const remove = useAppStore((s) => s.deleteService);
  const update = useAppStore((s) => s.updateService);
  const backend = useAppStore((s) => s.backendConnected);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Service | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  useEffect(() => pageAction("/services", () => setOpen(true)), []);
  return (
    <div className="page">
      <div className="page-heading">
        <div>
          <h2>Services</h2>
          <p>Define what Ava can quote and book.</p>
        </div>
      </div>
      <div className="service-grid">
        {services.map((s) => (
          <Card className="service-card" key={s.id}>
            <div className="service-top">
              <span>
                <Wrench size={20} />
              </span>
              <div>
                <button
                  className="icon-button"
                  aria-label={`Edit ${s.name}`}
                  onClick={() => setEditing(s)}
                >
                  <Edit3 size={15} />
                </button>
                <button
                  className="icon-button"
                  aria-label={`Delete ${s.name}`}
                  onClick={() => setDeleteId(s.id)}
                >
                  <Trash2 size={15} />
                </button>
              </div>
            </div>
            <Badge tone={s.active ? "green" : "gray"}>
              {s.active ? "Active" : "Inactive"}
            </Badge>
            <h3>{s.name}</h3>
            <p>{s.description}</p>
            <dl>
              <div>
                <dt>Starting at</dt>
                <dd>{money(s.price)}</dd>
              </div>
              <div>
                <dt>Duration</dt>
                <dd>{s.duration}</dd>
              </div>
              <div>
                <dt>Bookings</dt>
                <dd>{s.bookings}</dd>
              </div>
            </dl>
            <label className="switch-line">
              <input
                type="checkbox"
                checked={s.active}
                onChange={async (e) => {
                  const active = e.target.checked;
                  try {
                    if (backend)
                      await updateServiceAction(s.id, {
                        active,
                        booking_enabled: active,
                      });
                    update(s.id, { active });
                  } catch (error) {
                    window.dispatchEvent(
                      new CustomEvent("toast", {
                        detail:
                          error instanceof Error
                            ? error.message
                            : "Unable to update service",
                      }),
                    );
                  }
                }}
              />
              <span />
              Available for booking
            </label>
          </Card>
        ))}
      </div>
      <AddServiceModal open={open} onClose={() => setOpen(false)} />
      {editing && (
        <AddServiceModal
          open={Boolean(editing)}
          onClose={() => setEditing(null)}
          initial={editing}
        />
      )}
      <Modal
        open={Boolean(deleteId)}
        title="Delete service?"
        onClose={() => setDeleteId(null)}
      >
        <p>
          Services with appointments cannot be deleted until those appointments
          are reassigned.
        </p>
        <div className="modal-actions">
          <Button variant="secondary" onClick={() => setDeleteId(null)}>
            Cancel
          </Button>
          <Button
            variant="danger"
            onClick={async () => {
              if (!deleteId) return;
              try {
                if (backend) await deleteServiceAction(deleteId);
                remove(deleteId);
                setDeleteId(null);
              } catch (error) {
                window.dispatchEvent(
                  new CustomEvent("toast", {
                    detail:
                      error instanceof Error
                        ? error.message
                        : "Unable to delete service",
                  }),
                );
              }
            }}
          >
            Delete service
          </Button>
        </div>
      </Modal>
    </div>
  );
}
