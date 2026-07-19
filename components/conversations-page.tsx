"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  AtSign,
  Bot,
  CalendarCheck,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CircleDollarSign,
  Clock3,
  Copy,
  FileText,
  Link2,
  MapPin,
  MessageCircle,
  PanelRightClose,
  PanelRightOpen,
  Paperclip,
  Search,
  Send,
  Smile,
  Sparkles,
  UserCheck,
  UserRound,
  XCircle,
} from "lucide-react";
import {
  createConversationAction,
  sendMessageAction,
  setConversationAvaHandlingAction,
  updateLeadAction,
} from "@/actions/data";
import {
  Avatar,
  Badge,
  Button,
  EmptyState,
  Field,
  Modal,
  PageHeader,
} from "@/components/ui";
import { useAppStore } from "@/store/app-store";
import type { Channel, Conversation, Status } from "@/types";
import { useBackend } from "@/components/backend-provider";
import { formatCurrency } from "@/lib/localization";
import { AppointmentModal } from "@/components/forms";

const notify = (
  message: string,
  tone: "success" | "error" | "warning" | "info" = "success",
) =>
  window.dispatchEvent(new CustomEvent("toast", { detail: { message, tone } }));
// Deterministic, presentation-only confidence per AI message (88–98%).
const messageConfidence = (id: string) =>
  88 +
  (id.split("").reduce((sum, character) => sum + character.charCodeAt(0), 0) %
    11);
type InboxFilter =
  "All" | "Unassigned" | "AI handled" | "Human handled" | "Unread" | "Resolved";
type InboxSort = "Recent activity" | "Oldest" | "Priority";
const filters: InboxFilter[] = [
  "All",
  "Unassigned",
  "AI handled",
  "Human handled",
  "Unread",
  "Resolved",
];

