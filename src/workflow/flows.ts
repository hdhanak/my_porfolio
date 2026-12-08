/**
 * Scripted data for the in-browser workflow simulations.
 * Nothing here calls a model or a backend: every response is pre-written.
 */

export type IconKey =
  | "whatsapp" | "voice" | "agent" | "intent" | "calendar" | "database" | "check"
  | "mail" | "sort" | "draft" | "bell" | "clock" | "invoice" | "send" | "log"
  | "prompt" | "sheet" | "slack" | "wand";

export type FlowNode = {
  id: string;
  title: string;
  subtitle?: string;
  icon: IconKey;
  /** Node is passed over in this scenario (e.g. no Slack alert for a non-urgent email). */
  skipped?: boolean;
  detail: { what: string; input: string; output: string };
};

export type Scenario = {
  id: string;
  label: string;
  channel: "WhatsApp" | "Voice call" | "Email" | "Schedule" | "Prompt";
  from: string;
  message: string;
  nodes: FlowNode[];
  result: { title: string; lines: string[] };
};

export type Flow = {
  id: string;
  tab: string;
  title: string;
  description: string;
  /** Plain statement of what this simulation is and is not. */
  disclaimer: string;
  demo?: { label: string; href: string };
  scenarios: Scenario[];
};

/* ------------------------------------------------------------------ */
/* AI receptionist (concept)                                           */
/* ------------------------------------------------------------------ */

type Rx = {
  intent: string;
  entities: string;
  booking: string;
  record: string;
  reply: string;
  channel: "WhatsApp" | "Voice call";
  triggerOut: string;
};

const receptionistNodes = (r: Rx): FlowNode[] => [
  {
    id: "trigger",
    title: r.channel === "WhatsApp" ? "WhatsApp trigger" : "Voice trigger",
    subtitle: r.channel === "WhatsApp" ? "Incoming message" : "Incoming call",
    icon: r.channel === "WhatsApp" ? "whatsapp" : "voice",
    detail: {
      what:
        r.channel === "WhatsApp"
          ? "A webhook receives the customer's WhatsApp message and starts the workflow."
          : "The call is transcribed to text and passed into the workflow.",
      input: r.channel === "WhatsApp" ? "WhatsApp webhook event" : "Call audio",
      output: r.triggerOut,
    },
  },
  {
    id: "agent",
    title: "AI agent",
    subtitle: "Reads and plans",
    icon: "agent",
    detail: {
      what: "An LLM agent reads the request with business context (services, opening hours, booking rules) and decides which tools to call.",
      input: "Message text + business context",
      output: "Plan: detect intent → check availability → save → confirm",
    },
  },
  {
    id: "intent",
    title: "Intent detection",
    subtitle: "What the customer wants",
    icon: "intent",
    detail: {
      what: "Classifies the request and extracts the details needed to act on it.",
      input: "Message text",
      output: `${r.intent}\n${r.entities}`,
    },
  },
  {
    id: "booking",
    title: "Appointment booking",
    subtitle: "Finds a slot",
    icon: "calendar",
    detail: {
      what: "Checks the calendar for free slots and reserves the closest match.",
      input: r.entities,
      output: r.booking,
    },
  },
  {
    id: "db",
    title: "Database storage",
    subtitle: "Saves the record",
    icon: "database",
    detail: {
      what: "Writes the appointment and the conversation to the database so staff can see it.",
      input: "Reserved slot + customer",
      output: r.record,
    },
  },
  {
    id: "confirm",
    title: "Confirmation",
    subtitle: "Replies to customer",
    icon: "check",
    detail: {
      what: "Sends the confirmation back on the channel the customer used.",
      input: "Saved appointment",
      output: r.reply,
    },
  },
];

