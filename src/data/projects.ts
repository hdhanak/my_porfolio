/**
 * Projects, as listed on the résumé. Architecture diagrams are simplified
 * views assembled only from the technologies and responsibilities listed for
 * each project; they are labelled as such in the UI.
 */

export type ArchNode = {
  id: string;
  label: string;
  /** Short line shown when the node is selected. */
  note: string;
  /** Position inside the diagram, in percent of its box. */
  x: number;
  y: number;
  tone?: "gold" | "emerald" | "ivory";
};

export type Project = {
  id: string;
  index: string;
  name: string;
  kind: string;
  role: string;
  duration?: string;
  overview: string;
  problem: string;
  solution: string;
  responsibilities: string[];
  stack: string[];
  links: { label: string; href: string }[];
  arch: { nodes: ArchNode[]; edges: [string, string][] };
  agents?: { name: string; body: string; href: string }[];
};

export const featuredProjects: Project[] = [
  {
    id: "syngentix",
    index: "01",
    name: "Syngentix",
    kind: "AI workflow automation platform · Client project",
    role: "Backend Developer — AI Agents & Workflow Automation",
    duration: "1+ year",
    overview:
      "The backend of a canvas-based, node-driven automation platform similar to n8n, where workflows are built by connecting nodes on a visual canvas.",
    problem:
      "Teams needed to automate work across tools like Gmail, Google Sheets and Slack, and to describe automations in plain language rather than wiring every step by hand.",
    solution:
      "Custom workflow nodes with LLM integrations and connectors for Gmail, Google Sheets, Slack and webhooks, plus AI workflow generation that turns natural-language requests into connected node workflows.",
    responsibilities: [
      "Developed the backend of a canvas-based, node-driven automation platform similar to n8n.",
      "Built custom workflow nodes and integrated LLM models, with connectors for Gmail, Google Sheets, Slack, and webhooks.",
      "Developed AI workflow generation that converts natural-language requests into connected node workflows.",
      "Designed and delivered production AI agents: Quote Follow-Up & Customer Reply Tracker, Inbox Bouncer and Unpaid Invoice Reminder.",
      "Improved workflow reliability through validation, error handling, and automated testing.",
    ],
    stack: ["Node.js", "Python", "FastAPI", "PostgreSQL", "Redis", "Socket.IO", "OpenAI API", "React Flow"],
    links: [
      { label: "Quote Tracker demo", href: "https://www.youtube.com/watch?v=h2aW4ACupqk" },
      { label: "Inbox Bouncer demo", href: "https://www.youtube.com/watch?v=uJ2aiaLyr_Y" },
      { label: "Invoice Reminder demo", href: "https://www.youtube.com/watch?v=bFr2SsxmL8A" },
    ],
    agents: [
      {
        name: "Quote Follow-Up & Customer Reply Tracker",
        body: "Logs quotes, sends automated follow-ups, and classifies customer replies.",
        href: "https://www.youtube.com/watch?v=h2aW4ACupqk",
      },
      {
        name: "Inbox Bouncer",
        body: "Sorts emails with AI, drafts replies, and sends Slack alerts for urgent emails.",
        href: "https://www.youtube.com/watch?v=uJ2aiaLyr_Y",
      },
      {
        name: "Unpaid Invoice Reminder",
        body: "Sends payment reminders on a schedule, classifies replies, and keeps an audit log.",
        href: "https://www.youtube.com/watch?v=bFr2SsxmL8A",
      },
    ],
    arch: {
      nodes: [
        { id: "canvas", label: "React Flow canvas", note: "Visual editor where workflows are built from connected nodes.", x: 15, y: 20, tone: "ivory" },
        { id: "nl", label: "Natural-language request", note: "Plain-language description that AI workflow generation turns into a node graph.", x: 15, y: 78, tone: "ivory" },
        { id: "api", label: "Node.js backend", note: "Workflow APIs and custom node execution.", x: 44, y: 32, tone: "gold" },
        { id: "py", label: "Python · FastAPI", note: "Python services used alongside the Node.js backend.", x: 44, y: 70, tone: "gold" },
        { id: "llm", label: "OpenAI API", note: "LLM models integrated into workflow nodes and workflow generation.", x: 76, y: 10, tone: "emerald" },
        { id: "rt", label: "Socket.IO", note: "Real-time updates between backend and canvas.", x: 76, y: 36, tone: "emerald" },
        { id: "data", label: "PostgreSQL · Redis", note: "Persistence and caching for the platform.", x: 76, y: 62, tone: "emerald" },
        { id: "conn", label: "Gmail · Sheets · Slack · Webhooks", note: "Connectors built as workflow nodes.", x: 74, y: 90, tone: "ivory" },
      ],
      edges: [
        ["canvas", "api"], ["nl", "py"], ["api", "py"], ["api", "llm"], ["py", "llm"], ["api", "rt"], ["rt", "canvas"], ["api", "data"], ["api", "conn"],
      ],
    },
  },
  {
    id: "hind-money",
    index: "02",
    name: "Hind Money",
    kind: "Mutual fund distributor management system · Product project",
    role: "Backend Developer",
    duration: "1+ year",
    overview:
      "A large-scale production product for mutual fund distributors, where I took end-to-end ownership of the backend.",
    problem:
      "The product works with large financial datasets and sensitive financial information, so portfolio and business reports have to stay fast and data has to sync reliably.",
    solution:
      "PostgreSQL table partitioning and indexing for high-performance queries, set-based reporting SQL in place of recursive queries, automated CAMS and KARVY data sync and secure REST APIs.",
    responsibilities: [
      "Took end-to-end ownership of the backend for a large-scale production product.",
      "Managed large financial datasets using PostgreSQL table partitioning and indexing for high-performance queries.",
      "Developed optimized SQL for portfolio and business reports, replacing recursive queries with efficient set-based logic.",
      "Integrated CAMS and KARVY for automated financial data synchronization.",
      "Built secure REST APIs for handling sensitive financial information.",
    ],
    stack: ["Node.js", "Go", "PostgreSQL", "REST APIs"],
    links: [],
    arch: {
      nodes: [
        { id: "cams", label: "CAMS", note: "Automated financial data synchronization.", x: 13, y: 24, tone: "ivory" },
        { id: "karvy", label: "KARVY", note: "Automated financial data synchronization.", x: 13, y: 70, tone: "ivory" },
        { id: "sync", label: "Sync services · Node.js / Go", note: "Backend services that bring registrar data into the product.", x: 40, y: 47, tone: "gold" },
        { id: "pg", label: "PostgreSQL · partitioned", note: "Table partitioning and indexing for large financial datasets.", x: 66, y: 24, tone: "emerald" },
        { id: "sql", label: "Set-based report SQL", note: "Replaced recursive queries with efficient set-based logic.", x: 66, y: 74, tone: "emerald" },
        { id: "api", label: "Secure REST APIs", note: "APIs for handling sensitive financial information.", x: 86, y: 47, tone: "gold" },
      ],
      edges: [["cams", "sync"], ["karvy", "sync"], ["sync", "pg"], ["pg", "sql"], ["sql", "api"], ["pg", "api"]],
    },
  },
  {
    id: "figma-elementor",
    index: "03",
    name: "Figma to Elementor",
    kind: "Webpage conversion platform",
    role: "Backend Developer — Design Automation & API Integration",
    overview:
      "A system that converts Figma webpage designs into editable WordPress Elementor drafts.",
    problem:
      "Rebuilding a finished Figma page by hand in Elementor is repetitive work; the goal was to generate an editable draft directly from the design.",
    solution:
      "Figma API integration that extracts page frames and transforms the design data into Elementor-compatible structures, with a full-page selection and draft-generation flow.",
    responsibilities: [
      "Built a system that converts Figma webpage designs into editable WordPress Elementor drafts.",
      "Integrated the Figma API to extract page frames and transform the design data into Elementor-compatible structures.",
      "Developed a full-page selection and draft-generation flow across the backend and frontend.",
    ],
    stack: ["Python", "FastAPI", "React", "Figma API", "WordPress", "Elementor"],
    links: [],
    arch: {
      nodes: [
        { id: "figma", label: "Figma API", note: "Source of page frames and design data.", x: 14, y: 46, tone: "ivory" },
        { id: "ui", label: "React page selection", note: "Full-page selection flow in the frontend.", x: 38, y: 16, tone: "ivory" },
        { id: "svc", label: "FastAPI service", note: "Extracts frames and transforms design data.", x: 42, y: 62, tone: "gold" },
        { id: "map", label: "Elementor structure", note: "Design data mapped into Elementor-compatible structures.", x: 70, y: 46, tone: "emerald" },
        { id: "wp", label: "WordPress draft", note: "Editable Elementor draft generated in WordPress.", x: 84, y: 78, tone: "gold" },
      ],
      edges: [["ui", "svc"], ["figma", "svc"], ["svc", "map"], ["map", "wp"]],
    },
  },
];