export function ConversationsPage() {
  const { payload } = useBackend();
  const currentUser = payload?.userName ?? "Team member";
  const conversations = useAppStore((s) => s.conversations);
  const selectedId = useAppStore((s) => s.selectedConversation);
  const select = useAppStore((s) => s.selectConversation);
  const send = useAppStore((s) => s.sendMessage);
  const backend = useAppStore((s) => s.backendConnected);
  const addMessage = useAppStore((s) => s.addMessage);
  const updateConversation = useAppStore((s) => s.updateConversation);
  const updateLead = useAppStore((s) => s.updateLead);
  const addConversation = useAppStore((s) => s.addConversation);
  const leads = useAppStore((s) => s.leads);
  const customers = useAppStore((s) => s.customers);
  const appointments = useAppStore((s) => s.appointments);
  const params = useSearchParams();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<InboxFilter>("All");
  const [sort, setSort] = useState<InboxSort>("Recent activity");
  const [message, setMessage] = useState("");
  const [mobileChat, setMobileChat] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);
  const [appointmentOpen, setAppointmentOpen] = useState(false);
  const [newOpen, setNewOpen] = useState(false);
  const [assignOpen, setAssignOpen] = useState(false);
  const [newCustomerId, setNewCustomerId] = useState("");
  const [newCustomerQuery, setNewCustomerQuery] = useState("");
  const availableChannels = useMemo<Channel[]>(() => {
    const channels: Channel[] = ["Website"];
    const whatsapp = payload?.whatsappIntegration;
    if (
      whatsapp?.status === "connected" &&
      (whatsapp.provider !== "mock" || process.env.NODE_ENV !== "production")
    )
      channels.push("WhatsApp");
    return channels;
  }, [payload?.whatsappIntegration]);
  const [newChannel, setNewChannel] = useState<Channel>("Website");
  const timelineRef = useRef<HTMLDivElement>(null);
  const lastConversationRef = useRef<string | null>(null);

  useEffect(() => {
    const sync = () => setDetailsOpen(window.innerWidth > 1180);
    const frame = requestAnimationFrame(sync);
    window.addEventListener("resize", sync);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", sync);
    };
  }, []);
  useEffect(() => {
    const requested = params.get("selected");
    if (
      requested &&
      conversations.some((conversation) => conversation.id === requested)
    ) {
      const frame = requestAnimationFrame(() => {
        select(requested);
        setMobileChat(true);
      });
      return () => cancelAnimationFrame(frame);
    }
  }, [params, conversations, select]);
  useEffect(() => {
    const action = (event: Event) => {
      if ((event as CustomEvent).detail === "/conversations") setNewOpen(true);
    };
    window.addEventListener("page-action", action);
    return () => window.removeEventListener("page-action", action);
  }, []);

  const selected =
    conversations.find((conversation) => conversation.id === selectedId) ??
    conversations[0];
  const filtered = useMemo(() => {
    const matches = conversations.filter((conversation) => {
      const searchMatch =
        `${conversation.name} ${conversation.preview} ${conversation.channel}`
          .toLowerCase()
          .includes(query.toLowerCase());
      const filterMatch =
        filter === "All" ||
        (filter === "Unassigned" &&
          (!conversation.assignee || conversation.assignee === "Unassigned")) ||
        (filter === "AI handled" && conversation.aiActive) ||
        (filter === "Human handled" && !conversation.aiActive) ||
        (filter === "Unread" && conversation.unread > 0) ||
        (filter === "Resolved" && conversation.status === "Resolved");
      return searchMatch && filterMatch;
    });
    if (sort === "Oldest") return [...matches].reverse();
    if (sort === "Priority")
      return [...matches].sort(
        (a, b) =>
          Number(b.tags.includes("Urgent")) -
            Number(a.tags.includes("Urgent")) || b.unread - a.unread,
      );
    return matches;
  }, [conversations, filter, query, sort]);

  // Keep the timeline pinned to the latest message: jump on conversation
  // switch, glide when a new message arrives in the open conversation.
  const messageCount = selected?.messages.length ?? 0;
  const selectedConversationId = selected?.id ?? null;
  useEffect(() => {
    const timeline = timelineRef.current;
    if (!timeline || !selectedConversationId) return;
    const switched = lastConversationRef.current !== selectedConversationId;
    lastConversationRef.current = selectedConversationId;
    timeline.scrollTo({
      top: timeline.scrollHeight,
      behavior: switched ? "instant" : "smooth",
    });
  }, [selectedConversationId, messageCount]);

  const customerAppointments = useMemo(
    () =>
      selected
        ? appointments.filter((item) => item.customerId === selected.customerId)
        : [],
    [appointments, selected],
  );
  const internalNotes = useMemo(
    () =>
      selected
        ? selected.messages.filter(
            (item) =>
              item.sender === "system" &&
              item.text.startsWith("Internal note:"),
          )
        : [],
    [selected],
  );
  const lastMessage = selected?.messages[selected.messages.length - 1];

  const createConversation = async (
    event: React.FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault();
    const customer = customers.find((item) => item.id === newCustomerId);
    if (!customer) {
      notify("Choose a customer before starting a conversation", "error");
      return;
    }
    const lead = leads.find((item) => item.customerId === customer.id);
    try {
      const channel = newChannel;
      if (!availableChannels.includes(channel))
        throw new Error("That channel is not currently available.");
      const duplicate = conversations.find(
        (item) =>
          item.customerId === customer.id &&
          item.channel === channel &&
          item.status === "Open",
      );
      if (duplicate) {
        select(duplicate.id);
        setNewOpen(false);
        setMobileChat(true);
        router.push(`/conversations?selected=${duplicate.id}`);
        notify("Opened the existing conversation", "info");
        return;
      }
      const row = backend
        ? await createConversationAction({
            customer_id: customer.id,
            channel: channel.toLowerCase(),
          })
        : null;
      const id = row?.id ?? crypto.randomUUID();
      const service = lead?.service || "General enquiry";
      const item: Conversation = {
        id,
        customerId: customer.id,
        name: customer.name,
        initials: customer.name
          .split(" ")
          .map((part) => part[0])
          .join(""),
        email: customer.email,
        phone: customer.phone,
        location: customer.location,
        service,
        leadStatus: lead?.status ?? "New",
        estimatedValue: lead?.value ?? 0,
        assignee: lead?.assignee ?? "Unassigned",
        summary: `New ${service.toLowerCase()} conversation started by the team.`,
        tags: ["New"],
        preview: "Conversation started",
        time: "Now",
        channel,
        unread: 0,
        online: false,
        status: "Open",
        aiActive: false,
        messages: [
          {
            id: `${id}-system`,
            sender: "system",
            text: `Conversation started by ${currentUser}`,
            time: "Now",
          },
        ],
      };
      addConversation(item);
      setNewOpen(false);
      setMobileChat(true);
      router.push(`/conversations?selected=${id}`);
      notify("Conversation created");
    } catch (error) {
      notify(
        error instanceof Error
          ? error.message
          : "Unable to create conversation",
        "error",
      );
    }
  };
  const matchingCustomers = customers.filter((customer) =>
    `${customer.name} ${customer.email} ${customer.phone}`
      .toLowerCase()
      .includes(newCustomerQuery.toLowerCase()),
  );
  const newConversationDialog = (
    <Modal
      open={newOpen}
      onClose={() => setNewOpen(false)}
      title="New conversation"
    >
      <form
        className="form-grid conversation-create-form"
        onSubmit={createConversation}
      >
        {customers.length ? (
          <>
            <Field label="Search customers">
              <input
                value={newCustomerQuery}
                onChange={(event) => setNewCustomerQuery(event.target.value)}
                placeholder="Search by name, email, or phone"
                autoFocus
              />
            </Field>
            <Field label="Customer">
              <select
                value={newCustomerId}
                onChange={(event) => setNewCustomerId(event.target.value)}
                required
              >
                <option value="">Select a customer</option>
                {matchingCustomers.map((customer) => (
                  <option value={customer.id} key={customer.id}>
                    {customer.name}
                    {customer.email ? ` · ${customer.email}` : ""}
                  </option>
                ))}
              </select>
            </Field>
          </>
        ) : (
          <EmptyState
            title="No customers yet"
            body="Add a customer first, then return here to start a conversation."
            action={
              <Button
                type="button"
                variant="secondary"
                onClick={() => router.push("/customers?action=new")}
              >
                Quick add customer
              </Button>
            }
          />
        )}
        {customers.length > 0 && (
          <button
            type="button"
            className="text-button quick-add-link"
            onClick={() => router.push("/customers?action=new")}
          >
            + Quick add customer
          </button>
        )}
        <Field label="Channel">
          <select
            value={newChannel}
            onChange={(event) => setNewChannel(event.target.value as Channel)}
          >
            {availableChannels.map((channel) => (
              <option key={channel}>{channel}</option>
            ))}
          </select>
          <small>
            {availableChannels.includes("WhatsApp")
              ? "Only connected channels are shown."
              : "WhatsApp will appear after a production connection is available."}
          </small>
        </Field>
        <Button
          type="submit"
          disabled={!newCustomerId || !availableChannels.includes(newChannel)}
        >
          Start conversation
        </Button>
        {!newCustomerId && customers.length > 0 && (
          <small className="disabled-reason">
            Select a customer to start the conversation.
          </small>
        )}
      </form>
    </Modal>
  );

  if (!selected)
    return (
      <>
        <div className="conversation-empty-page">
          <EmptyState
            icon={<MessageCircle size={22} />}
            title="No conversations yet"
            body="When customers message your business, Ava will handle conversations here."
            action={
              <Button onClick={() => setNewOpen(true)}>
                Start a conversation
              </Button>
            }
          />
        </div>
        {newConversationDialog}
      </>
    );

  const firstName = selected.name.split(" ")[0];
  const isPriority = selected.tags.includes("Urgent");
  const leadScore = Math.min(
    98,
    58 + Math.round(selected.estimatedValue / 140) + (isPriority ? 8 : 0),
  );
  const avaDrafting = selected.aiActive && lastMessage?.sender === "customer";
  const nextAppointment = customerAppointments[0];
  const previousConversations = conversations.filter(
    (item) =>
      item.customerId === selected.customerId && item.id !== selected.id,
  );
  const suggestedReply = nextAppointment
    ? `Hi ${firstName}, you're confirmed for ${nextAppointment.service} on ${nextAppointment.date} at ${nextAppointment.time}. Reply here if anything changes and we'll adjust it right away.`
    : `Hi ${firstName}, thanks for reaching out about ${selected.service.toLowerCase()} — we can absolutely help. I have openings tomorrow at 10:00 AM and 1:30 PM. Which time works best for you?`;
  const suggestedInsight = nextAppointment
    ? "Confirm the upcoming booking and reassure the customer"
    : "Acknowledge the issue and offer available appointment slots";
  const copySuggestion = async () => {
    try {
      await navigator.clipboard.writeText(suggestedReply);
      notify("Suggested reply copied");
    } catch {
      notify("Unable to copy reply", "error");
    }
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!message.trim()) return;
    const body = message.trim();
    try {
      if (backend) await sendMessageAction(selected.id, body);
      send(selected.id, body);
      setMessage("");
    } catch (error) {
      notify(
        error instanceof Error ? error.message : "Unable to send message",
        "error",
      );
    }
  };
  const setStatus = async (status: Status) => {
    const lead = leads.find((item) => item.customerId === selected.customerId);
    try {
      if (backend && lead)
        await updateLeadAction(lead.id, { status: status.toLowerCase() });
      updateConversation(selected.id, { leadStatus: status });
      if (lead) updateLead(lead.id, { status });
      notify(`Lead status changed to ${status}`);
    } catch (error) {
      notify(
        error instanceof Error ? error.message : "Unable to update lead",
        "error",
      );
    }
  };
  const toggleAva = async () => {
    const aiActive = !selected.aiActive;
    try {
      if (backend)
        await setConversationAvaHandlingAction(
          selected.id,
          selected.customerId,
          aiActive,
        );
      updateConversation(selected.id, { aiActive });
      addMessage(
        selected.id,
        "system",
        aiActive
          ? "Conversation returned to Ava"
          : `${currentUser} took over from Ava`,
      );
      notify(
        aiActive
          ? "Conversation returned to Ava"
          : "You have taken over from Ava",
      );
    } catch (error) {
      notify(
        error instanceof Error
          ? error.message
          : "Unable to change conversation ownership",
        "error",
      );
    }
  };
  return (
    <div
      className={`messaging-shell conversation-workspace ${mobileChat ? "mobile-chat-open" : ""} ${detailsOpen ? "details-open" : "details-collapsed"}`}
    >
      <aside className="conversation-column" aria-label="Conversation inbox">
        <div className="inbox-heading">
          <PageHeader
            eyebrow="Inbox"
            title="Conversations"
            description={`${conversations.filter((item) => item.unread > 0).length} unread conversations`}
          />
          <button
            className="new-conversation-button"
            onClick={() => setNewOpen(true)}
            aria-label="Start new conversation"
          >
            +
          </button>
        </div>
        <div className="conversation-toolbar">
          <div className="search-box">
            <Search size={16} />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search conversations..."
              aria-label="Search conversations"
            />
          </div>
          <div className="inbox-controls">
            <select
              value={filter}
              onChange={(event) => setFilter(event.target.value as InboxFilter)}
              aria-label="Filter conversations"
            >
              {filters.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
            <select
              value={sort}
              onChange={(event) => setSort(event.target.value as InboxSort)}
              aria-label="Sort conversations"
            >
              <option>Recent activity</option>
              <option>Oldest</option>
              <option>Priority</option>
            </select>
          </div>
        </div>
        <div className="conversation-list premium-inbox">
          {filtered.length ? (
            filtered.map((conversation) => (
              <button
                key={conversation.id}
                className={conversation.id === selected.id ? "selected" : ""}
                aria-current={
                  conversation.id === selected.id ? "true" : undefined
                }
                onClick={() => {
                  select(conversation.id);
                  setMobileChat(true);
                }}
              >
                <span className="avatar-wrap">
                  <Avatar name={conversation.name} />
                  {conversation.online && <i />}
                </span>
                <span className="conversation-copy">
                  <span className="conversation-name-line">
                    <b>{conversation.name}</b>
                    {conversation.tags.includes("Urgent") && (
                      <i
                        className="priority-dot"
                        title="Priority conversation"
                      />
                    )}
                  </span>
                  <small>{conversation.preview}</small>
                  <em>
                    <span
                      className={`channel channel-${conversation.channel.toLowerCase()}`}
                    >
                      {conversation.channel[0]}
                    </span>
                    {conversation.aiActive ? (
                      <>
                        <Bot size={11} />
                        Ava
                      </>
                    ) : (
                      <>
                        <UserRound size={11} />
                        {conversation.assignee}
                      </>
                    )}
                  </em>
                </span>
                <span className="conversation-meta">
                  <time>{conversation.time}</time>
                  {conversation.unread > 0 && (
                    <i
                      className="unread-count"
                      aria-label={`${conversation.unread} unread`}
                    >
                      {conversation.unread}
                    </i>
                  )}
                  <small>{conversation.status}</small>
                </span>
              </button>
            ))
          ) : (
            <EmptyState
              icon={<Search size={22} />}
              title="No conversations found"
              body="Try a different search or filter to find the conversation you need."
            />
          )}
        </div>
      </aside>

      <section
        className="chat-column"
        aria-label={`Conversation with ${selected.name}`}
      >
        <header className="chat-header">
          <button
            className="back-chat icon-button"
            onClick={() => setMobileChat(false)}
            aria-label="Back to conversations"
          >
            <ArrowLeft size={19} />
          </button>
          <Avatar name={selected.name} />
          <span className="chat-person">
            <b>
              {selected.name}
              {isPriority && <Badge tone="amber">Priority</Badge>}
            </b>
            <small className="chat-person-meta">
              <span
                className={`meta-presence ${selected.online ? "online" : ""}`}
              >
                <i />
                {selected.online ? "Online" : "Offline"}
              </span>
              <span className="meta-item meta-location">
                <MapPin size={11} />
                {selected.location}
              </span>
              <span className="meta-item">{selected.channel}</span>
              <span className="meta-item meta-lead-status">
                {selected.leadStatus}
              </span>
              <span className="lead-score-chip" title="Lead score">
                <Sparkles size={10} />
                {leadScore}
              </span>
            </small>
          </span>
          <div className="chat-header-actions">
            <Button
              variant="secondary"
              onClick={() =>
                updateConversation(selected.id, {
                  status: selected.status === "Open" ? "Resolved" : "Open",
                })
              }
            >
              {selected.status === "Open" ? (
                <CheckCircle2 size={16} />
              ) : (
                <XCircle size={16} />
              )}{" "}
              {selected.status === "Open" ? "Resolve" : "Reopen"}
            </Button>
            <button
              className="icon-button details-toggle"
              onClick={() => setDetailsOpen(!detailsOpen)}
              aria-label={
                detailsOpen ? "Hide customer details" : "Show customer details"
              }
            >
              {detailsOpen ? (
                <PanelRightClose size={18} />
              ) : (
                <PanelRightOpen size={18} />
              )}
            </button>
          </div>
        </header>
        <div
          className={`ai-conversation-status ${selected.aiActive ? "active" : "human"}`}
        >
          <span className="ai-status-icon">
            {selected.aiActive ? <Bot size={17} /> : <UserCheck size={17} />}
          </span>
          <span>
            <b>
              {selected.aiActive
                ? "Ava is handling this conversation"
                : "Human agent assigned"}
            </b>
            <small>
              {selected.aiActive
                ? "Monitoring customer intent in real time"
                : `${selected.assignee} is replying manually`}
            </small>
          </span>
          {selected.aiActive && (
            <span className="ai-confidence" aria-label="AI confidence 92%">
              <small>
                <span>AI confidence</span>
                <b>92%</b>
              </small>
              <span className="confidence-track">
                <i style={{ width: "92%" }} />
              </span>
            </span>
          )}
          <Button variant="secondary" onClick={toggleAva}>
            {selected.aiActive ? "Take over" : "Resume Ava"}
          </Button>
        </div>
        <div className="timeline" ref={timelineRef}>
          <div className="date-divider">
            <span>Today · July 16, 2026</span>
          </div>
          {selected.messages.map((item, index) => (
            <div
              key={item.id}
              className={`message-row message-row-${item.sender}`}
            >
              {item.sender === "human" && <Avatar name={currentUser} small />}
              <div className={`message message-${item.sender}`}>
                {item.sender !== "system" && (
                  <span className="message-author">
                    {item.sender === "ai" ? (
                      <>
                        <Bot size={13} />
                        Ava <Badge tone="green">AI</Badge>
                      </>
                    ) : item.sender === "human" ? (
                      <>
                        <UserCheck size={13} />
                        {currentUser}
                      </>
                    ) : (
                      selected.name
                    )}
                  </span>
                )}
                <p>{item.text}</p>
                <span className="message-foot">
                  <time>
                    {item.time}
                    {index === selected.messages.length - 1 &&
                    item.sender === "human"
                      ? " · Sent"
                      : ""}
                  </time>
                  {item.sender === "ai" && (
                    <em className="message-confidence" title="AI confidence">
                      <Sparkles size={10} />
                      {messageConfidence(item.id)}%
                    </em>
                  )}
                </span>
              </div>
            </div>
          ))}
          {selected.aiActive && lastMessage?.sender === "customer" && (
            <div className="ava-typing" role="status">
              <span className="typing-avatar">
                <Bot size={14} />
              </span>
              <span>Ava is thinking</span>
              <i />
              <i />
              <i />
            </div>
          )}
        </div>
        {selected.status === "Open" && (
          <div
            className="suggested-reply-card"
            role="note"
            aria-label="Ava suggested reply"
          >
            <div className="suggested-reply-head">
              <span className="suggested-reply-title">
                <Sparkles size={13} />
                Ava suggests
              </span>
              <small>{suggestedInsight}</small>
            </div>
            <p>{suggestedReply}</p>
            <div className="suggested-reply-actions">
              <button
                type="button"
                className="suggestion-copy"
                onClick={copySuggestion}
              >
                <Copy size={13} />
                Copy
              </button>
              <button
                type="button"
                className="suggestion-use"
                onClick={() => setMessage(suggestedReply)}
              >
                <Send size={13} />
                Use reply
              </button>
            </div>
          </div>
        )}
        <form className="composer" onSubmit={submit}>
          {avaDrafting && (
            <div className="ava-drafting" role="status">
              <span className="drafting-icon">
                <Bot size={13} />
              </span>
              <span>Ava is drafting a reply</span>
              <i />
              <i />
              <i />
            </div>
          )}
          <div className="composer-mode">
            <span>
              {selected.aiActive ? <Bot size={13} /> : <UserCheck size={13} />}
              <b>
                {selected.aiActive ? "Ava will respond" : "You are replying"}
              </b>
            </span>
            <small className="composer-shortcuts">
              <kbd>Enter</kbd> send<span>·</span>
              <kbd>Shift</kbd>+<kbd>Enter</kbd> new line
            </small>
          </div>
          <textarea
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            placeholder={
              selected.aiActive
                ? "Add guidance or take over to reply..."
                : "Write a message..."
            }
            aria-label="Message"
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                event.currentTarget.form?.requestSubmit();
              }
            }}
          />
          <div className="composer-tools">
            <span>
              <button
                type="button"
                aria-label="Attach file"
                onClick={() => notify("Attachment picker opened (demo)")}
              >
                <Paperclip size={17} />
              </button>
              <button
                type="button"
                aria-label="Add emoji"
                onClick={() => setMessage((value) => `${value} 😊`)}
              >
                <Smile size={17} />
              </button>
              <button
                type="button"
                aria-label="Use saved reply"
                onClick={() =>
                  setMessage("Thanks for reaching out — I’ll be happy to help.")
                }
              >
                <FileText size={17} />
              </button>
            </span>
            <Button type="submit" disabled={!message.trim()}>
              Send <Send size={15} />
            </Button>
          </div>
        </form>
      </section>

      <aside className="customer-column" aria-label="Customer intelligence">
        <button
          className="mobile-details-close icon-button"
          onClick={() => setDetailsOpen(false)}
          aria-label="Close customer details"
        >
          <ChevronRight size={18} />
        </button>
        <div className="intelligence-heading">
          <span>Customer intelligence</span>
          <Badge tone="green">Live</Badge>
        </div>
        <div className="customer-profile">
          <Avatar name={selected.name} />
          <h3>{selected.name}</h3>
          <p>
            {selected.service} lead · {selected.leadStatus}
          </p>
          <div className="profile-chips">
            <span className="lead-score-chip" title="Lead score">
              <Sparkles size={10} />
              Score {leadScore}
            </span>
            <Badge tone="gray">{selected.channel}</Badge>
            {isPriority && <Badge tone="amber">High priority</Badge>}
          </div>
          <div>
            <button onClick={() => setAssignOpen(true)}>
              <UserCheck size={17} />
              Assign
            </button>
            <button onClick={() => setNoteOpen(true)}>
              <FileText size={17} />
              Note
            </button>
            <button onClick={() => setAppointmentOpen(true)}>
              <CalendarCheck size={17} />
              Book
            </button>
          </div>
        </div>
        <section className="ai-summary-card">
          <div className="ai-summary-title">
            <span>
              <Sparkles size={15} />
              Conversation summary
            </span>
            <Badge tone="green">Ava</Badge>
          </div>
          <p>{selected.summary}</p>
          <dl>
            <div>
              <dt>Intent</dt>
              <dd>{selected.service} booking</dd>
            </div>
            <div>
              <dt>Priority</dt>
              <dd>
                <i
                  className={`priority-pill ${isPriority ? "high" : "normal"}`}
                >
                  {isPriority ? "High" : "Normal"}
                </i>
              </dd>
            </div>
            <div>
              <dt>Recommended action</dt>
              <dd>
                {customerAppointments.length
                  ? "Confirm upcoming booking"
                  : "Schedule appointment"}
              </dd>
            </div>
          </dl>
        </section>
        <details className="intelligence-section" open>
          <summary>
            <h4>Customer profile</h4>
            <ChevronDown size={14} />
          </summary>
          <div className="intel-body">
            <p>
              <AtSign size={15} />
              <span>{selected.email}</span>
            </p>
            <p>
              <MessageCircle size={15} />
              <span>{selected.phone}</span>
            </p>
            <p>
              <Link2 size={15} />
              <span>{selected.location}</span>
            </p>
          </div>
        </details>
        <details className="intelligence-section" open>
          <summary>
            <h4>Previous conversations</h4>
            <ChevronDown size={14} />
          </summary>
          <div className="intel-body">
            <dl className="intelligence-stats">
              <div>
                <dt>First contact</dt>
                <dd>July 12</dd>
              </div>
              <div>
                <dt>Last interaction</dt>
                <dd>{selected.time}</dd>
              </div>
              <div>
                <dt>Total conversations</dt>
                <dd>
                  {
                    conversations.filter(
                      (item) => item.customerId === selected.customerId,
                    ).length
                  }
                </dd>
              </div>
            </dl>
            {previousConversations.slice(0, 2).map((item) => (
              <button
                className="previous-conversation"
                key={item.id}
                onClick={() => select(item.id)}
              >
                <MessageCircle size={14} />
                <span>
                  <b>{item.preview}</b>
                  <small>
                    {item.channel} · {item.time}
                  </small>
                </span>
              </button>
            ))}
          </div>
        </details>
        <details className="intelligence-section" open>
          <summary>
            <h4>Appointments</h4>
            <ChevronDown size={14} />
          </summary>
          <div className="intel-body">
            {customerAppointments.length ? (
              customerAppointments.slice(0, 2).map((item) => (
                <button
                  className="appointment-intel"
                  key={item.id}
                  onClick={() => setAppointmentOpen(true)}
                >
                  <CalendarCheck size={15} />
                  <span>
                    <b>{item.service}</b>
                    <small>
                      {item.date} · {item.time}
                    </small>
                  </span>
                  <Badge tone="green">{item.status}</Badge>
                </button>
              ))
            ) : (
              <p className="intel-muted">
                <Clock3 size={15} />
                No appointments booked yet
              </p>
            )}
          </div>
        </details>
        <details className="intelligence-section" open>
          <summary>
            <h4>Lead information</h4>
            <ChevronDown size={14} />
          </summary>
          <div className="intel-body">
            <label>
              Status{" "}
              <select
                value={selected.leadStatus}
                onChange={(event) => setStatus(event.target.value as Status)}
              >
                <option>Qualified</option>
                <option>New</option>
                <option>Contacted</option>
                <option>Converted</option>
                <option>Lost</option>
              </select>
            </label>
            <p>
              <Sparkles size={15} />
              <span>Lead score</span>
              <b>{leadScore}/100</b>
            </p>
            <p>
              <CircleDollarSign size={15} />
              <span>Estimated value</span>
              <b>
                {formatCurrency(
                  selected.estimatedValue,
                  payload?.localization.currencyCode ?? "USD",
                  payload?.localization.locale ?? "en-US",
                )}
              </b>
            </p>
            <p>
              <UserCheck size={15} />
              <span>Assigned to</span>
              <b>{selected.assignee}</b>
            </p>
            <div className="tag-row">
              {selected.tags.map((tag) => (
                <Badge tone={tag === "Urgent" ? "amber" : "gray"} key={tag}>
                  {tag}
                </Badge>
              ))}
            </div>
          </div>
        </details>
        <details className="intelligence-section" open>
          <summary>
            <h4>Notes</h4>
            <ChevronDown size={14} />
          </summary>
          <div className="intel-body">
            {internalNotes.length ? (
              internalNotes.slice(-2).map((item) => (
                <div className="internal-note" key={item.id}>
                  <FileText size={14} />
                  <span>{item.text.replace("Internal note: ", "")}</span>
                </div>
              ))
            ) : (
              <p className="intel-muted">
                <FileText size={15} />
                No internal notes yet
              </p>
            )}
            <button className="text-button" onClick={() => setNoteOpen(true)}>
              Add a note
            </button>
          </div>
        </details>
        <Button
          className="full intelligence-ai-action"
          variant={selected.aiActive ? "secondary" : "primary"}
          onClick={toggleAva}
        >
          <Bot size={16} />
          {selected.aiActive ? "Take over from Ava" : "Return to Ava"}
        </Button>
      </aside>

      <Modal
        open={noteOpen}
        onClose={() => setNoteOpen(false)}
        title="Add internal note"
      >
        <form
          className="form-grid"
          onSubmit={(event) => {
            event.preventDefault();
            const text = String(new FormData(event.currentTarget).get("note"));
            addMessage(selected.id, "system", `Internal note: ${text}`);
            notify("Internal note added");
            setNoteOpen(false);
          }}
        >
          <Field label="Note">
            <textarea
              name="note"
              rows={5}
              required
              placeholder="Visible only to your team"
            />
          </Field>
          <div className="modal-actions">
            <Button
              variant="secondary"
              type="button"
              onClick={() => setNoteOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit">Add note</Button>
          </div>
        </form>
      </Modal>
      <AppointmentModal
        open={appointmentOpen}
        onClose={() => setAppointmentOpen(false)}
        initialCustomerId={selected.customerId}
      />
      <Modal
        open={assignOpen}
        onClose={() => setAssignOpen(false)}
        title="Assign conversation"
      >
        <div className="form-grid">
          {(payload?.members.map((member) => member.name) ?? [currentUser]).map(
            (name) => (
              <Button
                variant={selected.assignee === name ? "primary" : "secondary"}
                key={name}
                onClick={() => {
                  updateConversation(selected.id, { assignee: name });
                  setAssignOpen(false);
                  notify(`Assigned to ${name}`);
                }}
              >
                {name}
              </Button>
            ),
          )}
        </div>
      </Modal>
      {newConversationDialog}
    </div>
  );
}