export const receptionistFlow: Flow = {
  id: "receptionist",
  tab: "AI receptionist",
  title: "AI receptionist",
  description:
    "A customer writes or calls, an agent works out what they need, books the slot, stores it and confirms. Pick a request and run it.",
  disclaimer:
    "Interactive simulation. Responses are scripted and run in your browser; no AI model or backend is called.",
  scenarios: [
    {
      id: "haircut",
      label: "Book a haircut",
      channel: "WhatsApp",
      from: "Customer · WhatsApp",
      message: "Hi! Can I book a haircut this Saturday around 11?",
      nodes: receptionistNodes({
        channel: "WhatsApp",
        triggerOut: "channel: whatsapp\ntext: \"Can I book a haircut this Saturday around 11?\"",
        intent: "intent: book_appointment",
        entities: "service: Haircut · day: Saturday · time: ~11:00",
        booking: "Saturday 11:00 AM is free → reserved",
        record: "appointments ← { id: APT-1042, service: Haircut, slot: Sat 11:00, status: confirmed }",
        reply: "You're booked for a haircut on Saturday at 11:00 AM. Reply CHANGE to reschedule.",
      }),
      result: {
        title: "Appointment confirmed",
        lines: ["Haircut", "Saturday · 11:00 AM", "Ref APT-1042 · sent on WhatsApp"],
      },
    },
    {
      id: "dentist",
      label: "Call for a check-up",
      channel: "Voice call",
      from: "Caller · Voice",
      message: "Hello, I'd like to see the dentist tomorrow evening, if possible.",
      nodes: receptionistNodes({
        channel: "Voice call",
        triggerOut: "transcript: \"I'd like to see the dentist tomorrow evening\"",
        intent: "intent: book_appointment",
        entities: "service: Dental check-up · day: Tomorrow · time: evening",
        booking: "6:00 PM is taken → 6:30 PM offered and reserved",
        record: "appointments ← { id: APT-1043, service: Dental check-up, slot: Tomorrow 18:30, status: confirmed }",
        reply: "Spoken confirmation, plus a WhatsApp summary: Dental check-up, tomorrow at 6:30 PM.",
      }),
      result: {
        title: "Appointment confirmed",
        lines: ["Dental check-up", "Tomorrow · 6:30 PM", "Ref APT-1043 · confirmed on the call"],
      },
    },
    {
      id: "reschedule",
      label: "Reschedule a visit",
      channel: "WhatsApp",
      from: "Customer · WhatsApp",
      message: "Can I move my Friday appointment to Monday morning?",
      nodes: receptionistNodes({
        channel: "WhatsApp",
        triggerOut: "channel: whatsapp\ntext: \"Can I move my Friday appointment to Monday morning?\"",
        intent: "intent: reschedule_appointment",
        entities: "existing: Friday · new day: Monday · time: morning",
        booking: "Found APT-0987 (Fri 4:00 PM) → Monday 10:00 AM reserved, Friday slot released",
        record: "appointments ← update APT-0987 { slot: Mon 10:00, status: rescheduled }",
        reply: "Done! Your appointment has moved from Friday 4:00 PM to Monday 10:00 AM.",
      }),
      result: {
        title: "Appointment rescheduled",
        lines: ["Friday 4:00 PM → Monday 10:00 AM", "Ref APT-0987", "Friday slot released"],
      },
    },
  ],
};

/* ------------------------------------------------------------------ */
/* Inbox Bouncer (modelled on the Syngentix agent)                     */
/* ------------------------------------------------------------------ */

const bouncerNodes = (o: { from: string; subject: string; category: string; urgent: boolean; draft: string; label: string }): FlowNode[] => [
  {
    id: "gmail",
    title: "Gmail trigger",
    subtitle: "New email",
    icon: "mail",
    detail: { what: "Starts when a new email lands in the inbox.", input: "Gmail inbox", output: `from: ${o.from}\nsubject: ${o.subject}` },
  },
  {
    id: "sort",
    title: "AI sort",
    subtitle: "Category + urgency",
    icon: "sort",
    detail: { what: "An LLM reads the email and decides its category and whether it is urgent.", input: "Subject + body", output: `category: ${o.category}\nurgent: ${o.urgent ? "yes" : "no"}` },
  },
  {
    id: "draft",
    title: "Draft reply",
    subtitle: "Written by AI",
    icon: "draft",
    detail: { what: "Drafts a reply for a person to review and send.", input: "Email + category", output: o.draft },
  },
  {
    id: "slack",
    title: "Slack alert",
    subtitle: o.urgent ? "Urgent only" : "Skipped",
    icon: "slack",
    skipped: !o.urgent,
    detail: {
      what: "Posts an alert to Slack when an email is urgent.",
      input: `urgent: ${o.urgent ? "yes" : "no"}`,
      output: o.urgent ? `#alerts ← "Urgent email from ${o.from}: ${o.subject}"` : "Not urgent, no alert sent.",
    },
  },
  {
    id: "label",
    title: "Sorted",
    subtitle: "Label applied",
    icon: "check",
    detail: { what: "Applies the label so the inbox stays organised.", input: "category", output: `label: ${o.label}` },
  },
];

