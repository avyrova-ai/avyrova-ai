"use client";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useAppStore } from "@/store/app-store";
import { Button, Field, Modal } from "@/components/ui";
import {
  createAppointmentAction,
  createCustomerAction,
  createLeadAction,
  createServiceAction,
  getAppointmentSlotsAction,
  updateServiceAction,
} from "@/actions/data";
import { useBackend } from "@/components/backend-provider";
import { formatCurrency } from "@/lib/localization";

const serviceSchema = z.object({
  name: z.string().min(2, "Enter a service name"),
  category: z.string().min(2),
  description: z.string().min(10, "Add at least 10 characters"),
  price: z.number().min(1),
  duration: z.string().min(2),
  active: z.boolean(),
});
type ServiceForm = z.infer<typeof serviceSchema>;
export function AddServiceModal({
  open,
  onClose,
  initial,
}: {
  open: boolean;
  onClose: () => void;
  initial?: ServiceForm & { id: string };
}) {
  const add = useAppStore((s) => s.addService);
  const update = useAppStore((s) => s.updateService);
  const services = useAppStore((s) => s.services);
  const backend = useAppStore((s) => s.backendConnected);
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<ServiceForm>({
    resolver: zodResolver(serviceSchema),
    values: initial ?? {
      name: "",
      category: "HVAC",
      description: "",
      price: 149,
      duration: "60 min",
      active: true,
    },
  });
  const submit = async (values: ServiceForm) => {
    if (
      services.some(
        (s) =>
          s.id !== initial?.id &&
          s.name.trim().toLowerCase() === values.name.trim().toLowerCase(),
      )
    ) {
      setError("name", { message: "A service with this name already exists" });
      return;
    }
    try {
      const duration = Number(values.duration.match(/\d+/)?.[0] ?? 60);
      if (backend) {
        const row = initial
          ? await updateServiceAction(initial.id, {
              name: values.name,
              category: values.category,
              description: values.description,
              starting_price: values.price,
              duration_minutes: duration,
              active: values.active,
              booking_enabled: values.active,
            })
          : await createServiceAction({
              name: values.name,
              category: values.category,
              description: values.description,
              starting_price: values.price,
              duration_minutes: duration,
              active: values.active,
              booking_enabled: values.active,
            });
        if (row) {
          const mapped = {
            id: row.id,
            name: row.name,
            category: row.category,
            description: row.description,
            price: Number(row.starting_price),
            duration: `${row.duration_minutes} min`,
            active: row.active,
            bookings: services.find((s) => s.id === initial?.id)?.bookings ?? 0,
          };
          if (initial) update(initial.id, mapped);
          else add(mapped);
        }
      } else if (initial) update(initial.id, values);
      else add({ id: crypto.randomUUID(), bookings: 0, ...values });
      window.dispatchEvent(
        new CustomEvent("toast", {
          detail: initial ? "Service updated" : "Service added",
        }),
      );
      reset();
      onClose();
    } catch (error) {
      setError("root", {
        message:
          error instanceof Error ? error.message : "Unable to save service",
      });
    }
  };
  return (
    <Modal
      open={open}
      title={initial ? "Edit service" : "Add service"}
      onClose={onClose}
    >
      <form className="form-grid" onSubmit={handleSubmit(submit)}>
        {errors.root?.message && (
          <p className="form-error">{errors.root.message}</p>
        )}
        <Field label="Service name" error={errors.name?.message}>
          <input {...register("name")} />
        </Field>
        <Field label="Category" error={errors.category?.message}>
          <select {...register("category")}>
            <option>HVAC</option>
            <option>Plumbing</option>
            <option>Cleaning</option>
            <option>Electrical</option>
          </select>
        </Field>
        <Field label="Description" error={errors.description?.message}>
          <textarea {...register("description")} rows={3} />
        </Field>
        <div className="form-row">
          <Field label="Starting price" error={errors.price?.message}>
            <input
              type="number"
              {...register("price", { valueAsNumber: true })}
            />
          </Field>
          <Field label="Duration" error={errors.duration?.message}>
            <input {...register("duration")} />
          </Field>
        </div>
        <label className="switch-line">
          <input type="checkbox" {...register("active")} />
          <span />
          Available for booking
        </label>
        <div className="modal-actions">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit">Save service</Button>
        </div>
      </form>
    </Modal>
  );
}

