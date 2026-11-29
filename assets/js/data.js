/* All portfolio content lives here. Edit text, swap screenshots, or reorder; the page renders from this file.
 *
 * Screens: each system lists its `shots` (id, src, w, h, alt, caption). The `stage` picks how they are composed:
 *   "agent" | "scheduler" | "support" | "crm" (an animated diagram, no image) | "none"
 * Status values: production | progress | personal | deployed
 */
window.PORTFOLIO = {
  person: {
    name: "Abhishikt Kevin John",
    role: "Enterprise AI software engineer",
    location: "Noida, India",
    email: "abhishiktjohn.john@gmail.com",
    github: "https://github.com/Abhishikt07",
    linkedin: "https://www.linkedin.com/in/abhishikt-kevin-john-4117aa258/",
    resume: "assets/Abhishikt-Kevin-John-Resume.pdf",
    /* Hero cut-out photo. Leave empty to show a labelled placeholder with no image request. */
    portrait: "assets/img/portrait-cutout.webp",
    /* The photo looks to the right, into the folder stack. true mirrors it so he faces the headline.
       Note a mirrored photo moves the boutonniere to the other lapel. Set false to show the photo as shot. */
    portraitFlip: true
  },

  /* The helper character. Poses share one frame so they swap without jumping.
     Each tip shows when its section comes into view. cta: { go: sectionId } | { open: fileId } | { href } | { copy: true } */
  mascot: {
    poses: {
      wave: "assets/img/mascot-wave.webp",
      idle: "assets/img/mascot-idle.webp",
      blink: "assets/img/mascot-blink.webp",
      think: "assets/img/mascot-think.webp",
      laptop: "assets/img/mascot-laptop.webp",
      cheer: "assets/img/mascot-cheer.webp"
    },
    tips: {
      top: { pose: "wave", text: "Hi, I'm Abhishikt. Want the short version?", cta: { label: "See my systems", go: "systems" } },
      systems: { pose: "laptop", text: "Open any file for the full story.", cta: { label: "Open the AI agent file", open: "ai-agent" } },
      how: { pose: "think", text: "Five habits that shape every project I take on." },
      skills: { pose: "idle", text: "A green outline means I have used it at work." },
      experience: { pose: "idle", text: "Today I'm building BusyTeam at Business2Sell." },
      resume: { pose: "wave", text: "The full résumé is one click away.", cta: { label: "Download PDF", href: "assets/Abhishikt-Kevin-John-Resume.pdf", download: true } },
      contact: { pose: "cheer", text: "Tell me what slows your team down.", cta: { label: "Copy my email", copy: true } }
    }
  },

  /* Hero folder stack, back to front. The last entry sits on top. */
  stack: [
    { id: "seo", label: "SEO platform" },
    { id: "support", label: "Live support" },
    { id: "scheduler", label: "Scheduler" },
    { id: "crm", label: "CRM" },
    { id: "ai-agent", label: "AI meeting agent" }
  ],

  /* Four facts that can be checked against the files below. Each opens its file. */
  proof: [
    { id: "scheduler", kicker: "Scheduling", big: "Calendly, replaced", sub: "An in-house booking engine, live in production." },
    { id: "support", kicker: "Live support", big: "Crisp, being replaced", sub: "CRM and BusyTeam are live. The website is next." },
    { id: "crm", kicker: "CRM rebuild", big: "About 60%", sub: "of the project: backend, database, auth and migration." },
    { id: "stabilization", kicker: "Meeting module", big: "25+ fixes", sub: "production and QA issues resolved before release." }
  ],

  statusLabels: {
    production: "In production",
    progress: "In progress",
    personal: "Personal project",
    deployed: "Deployed"
  },

  systems: [
    {
      id: "ai-agent",
      file: "01",
      kind: "BusyTeam · AI agent",
      color: 1,
      status: "production",
      featured: true,
      stage: "agent",
      peek: "chat",
      title: "Meeting & Chat AI Agent",
      summary: "An operational intelligence layer that answers questions about meetings and conversations.",
      problem: "Managers searched meetings and chats by hand to find out what had happened.",
      approach: "A LangGraph agent on Gemini that retrieves transcripts and chat history through MCP-style tools, with both read and write actions.",
      part: "Agent architecture, backend tools inside Laravel, and the data-access layer under existing permissions.",
      outcome: "Running in production across several organizations.",
      stack: ["LangGraph", "Gemini", "Laravel", "MySQL"],
      flow: ["Manager's question", "LangGraph agent", "MCP-style tools in Laravel", "Meetings, chats, permissions"],
      details: [
        { h: "What it does", items: [
          "Summarizes meetings and finds action items.",
          "Locates mentions of a person and answers questions from past conversations.",
          "Acts as well as reads: it can send reminders and reschedule meetings."
        ]},
        { h: "A design choice", items: [
          "The tools are built directly inside the Laravel application instead of on an external MCP server, so every action goes through the existing authentication and authorization layers."
        ]},
        { h: "What I took from it", items: [
          "A model alone provides little value. It becomes useful when it can act on enterprise systems securely, inside permissions and organizational boundaries."
        ]}
      ],
      /* The chat card is replayed bubble by bubble from these measured rectangles (pixels of agent-chat.webp). */
      replay: {
        src: "assets/img/shots/agent-chat.webp", w: 620, h: 612, radius: 36,
        parts: [
          { x: 28, y: 32, w: 257, h: 55, side: "head", at: 0.1 },
          { x: 152, y: 108, w: 441, h: 60, side: "right", at: 0.8 },
          { typing: true, x: 28, y: 179, at: 1.6, dur: 1.0 },
          { x: 28, y: 179, w: 520, h: 89, side: "left", at: 2.6 },
          { x: 516, y: 280, w: 77, h: 60, side: "right", at: 3.7 },
          { typing: true, x: 28, y: 352, at: 4.4, dur: 1.0 },
          { x: 28, y: 352, w: 326, h: 232, side: "left", at: 5.4 }
        ]
      },
      shots: [
        { id: "chat", src: "assets/img/shots/agent-chat.webp", w: 620, h: 612, alt: "The agent answering a question about yesterday's meeting with two action items", caption: "Asking about yesterday's meeting: the agent finds the action items and offers the summary." },
        { id: "subagents", src: "assets/img/shots/agent-subagents.webp", w: 584, h: 424, alt: "BuzyTeam sub-agents list, including the Meeting Agent", caption: "Where it fits: one of the sub-agents BuzyTeam Brain delegates to." }
      ]
    },
    {
      id: "crm",
      file: "02",
      kind: "Business2Sell CRM · Legacy modernization",
      color: 2,
      status: "production",
      featured: true,
      stage: "crm",
      peek: "concept",
      diagram: true,
      title: "Multi-tenant CRM modernization",
      summary: "A legacy CRM rebuilt on a modular architecture with strict tenant isolation.",
      problem: "A years-old CRM with mixed concerns and weak tenant isolation.",
      approach: "Rebuilt on modular Laravel with controllers, services, events and queue workers, every request scoped to its tenant.",
      part: "About 60% of the project: backend, database, authentication, integrations and the migration plan.",
      /* The résumé says 7,000+ records and Part 2 says over ten thousand contacts. Add the confirmed figure here. */
      outcome: "Legacy data migrated in stages, with both systems kept in sync during rollout.",
      stack: ["Laravel", "MySQL", "Redis", "Queues", "Vue + Inertia"],
      flow: ["Legacy CRM", "Staged migration", "Sync queues", "Modular Laravel CRM"],
      details: [
        { h: "Modernization", items: [
          "Traced request flows and documented the existing workflows before changing anything.",
          "Separated concerns: routes map, controllers validate, services hold business logic, events trigger async work, queues run long tasks.",
          "Rebuilt companies, contacts, deals and tasks, then reporting, dashboards and admin views."
        ]},
        { h: "Security", items: [
          "Redesigned data access so every request validates tenant ownership.",
          "Moved secrets out of source and structured authentication between services."
        ]},
        { h: "AI inside the CRM", items: [
          "Integrated an internal Zoom intelligence platform: recordings, transcripts, and AI sales evaluations with scores, strengths, weaknesses and suggestions.",
          "That turned the CRM into an AI-assisted coaching tool for sales managers."
        ]},
        { h: "Rollout", items: [
          "Launched with two isolated tenant organizations, then moved more users over while both systems stayed in sync."
        ]}
      ],
      shots: [
        { id: "concept", src: "assets/img/shots/crm-concept.webp", w: 1555, h: 1012, concept: true, alt: "Concept render of a multi-tenant CRM console: a tenant selector, summary cards for clients, leads, appointments and deals, an analytics chart, recent activity and a tenants table", caption: "Concept render of the multi-tenant console, with sample data. An illustration, not a screenshot." }
      ]
    },
    {
      id: "scheduler",
      file: "03",
      kind: "CRM + BusyTeam · Scheduling",
      color: 4,
      status: "production",
      featured: true,
      stage: "scheduler",
      peek: "booking",
      title: "In-house scheduling platform",
      summary: "A Calendly replacement that creates meetings inside our own meeting product.",
      problem: "Demos were booked on Calendly and held on Google Meet, away from our own meeting product.",
      approach: "A round-robin booking engine with availability, buffers and time zones, creating meetings in BusyTeam through signed, encrypted requests.",
      part: "End to end: design, backend, allocation logic, request security and launch.",
      outcome: "Replaced the third-party scheduler. Demos now run on our own meeting platform.",
      stack: ["Laravel", "MySQL", "Queues", "Signed requests"],
      flow: ["Website booking", "CRM scheduling engine", "Signed request", "BusyTeam meeting", "AI summary and evaluation"],
      details: [
        { h: "Booking", items: [
          "Slots are generated from salesperson availability, with buffers, notice periods and time zones.",
          "Round-robin allocation rotates meetings across available reps, and managers can override."
        ]},
        { h: "In the CRM", items: [
          "Managers can view, reschedule, cancel and reassign meetings, and add hosts."
        ]},
        { h: "Into BusyTeam", items: [
          "After booking, the CRM sends a signed, encrypted payload. BusyTeam validates it, creates the meeting and sends confirmations."
        ]},
        { h: "After the call", items: [
          "BusyTeam produces the recording, transcript, AI summary, action items and a sales evaluation, so scheduling became the first step of an AI-assisted customer workflow."
        ]}
      ],
      shots: [
        { id: "concept", src: "assets/img/shots/scheduler-concept.webp", w: 1554, h: 1012, concept: true, alt: "Concept render of the booking page: a dark purple glass interface with a contact form, a November calendar, and morning, afternoon and evening time slots", caption: "Concept render of the booking page in its glass styling. An illustration, not a screenshot." },
        { id: "booking", src: "assets/img/shots/scheduler-booking.webp", w: 870, h: 992, alt: "The live booking page: meeting type, duration, a November calendar and morning, afternoon and evening time slots", caption: "The live booking page: pick a meeting type and duration, then a slot in your own time zone." }
      ]
    },
    {
      id: "support",
      file: "04",
      kind: "Socket.IO · Real-time",
      color: 5,
      status: "production",
      featured: true,
      stage: "support",
      peek: "widget",
      title: "AI-assisted live support platform",
      summary: "A first-party replacement for Crisp with AI answers and human handoff.",
      problem: "Crisp added recurring cost and limited customization.",
      approach: "Socket.IO messaging verified by the backend, round-robin ticket assignment, presence from socket lifecycle, and AI answers that hand off to a person.",
      part: "Architecture and implementation.",
      outcome: "CRM and BusyTeam integrations are live. The website integration is under development.",
      stack: ["Socket.IO", "Laravel", "Redis", "AI help bot"],
      flow: ["Website visitor", "AI help bot", "Round-robin routing", "Support rep in CRM or BusyTeam"],
      details: [
        { h: "Presence", items: [
          "I first used heartbeat polling, then redesigned presence around Socket.IO lifecycle events. Online status now follows the live connection, with less traffic and a simpler design."
        ]},
        { h: "AI with a person behind it", items: [
          "Visitors get immediate answers from a help bot with a dedicated commercial knowledge base: features, pricing and FAQs.",
          "Representatives can step into any AI conversation, and the context carries over."
        ]},
        { h: "Hard parts", items: [
          "Message duplication, idempotency, conversation ownership, tenant awareness and real-time synchronization."
        ]}
      ],
      shots: [
        { id: "widget", src: "assets/img/shots/support-widget.webp", w: 428, h: 695, alt: "The visitor chat widget greeting with a link to talk to a person", caption: "What a visitor sees: the AI greets first, with a way to reach a person." },
        { id: "convo", src: "assets/img/shots/support-convo.webp", w: 667, h: 307, alt: "An AI answer about plans, then events showing contact details submitted and the conversation escalated", caption: "The AI answers the visitor, then the conversation is escalated with their contact details." },
        { id: "sidebar", src: "assets/img/shots/support-sidebar.webp", w: 262, h: 646, alt: "The agent inbox sidebar with an availability switch and conversation filters", caption: "The agent side: going Away takes you out of the rotation for new chats." }
      ]
    },
    {
      id: "seo",
      file: "05",
      kind: "Multi-agent workflow",
      color: 6,
      status: "personal",
      featured: false,
      stage: "none",
      title: "SEO Intelligence Platform",
      summary: "A LangGraph multi-agent workflow that automates technical SEO audits.",
      problem: "Technical SEO audits mean pulling data from many tools by hand.",
      approach: "Ingests Semrush, Search Console, Ahrefs, Screaming Frog and competitor data into typed schemas. Backlink and content agents run in parallel and merge into prioritized recommendations.",
      part: "Designed and built it.",
      outcome: "Reports still generate when an AI provider is down, with fallback across OpenAI, Gemini and rule-based templates.",
      stack: ["LangGraph", "FastAPI", "OpenAI", "Gemini", "Pydantic v2", "SQLite", "Docker Compose", "Pytest"],
      flow: ["SEO data sources", "Typed schemas", "Parallel analysis agents", "Prioritized recommendations"],
      details: [],
      shots: []
    },
    {
      id: "stabilization",
      file: "06",
      kind: "BusyTeam · Meeting intelligence",
      color: 3,
      status: "production",
      featured: false,
      stage: "none",
      title: "Meeting platform stabilization",
      summary: "Traced and fixed production and QA issues across the AI meeting module.",
      problem: "QA found failures across meeting bots, transcription and AI summaries.",
      approach: "Understood the architecture first, then traced each issue across frontend, backend, AI services and infrastructure.",
      part: "Took ownership of the stabilization effort.",
      outcome: "25+ production and QA issues resolved before release.",
      stack: ["Laravel", "Vue", "AI APIs"],
      flow: [],
      details: [],
      shots: []
    },
    {
      id: "rag",
      file: "07",
      kind: "Leanext Consulting · RAG",
      color: 2,
      status: "deployed",
      featured: false,
      stage: "none",
      title: "Enterprise RAG Knowledge Assistant",
      summary: "Question answering over a consultancy's own documents.",
      problem: "Teams needed contextual answers drawn from the organization's own documents.",
      approach: "An ingestion pipeline with semantic chunking and persistent ChromaDB indexes, a FastAPI backend for chat, search, lead capture and demo scheduling, and Gemini for responses.",
      part: "Designed and developed it.",
      outcome: "Deployed with Docker and Railway, with multilingual support, caching and an embeddable widget.",
      stack: ["FastAPI", "ChromaDB", "Sentence Transformers", "Gemini", "Docker"],
      flow: [],
      details: [],
      shots: []
    },
    {
      id: "n8n",
      file: "08",
      kind: "Xclusive Interiors · Automation",
      color: 4,
      status: "deployed",
      featured: false,
      stage: "none",
      title: "AI workflow automations",
      summary: "n8n, Python and LLM workflows for a growing business.",
      problem: "Lead handling, content and internal tasks ran on manual routines.",
      approach: "Reusable workflows combining n8n, Python and LLM APIs with webhooks and automation pipelines.",
      part: "Designed and built the automations.",
      outcome: "Streamlined lead management, content generation and internal operations.",
      stack: ["n8n", "Python", "OpenAI", "Gemini"],
      flow: [],
      details: [],
      shots: []
    }
  ],

  principles: [
    { h: "Business first, technology second", p: "Every feature should answer a business problem. If a simpler build solves it, simplicity wins. Before any AI feature I ask whether it should exist at all." },
    { h: "Understand before building", p: "On an existing codebase I read the architecture, database, auth flow, APIs, events and deployment first. I propose changes only after that." },
    { h: "AI reduces work, not judgment", p: "The best systems I have shipped summarize, draft and score while people decide. Human-in-the-loop beats trying to automate everything." },
    { h: "Modular by default", p: "Routes map. Controllers validate. Services hold the logic. Events trigger async work. Queues run the long jobs. Blurred boundaries are where maintenance gets expensive." },
    { h: "Stable and secure from day one", p: "Tenant isolation and API security are architecture, not later improvements. Reliable beats feature-rich, and I treat QA as part of engineering." }
  ],

  skills: [
    { h: "Backend and platforms", prod: ["Laravel", "PHP", "MySQL", "Redis", "Queues and cron", "Events and services", "Multi-tenant architecture", "REST APIs", "Socket.IO"], proj: ["PostgreSQL", "SQLite"] },
    { h: "AI engineering", prod: ["LangGraph", "Gemini API", "OpenAI API", "MCP-style tools", "Tool calling", "RAG", "ChromaDB"], proj: ["LangChain", "Claude API", "Sentence Transformers", "Structured outputs"] },
    { h: "Python services", prod: ["Python", "FastAPI", "n8n"], proj: ["Pydantic v2", "Pytest"] },
    { h: "Frontend", prod: ["Vue.js", "Inertia.js", "JavaScript"], proj: [] },
    { h: "Infrastructure", prod: ["Linux", "SSH", "Docker", "AWS", "Bitbucket", "Git", "CI/CD"], proj: ["Docker Compose"] }
  ],

  experience: [
    {
      role: "AI Software Development Executive",
      org: "Business2Sell.com.au (BusyTeam)",
      where: "Noida, India",
      when: "July 2026 – Present",
      color: 1,
      points: [
        "Rebuilt the multi-tenant CRM on modular Laravel and led the AI Meeting & Chat Agent.",
        "Built the in-house scheduling platform and the AI-assisted live-support platform.",
        "Stabilized the meeting-intelligence module: 25+ production and QA issues resolved."
      ]
    },
    {
      role: "AI Automation Executive",
      org: "Xclusive Interiors Pvt. Ltd.",
      where: "Pune, India",
      when: "Jan – Jul 2026",
      color: 3,
      points: [
        "Built n8n, Python and LLM workflows for lead management and content generation.",
        "Developed RAG chatbot solutions with FastAPI, ChromaDB and Gemini.",
        "Deployed AI services with Docker on cloud environments."
      ]
    },
    {
      role: "B.Tech, Electronics and Communication Engineering",
      org: "College of Technology and Engineering, MPUAT",
      where: "Udaipur, Rajasthan",
      when: "2022 – 2026",
      color: 4,
      points: []
    }
  ]
};
