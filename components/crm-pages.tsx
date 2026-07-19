"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowRight,
  ArrowUpRight,
  CalendarCheck,
  CheckCircle2,
  ChevronDown,
  CircleDollarSign,
  Contact,
  Download,
  Edit3,
  FileText,
  LayoutGrid,
  List,
  MessageSquare,
  MoreHorizontal,
  Plus,
  Search,
  Trash2,
  TrendingUp,
  UserCheck,
  UserPlus,
  Users,
} from "lucide-react";
import {
  createCustomerAction,
  deleteCustomerAction,
  updateCustomerAction,
  updateLeadAction,
} from "@/actions/data";
import { AddLeadModal, AppointmentModal } from "@/components/forms";
import {
  Avatar,
  Badge,
  Button,
  Card,
  Drawer,
  EmptyState,
  Field,
  Modal,
  PageHeader,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui";
import { useAppStore } from "@/store/app-store";
import type { Customer, Lead, Status } from "@/types";
import { useBackend } from "@/components/backend-provider";
import { formatCurrency, isValidPhoneForCountry } from "@/lib/localization";

const notify = (
  message: string,
  tone: "success" | "error" | "warning" | "info" = "success",
) =>
  window.dispatchEvent(
    new CustomEvent("toast", { detail: { message: message, tone } }),
  );
const pageAction = (path: string, action: () => void) => {
  const handler = (event: Event) => {
    if ((event as CustomEvent).detail === path) action();
  };
  window.addEventListener("page-action", handler);
  return () => window.removeEventListener("page-action", handler);
};
const tone = (status: string) =>
  status === "Converted" || status === "Qualified" || status === "Active"
    ? "green"
    : status === "Contacted"
      ? "amber"
      : status === "Lost" || status === "Inactive"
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
const useMoney = () => {
  const { payload } = useBackend();
  return (value: number) =>
    formatCurrency(
      value,
      payload?.localization.currencyCode ?? "USD",
      payload?.localization.locale ?? "en-US",
    );
};

function OverviewCard({
  label,
  value,
  detail,
  icon: Icon,
  trend,
}: {
  label: string;
  value: string;
  detail: string;
  icon: typeof Users;
  trend?: string;
}) {
  return (
    <Card className="crm-overview-card">
      <div className="crm-overview-top">
        <span>
          <Icon size={18} />
        </span>
        {trend ? (
          <Badge tone="green">
            <ArrowUpRight size={11} />
            {trend}
          </Badge>
        ) : (
          <small className="comparison-unavailable">No comparison data</small>
        )}
      </div>
      <strong>{value}</strong>
      <b>{label}</b>
      <small>{detail}</small>
    </Card>
  );
}

export function LeadsCrmPage() {
  const money = useMoney();
  const leads = useAppStore((state) => state.leads);
  const customers = useAppStore((state) => state.customers);
  const conversations = useAppStore((state) => state.conversations);
  const appointments = useAppStore((state) => state.appointments);
  const update = useAppStore((state) => state.updateLead);
  const remove = useAppStore((state) => state.deleteLead);
  const addCustomer = useAppStore((state) => state.addCustomer);
  const backend = useAppStore((state) => state.backendConnected);
  const [view, setView] = useState<"pipeline" | "table">("pipeline");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("All");
  const [source, setSource] = useState("All");
  const [sort, setSort] = useState<keyof Lead>("activity");
  const [direction, setDirection] = useState<"asc" | "desc">("desc");
  const [selected, setSelected] = useState<Lead | null>(null);
  const [checked, setChecked] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [convertLead, setConvertLead] = useState<Lead | null>(null);
  const [appointmentOpen, setAppointmentOpen] = useState(false);
  const [page, setPage] = useState(1);
  const pageSize = 8;

  useEffect(() => pageAction("/leads", () => setOpen(true)), []);
  const filtered = useMemo(
    () =>
      leads
        .filter(
          (lead) =>
            `${lead.name} ${lead.email} ${lead.phone} ${lead.service} ${lead.location}`
              .toLowerCase()
              .includes(query.toLowerCase()) &&
            (status === "All" || lead.status === status) &&
            (source === "All" || lead.source === source),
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
  const pipelineValue = leads.reduce((sum, lead) => sum + lead.value, 0);
  const converted = leads.filter((lead) => lead.status === "Converted").length;
  const conversionRate = leads.length
    ? Math.round((converted / leads.length) * 100)
    : 0;
  const toggleSort = (key: keyof Lead) => {
    if (sort === key)
      setDirection((value) => (value === "asc" ? "desc" : "asc"));
    else {
      setSort(key);
      setDirection("asc");
    }
  };
  const statusForPipeline = (lead: Lead) =>
    appointments.some(
      (item) =>
        item.customerId === lead.customerId && item.status !== "Cancelled",
    ) && !["Converted", "Lost"].includes(lead.status)
      ? "Appointment Scheduled"
      : lead.status;
  const pipelineColumns = [
    "New",
    "Contacted",
    "Qualified",
    "Appointment Scheduled",
    "Converted",
    "Lost",
  ];
  const changeStatus = async (lead: Lead, next: Status) => {
    try {
      if (backend)
        await updateLeadAction(lead.id, { status: next.toLowerCase() });
      update(lead.id, { status: next });
      setSelected((current) =>
        current?.id === lead.id ? { ...current, status: next } : current,
      );
      notify(`Lead moved to ${next}`);
    } catch (error) {
      notify(
        error instanceof Error ? error.message : "Unable to update lead",
        "error",
      );
    }
  };
  const confirmConversion = async () => {
    if (!convertLead) return;
    const lead = convertLead;
    try {
      if (backend) await updateLeadAction(lead.id, { status: "converted" });
      if (!customers.some((customer) => customer.id === lead.customerId))
        addCustomer({
          id: lead.customerId,
          name: lead.name,
          email: lead.email,
          phone: lead.phone,
          location: lead.location,
          conversations: conversations.filter(
            (item) => item.customerId === lead.customerId,
          ).length,
          appointments: appointments.filter(
            (item) => item.customerId === lead.customerId,
          ).length,
          value: lead.value,
          lastContact: lead.activity,
          status: "Active",
        });
      update(lead.id, { status: "Converted" });
      setSelected((current) =>
        current?.id === lead.id ? { ...current, status: "Converted" } : current,
      );
      setConvertLead(null);
      notify("Lead converted to customer");
    } catch (error) {
      notify(
        error instanceof Error ? error.message : "Unable to convert lead",
        "error",
      );
    }
  };

  return (
    <div className="page crm-page leads-crm-page">
      <PageHeader
        title="Leads"
        description="Track opportunities and convert conversations into customers."
        actions={
          <Button onClick={() => setOpen(true)}>
            <Plus size={16} />
            Add Lead
          </Button>
        }
      />
      <section
        className="crm-overview-grid leads-overview"
        aria-label="Lead overview"
      >
        <OverviewCard
          label="Total Leads"
          value={leads.length.toLocaleString()}
          detail="Across every channel"
          icon={Users}
        />
        <OverviewCard
          label="New Leads"
          value={leads
            .filter((lead) => lead.status === "New")
            .length.toLocaleString()}
          detail="Awaiting first follow-up"
          icon={UserPlus}
        />
        <OverviewCard
          label="Qualified Leads"
          value={leads
            .filter((lead) => lead.status === "Qualified")
            .length.toLocaleString()}
          detail="Ready for next step"
          icon={CheckCircle2}
        />
        <OverviewCard
          label="Conversion Rate"
          value={`${conversionRate}%`}
          detail="Lead-to-customer rate"
          icon={TrendingUp}
        />
        <OverviewCard
          label="Pipeline Value"
          value={money(pipelineValue)}
          detail="Estimated opportunity value"
          icon={CircleDollarSign}
        />
      </section>

      <Card className="crm-workspace-card">
        <div className="crm-toolbar">
          <div className="crm-view-toggle" role="group" aria-label="Lead view">
            <button
              className={view === "pipeline" ? "active" : ""}
              onClick={() => setView("pipeline")}
            >
              <LayoutGrid size={15} />
              Pipeline
            </button>
            <button
              className={view === "table" ? "active" : ""}
              onClick={() => setView("table")}
            >
              <List size={15} />
              Table
            </button>
          </div>
          <div className="crm-search">
            <Search size={16} />
            <input
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setPage(1);
              }}
              placeholder="Search leads..."
              aria-label="Search leads"
            />
          </div>
          <select
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setPage(1);
            }}
            aria-label="Lead status"
          >
            <option>All</option>
            <option>New</option>
            <option>Contacted</option>
            <option>Qualified</option>
            <option>Converted</option>
            <option>Lost</option>
          </select>
          <select
            value={source}
            onChange={(event) => {
              setSource(event.target.value);
              setPage(1);
            }}
            aria-label="Lead source"
          >
            <option>All</option>
            <option>WhatsApp</option>
            <option>Website</option>
            <option>Referral</option>
            <option>Manual</option>
          </select>
          <Button
            variant="secondary"
            onClick={() =>
              downloadCsv("avyrova-leads.csv", [
                [
                  "Name",
                  "Email",
                  "Phone",
                  "Service",
                  "Source",
                  "Status",
                  "Value",
                  "Assigned",
                ],
                ...filtered.map((lead) => [
                  lead.name,
                  lead.email,
                  lead.phone,
                  lead.service,
                  lead.source,
                  lead.status,
                  lead.value,
                  lead.assignee,
                ]),
              ])
            }
          >
            <Download size={15} />
            Export
          </Button>
        </div>
        {checked.length > 0 && (
          <div className="bulk-bar">
            <b>{checked.length} selected</b>
            <Button
              variant="secondary"
              onClick={() => {
                checked.forEach((id) => {
                  const lead = leads.find((item) => item.id === id);
                  if (lead) void changeStatus(lead, "Contacted");
                });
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

        {view === "pipeline" ? (
          <div className="lead-pipeline">
            {pipelineColumns.map((column) => {
              const items = filtered.filter(
                (lead) => statusForPipeline(lead) === column,
              );
              const value = items.reduce((sum, lead) => sum + lead.value, 0);
              return (
                <section className="pipeline-column" key={column}>
                  <header>
                    <span>
                      <i
                        className={`pipeline-dot status-${column.toLowerCase().replaceAll(" ", "-")}`}
                      />
                      <b>{column}</b>
                      <em>{items.length}</em>
                    </span>
                    <small>{money(value)}</small>
                  </header>
                  <div>
                    {items.map((lead) => (
                      <button
                        className="pipeline-card"
                        key={lead.id}
                        onClick={() => setSelected(lead)}
                      >
                        <div className="pipeline-person">
                          <Avatar name={lead.name} small />
                          <span>
                            <b>{lead.name}</b>
                            <small>{lead.service}</small>
                          </span>
                          {lead.value >= 3000 && <i title="High priority" />}
                        </div>
                        <div className="pipeline-tags">
                          <Badge tone="gray">{lead.source}</Badge>
                          <strong>{money(lead.value)}</strong>
                        </div>
                        <footer>
                          <span>
                            <UserCheck size={12} />
                            {lead.assignee}
                          </span>
                          <time>{lead.activity}</time>
                        </footer>
                      </button>
                    )) || null}
                    {!items.length && (
                      <div className="pipeline-empty">No leads</div>
                    )}
                  </div>
                </section>
              );
            })}
          </div>
        ) : (
          <>
            <Table className="crm-table">
              <TableHead>
                <TableRow>
                  <TableHeader>
                    <input
                      type="checkbox"
                      aria-label="Select visible leads"
                      checked={
                        visible.length > 0 &&
                        visible.every((lead) => checked.includes(lead.id))
                      }
                      onChange={(event) =>
                        setChecked(
                          event.target.checked
                            ? [
                                ...new Set([
                                  ...checked,
                                  ...visible.map((lead) => lead.id),
                                ]),
                              ]
                            : checked.filter(
                                (id) => !visible.some((lead) => lead.id === id),
                              ),
                        )
                      }
                    />
                  </TableHeader>
                  {[
                    ["name", "Name"],
                    ["email", "Contact"],
                    ["source", "Source"],
                    ["status", "Status"],
                    ["value", "Value"],
                    ["assignee", "Assigned"],
                    ["activity", "Last activity"],
                  ].map(([key, label]) => (
                    <TableHeader key={key}>
                      <button
                        className="sort-button"
                        onClick={() => toggleSort(key as keyof Lead)}
                      >
                        {label}
                        {sort === key && <ChevronDown size={13} />}
                      </button>
                    </TableHeader>
                  ))}
                  <TableHeader>Created</TableHeader>
                  <TableHeader>
                    <span className="sr-only">Actions</span>
                  </TableHeader>
                </TableRow>
              </TableHead>
              <TableBody>
                {visible.map((lead) => (
                  <TableRow key={lead.id} className="crm-clickable-row">
                    <TableCell>
                      <input
                        type="checkbox"
                        aria-label={`Select ${lead.name}`}
                        checked={checked.includes(lead.id)}
                        onChange={(event) =>
                          setChecked(
                            event.target.checked
                              ? [...checked, lead.id]
                              : checked.filter((id) => id !== lead.id),
                          )
                        }
                      />
                    </TableCell>
                    <TableCell>
                      <button
                        className="crm-person-cell"
                        onClick={() => setSelected(lead)}
                      >
                        <Avatar name={lead.name} small />
                        <span>
                          <b>{lead.name}</b>
                          <small>{lead.service}</small>
                        </span>
                      </button>
                    </TableCell>
                    <TableCell>
                      <span className="crm-contact-cell">
                        <b>{lead.email}</b>
                        <small>{lead.phone}</small>
                      </span>
                    </TableCell>
                    <TableCell>
                      <Badge tone="gray">{lead.source}</Badge>
                    </TableCell>
                    <TableCell>
                      <Badge tone={tone(lead.status)}>{lead.status}</Badge>
                    </TableCell>
                    <TableCell>
                      <b>{money(lead.value)}</b>
                    </TableCell>
                    <TableCell>{lead.assignee}</TableCell>
                    <TableCell>{lead.activity}</TableCell>
                    <TableCell>Jul 2026</TableCell>
                    <TableCell>
                      <button
                        className="icon-button"
                        aria-label={`Open ${lead.name}`}
                        onClick={() => setSelected(lead)}
                      >
                        <MoreHorizontal size={16} />
                      </button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {!visible.length && (
              <EmptyState
                icon={<Contact size={22} />}
                title="No leads found"
                body="Adjust your filters or add a new opportunity to the pipeline."
                action={<Button onClick={() => setOpen(true)}>Add Lead</Button>}
              />
            )}
            <div className="crm-pagination">
              <span>
                Showing {visible.length} of {filtered.length}
              </span>
              <div>
                <Button
                  variant="secondary"
                  disabled={page === 1}
                  onClick={() => setPage((value) => value - 1)}
                >
                  Previous
                </Button>
                <span>
                  Page {page} of {pages}
                </span>
                <Button
                  variant="secondary"
                  disabled={page === pages}
                  onClick={() => setPage((value) => value + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          </>
        )}
      </Card>

      <Drawer
        open={Boolean(selected)}
        title={selected?.name ?? "Lead details"}
        onClose={() => setSelected(null)}
      >
        {selected && (
          <LeadDrawer
            lead={selected}
            conversations={conversations.filter(
              (item) => item.customerId === selected.customerId,
            )}
            appointments={appointments.filter(
              (item) => item.customerId === selected.customerId,
            )}
            onStatus={(next) => void changeStatus(selected, next)}
            onAssign={(assignee) => {
              update(selected.id, { assignee });
              setSelected({ ...selected, assignee });
              notify(`Assigned to ${assignee}`);
            }}
            onAppointment={() => setAppointmentOpen(true)}
            onConvert={() => setConvertLead(selected)}
            onDelete={() => setDeleteId(selected.id)}
          />
        )}
      </Drawer>
      <AddLeadModal open={open} onClose={() => setOpen(false)} />
      <AppointmentModal
        open={appointmentOpen}
        onClose={() => setAppointmentOpen(false)}
      />
      <Modal
        open={Boolean(convertLead)}
        title="Convert this lead into a customer?"
        onClose={() => setConvertLead(null)}
      >
        <div className="conversion-confirm">
          <span>
            <ArrowRight size={21} />
          </span>
          <div>
            <b>{convertLead?.name}</b>
            <small>
              Conversation history and appointments will remain linked.
            </small>
          </div>
        </div>
        <p>
          The lead will be marked as converted and become available in the
          customer directory.
        </p>
        <div className="modal-actions">
          <Button variant="secondary" onClick={() => setConvertLead(null)}>
            Cancel
          </Button>
          <Button onClick={confirmConversion}>Convert to customer</Button>
        </div>
      </Modal>
      <Modal
        open={Boolean(deleteId)}
        title="Delete lead?"
        onClose={() => setDeleteId(null)}
      >
        <p>This removes the lead from the current workspace.</p>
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

function LeadDrawer({
  lead,
  conversations,
  appointments,
  onStatus,
  onAssign,
  onAppointment,
  onConvert,
  onDelete,
}: {
  lead: Lead;
  conversations: ReturnType<typeof useAppStore.getState>["conversations"];
  appointments: ReturnType<typeof useAppStore.getState>["appointments"];
  onStatus: (status: Status) => void;
  onAssign: (name: string) => void;
  onAppointment: () => void;
  onConvert: () => void;
  onDelete: () => void;
}) {
  const money = useMoney();
  const { payload } = useBackend();
  const [note, setNote] = useState("");
  return (
    <div className="crm-detail-drawer">
      <div className="crm-profile-hero">
        <Avatar name={lead.name} />
        <div>
          <h3>{lead.name}</h3>
          <p>
            {lead.email} · {lead.phone}
          </p>
          <span>
            <Badge tone="gray">{lead.source}</Badge>
            <Badge tone={tone(lead.status)}>{lead.status}</Badge>
          </span>
        </div>
      </div>
      <section>
        <h4>Opportunity</h4>
        <dl className="crm-detail-list">
          <div>
            <dt>Estimated value</dt>
            <dd>{money(lead.value)}</dd>
          </div>
          <div>
            <dt>Service interest</dt>
            <dd>{lead.service}</dd>
          </div>
          <div>
            <dt>Priority</dt>
            <dd>{lead.value >= 3000 ? "High" : "Standard"}</dd>
          </div>
          <div>
            <dt>Location</dt>
            <dd>{lead.location}</dd>
          </div>
        </dl>
      </section>
      <section>
        <h4>Ownership and status</h4>
        <div className="crm-field-row">
          <Field label="Status">
            <select
              value={lead.status}
              onChange={(event) => onStatus(event.target.value as Status)}
            >
              <option>New</option>
              <option>Contacted</option>
              <option>Qualified</option>
              <option>Converted</option>
              <option>Lost</option>
            </select>
          </Field>
          <Field label="Assigned owner">
            <select
              value={lead.assignee}
              onChange={(event) => onAssign(event.target.value)}
            >
              <option>Unassigned</option>
              {(payload?.members.map((member) => member.name) ?? []).map(
                (name) => (
                  <option key={name}>{name}</option>
                ),
              )}
            </select>
          </Field>
        </div>
      </section>
      <section>
        <h4>Activity timeline</h4>
        <div className="crm-timeline">
          <div>
            <span>
              <MessageSquare size={14} />
            </span>
            <p>
              <b>{conversations.length} linked conversations</b>
              <small>
                {conversations[0]?.preview ?? "No conversation activity yet"}
              </small>
            </p>
          </div>
          <div>
            <span>
              <CalendarCheck size={14} />
            </span>
            <p>
              <b>{appointments.length} appointments</b>
              <small>
                {appointments[0]
                  ? `${appointments[0].date} · ${appointments[0].status}`
                  : "No appointments scheduled"}
              </small>
            </p>
          </div>
          <div>
            <span>
              <TrendingUp size={14} />
            </span>
            <p>
              <b>Last activity</b>
              <small>{lead.activity}</small>
            </p>
          </div>
        </div>
      </section>
      <section>
        <h4>Internal note</h4>
        <textarea
          value={note}
          onChange={(event) => setNote(event.target.value)}
          rows={3}
          placeholder="Add context for your team..."
        />
        <Button
          variant="secondary"
          disabled={!note.trim()}
          onClick={() => {
            notify("Lead note added");
            setNote("");
          }}
        >
          <FileText size={14} />
          Add note
        </Button>
      </section>
      <div className="crm-drawer-actions">
        <Button variant="secondary" onClick={onAppointment}>
          <CalendarCheck size={15} />
          Create appointment
        </Button>
        {lead.status !== "Converted" && (
          <Button onClick={onConvert}>
            <CheckCircle2 size={15} />
            Convert to customer
          </Button>
        )}
        <Button variant="danger" onClick={onDelete}>
          <Trash2 size={15} />
          Delete lead
        </Button>
      </div>
    </div>
  );
}

export function CustomersCrmPage() {
  const money = useMoney();
  const router = useRouter();
  const searchParams = useSearchParams();
  const customers = useAppStore((state) => state.customers);
  const conversations = useAppStore((state) => state.conversations);
  const appointments = useAppStore((state) => state.appointments);
  const addCustomer = useAppStore((state) => state.addCustomer);
  const updateCustomer = useAppStore((state) => state.updateCustomer);
  const removeCustomer = useAppStore((state) => state.deleteCustomer);
  const backend = useAppStore((state) => state.backendConnected);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("All");
  const [sort, setSort] = useState<keyof Customer>("name");
  const [direction, setDirection] = useState<"asc" | "desc">("asc");
  const [selected, setSelected] = useState<Customer | null>(null);
  const [checked, setChecked] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);
  const [appointmentOpen, setAppointmentOpen] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const pageSize = 8;
  useEffect(() => pageAction("/customers", () => setOpen(true)), []);
  const requestedNewCustomer = searchParams.get("action") === "new";
  const filtered = useMemo(
    () =>
      customers
        .filter(
          (customer) =>
            `${customer.name} ${customer.email} ${customer.phone} ${customer.location}`
              .toLowerCase()
              .includes(query.toLowerCase()) &&
            (filter === "All" || customer.status === filter),
        )
        .sort(
          (a, b) =>
            String(a[sort]).localeCompare(String(b[sort]), undefined, {
              numeric: true,
            }) * (direction === "asc" ? 1 : -1),
        ),
    [customers, query, filter, sort, direction],
  );
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const visible = filtered.slice((page - 1) * pageSize, page * pageSize);
  const totalValue = customers.reduce(
    (sum, customer) => sum + customer.value,
    0,
  );
  const toggleSort = (key: keyof Customer) => {
    if (sort === key)
      setDirection((value) => (value === "asc" ? "desc" : "asc"));
    else {
      setSort(key);
      setDirection("asc");
    }
  };

  return (
    <div className="page crm-page customers-crm-page">
      <PageHeader
        title="Customers"
        description="Manage relationships and customer history."
        actions={
          <Button onClick={() => setOpen(true)}>
            <Plus size={16} />
            Add Customer
          </Button>
        }
      />
      <section className="crm-overview-grid" aria-label="Customer overview">
        <OverviewCard
          label="Total Customers"
          value={customers.length.toLocaleString()}
          detail="Complete customer directory"
          icon={Users}
        />
        <OverviewCard
          label="Active Customers"
          value={customers
            .filter((customer) => customer.status === "Active")
            .length.toLocaleString()}
          detail="Engaged this cycle"
          icon={UserCheck}
        />
        <OverviewCard
          label="Returning Customers"
          value={customers
            .filter((customer) => customer.conversations > 1)
            .length.toLocaleString()}
          detail="More than one conversation"
          icon={TrendingUp}
        />
        <OverviewCard
          label="Customer Lifetime Value"
          value={money(totalValue)}
          detail="Across active relationships"
          icon={CircleDollarSign}
        />
      </section>
      <Card className="crm-workspace-card customer-directory-card">
        <div className="crm-toolbar">
          <div className="crm-toolbar-title">
            <span>
              <Contact size={17} />
            </span>
            <div>
              <b>Customer directory</b>
              <small>{filtered.length} relationships</small>
            </div>
          </div>
          <div className="crm-search">
            <Search size={16} />
            <input
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setPage(1);
              }}
              placeholder="Search customers..."
              aria-label="Search customers"
            />
          </div>
          <select
            value={filter}
            onChange={(event) => {
              setFilter(event.target.value);
              setPage(1);
            }}
            aria-label="Customer status"
          >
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
                  "Status",
                  "Conversations",
                  "Appointments",
                  "Lifetime value",
                  "Last interaction",
                ],
                ...filtered.map((customer) => [
                  customer.name,
                  customer.email,
                  customer.phone,
                  customer.status,
                  customer.conversations,
                  customer.appointments,
                  customer.value,
                  customer.lastContact,
                ]),
              ])
            }
          >
            <Download size={15} />
            Export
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
        <Table className="crm-table customer-table">
          <TableHead>
            <TableRow>
              <TableHeader>
                <input
                  type="checkbox"
                  aria-label="Select visible customers"
                  checked={
                    visible.length > 0 &&
                    visible.every((customer) => checked.includes(customer.id))
                  }
                  onChange={(event) =>
                    setChecked(
                      event.target.checked
                        ? visible.map((customer) => customer.id)
                        : [],
                    )
                  }
                />
              </TableHeader>
              {[
                ["name", "Customer"],
                ["email", "Contact"],
                ["status", "Status"],
                ["conversations", "Conversations"],
                ["appointments", "Appointments"],
                ["value", "Lifetime value"],
                ["lastContact", "Last interaction"],
              ].map(([key, label]) => (
                <TableHeader key={key}>
                  <button
                    className="sort-button"
                    onClick={() => toggleSort(key as keyof Customer)}
                  >
                    {label}
                    {sort === key && <ChevronDown size={13} />}
                  </button>
                </TableHeader>
              ))}
              <TableHeader>
                <span className="sr-only">Actions</span>
              </TableHeader>
            </TableRow>
          </TableHead>
          <TableBody>
            {visible.map((customer) => (
              <TableRow key={customer.id} className="crm-clickable-row">
                <TableCell>
                  <input
                    type="checkbox"
                    aria-label={`Select ${customer.name}`}
                    checked={checked.includes(customer.id)}
                    onChange={(event) =>
                      setChecked(
                        event.target.checked
                          ? [...checked, customer.id]
                          : checked.filter((id) => id !== customer.id),
                      )
                    }
                  />
                </TableCell>
                <TableCell>
                  <button
                    className="crm-person-cell"
                    onClick={() => setSelected(customer)}
                  >
                    <Avatar name={customer.name} small />
                    <span>
                      <b>{customer.name}</b>
                      <small>{customer.location}</small>
                    </span>
                  </button>
                </TableCell>
                <TableCell>
                  <span className="crm-contact-cell">
                    <b>{customer.email}</b>
                    <small>{customer.phone}</small>
                  </span>
                </TableCell>
                <TableCell>
                  <Badge tone={tone(customer.status)}>{customer.status}</Badge>
                </TableCell>
                <TableCell>{customer.conversations}</TableCell>
                <TableCell>{customer.appointments}</TableCell>
                <TableCell>
                  <b>{money(customer.value)}</b>
                </TableCell>
                <TableCell>{customer.lastContact}</TableCell>
                <TableCell>
                  <button
                    className="icon-button"
                    aria-label={`Open ${customer.name}`}
                    onClick={() => setSelected(customer)}
                  >
                    <MoreHorizontal size={16} />
                  </button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <div className="crm-mobile-cards">
          {visible.map((customer) => (
            <button key={customer.id} onClick={() => setSelected(customer)}>
              <Avatar name={customer.name} />
              <span>
                <b>{customer.name}</b>
                <small>{customer.email}</small>
                <em>{customer.lastContact}</em>
              </span>
              <div>
                <Badge tone={tone(customer.status)}>{customer.status}</Badge>
                <strong>{money(customer.value)}</strong>
              </div>
            </button>
          ))}
        </div>
        {!visible.length && (
          <EmptyState
            icon={<Users size={22} />}
            title="No customers found"
            body="Adjust your filters or add a customer to begin building the relationship."
            action={<Button onClick={() => setOpen(true)}>Add Customer</Button>}
          />
        )}
        <div className="crm-pagination">
          <span>
            Showing {visible.length} of {filtered.length}
          </span>
          <div>
            <Button
              variant="secondary"
              disabled={page === 1}
              onClick={() => setPage((value) => value - 1)}
            >
              Previous
            </Button>
            <span>
              Page {page} of {pages}
            </span>
            <Button
              variant="secondary"
              disabled={page === pages}
              onClick={() => setPage((value) => value + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      </Card>
      <Drawer
        open={Boolean(selected)}
        title={selected?.name ?? "Customer profile"}
        onClose={() => setSelected(null)}
      >
        {selected && (
          <CustomerDrawer
            customer={selected}
            conversations={conversations.filter(
              (item) => item.customerId === selected.id,
            )}
            appointments={appointments.filter(
              (item) => item.customerId === selected.id,
            )}
            onConversation={() =>
              router.push(
                `/conversations?selected=${conversations.find((item) => item.customerId === selected.id)?.id ?? ""}`,
              )
            }
            onAppointment={() => setAppointmentOpen(true)}
            onEdit={() => setEditing(selected)}
            onDelete={() => setDeleteId(selected.id)}
          />
        )}
      </Drawer>
      <CustomerModal
        open={open || Boolean(editing) || requestedNewCustomer}
        customer={editing}
        backend={backend}
        onClose={() => {
          setOpen(false);
          setEditing(null);
          if (requestedNewCustomer) router.replace("/customers");
        }}
        onSaved={(customer) => {
          if (editing) {
            updateCustomer(editing.id, customer);
            setSelected((current) =>
              current?.id === editing.id
                ? { ...current, ...customer }
                : current,
            );
          } else addCustomer(customer as Customer);
          setOpen(false);
          setEditing(null);
          if (requestedNewCustomer) router.replace("/customers");
        }}
      />
      <AppointmentModal
        open={appointmentOpen}
        onClose={() => setAppointmentOpen(false)}
      />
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
                notify(
                  error instanceof Error
                    ? error.message
                    : "Unable to delete customer",
                  "error",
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

function CustomerDrawer({
  customer,
  conversations,
  appointments,
  onConversation,
  onAppointment,
  onEdit,
  onDelete,
}: {
  customer: Customer;
  conversations: ReturnType<typeof useAppStore.getState>["conversations"];
  appointments: ReturnType<typeof useAppStore.getState>["appointments"];
  onConversation: () => void;
  onAppointment: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const money = useMoney();
  const [note, setNote] = useState("");
  return (
    <div className="crm-detail-drawer customer-detail">
      <div className="crm-profile-hero">
        <Avatar name={customer.name} />
        <div>
          <h3>{customer.name}</h3>
          <p>
            {customer.email} · {customer.phone}
          </p>
          <span>
            <Badge tone={tone(customer.status)}>{customer.status}</Badge>
            <Badge tone="gray">Customer since Jul 2026</Badge>
          </span>
        </div>
      </div>
      <div className="relationship-cards">
        <div>
          <MessageSquare size={16} />
          <b>{customer.conversations}</b>
          <small>Conversations</small>
        </div>
        <div>
          <CalendarCheck size={16} />
          <b>{customer.appointments}</b>
          <small>Appointments</small>
        </div>
        <div>
          <CircleDollarSign size={16} />
          <b>{money(customer.value)}</b>
          <small>Lifetime value</small>
        </div>
      </div>
      <section>
        <h4>Profile</h4>
        <dl className="crm-detail-list">
          <div>
            <dt>Email</dt>
            <dd>{customer.email}</dd>
          </div>
          <div>
            <dt>Phone</dt>
            <dd>{customer.phone}</dd>
          </div>
          <div>
            <dt>Location</dt>
            <dd>{customer.location}</dd>
          </div>
          <div>
            <dt>Last interaction</dt>
            <dd>{customer.lastContact}</dd>
          </div>
        </dl>
      </section>
      <section>
        <h4>Conversation history</h4>
        {conversations.length ? (
          <div className="profile-history">
            {conversations.slice(0, 3).map((item) => (
              <button key={item.id} onClick={onConversation}>
                <span>
                  <MessageSquare size={14} />
                </span>
                <p>
                  <b>{item.channel} conversation</b>
                  <small>{item.summary}</small>
                </p>
                <time>{item.time}</time>
              </button>
            ))}
          </div>
        ) : (
          <p className="crm-muted">No linked conversations yet.</p>
        )}
      </section>
      <section>
        <h4>Appointments</h4>
        {appointments.length ? (
          <div className="profile-history">
            {appointments.slice(0, 3).map((item) => (
              <button key={item.id} onClick={onAppointment}>
                <span>
                  <CalendarCheck size={14} />
                </span>
                <p>
                  <b>{item.service}</b>
                  <small>
                    {item.date} · {item.time}
                  </small>
                </p>
                <Badge
                  tone={
                    item.status === "Completed"
                      ? "green"
                      : item.status === "Cancelled"
                        ? "red"
                        : "blue"
                  }
                >
                  {item.status}
                </Badge>
              </button>
            ))}
          </div>
        ) : (
          <p className="crm-muted">No appointments booked.</p>
        )}
      </section>
      <section>
        <h4>Internal notes</h4>
        <textarea
          value={note}
          onChange={(event) => setNote(event.target.value)}
          rows={4}
          placeholder="Add relationship context..."
        />
        <Button
          variant="secondary"
          disabled={!note.trim()}
          onClick={() => {
            notify("Customer note saved");
            setNote("");
          }}
        >
          <FileText size={14} />
          Save note
        </Button>
      </section>
      <div className="crm-drawer-actions">
        <Button onClick={onConversation}>
          <MessageSquare size={15} />
          Start conversation
        </Button>
        <Button variant="secondary" onClick={onAppointment}>
          <CalendarCheck size={15} />
          Book appointment
        </Button>
        <Button variant="secondary" onClick={onEdit}>
          <Edit3 size={15} />
          Edit customer
        </Button>
        <Button variant="danger" onClick={onDelete}>
          <Trash2 size={15} />
          Delete customer
        </Button>
      </div>
    </div>
  );
}

function CustomerModal({
  open,
  customer,
  backend,
  onClose,
  onSaved,
}: {
  open: boolean;
  customer: Customer | null;
  backend: boolean;
  onClose: () => void;
  onSaved: (customer: Customer | Partial<Customer>) => void;
}) {
  const { payload } = useBackend();
  const countryCode = payload?.localization.countryCode ?? "US";
  return (
    <Modal
      open={open}
      title={customer ? "Edit customer" : "Add customer"}
      onClose={onClose}
    >
      <form
        className="form-grid"
        onSubmit={async (event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          const values = {
            full_name: String(form.get("name")),
            email: String(form.get("email")),
            phone: String(form.get("phone")),
            location: String(form.get("location")),
          };
          try {
            if (!isValidPhoneForCountry(values.phone, countryCode))
              throw new Error(
                `Enter a valid ${countryCode} phone number, including the country code when applicable.`,
              );
            const row = backend
              ? customer
                ? await updateCustomerAction(customer.id, values)
                : await createCustomerAction(values)
              : null;
            const mapped = {
              id: row?.id ?? customer?.id ?? crypto.randomUUID(),
              name: row?.full_name ?? values.full_name,
              email: row?.email ?? values.email,
              phone: row?.phone ?? values.phone,
              location: row?.location ?? values.location,
              conversations: customer?.conversations ?? 0,
              appointments: customer?.appointments ?? 0,
              value: customer?.value ?? 0,
              lastContact: customer?.lastContact ?? "Just now",
              status: customer?.status ?? ("Active" as const),
            };
            onSaved(mapped);
            notify(customer ? "Customer updated" : "Customer added");
          } catch (error) {
            notify(
              error instanceof Error
                ? error.message
                : "Unable to save customer",
              "error",
            );
          }
        }}
      >
        <Field label="Full name">
          <input
            name="name"
            defaultValue={customer?.name}
            required
            minLength={2}
          />
        </Field>
        <Field label="Email">
          <input
            name="email"
            type="email"
            defaultValue={customer?.email}
            required
          />
        </Field>
        <div className="form-row">
          <Field label="Phone">
            <input
              name="phone"
              type="tel"
              defaultValue={customer?.phone}
              autoComplete="tel"
              inputMode="tel"
              title={`Enter a valid ${countryCode} phone number`}
              aria-describedby="customer-phone-help"
              required
            />
            <small id="customer-phone-help">
              Validated for {countryCode}; international format is recommended.
            </small>
          </Field>
          <Field label="Location">
            <input name="location" defaultValue={customer?.location} required />
          </Field>
        </div>
        <div className="modal-actions">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit">
            {customer ? "Save changes" : "Add customer"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