const leadSchema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  phone: z.string().min(7),
  service: z.string().min(2),
  location: z.string().min(2),
  value: z.number().min(0),
});
type LeadForm = z.infer<typeof leadSchema>;
export function AddLeadModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const add = useAppStore((s) => s.addLead);
  const addCustomer = useAppStore((s) => s.addCustomer);
  const backend = useAppStore((s) => s.backendConnected);
  const services = useAppStore((s) => s.services);
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<LeadForm>({ resolver: zodResolver(leadSchema) });
  const submit = async (v: LeadForm) => {
    try {
      let id = crypto.randomUUID(),
        customerId = `customer-${id}`;
      if (backend) {
        const customer = await createCustomerAction({
          full_name: v.name,
          email: v.email,
          phone: v.phone,
          location: v.location,
        });
        if (!customer) throw new Error("Customer creation failed");
        customerId = customer.id;
        addCustomer({
          id: customer.id,
          name: customer.full_name,
          email: customer.email ?? "",
          phone: customer.phone ?? "",
          location: customer.location ?? "",
          conversations: 0,
          appointments: 0,
          value: 0,
          lastContact: "Just now",
          status: "Active",
        });
        const serviceId =
          services.find((s) => s.name === v.service)?.id ?? null;
        const row = await createLeadAction({
          customer_id: customerId,
          service_id: serviceId,
          source: "manual",
          status: "new",
          estimated_value: v.value,
          assigned_to: null,
          notes: "",
        });
        if (!row) throw new Error("Lead creation failed");
        id = row.id;
      }
      add({
        id,
        customerId,
        source: "Manual",
        status: "New",
        activity: "Just now",
        assignee: "Unassigned",
        ...v,
      });
      window.dispatchEvent(
        new CustomEvent("toast", { detail: "Lead added successfully" }),
      );
      reset();
      onClose();
    } catch (error) {
      setError("root", {
        message: error instanceof Error ? error.message : "Unable to add lead",
      });
    }
  };
  return (
    <Modal open={open} title="Add lead" onClose={onClose}>
      <form className="form-grid" onSubmit={handleSubmit(submit)}>
        {errors.root?.message && (
          <p className="form-error">{errors.root.message}</p>
        )}
        <Field label="Full name" error={errors.name?.message}>
          <input {...register("name")} />
        </Field>
        <div className="form-row">
          <Field label="Email" error={errors.email?.message}>
            <input type="email" {...register("email")} />
          </Field>
          <Field label="Phone" error={errors.phone?.message}>
            <input type="tel" {...register("phone")} />
          </Field>
        </div>
        <Field label="Service" error={errors.service?.message}>
          <select {...register("service")}>
            {services.map((service) => (
              <option key={service.id}>{service.name}</option>
            ))}
          </select>
        </Field>
        <div className="form-row">
          <Field label="Location" error={errors.location?.message}>
            <input {...register("location")} />
          </Field>
          <Field label="Estimated value" error={errors.value?.message}>
            <input
              type="number"
              {...register("value", { valueAsNumber: true })}
            />
          </Field>
        </div>
        <div className="modal-actions">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit">Add lead</Button>
        </div>
      </form>
    </Modal>
  );
}

type AppointmentSlot = Awaited<
  ReturnType<typeof getAppointmentSlotsAction>
