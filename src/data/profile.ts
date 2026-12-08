/**
 * Single source of truth for personal content.
 * Everything here comes from Harshita_Dhanak_Resume.pdf (Dec 2026).
 * Do not add facts that are not on the résumé.
 */

export const profile = {
  name: "Harshita Dhanak",
  monogram: "HD",
  designation: "Backend Engineer",
  focus: "Node.js · AI Agents & Workflow Automation",
  location: "Surat, India",
  email: "harshitadhanak13@gmail.com",
  linkedin: "https://www.linkedin.com/in/harshita-dhanak-560a4b229",
  /**
   * GitHub is not listed on the résumé. Add the profile URL here to show the
   * GitHub button in the contact section and footer.
   */
  github: null as string | null,
  resumeUrl: "/Harshita_Dhanak_Resume.pdf",
  resumeFileName: "Harshita_Dhanak_Resume.pdf",
  yearsOfExperience: "4+",
  summary:
    "Backend Engineer with 4+ years of experience specializing in Node.js, building scalable REST APIs, real-time systems, and AI-driven automation solutions. Experienced in developing custom workflow nodes, integrating large language models (LLMs), and delivering production-ready AI agents on a visual workflow automation platform. Strong expertise in PostgreSQL performance tuning for high-volume financial data, including table partitioning, indexing, and complex reporting queries. Proven ownership of backend architecture end to end, from database design to deployment.",
  heroIntro:
    "I build scalable backend systems, high-performance APIs and intelligent automation solutions that solve real-world business challenges.",
  /** Phones: the same promise, one clause shorter. */
  heroIntroShort: "I build scalable backend systems, high-performance APIs and intelligent automation solutions.",
  education: {
    degree: "Bachelor of Engineering, Computer Science",
    school: "Gujarat Technological University (GTU), Surat",
    year: "2022",
    grade: "CGPA 9 / 10",
  },
} as const;

export const focusAreas = ["Node.js", "TypeScript", "PostgreSQL", "Python", "Agentic AI", "AWS"] as const;

export const heroHighlights = [
  { value: "4+", short: "4+", label: "Years of Experience" },
  { value: "9+", short: "9+", label: "Projects" },
  { value: "End-to-End", short: "E2E", label: "Backend Ownership" },
] as const;

export const heroExpertise = [
  { icon: "code", title: "Backend Engineering", body: "Scalable APIs & architecture" },
  { icon: "database", title: "Database Engineering", body: "Performance & optimization" },
  { icon: "cpu", title: "AI & Automation", body: "LLMs & intelligent workflows" },
  { icon: "integration", title: "System Integration", body: "Real-time systems & integrations" },
] as const;

export const expertise = [
  {
    title: "Backend architecture",
    body: "Scalable REST APIs, WebSockets and real-time systems in Node.js, Express.js and FastAPI, owned end to end from database design to deployment.",
  },
  {
    title: "AI agents & workflow automation",
    body: "Custom workflow nodes, LLM integrations and production AI agents on a canvas-based automation platform, including natural-language-to-workflow generation.",
  },
  {
    title: "PostgreSQL performance",
    body: "Table partitioning, indexing and set-based reporting queries for large financial datasets.",
  },
  {
    title: "Integrations & security",
    body: "OAuth 2.0, JWT, RBAC, webhooks, Stripe, Slack, Google services and financial data sync with CAMS and KARVY.",
  },
] as const;

export type Role = {
  id: string;
  title: string;
  company: string;
  location: string;
  start: string;
  end: string;
  summary: string;
  points: string[];
  stack: string[];
};

export const experience: Role[] = [
  {
    id: "freshcodes",
    title: "Node.js Developer — Backend & AI Agents",
    company: "Freshcodes Technology",
    location: "Surat",
    start: "Mar 2023",
    end: "Nov 2026",
    summary:
      "Backend development for client and in-house product projects using Node.js, Python and PostgreSQL.",
    points: [
      "Delivered backend development for client and in-house product projects using Node.js, Python, and PostgreSQL.",
      "Led backend work on two long-term projects of 1+ year each: Syngentix (client project) and Hind Money (product project).",
      "On Syngentix: built custom workflow nodes, LLM integrations, AI workflow generation and production AI agents.",
      "On Hind Money: took end-to-end ownership of the backend, including PostgreSQL partitioning, reporting SQL and CAMS / KARVY integrations.",
    ],
    stack: ["Node.js", "Python", "FastAPI", "Go", "PostgreSQL", "Redis", "Socket.IO", "OpenAI API"],
  },
  {
    id: "elaunch",
    title: "Node.js Developer Intern",
    company: "eLaunch Solution Pvt. Ltd.",
    location: "Surat",
    start: "Jun 2022",
    end: "Feb 2023",
    summary:
      "Developed backend APIs using Node.js, Express.js and MongoDB.",
    points: [
      "Developed backend APIs using Node.js, Express.js, and MongoDB.",
      "Learned real-world API design, database modelling, and team workflows.",
    ],
    stack: ["Node.js", "Express.js", "MongoDB"],
  },
];
