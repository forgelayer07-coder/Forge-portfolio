import type { ModuleKey } from "./engine";
import type { IconName } from "./icons";
import type { DemoSlug } from "./demos";

/**
 * Eight solutions (the plan's six + AI automation + mobile apps). One template renders /solutions/<slug>/:
 * icon drawing in → the problem (3 points) → what we build (4–6 features) → core modules it uses
 * (mini Connected diagram, those modules lit; or the `why` section when set) → industries it suits → demo link or "Tell us your process" → next solution.
 * No invented clients, numbers or results.
 */
export interface Solution {
  slug: string;
  icon: IconName;
  name: string;
  /** Card one-liner */
  short: string;
  /** Card "Problem" */
  problem: string;
  /** Card "What we build" */
  build: string;
  /** Homepage card CTA */
  cta: { label: string; href: string };
  /** Plan's card visual idea (for the 3D/visual designer) */
  visual: string;
  page: {
    /** <title> (site name is appended by the template) */
    title: string;
    /** Page headline when it should differ from the <title> */
    heading?: string;
    metaDescription: string;
    intro: string;
    /** Sentence carrying the plan's plain search phrases, used on the page */
    searchLine: string;
    problems: readonly [string, string, string];
    features: ReadonlyArray<{ title: string; text: string }>;
    modules: readonly ModuleKey[];
    /** Replaces the core-modules section, for services that aren't built from the core modules */
    why?: { label: string; title: string; text: string; points: ReadonlyArray<{ title: string; text: string }> };
    /** Industry slugs from content/industries.ts; empty = any business */
    industries: readonly string[];
    /** Related concept demos (case-study pages /work/<slug>/) */
    demos: readonly DemoSlug[];
  };
}

