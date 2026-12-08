/**
 * Technical skills, grouped as on the résumé. "usedIn" is derived only from
 * the technologies listed for each role/project on the résumé.
 * No proficiency scores: the résumé does not state any.
 */

export type SkillGroup = {
  id: string;
  label: string;
  blurb: string;
  skills: string[];
};

export const skillGroups: SkillGroup[] = [
  {
    id: "lang",
    label: "Languages",
    blurb: "Node.js is the core; Python, Go and TypeScript appear where the project needs them.",
    skills: ["Node.js", "JavaScript", "TypeScript", "SQL", "Python", "Go"],
  },
  {
    id: "backend",
    label: "Backend",
    blurb: "REST APIs and real-time systems.",
    skills: ["Express.js", "FastAPI", "REST APIs", "WebSockets", "Socket.IO", "Pydantic"],
  },
  {
    id: "ai",
    label: "AI development",
    blurb: "LLM integrations, agents and automation nodes.",
    skills: ["OpenAI API", "AI Agents", "Prompt Engineering", "Workflow Automation"],
  },
  {
    id: "db",
    label: "Databases",
    blurb: "Relational modelling and PostgreSQL performance work.",
    skills: ["PostgreSQL", "MySQL", "MongoDB", "Azure Cosmos DB", "Redis"],
  },
  {
    id: "cloud",
    label: "Cloud & DevOps",
    blurb: "Shipping and running backend services.",
    skills: ["AWS", "Docker", "GitHub Actions", "Nginx", "PM2", "Git"],
  },
  {
    id: "integrations",
    label: "Integrations & security",
    blurb: "Auth, permissions and third-party services.",
    skills: ["OAuth 2.0", "JWT", "RBAC", "Webhooks", "Google Services", "Slack", "Stripe"],
  },
  {
    id: "tools",
    label: "Tools",
    blurb: "Day-to-day tooling.",
    skills: ["Postman", "Swagger", "Unit Testing", "Claude Code", "ChatGPT"],
  },
];

/** Where each technology appears on the résumé (roles and projects). */
export const usedIn: Record<string, string[]> = {
  "Node.js": ["Freshcodes Technology", "eLaunch Solution", "Syngentix", "Hind Money", "Bank Regulatory Compliance", "Billing & Invoice Management", "Real Estate & Subscriptions", "Online Auction Platform", "Social Media Application"],
  TypeScript: ["Online Auction Platform"],
  Python: ["Freshcodes Technology", "Syngentix", "Figma to Elementor", "Jewelry E-Commerce"],
  Go: ["Hind Money"],
  SQL: ["Hind Money (set-based report SQL)"],
  "Express.js": ["eLaunch Solution", "Billing & Invoice Management"],
  FastAPI: ["Syngentix", "Figma to Elementor", "Jewelry E-Commerce"],
  "REST APIs": ["Hind Money", "Bank Regulatory Compliance", "Social Media Application", "Jewelry E-Commerce"],
  "Socket.IO": ["Syngentix", "Online Auction Platform"],
  Pydantic: ["Jewelry E-Commerce"],
  "OpenAI API": ["Syngentix"],
  "AI Agents": ["Syngentix: Quote Tracker, Inbox Bouncer, Invoice Reminder"],
  "Workflow Automation": ["Syngentix"],
  "Prompt Engineering": ["Syngentix"],
  PostgreSQL: ["Freshcodes Technology", "Syngentix", "Hind Money", "Jewelry E-Commerce", "Bank Regulatory Compliance", "Billing & Invoice Management", "Real Estate & Subscriptions"],
  MongoDB: ["eLaunch Solution", "Online Auction Platform", "Social Media Application"],
  Redis: ["Syngentix"],
  Stripe: ["Real Estate & Subscriptions"],
  Slack: ["Syngentix connectors", "Inbox Bouncer alerts"],
  "Google Services": ["Syngentix: Gmail and Google Sheets connectors"],
  Webhooks: ["Syngentix connectors"],
};

/** Related technologies, drawn as connections in the network. */
export const relations: [string, string][] = [
  ["Node.js", "Express.js"],
  ["Node.js", "Socket.IO"],
  ["Node.js", "TypeScript"],
  ["JavaScript", "TypeScript"],
  ["Node.js", "JavaScript"],
  ["Socket.IO", "WebSockets"],
  ["Python", "FastAPI"],
  ["FastAPI", "Pydantic"],
  ["SQL", "PostgreSQL"],
  ["SQL", "MySQL"],
  ["Node.js", "PostgreSQL"],
  ["Node.js", "MongoDB"],
  ["Node.js", "REST APIs"],
  ["FastAPI", "REST APIs"],
  ["OpenAI API", "AI Agents"],
  ["AI Agents", "Workflow Automation"],
  ["Prompt Engineering", "OpenAI API"],
  ["Workflow Automation", "Webhooks"],
  ["Workflow Automation", "Slack"],
  ["Workflow Automation", "Google Services"],
  ["REST APIs", "OAuth 2.0"],
  ["OAuth 2.0", "JWT"],
  ["JWT", "RBAC"],
  ["Docker", "AWS"],
  ["GitHub Actions", "Git"],
  ["Nginx", "PM2"],
  ["PM2", "Node.js"],
  ["REST APIs", "Swagger"],
  ["Swagger", "Postman"],
  ["Stripe", "Webhooks"],
  ["Redis", "Node.js"],
];