export type MoreProject = { name: string; role: string; duration?: string; stack: string[]; points: string[] };

export const moreProjects: MoreProject[] = [
  {
    name: "Jewelry E-Commerce Backend",
    role: "Backend Developer",
    stack: ["Python", "FastAPI", "PostgreSQL", "SQLAlchemy", "Pydantic"],
    points: [
      "Developed RESTful APIs for product catalogs, orders, and user management.",
      "Designed relational data models and optimized product and order queries.",
    ],
  },
  {
    name: "Bank Regulatory Compliance System",
    role: "Backend Developer",
    stack: ["Node.js", "PostgreSQL", "REST APIs"],
    points: [
      "Developed backend services for regulatory compliance validation.",
      "Implemented business rules for automated compliance checks.",
      "Built secure APIs that keep financial data accurate and consistent.",
    ],
  },
  {
    name: "Automated Billing & Invoice Management",
    role: "Backend Developer",
    stack: ["Node.js", "Express.js", "PostgreSQL"],
    points: [
      "Developed automated invoice generation and recurring billing.",
      "Implemented billing calculations and transaction-processing logic.",
      "Reduced manual billing work through scheduled automation.",
    ],
  },
  {
    name: "Real Estate Management & Subscriptions",
    role: "Backend Developer — Payments & Subscriptions",
    stack: ["Node.js", "PostgreSQL", "Stripe API"],
    points: [
      "Developed APIs for property listings, user management, and subscription services.",
      "Integrated Stripe for secure online payments and recurring subscriptions.",
      "Designed relational database structures for property and user data.",
    ],
  },
  {
    name: "Online Auction Platform",
    role: "Backend Developer",
    duration: "5 months",
    stack: ["Node.js (TypeScript)", "MongoDB", "Socket.IO"],
    points: [
      "Built a real-time bidding system with live updates.",
      "Designed scalable backend APIs using TypeScript.",
      "Ensured data consistency during high-concurrency bidding.",
    ],
  },
  {
    name: "Social Media Application",
    role: "Backend Developer",
    duration: "5 months",
    stack: ["Node.js", "MongoDB", "REST APIs"],
    points: [
      "Developed APIs for posts, comments, and user interactions.",
      "Implemented scalable media handling workflows.",
      "Designed efficient database structures to support high user activity.",
    ],
  },
];