export const SOLUTIONS: readonly Solution[] = [
  {
    slug: "erp",
    icon: "erp",
    name: "ERP solutions",
    short: "One system for sales, purchase, stock, operations and finance.",
    problem: "Every department runs its own tool and nothing agrees.",
    build: "Shared masters, configured workflows, approvals and one transaction trail.",
    cta: { label: "Discuss your setup", href: "/#contact" },
    visual: "Connected module blocks",
    page: {
      title: "ERP software for growing businesses",
      metaDescription: "ERP software in Coimbatore for manufacturers, traders and service businesses: sales, purchase, inventory, operations and finance on one tested core, configured to how you work.",
      intro: "One connected system for the whole business. The same customers, items, orders and money flow from sales to purchase, stock, operations and finance, configured in your industry's words.",
      searchLine: "ERP software for businesses in Coimbatore and across Tamil Nadu, from manufacturing ERP to inventory software for traders.",
      problems: [
        "Each department keeps its own sheet, and the numbers never agree.",
        "Orders, stock and bills are re-typed from one tool into the next.",
        "The owner pieces the day together from calls and end-of-day reports.",
      ],
      features: [
        { title: "Shared masters", text: "One list of customers, suppliers and items that every module reads and writes." },
        { title: "Configured workflows", text: "Your stages, approvals, numbering and print formats, set up rather than hard-coded." },
        { title: "Tracked approvals", text: "Purchase, discount and credit approvals with who approved what, and when." },
        { title: "Stock that updates itself", text: "Every receipt, issue and dispatch moves the same stock count, across godowns and branches." },
        { title: "Invoices from orders", text: "Bills and receivables come straight from delivered orders, ready for your accountant." },
        { title: "One owner dashboard", text: "Sales, stock, jobs and money in one live view instead of end-of-day calls." },
      ],
      modules: ["sales", "purchase", "inventory", "operations", "finance", "analytics"],
      industries: ["manufacturing", "trading", "services", "retail", "construction", "logistics"],
      demos: ["inventory-orders", "production-tracking"],
    },
  },
  {
    slug: "crm",
    icon: "crm",
    name: "CRM & sales systems",
    short: "Enquiries, leads, follow-ups, quotations and pipeline.",
    problem: "Leads and follow-ups live in diaries and inboxes.",
    build: "Lead pipeline, quotations, follow-up reminders, order and collection tracking.",
    cta: { label: "Try demo A", href: "/#demos" },
    visual: "Customer network",
    page: {
      title: "CRM software for small business",
      metaDescription: "CRM software for small business: every enquiry, follow-up and quotation in one pipeline, connected to orders and collections. Built in Coimbatore.",
      intro: "Every enquiry, follow-up and quotation in one pipeline, so no lead goes cold and you always know what is coming in.",
      searchLine: "CRM software for small business: simple enough for a sales team of three, connected enough to run the whole company on.",
      problems: [
        "Enquiries arrive by phone, WhatsApp and email, and some are never answered.",
        "Follow-ups depend on someone remembering.",
        "Nobody can say what the pipeline is worth this month.",
      ],
      features: [
        { title: "Lead capture", text: "Enquiries from calls, WhatsApp, email and the website, logged in one place." },
        { title: "Pipeline stages", text: "Your own stages from enquiry to won, with the value sitting in each one." },
        { title: "Follow-up reminders", text: "Due today and overdue follow-ups, assigned to the right person." },
        { title: "Quotations", text: "Quotes from your price list, sent as PDF or on WhatsApp, with revisions tracked." },
        { title: "Orders and collections", text: "A won quote becomes an order, then an invoice and a payment you can chase." },
        { title: "Sales dashboard", text: "Pipeline value, follow-ups due and conversion by person." },
      ],
      modules: ["sales", "finance", "analytics"],
      industries: [],
      demos: ["crm-pipeline"],
    },
  },
  {
    slug: "custom-software",
    icon: "code",
    name: "Custom business software",
    short: "Apps for the workflows no product covers.",
    problem: "A process unique to your business, still handled by hand.",
    build: "Software built around your exact process, on our tested core.",
    cta: { label: "Tell us your process", href: "/#contact" },
    visual: "Modular application blocks",
    page: {
      title: "Custom software development",
      metaDescription: "Custom software development in Coimbatore for the processes no product covers, built on a tested core so you don't pay to rebuild the basics.",
      intro: "Software for the process that makes your business different, built on our tested core so you are not paying to rebuild the basics.",
      searchLine: "Custom software development in Coimbatore for processes that no off-the-shelf product covers.",
      problems: [
        "A process unique to you still runs on paper, Excel or memory.",
        "Off-the-shelf products force you to change how you work.",
        "Building from scratch is slow, expensive and hard to maintain.",
      ],
      features: [
        { title: "Built around your process", text: "We map how the work actually happens, then build the screens for it." },
        { title: "On the tested core", text: "Customers, items, users, roles and an audit trail come ready on day one." },
        { title: "Role-based screens", text: "Each person sees only the steps they own, on desktop or phone." },
        { title: "Integrations", text: "Connects to Tally, WhatsApp, payment links and the tools you already use." },
        { title: "Weekly builds", text: "You see working software every week, not a document." },
        { title: "You own it", text: "The code and the data stay yours, with documentation and a proper handover." },
      ],
      modules: ["operations", "inventory", "analytics"],
      industries: [],
      demos: [],
    },
  },
  {
    slug: "saas",
    icon: "saas",
    name: "SaaS product development",
    short: "Multi-tenant products for founders and companies.",
    problem: "A product idea that needs a secure, scalable platform.",
    build: "Multi-tenant architecture, subscriptions, admin console, APIs and analytics.",
    cta: { label: "Talk about your product", href: "/#contact" },
    visual: "Cloud-connected app structure",
    page: {
      title: "SaaS product development",
      metaDescription: "A SaaS development company for founders and businesses: multi-tenant architecture, subscriptions, admin console, APIs and analytics, built to grow.",
      intro: "For founders and companies turning an idea into a product: secure multi-tenant architecture, subscriptions and an admin console, built to grow with your customers.",
      searchLine: "A SaaS development company for founders and businesses building a product of their own.",
      problems: [
        "A product idea, but no team to build a secure, scalable platform.",
        "A prototype that cannot handle real customers, billing or data separation.",
        "Every new customer needs manual setup.",
      ],
      features: [
        { title: "Multi-tenant architecture", text: "Each customer's data kept separate, on one shared, maintainable platform." },
        { title: "Subscriptions and billing", text: "Plans, trials, invoices and payment links." },
        { title: "Admin console", text: "Manage tenants, users, plans and support from one place." },
        { title: "APIs", text: "Documented REST APIs for integrations and mobile apps." },
        { title: "Product analytics", text: "Usage and activation signals for every tenant." },
        { title: "Launch and scale", text: "Staging, monitoring and a release process from day one." },
      ],
      modules: ["sales", "finance", "analytics"],
      industries: [],
      demos: [],
    },
  },
  {
    slug: "automation",
    icon: "auto",
    name: "Automation & integrations",
    short: "WhatsApp alerts, Tally and payment links, approvals and scheduled reports.",
    problem: "Staff re-type the same data into three systems.",
    build: "Integrations, scheduled jobs and alerts that remove manual steps.",
    cta: { label: "Discuss integrations", href: "/#contact" },
    visual: "Workflow nodes with moving signals",
    page: {
      title: "Business automation and integrations",
      metaDescription: "Automation and integrations for businesses running on WhatsApp, Tally and spreadsheets: alerts, approvals, payment links and reports that send themselves.",
      intro: "Remove the manual steps between your tools: alerts on WhatsApp, entries into Tally, payment links on invoices and reports that send themselves.",
      searchLine: "Automation and integrations for businesses that run on WhatsApp, Tally and spreadsheets today.",
      problems: [
        "Staff re-type the same data into three systems.",
        "Approvals wait because nobody saw the message.",
        "Reports are prepared by hand every week.",
      ],
      features: [
        { title: "WhatsApp alerts", text: "Order, approval, due-date and dispatch alerts to the right person." },
        { title: "Tally integration", text: "Sales, purchase and payment entries posted without re-typing." },
        { title: "Payment links", text: "Invoices carry a payment link, and the payment status updates itself." },
        { title: "Approval flows", text: "Requests routed to approvers, with reminders and an audit trail." },
        { title: "Scheduled reports", text: "Daily and weekly summaries sent to owners and managers." },
        { title: "Data sync and imports", text: "Existing tools and spreadsheets connected through APIs or scheduled imports." },
      ],
      modules: ["purchase", "finance", "analytics"],
      industries: [],
      demos: [],
    },
  },
  {
    slug: "dashboards",
    icon: "dash",
    name: "Dashboards & business intelligence",
    short: "Owner dashboards and reports from live data.",
    problem: "Owners wait for end-of-day reports to know where things stand.",
    build: "Role-based dashboards, scheduled reports and exports for your accountant.",
    cta: { label: "See a sample", href: "/#demos" },
    visual: "Data panels",
    page: {
      title: "Business dashboards and reports",
      metaDescription: "Owner dashboards and MIS reports from live data: sales, stock, jobs and money in one view, with exceptions flagged as they happen.",
      intro: "Owner dashboards and reports from live data, so you know where things stand without waiting for the end of the day.",
      searchLine: "Business dashboards and MIS reports built from the data you already have.",
      problems: [
        "Owners wait for end-of-day reports.",
        "Every report is a different spreadsheet with a different number.",
        "Problems show up only after they are expensive.",
      ],
      features: [
        { title: "Owner dashboard", text: "Sales, stock, jobs and money on one screen, on phone or desktop." },
        { title: "Role dashboards", text: "Each manager sees their own numbers and exceptions." },
        { title: "Exceptions and alerts", text: "Overdue payments, low stock and late jobs flagged as they happen." },
        { title: "Scheduled reports", text: "PDF or Excel reports delivered on a schedule." },
        { title: "Exports for your accountant", text: "Clean exports and summaries for GST filing and audits." },
        { title: "Drill-down", text: "From a total straight to the orders, items or jobs behind it." },
      ],
      modules: ["analytics", "sales", "inventory", "finance"],
      industries: [],
      demos: ["crm-pipeline", "inventory-orders", "production-tracking"],
    },
  },
  {
    slug: "ai-automation",
    icon: "ai",
    name: "AI-Powered Business Automation & Intelligent Engineering",
    short: "Make the software you already use work smarter, without replacing it.",
    problem: "You have an ERP, CRM or other software, but people still do the repetitive work around it.",
    build: "AI-powered workflows, document processing, custom AI agents and integrations around your existing systems.",
    cta: { label: "Explore AI Solutions", href: "/solutions/ai-automation/" },
    visual: "Intelligent chip connected to existing systems",
    page: {
      title: "AI-powered business automation",
      heading: "Transform the way your business works.",
      metaDescription: "AI-powered business automation in Coimbatore: AI workflows, document processing, custom AI agents and integrations that work around the ERP, CRM and software you already use.",
      intro: "We help businesses eliminate repetitive tasks, streamline complex workflows and unlock new possibilities through artificial intelligence and intelligent software engineering. Whether you already use enterprise software or run on traditional processes, we develop solutions that work around your existing business ecosystem.",
      searchLine: "AI automation and AI integration for businesses that already run on an ERP, CRM, Tally or spreadsheets.",
      problems: [
        "You invested in software, but staff still copy data between it, Excel and WhatsApp.",
        "Purchase orders, invoices and forms are read and typed in by hand.",
        "Your systems hold the data, but getting an answer still means asking someone for a report.",
      ],
      features: [
        { title: "AI-powered workflow automation", text: "Workflows that read, sort and route incoming work to the right person." },
        { title: "Business process automation", text: "Approvals, reminders, updates and hand-offs that move without chasing." },
        { title: "AI integration with existing software", text: "AI capabilities added around the ERP, CRM or tools you already use." },
        { title: "Intelligent document processing", text: "Details picked out of purchase orders, invoices and forms, ready for your team to check." },
        { title: "Data processing and insights", text: "Scattered business data cleaned, combined and turned into useful answers." },
        { title: "Custom AI agents", text: "Assistants built for one defined job, with clear limits and human approval." },
        { title: "Application and system integration", text: "Your separate applications connected, so data is entered once." },
        { title: "Intelligent operational solutions", text: "Tools engineered for the day-to-day problems specific to your operation." },
      ],
      modules: [],
      why: {
        label: "Why ForgeLayer?",
        title: "Your existing systems, working smarter",
        text: "You don't always need another software platform. Sometimes, you need your existing systems to work smarter.",
        points: [
          { title: "Identify opportunities", text: "We look at how work moves today and find where manual effort is being lost." },
          { title: "Engineer the solution", text: "We build around the systems you have, and suggest replacing one only when it makes sense." },
          { title: "Keep people in control", text: "Your team reviews and approves before important records are changed." },
        ],
      },
      industries: [],
      demos: [],
    },
  },
  {
    slug: "mobile-apps",
    icon: "mobile",
    name: "Mobile application development",
    short: "Android and iOS apps for your customers, your team and your products.",
    problem: "Your customers and field teams work on their phones, but your business systems don't.",
    build: "Mobile apps designed around real users and connected to your business software.",
    cta: { label: "Discuss your mobile app idea", href: "/contact/" },
    visual: "Phone connected to business systems",
    page: {
      title: "Mobile application development",
      heading: "Powerful mobile experiences for your business.",
      metaDescription: "Mobile application development in Coimbatore: Android, iOS and cross-platform apps for customers, field teams and SaaS products, connected to your business software.",
      intro: "We design and develop modern, scalable and user-centric mobile applications that connect people, processes and technology. Start a new mobile product, or extend the business software you already use.",
      searchLine: "Mobile app development for businesses in Coimbatore and across Tamil Nadu, from customer apps to field and sales team apps.",
      problems: [
        "Field and sales teams call the office for information, or wait until they are back at a desk.",
        "Customers have no simple way to order, book or check status from their phone.",
        "Your software works on a computer, but not where the work actually happens.",
      ],
      features: [
        { title: "Android apps", text: "Apps for the phones and tablets your customers and teams carry." },
        { title: "iOS apps", text: "Apps for iPhone and iPad, when your users need them." },
        { title: "Cross-platform apps", text: "One shared codebase for Android and iOS, where that suits the project." },
        { title: "Enterprise and business apps", text: "Sales, stock, field service, employee and owner dashboard apps." },
        { title: "SaaS and startup apps", text: "A focused first version to test your idea, or a companion to your platform." },
        { title: "AI-powered apps", text: "Assistants, document capture and voice features, where they solve a real need." },
        { title: "API and third-party integrations", text: "Connections to your ERP, CRM, payment gateway and other services." },
        { title: "Mobile extensions", text: "A mobile front end for the software or website you already run." },
        { title: "Maintenance and support", text: "Fixes, updates and compatibility changes, as agreed for your app." },
      ],
      modules: [],
      why: {
        label: "Our approach",
        title: "A clear process, from idea to release",
        text: "Platforms, features and support are agreed in writing before development starts, so you know what you are getting.",
        points: [
          { title: "Discover and scope", text: "Your users, the problem, the features, and whether you need Android, iOS or both." },
          { title: "Design and architecture", text: "User journeys and screens to review, with the right technology chosen for the job." },
          { title: "Develop and test", text: "Built in stages, with functional, security, performance and device testing." },
          { title: "Release and maintain", text: "Production builds, the agreed app store submissions and ongoing support." },
        ],
      },
      industries: [],
      demos: [],
    },
  },
];

export const solutionBySlug = (slug: string) => SOLUTIONS.find((s) => s.slug === slug);
/** Next solution in the list (wraps), for the "next solution" link. */
export const nextSolution = (slug: string) => SOLUTIONS[(SOLUTIONS.findIndex((s) => s.slug === slug) + 1) % SOLUTIONS.length];