export const inboxFlow: Flow = {
  id: "inbox",
  tab: "Inbox Bouncer",
  title: "Inbox Bouncer",
  description: "Sorts emails with AI, drafts replies, and sends Slack alerts for urgent emails.",
  disclaimer:
    "Simulation modelled on the Inbox Bouncer agent I built for Syngentix. Sample emails are made up; nothing is sent.",
  demo: { label: "Watch the real agent demo", href: "https://www.youtube.com/watch?v=uJ2aiaLyr_Y" },
  scenarios: [
    {
      id: "urgent",
      label: "Urgent client issue",
      channel: "Email",
      from: "client@example.com",
      message: "Subject: Checkout failing for all customers since 9 AM",
      nodes: bouncerNodes({
        from: "client@example.com",
        subject: "Checkout failing for all customers since 9 AM",
        category: "Support · incident",
        urgent: true,
        draft: "\"Thanks for flagging this. We're looking into the checkout issue now and will update you within the hour.\"",
        label: "Support/Urgent",
      }),
      result: { title: "Escalated", lines: ["Slack alert posted to #alerts", "Reply drafted for review", "Label: Support/Urgent"] },
    },
    {
      id: "billing",
      label: "Billing question",
      channel: "Email",
      from: "accounts@example.com",
      message: "Subject: Question about last month's invoice",
      nodes: bouncerNodes({
        from: "accounts@example.com",
        subject: "Question about last month's invoice",
        category: "Billing",
        urgent: false,
        draft: "\"Happy to help. Could you share the invoice number so we can check the line items?\"",
        label: "Billing",
      }),
      result: { title: "Sorted", lines: ["No alert needed", "Reply drafted for review", "Label: Billing"] },
    },
    {
      id: "newsletter",
      label: "Newsletter",
      channel: "Email",
      from: "news@example.com",
      message: "Subject: This week in product updates",
      nodes: bouncerNodes({
        from: "news@example.com",
        subject: "This week in product updates",
        category: "Newsletter",
        urgent: false,
        draft: "No reply needed for newsletters.",
        label: "Read later",
      }),
      result: { title: "Sorted", lines: ["No alert needed", "No reply needed", "Label: Read later"] },
    },
  ],
};

/* ------------------------------------------------------------------ */
/* Unpaid Invoice Reminder (modelled on the Syngentix agent)           */
/* ------------------------------------------------------------------ */

const invoiceNodes = (o: { reply: string; cls: string; next: string }): FlowNode[] => [
  {
    id: "schedule",
    title: "Schedule",
    subtitle: "Runs on a timer",
    icon: "clock",
    detail: { what: "Runs the reminder workflow on a schedule.", input: "Schedule", output: "Run started" },
  },
  {
    id: "find",
    title: "Unpaid invoices",
    subtitle: "Finds what's due",
    icon: "invoice",
    detail: { what: "Looks up invoices that are past due.", input: "Invoices", output: "INV-2207 · overdue" },
  },
  {
    id: "remind",
    title: "Send reminder",
    subtitle: "Payment email",
    icon: "send",
    detail: { what: "Sends a polite payment reminder to the customer.", input: "INV-2207", output: "Reminder sent for INV-2207" },
  },
  {
    id: "classify",
    title: "Classify reply",
    subtitle: "AI reads the answer",
    icon: "sort",
    detail: { what: "An LLM classifies the customer's reply.", input: o.reply, output: o.cls },
  },
  {
    id: "audit",
    title: "Audit log",
    subtitle: "Every step recorded",
    icon: "log",
    detail: { what: "Records what was sent and how the customer replied.", input: o.cls, output: o.next },
  },
];