>["slots"][number];
const dateKeyAt = (date: Date, timeZone: string) => {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    })
      .formatToParts(date)
      .map((part) => [part.type, part.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}`;
};
const localDateKey = (timeZone: string) => dateKeyAt(new Date(), timeZone);

export function AppointmentModal({
  open,
  onClose,
  initialCustomerId = "",
}: {
  open: boolean;
  onClose: () => void;
  initialCustomerId?: string;
}) {
  const { payload } = useBackend();
  const add = useAppStore((state) => state.addAppointment);
  const addCustomer = useAppStore((state) => state.addCustomer);
  const backend = useAppStore((state) => state.backendConnected);
  const customers = useAppStore((state) => state.customers);
  const allServices = useAppStore((state) => state.services);
  const services = useMemo(
    () =>
      allServices.filter(
        (service) => service.active && service.bookingEnabled !== false,
      ),
    [allServices],
  );
  const timezone = payload?.localization.timezone ?? "UTC";
  const today = localDateKey(timezone);
  const [customerId, setCustomerId] = useState("");
  const [customerQuery, setCustomerQuery] = useState("");
  const [serviceId, setServiceId] = useState("");
  const [date, setDate] = useState(today);
  const [slotId, setSlotId] = useState("");
  const [slots, setSlots] = useState<AppointmentSlot[]>([]);
  const [location, setLocation] = useState(
    payload?.training.profile.location ?? "",
  );
  const [staffId, setStaffId] = useState("");
  const [error, setError] = useState("");
  const [quickAdd, setQuickAdd] = useState(false);
  const [loadingSlots, startSlots] = useTransition();
  const [saving, startSaving] = useTransition();
  const initializedForOpen = useRef(false);
  const service = services.find((item) => item.id === serviceId);
  const customer = customers.find((item) => item.id === customerId);
  const selectedSlot = slots.find((slot) => slot.startsAt === slotId);

  useEffect(() => {
    if (!open) {
      initializedForOpen.current = false;
      return;
    }
    if (initializedForOpen.current) return;
    initializedForOpen.current = true;
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      setCustomerId(initialCustomerId);
      setCustomerQuery("");
      setServiceId(services[0]?.id ?? "");
      setDate(today);
      setSlotId("");
      setSlots([]);
      setLocation(payload?.training.profile.location ?? "");
      setStaffId("");
      setError("");
      setQuickAdd(false);
    });
    return () => {
      cancelled = true;
    };
  }, [
    initialCustomerId,
    open,
    payload?.training.profile.location,
    services,
    today,
  ]);
  useEffect(() => {
    if (!open || !service || !date || !backend) {
      queueMicrotask(() => {
        setSlots([]);
        setSlotId("");
      });
      return;
    }
    let cancelled = false;
    startSlots(async () => {
      try {
        const result = await getAppointmentSlotsAction({
          serviceName: service.name,
          date,
        });
        if (!cancelled) {
          setSlots(result.slots);
          setSlotId(result.slots[0]?.startsAt ?? "");
          setError("");
        }
      } catch (cause) {
        if (!cancelled) {
          setSlots([]);
          setSlotId("");
          setError(
            cause instanceof Error
              ? cause.message
              : "Unable to load availability.",
          );
        }
      }
    });
    return () => {
      cancelled = true;
    };
  }, [open, service, date, backend]);

  const createQuickCustomer = async (form: HTMLFormElement) => {
    const data = new FormData(form);
    const name = String(data.get("quick_name") ?? "").trim();
    const email = String(data.get("quick_email") ?? "").trim();
    const phone = String(data.get("quick_phone") ?? "").trim();
    if (
      name.length < 2 ||
      (email && !/^\S+@\S+\.\S+$/.test(email)) ||
      (phone && phone.replace(/\D/g, "").length < 7)
    )
      throw new Error(
        "Enter a name and a valid email or international phone number.",
      );
    const row = backend
      ? await createCustomerAction({ full_name: name, email, phone, location })
      : { id: crypto.randomUUID(), full_name: name, email, phone, location };
    addCustomer({
      id: row.id,
      name: row.full_name,
      email: row.email ?? "",
      phone: row.phone ?? "",
      location: row.location ?? location,
      conversations: 0,
      appointments: 0,
      value: 0,
      lastContact: "Just now",
      status: "Active",
    });
    setCustomerId(row.id);
    setQuickAdd(false);
  };

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!customer || !service || !selectedSlot || !location.trim()) {
      setError("Choose a customer, service, available time, and location.");
      return;
    }
    startSaving(async () => {
      try {
        let appointmentId = crypto.randomUUID();
        if (backend) {
          const row = await createAppointmentAction({
            customer_id: customer.id,
            service_id: service.id,
            assigned_to: staffId || null,
            starts_at: selectedSlot.startsAt,
            ends_at: selectedSlot.endsAt,
            status: "confirmed",
            location: location.trim(),
            notes: "Created by a team member",
          });
          appointmentId = row.id;
        }
        const startsAt = new Date(selectedSlot.startsAt);
        add({
          id: appointmentId,
          customerId: customer.id,
          serviceId: service.id,
          customer: customer.name,
          service: service.name,
          date: dateKeyAt(startsAt, timezone),
          time: new Intl.DateTimeFormat(
            payload?.localization.locale ?? "en-US",
            { timeZone: timezone, hour: "numeric", minute: "2-digit" },
          ).format(startsAt),
          duration: service.duration,
          durationMinutes:
            service.durationMinutes ??
            Number(service.duration.match(/\d+/)?.[0] ?? 60),
          location: location.trim(),
          technician:
            payload?.members.find((member) => member.userId === staffId)
              ?.name ?? "Unassigned",
          status: "Confirmed",
        });
        window.dispatchEvent(
          new CustomEvent("toast", { detail: "Appointment created" }),
        );
        onClose();
      } catch (cause) {
        setError(
          cause instanceof Error
            ? cause.message
            : "Unable to create appointment.",
        );
      }
    });
  };

  const matchingCustomers = customers.filter((item) =>
    `${item.name} ${item.email} ${item.phone}`
      .toLowerCase()
      .includes(customerQuery.toLowerCase()),
  );
  return (
    <Modal open={open} title="Create appointment" onClose={onClose}>
      <form className="form-grid appointment-create-form" onSubmit={submit}>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <Field label="Search customers">
          <input
            value={customerQuery}
            onChange={(event) => setCustomerQuery(event.target.value)}
            placeholder="Search by name, email, or phone"
          />
        </Field>
        <Field label="Customer">
          <select
            value={customerId}
            onChange={(event) => setCustomerId(event.target.value)}
            required
          >
            <option value="">Select a customer</option>
            {matchingCustomers.map((item) => (
              <option value={item.id} key={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </Field>
        <button
          type="button"
          className="text-button quick-add-link"
          onClick={() => setQuickAdd((value) => !value)}
        >
          + Quick add customer
        </button>
        {quickAdd && (
          <div className="quick-add-customer full">
            <Field label="Customer name">
              <input name="quick_name" minLength={2} />
            </Field>
            <div className="form-row">
              <Field label="Email">
                <input name="quick_email" type="email" />
              </Field>
              <Field label="Phone">
                <input name="quick_phone" type="tel" placeholder="+92…" />
              </Field>
            </div>
            <Button
              type="button"
              variant="secondary"
              onClick={(event) => {
                const form = event.currentTarget.form;
                if (form)
                  createQuickCustomer(form).catch((cause) =>
                    setError(
                      cause instanceof Error
                        ? cause.message
                        : "Unable to add customer.",
                    ),
                  );
              }}
            >
              Add customer
            </Button>
          </div>
        )}
        <Field label="Service">
          <select
            value={serviceId}
            onChange={(event) => setServiceId(event.target.value)}
            required
          >
            <option value="">Select a service</option>
            {services.map((item) => (
              <option value={item.id} key={item.id}>
                {item.name}
              </option>
            ))}
          </select>
          {service && (
            <small>
              {service.duration} ·{" "}
              {formatCurrency(
                service.price,
                payload?.localization.currencyCode ?? "USD",
                payload?.localization.locale ?? "en-US",
              )}
            </small>
          )}
        </Field>
        <Field label="Date">
          <input
            type="date"
            min={today}
            value={date}
            onChange={(event) => setDate(event.target.value)}
            required
          />
        </Field>
        <Field label={`Available time · ${timezone}`}>
          <select
            value={slotId}
            onChange={(event) => setSlotId(event.target.value)}
            disabled={loadingSlots || !slots.length}
            required
          >
            <option value="">
              {loadingSlots
                ? "Checking availability…"
                : slots.length
                  ? "Select a time"
                  : "No available times"}
            </option>
            {slots.map((slot) => (
              <option value={slot.startsAt} key={slot.startsAt}>
                {slot.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Location">
          <input
            value={location}
            onChange={(event) => setLocation(event.target.value)}
            placeholder="Business location, service area, or online"
            required
          />
        </Field>
        <Field label="Assigned team member">
          <select
            value={staffId}
            onChange={(event) => setStaffId(event.target.value)}
          >
            <option value="">Unassigned</option>
            {payload?.members.map((member) => (
              <option value={member.userId} key={member.userId}>
                {member.name}
              </option>
            ))}
          </select>
        </Field>
        <div className="modal-actions">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={
              saving ||
              !customer ||
              !service ||
              !selectedSlot ||
              !location.trim()
            }
          >
            {saving ? "Creating…" : "Create appointment"}
          </Button>
        </div>
        {(!customer || !selectedSlot) && (
          <small className="disabled-reason">
            Select a customer and an available appointment time to continue.
          </small>
        )}
      </form>
    </Modal>
  );
}