export const invoiceFlow: Flow = {
  id: "invoice",
  tab: "Invoice reminder",
  title: "Unpaid Invoice Reminder",
  description: "Sends payment reminders on a schedule, classifies replies, and keeps an audit log.",
  disclaimer:
    "Simulation modelled on the Unpaid Invoice Reminder agent I built for Syngentix. Invoices and replies are made up.",
  demo: { label: "Watch the real agent demo", href: "https://www.youtube.com/watch?v=bFr2SsxmL8A" },
  scenarios: [
    {
      id: "paid",
      label: "\"Already paid\"",
      channel: "Schedule",
      from: "Customer reply",
      message: "\"We paid this yesterday, please check.\"",
      nodes: invoiceNodes({ reply: "\"We paid this yesterday, please check.\"", cls: "class: payment_claimed", next: "audit ← INV-2207 · reminder sent · reply: payment_claimed" }),
      result: { title: "Logged for review", lines: ["Reply: payment claimed", "Audit entry added", "Flagged to check the payment"] },
    },
    {
      id: "extension",
      label: "Asks for more time",
      channel: "Schedule",
      from: "Customer reply",
      message: "\"Could we have one more week?\"",
      nodes: invoiceNodes({ reply: "\"Could we have one more week?\"", cls: "class: extension_request", next: "audit ← INV-2207 · reminder sent · reply: extension_request" }),
      result: { title: "Logged", lines: ["Reply: extension request", "Audit entry added", "Ready for follow-up"] },
    },
    {
      id: "silent",
      label: "No reply",
      channel: "Schedule",
      from: "Customer reply",
      message: "(no reply)",
      nodes: invoiceNodes({ reply: "(no reply)", cls: "class: no_reply", next: "audit ← INV-2207 · reminder sent · no reply · next reminder scheduled" }),
      result: { title: "Next reminder scheduled", lines: ["No reply yet", "Audit entry added", "Reminder will repeat"] },
    },
  ],
};

/* ------------------------------------------------------------------ */
/* Natural-language workflow generation (modelled on Syngentix)        */
/* ------------------------------------------------------------------ */

export const generationFlow: Flow = {
  id: "generate",
  tab: "Workflow from a sentence",
  title: "Workflow generation",
  description: "Describe an automation in plain language and get connected workflow nodes back.",
  disclaimer:
    "Simulation of the natural-language workflow generation I built for Syngentix. Prompts and outputs here are scripted.",
  scenarios: [
    {
      id: "sheets",
      label: "Sheets → email → Slack",
      channel: "Prompt",
      from: "You",
      message: "When a new row is added to Google Sheets, email the customer and post a note in Slack.",
      nodes: [
        { id: "p", title: "Your request", subtitle: "Plain language", icon: "prompt", detail: { what: "The request as typed.", input: "—", output: "\"When a new row is added to Google Sheets, email the customer and post a note in Slack.\"" } },
        { id: "plan", title: "AI planner", subtitle: "Picks the nodes", icon: "wand", detail: { what: "An LLM maps each part of the request to an available node and connects them.", input: "Request text", output: "3 nodes · 2 connections" } },
        { id: "sheet", title: "Google Sheets trigger", subtitle: "New row", icon: "sheet", detail: { what: "Generated from: \"when a new row is added to Google Sheets\".", input: "Sheet", output: "row data" } },
        { id: "mail", title: "Gmail · send", subtitle: "Email customer", icon: "mail", detail: { what: "Generated from: \"email the customer\".", input: "row.email", output: "email sent" } },
        { id: "slack", title: "Slack · post", subtitle: "Team note", icon: "slack", detail: { what: "Generated from: \"post a note in Slack\".", input: "row summary", output: "message posted" } },
      ],
      result: { title: "Workflow ready on the canvas", lines: ["Google Sheets → Gmail → Slack", "Connected and validated", "Ready to edit or run"] },
    },
    {
      id: "webhook",
      label: "Webhook → AI → Sheets",
      channel: "Prompt",
      from: "You",
      message: "When a form webhook arrives, summarise it with AI and log it to a sheet.",
      nodes: [
        { id: "p", title: "Your request", subtitle: "Plain language", icon: "prompt", detail: { what: "The request as typed.", input: "—", output: "\"When a form webhook arrives, summarise it with AI and log it to a sheet.\"" } },
        { id: "plan", title: "AI planner", subtitle: "Picks the nodes", icon: "wand", detail: { what: "An LLM maps each part of the request to an available node and connects them.", input: "Request text", output: "3 nodes · 2 connections" } },
        { id: "hook", title: "Webhook trigger", subtitle: "Form submitted", icon: "intent", detail: { what: "Generated from: \"when a form webhook arrives\".", input: "HTTP POST", output: "form payload" } },
        { id: "llm", title: "AI summarise", subtitle: "LLM node", icon: "agent", detail: { what: "Generated from: \"summarise it with AI\".", input: "form payload", output: "short summary" } },
        { id: "sheet", title: "Google Sheets · append", subtitle: "Log row", icon: "sheet", detail: { what: "Generated from: \"log it to a sheet\".", input: "summary", output: "row appended" } },
      ],
      result: { title: "Workflow ready on the canvas", lines: ["Webhook → AI → Google Sheets", "Connected and validated", "Ready to edit or run"] },
    },
  ],
};

export const playgroundFlows: Flow[] = [receptionistFlow, generationFlow, inboxFlow, invoiceFlow];
