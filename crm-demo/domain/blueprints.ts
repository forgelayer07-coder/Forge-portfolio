/**
 * Blueprints: industry configuration as data. The core (stages, rules, GST, ledger) never changes per industry;
 * a blueprint only supplies words, stage labels, sources, a catalogue and sample customers.
 * Engineering rule: adding an industry = adding one object here. No other file changes.
 *
 * All companies, people and numbers are fictional.
 */
import type { IndustryId, StageId } from "./types";

export interface Vocab {
  enquiry: string;
  enquiries: string;
  deal: string;
  deals: string;
  quote: string;
  quotes: string;
  account: string;
  accounts: string;
  product: string;
  products: string;
}

export interface CatalogItem {
  code: string;
  name: string;
  category: string;
  unit: string;
  /** Rupees (converted to paise when seeding) */
  price: number;
  gst: number;
  hsn: string;
}

/** [name, segment, city, state] for a company; add "person" and the person's name for an individual / family. */
export type AccountSeed = [string, string, string, string] | [string, string, string, string, "person", string];

export interface DealTemplate {
  title: string;
  /** Who this kind of deal is for. Omit when it fits both (a cement works never books a knee replacement). */
  for?: "company" | "person";
  /** Catalogue codes that make up this kind of deal; "CODE:qty" fixes the quantity (e.g. "RCC:3200" for a 3,200 sq ft villa) */
  items: string[];
}

export interface Blueprint {
  id: IndustryId;
  name: string;
  line: string;
  company: { name: string; short: string; city: string; state: string; about: string; address: string; gstin: string };
  vocab: Vocab;
  stages: Record<StageId, string>;
  /** What an in-person activity is called here (site survey, campus tour, consultation) */
  visit: string;
  /** Title for the contact of a person account (Parent, Patient, Homeowner) */
  personTitle: string;
  sources: string[];
  lostReasons: string[];
  contactTitles: string[];
  accounts: AccountSeed[];
  catalog: CatalogItem[];
  deals: DealTemplate[];
  promises: { ours: string[]; theirs: string[] };
  terms: string;
}

const STD_LOST = ["Price too high", "Chose a competitor", "Budget on hold", "Timeline didn't fit", "No response"];

const manufacturing: Blueprint = {
  id: "manufacturing",
  name: "Manufacturing",
  line: "Enquiries from plants, technical quotations with GST, and long B2B cycles.",
  company: {
    name: "Orbitek Automation Systems Pvt. Ltd.",
    short: "Orbitek Automation",
    city: "Coimbatore",
    state: "Tamil Nadu",
    about: "Industrial automation, control panels and energy monitoring",
    address: "No. 7, Forge Lane, Industrial Estate, Coimbatore 641021",
    gstin: "33AAACO0000D1ZX",
  },
  vocab: {
    enquiry: "Enquiry", enquiries: "Enquiries", deal: "Opportunity", deals: "Opportunities", quote: "Quotation",
    quotes: "Quotations", account: "Customer", accounts: "Customers", product: "Product", products: "Products",
  },
  stages: {
    new: "New", contacted: "Contacted", qualified: "Qualified", analysis: "Requirement analysis",
    proposal: "Proposal", negotiation: "Negotiation", won: "Won", lost: "Lost",
  },
  visit: "Site survey",
  personTitle: "Owner",
  sources: ["Website", "IndiaMART", "Referral", "Trade expo", "Existing customer", "LinkedIn", "WhatsApp"],
  lostReasons: STD_LOST,
  contactTitles: ["Plant Head", "Maintenance Manager", "Purchase Manager", "Managing Director", "Electrical Engineer", "Projects Manager"],
  accounts: [
    ["Nilavan Spinning Mills", "Textiles", "Tiruppur", "Tamil Nadu"],
    ["Vaigai Food Processors", "Food processing", "Madurai", "Tamil Nadu"],
    ["Coromandel Auto Components", "Auto components", "Hosur", "Tamil Nadu"],
    ["Kaveri Pharma Formulations", "Pharma", "Puducherry", "Puducherry"],
    ["Sahyadri Packaging Works", "Packaging", "Pune", "Maharashtra"],
    ["Malabar Polymers", "Plastics", "Kochi", "Kerala"],
    ["Deccan Castings & Forgings", "Foundry", "Belagavi", "Karnataka"],
    ["Palghat Rice Mills", "Food processing", "Palakkad", "Kerala"],
    ["Anaimalai Tea Estates", "Plantation", "Valparai", "Tamil Nadu"],
    ["Bhavani Dye Works", "Textiles", "Erode", "Tamil Nadu"],
    ["Shoreline Cold Storage", "Cold chain", "Thoothukudi", "Tamil Nadu"],
    ["Ashoka Steel Fabricators", "Steel", "Coimbatore", "Tamil Nadu"],
    ["Greenleaf Beverages", "Beverages", "Bengaluru", "Karnataka"],
    ["Orion Rubber Products", "Rubber", "Kottayam", "Kerala"],
    ["Karur Paper Board Mills", "Paper", "Karur", "Tamil Nadu"],
    ["Velan Engineering Works", "Engineering", "Coimbatore", "Tamil Nadu"],
  ],
  catalog: [
    { code: "PLC-32", name: "Compact PLC controller, 32 I/O", category: "Controls", unit: "Nos", price: 68500, gst: 18, hsn: "853710" },
    { code: "HMI-10", name: "10-inch HMI touch panel", category: "Controls", unit: "Nos", price: 54000, gst: 18, hsn: "853710" },
    { code: "VFD-7", name: "Variable frequency drive, 7.5 kW", category: "Drives", unit: "Nos", price: 38500, gst: 18, hsn: "850440" },
    { code: "VFD-22", name: "Variable frequency drive, 22 kW", category: "Drives", unit: "Nos", price: 96000, gst: 18, hsn: "850440" },
    { code: "SRV-2K", name: "Servo motor and drive kit, 2 kW", category: "Motion", unit: "Set", price: 124000, gst: 18, hsn: "850152" },
    { code: "MCC-01", name: "Motor control centre panel", category: "Panels", unit: "Nos", price: 485000, gst: 18, hsn: "853720" },
    { code: "APFC-200", name: "APFC panel, 200 kVAR", category: "Panels", unit: "Nos", price: 320000, gst: 18, hsn: "853720" },
    { code: "SCADA-15", name: "SCADA licence, 1,500 tags", category: "Software", unit: "Licence", price: 210000, gst: 18, hsn: "852349" },
    { code: "IOT-GW", name: "IIoT gateway + 10 energy meters", category: "Monitoring", unit: "Pack", price: 145000, gst: 18, hsn: "851762" },
    { code: "SNS-KIT", name: "Sensor kit (proximity, photo, level)", category: "Sensors", unit: "Kit", price: 28000, gst: 18, hsn: "903289" },
    { code: "SVC-COM", name: "Installation and commissioning", category: "Services", unit: "Day", price: 18000, gst: 18, hsn: "998732" },
    { code: "SVC-AMC", name: "Annual maintenance contract", category: "Services", unit: "Year", price: 120000, gst: 18, hsn: "998719" },
    { code: "SVC-TRN", name: "Operator training (2 days)", category: "Services", unit: "Batch", price: 35000, gst: 18, hsn: "999293" },
  ],
  deals: [
    { title: "Packaging line automation", items: ["PLC-32", "HMI-10", "VFD-7", "SNS-KIT", "SVC-COM"] },
    { title: "MCC panel upgrade", items: ["MCC-01", "SVC-COM"] },
    { title: "Energy monitoring for 3 sheds", items: ["IOT-GW:3", "SCADA-15:1", "SVC-COM:6"] },
    { title: "VFD retrofit for blowers", items: ["VFD-22", "VFD-7", "SVC-COM"] },
    { title: "SCADA for boiler house", items: ["SCADA-15", "PLC-32", "HMI-10", "SVC-TRN"] },
    { title: "APFC panel for new substation", items: ["APFC-200", "SVC-COM"] },
    { title: "Servo upgrade for cutting machine", items: ["SRV-2K", "PLC-32", "SVC-COM"] },
    { title: "Annual maintenance renewal", items: ["SVC-AMC"] },
    { title: "Filling line PLC migration", items: ["PLC-32", "HMI-10", "SVC-COM", "SVC-TRN"] },
  ],
  promises: {
    ours: ["Send revised quotation", "Share panel GA drawing", "Arrange site survey", "Share reference installations", "Send commissioning schedule"],
    theirs: ["Send purchase order", "Confirm budget approval", "Share electrical load details", "Share plant layout drawing", "Confirm delivery address"],
  },
  terms: "Delivery: 4–6 weeks from PO. Payment: 40% advance with the order, balance within 30 days of delivery. Warranty: 12 months from commissioning.",
};

const trading: Blueprint = {
  id: "trading",
  name: "Trading and distribution",
  line: "Fast quotes from price lists, credit-aware deals and repeat orders.",
  company: {
    name: "Brightway Electrical Distributors",
    short: "Brightway Electricals",
    city: "Madurai",
    state: "Tamil Nadu",
    about: "Wires, switchgear and lighting for contractors and builders",
    address: "21, Market Road, Madurai 625001",
    gstin: "33AAAFB0000E1ZX",
  },
  vocab: {
    enquiry: "Enquiry", enquiries: "Enquiries", deal: "Deal", deals: "Deals", quote: "Quotation", quotes: "Quotations",
    account: "Customer", accounts: "Customers", product: "Item", products: "Items",
  },
  stages: {
    new: "New", contacted: "Contacted", qualified: "Qualified", analysis: "Price discussion",
    proposal: "Quotation sent", negotiation: "Negotiation", won: "Order won", lost: "Lost",
  },
  visit: "Site visit",
  personTitle: "Owner",
  sources: ["Walk-in", "Phone", "WhatsApp", "IndiaMART", "Contractor referral", "Existing customer", "Website"],
  lostReasons: ["Price too high", "Bought from another dealer", "Credit terms", "Project delayed", "No response"],
  contactTitles: ["Proprietor", "Site Engineer", "Purchase Manager", "Electrical Contractor", "Project Manager"],
  accounts: [
    ["Thamarai Housing Projects", "Builder", "Madurai", "Tamil Nadu"],
    ["Pandian Hardware Mart", "Retailer", "Dindigul", "Tamil Nadu"],
    ["Blue Lotus Hotels", "Hospitality", "Rameswaram", "Tamil Nadu"],
    ["Silverline Apartments Association", "Residential", "Madurai", "Tamil Nadu"],
    ["Vel Murugan Electricals", "Contractor", "Sivakasi", "Tamil Nadu"],
    ["Prakash Industrial Supplies", "Industrial", "Virudhunagar", "Tamil Nadu"],
    ["Greenfield Residency Builders", "Builder", "Tirunelveli", "Tamil Nadu"],
    ["Southern Agro Warehousing", "Warehousing", "Theni", "Tamil Nadu"],
    ["Lakeview School Trust", "Institution", "Kodaikanal", "Tamil Nadu"],
    ["Sunbeam Solar EPC", "Solar", "Bengaluru", "Karnataka"],
    ["Periyar Textiles", "Industrial", "Aluva", "Kerala"],
    ["Annai Constructions", "Builder", "Karaikudi", "Tamil Nadu"],
  ],
  catalog: [
    { code: "WR-25", name: "FR PVC wire 2.5 sq mm (90 m coil)", category: "Wires", unit: "Coil", price: 2350, gst: 18, hsn: "854449" },
    { code: "CB-416", name: "Armoured cable 4C × 16 sq mm", category: "Cables", unit: "Metre", price: 410, gst: 18, hsn: "854449" },
    { code: "MCB-32", name: "MCB 32 A double pole", category: "Switchgear", unit: "Nos", price: 420, gst: 18, hsn: "853620" },
    { code: "RCCB-63", name: "RCCB 63 A four pole", category: "Switchgear", unit: "Nos", price: 3950, gst: 18, hsn: "853620" },
    { code: "DB-8", name: "Distribution board, 8-way", category: "Switchgear", unit: "Nos", price: 2150, gst: 18, hsn: "853710" },
    { code: "LED-18", name: "LED panel light 18 W", category: "Lighting", unit: "Nos", price: 520, gst: 18, hsn: "940542" },
    { code: "FL-100", name: "LED flood light 100 W", category: "Lighting", unit: "Nos", price: 2900, gst: 18, hsn: "940542" },
    { code: "FAN-BL", name: "BLDC ceiling fan 1200 mm", category: "Fans", unit: "Nos", price: 3400, gst: 18, hsn: "841451" },
    { code: "DLV", name: "Door delivery and handling", category: "Services", unit: "Trip", price: 1500, gst: 18, hsn: "996511" },
  ],
  deals: [
    { title: "Wiring material for 48 flats", items: ["WR-25:240", "MCB-32:288", "DB-8:48", "DLV:4"] },
    { title: "LED retrofit for warehouse", items: ["FL-100", "LED-18", "DLV"] },
    { title: "Switchgear for new block", items: ["RCCB-63", "MCB-32", "DB-8"] },
    { title: "Fans and lighting for hostel", items: ["FAN-BL", "LED-18", "DLV"] },
    { title: "Cable supply for solar plant", items: ["CB-416", "RCCB-63", "DLV"] },
    { title: "Quarterly rate contract", items: ["WR-25", "MCB-32", "LED-18"] },
  ],
  promises: {
    ours: ["Send updated price list", "Confirm stock availability", "Arrange sample delivery", "Share brand warranty letter", "Send revised quotation"],
    theirs: ["Send purchase order", "Clear previous outstanding", "Confirm quantities", "Share site delivery schedule", "Confirm brand preference"],
  },
  terms: "Prices valid for 15 days. Delivery: 2–3 days from order. Payment: 30 days credit for approved accounts.",
};

const services: Blueprint = {
  id: "services",
  name: "Services",
  line: "Leads, scoped proposals and signed engagements for a services firm.",
  company: {
    name: "Nimbus Digital Services LLP",
    short: "Nimbus Digital",
    city: "Chennai",
    state: "Tamil Nadu",
    about: "Software development, cloud and data services",
    address: "4th Floor, Example Tech Park, OMR, Chennai 600097",
    gstin: "33AAAFN0000F1ZX",
  },
  vocab: {
    enquiry: "Lead", enquiries: "Leads", deal: "Engagement", deals: "Engagements", quote: "Proposal", quotes: "Proposals",
    account: "Client", accounts: "Clients", product: "Service", products: "Services",
  },
  stages: {
    new: "New", contacted: "Contacted", qualified: "Discovery", analysis: "Scoping",
    proposal: "Proposal sent", negotiation: "Negotiation", won: "Signed", lost: "Lost",
  },
  visit: "Client meeting",
  personTitle: "Founder",
  sources: ["Website", "LinkedIn", "Referral", "Partner", "Webinar", "Existing client"],
  lostReasons: ["Price too high", "Chose another vendor", "Project shelved", "Built in-house", "No response"],
  contactTitles: ["CTO", "Head of Operations", "Founder", "IT Manager", "Product Manager", "CFO"],
  accounts: [
    ["Hillcrest Logistics", "Logistics", "Chennai", "Tamil Nadu"],
    ["Medvista Diagnostics", "Healthcare", "Bengaluru", "Karnataka"],
    ["Aurora Retail Group", "Retail", "Hyderabad", "Telangana"],
    ["Pinnacle Finserv", "Financial services", "Mumbai", "Maharashtra"],
    ["Lotus Learning Academy", "Education", "Coimbatore", "Tamil Nadu"],
    ["Harbor Seafoods Export", "Exports", "Kochi", "Kerala"],
    ["Quantum Realty", "Real estate", "Chennai", "Tamil Nadu"],
    ["Evergreen Agro Foods", "FMCG", "Salem", "Tamil Nadu"],
    ["Skyline Hotels", "Hospitality", "Madurai", "Tamil Nadu"],
    ["Nova Fintech Labs", "Fintech", "Bengaluru", "Karnataka"],
    ["Craftwood Furniture", "Manufacturing", "Puducherry", "Puducherry"],
    ["Trident Auto Dealers", "Automotive", "Chennai", "Tamil Nadu"],
  ],
  catalog: [
    { code: "DSC-W", name: "Discovery workshop (5 days)", category: "Consulting", unit: "Engagement", price: 150000, gst: 18, hsn: "998313" },
    { code: "DEV-SP", name: "Web application development", category: "Development", unit: "Sprint", price: 240000, gst: 18, hsn: "998314" },
    { code: "DEV-MB", name: "Mobile app, Android and iOS", category: "Development", unit: "Project", price: 650000, gst: 18, hsn: "998314" },
    { code: "CLD-MG", name: "Cloud migration", category: "Cloud", unit: "Project", price: 420000, gst: 18, hsn: "998316" },
    { code: "CLD-OP", name: "Managed cloud operations", category: "Cloud", unit: "Month", price: 65000, gst: 18, hsn: "998316" },
    { code: "UX-PK", name: "UX and UI design package", category: "Design", unit: "Package", price: 180000, gst: 18, hsn: "998391" },
    { code: "BI-DB", name: "Business dashboard setup", category: "Analytics", unit: "Project", price: 225000, gst: 18, hsn: "998314" },
    { code: "SUP-40", name: "Support retainer, 40 hours", category: "Support", unit: "Month", price: 90000, gst: 18, hsn: "998316" },
    { code: "TRN", name: "Team training", category: "Training", unit: "Batch", price: 45000, gst: 18, hsn: "999293" },
  ],
  deals: [
    { title: "Customer portal rebuild", items: ["DSC-W", "UX-PK", "DEV-SP"] },
    { title: "Cloud migration", items: ["CLD-MG", "CLD-OP"] },
    { title: "Sales dashboard", items: ["BI-DB", "TRN"] },
    { title: "Mobile ordering app", items: ["UX-PK", "DEV-MB"] },
    { title: "Support retainer renewal", items: ["SUP-40"] },
    { title: "Website and CMS revamp", items: ["UX-PK", "DEV-SP", "TRN"] },
  ],
  promises: {
    ours: ["Send scoped proposal", "Share case study", "Schedule solution demo", "Share project plan", "Send revised estimate"],
    theirs: ["Sign the SOW", "Share API access", "Confirm budget", "Share brand guidelines", "Nominate a project owner"],
  },
  terms: "Billing: 30% on signing, balance on milestones. Payment within 15 days of invoice. Proposal valid for 30 days.",
};

const retail: Blueprint = {
  id: "retail",
  name: "Retail",
  line: "Bulk, corporate and home-setup orders for a multi-branch store.",
  company: {
    name: "Saffron Home Stores",
    short: "Saffron Home",
    city: "Chennai",
    state: "Tamil Nadu",
    about: "Furniture, appliances and furnishings across 4 branches",
    address: "88, Example High Road, Anna Nagar, Chennai 600040",
    gstin: "33AAAFS0000G1ZX",
  },
  vocab: {
    enquiry: "Enquiry", enquiries: "Enquiries", deal: "Order", deals: "Orders", quote: "Estimate", quotes: "Estimates",
    account: "Customer", accounts: "Customers", product: "Item", products: "Items",
  },
  stages: {
    new: "New", contacted: "Contacted", qualified: "Interested", analysis: "Selection",
    proposal: "Estimate sent", negotiation: "Negotiation", won: "Purchased", lost: "Lost",
  },
  visit: "Showroom visit",
  personTitle: "Homeowner",
  sources: ["Showroom walk-in", "Website", "Instagram", "WhatsApp", "Referral", "Phone"],
  lostReasons: ["Price too high", "Bought elsewhere", "Postponed", "Design not available", "No response"],
  contactTitles: ["Owner", "Admin Manager", "Facilities Head", "General Manager"],
  accounts: [
    ["Regal Residency Hotel", "Hospitality", "Chennai", "Tamil Nadu"],
    ["Bright Minds Hostel", "Hostel", "Vellore", "Tamil Nadu"],
    ["Coastal Serviced Apartments", "Hospitality", "Puducherry", "Puducherry"],
    ["Zenith Tech Park Guest House", "Corporate", "Chennai", "Tamil Nadu"],
    ["Harmony PG Homes", "Hostel", "Chennai", "Tamil Nadu"],
    ["Anand & Meera Krishnan", "New home", "Chennai", "Tamil Nadu", "person", "Meera Krishnan"],
    ["Rao family, Villa 12", "New home", "Kanchipuram", "Tamil Nadu", "person", "Srinivas Rao"],
    ["Joseph Thomas", "Home upgrade", "Chennai", "Tamil Nadu", "person", "Joseph Thomas"],
    ["Farhan & Sana Ali", "New home", "Chennai", "Tamil Nadu", "person", "Sana Ali"],
    ["Greenwood Clinic", "Healthcare", "Tambaram", "Tamil Nadu"],
    ["Sunrise Co-working", "Corporate", "Bengaluru", "Karnataka"],
    ["Meridian Staff Quarters", "Corporate", "Sriperumbudur", "Tamil Nadu"],
  ],
  catalog: [
    { code: "SOFA-5", name: "Sofa set 3+1+1, fabric", category: "Furniture", unit: "Set", price: 64000, gst: 18, hsn: "940161" },
    { code: "BED-Q", name: "Queen bed with storage", category: "Furniture", unit: "Nos", price: 38000, gst: 18, hsn: "940350" },
    { code: "DIN-6", name: "Dining set, 6-seater", category: "Furniture", unit: "Set", price: 52000, gst: 18, hsn: "940360" },
    { code: "WRD-3", name: "Wardrobe, 3-door", category: "Furniture", unit: "Nos", price: 46000, gst: 18, hsn: "940350" },
    { code: "MAT-Q", name: "Orthopaedic mattress, queen", category: "Furnishing", unit: "Nos", price: 22000, gst: 18, hsn: "940421" },
    { code: "FRG-340", name: "Refrigerator 340 L", category: "Appliances", unit: "Nos", price: 36500, gst: 18, hsn: "841821" },
    { code: "AC-15", name: "Split AC 1.5 ton, 5 star", category: "Appliances", unit: "Nos", price: 42000, gst: 18, hsn: "841510" },
    { code: "CUR-RM", name: "Curtains and blinds, per room", category: "Furnishing", unit: "Room", price: 14500, gst: 12, hsn: "630391" },
    { code: "DLV-IN", name: "Delivery and installation", category: "Services", unit: "Order", price: 2500, gst: 18, hsn: "996511" },
  ],
  deals: [
    { title: "New home furnishing", for: "person", items: ["SOFA-5", "BED-Q", "DIN-6", "CUR-RM", "DLV-IN"] },
    { title: "Guest rooms refurbishment", for: "company", items: ["BED-Q", "MAT-Q", "AC-15", "CUR-RM"] },
    { title: "Hostel beds and mattresses", for: "company", items: ["BED-Q", "MAT-Q", "DLV-IN"] },
    { title: "Office pantry appliances", for: "company", items: ["FRG-340", "AC-15", "DLV-IN"] },
    { title: "Bedroom makeover", for: "person", items: ["BED-Q", "WRD-3", "MAT-Q", "CUR-RM"] },
  ],
  promises: {
    ours: ["Share catalogue with prices", "Arrange showroom visit", "Confirm delivery date", "Send revised estimate", "Share fabric samples"],
    theirs: ["Confirm room measurements", "Pay booking advance", "Choose fabric colour", "Confirm delivery address", "Approve the estimate"],
  },
  terms: "Estimate valid for 10 days. 25% advance to confirm, balance within 7 days of delivery. Free delivery and installation within city limits.",
};

const healthcare: Blueprint = {
  id: "healthcare",
  name: "Healthcare and clinics",
  line: "Patient enquiries, treatment estimates and corporate health tie-ups.",
  company: {
    name: "Medilane Multispeciality Clinic",
    short: "Medilane Clinic",
    city: "Tiruchirappalli",
    state: "Tamil Nadu",
    about: "Multispeciality clinic with day-care surgery and health checks",
    address: "12, Example Hospital Road, Thillai Nagar, Tiruchirappalli 620018",
    gstin: "33AAACM0000H1ZX",
  },
  vocab: {
    enquiry: "Patient enquiry", enquiries: "Patient enquiries", deal: "Care plan", deals: "Care plans", quote: "Estimate",
    quotes: "Estimates", account: "Client", accounts: "Clients", product: "Package", products: "Packages",
  },
  stages: {
    new: "New", contacted: "Called back", qualified: "Consultation booked", analysis: "Assessment",
    proposal: "Estimate shared", negotiation: "Decision", won: "Confirmed", lost: "Dropped",
  },
  visit: "Consultation",
  personTitle: "Patient",
  sources: ["Website", "Phone", "Doctor referral", "Google Maps", "Corporate tie-up", "WhatsApp"],
  lostReasons: ["Chose another hospital", "Insurance not covered", "Treatment postponed", "Cost concerns", "No response"],
  contactTitles: ["HR Manager", "Admin Head", "Patient", "Family member"],
  accounts: [
    ["Redwood Textiles", "Corporate tie-up", "Karur", "Tamil Nadu"],
    ["Seaport Logistics Park", "Corporate tie-up", "Thoothukudi", "Tamil Nadu"],
    ["Bluehill IT Services", "Corporate tie-up", "Tiruchirappalli", "Tamil Nadu"],
    ["Greenway Schools Trust", "Corporate tie-up", "Thanjavur", "Tamil Nadu"],
    ["Lakshmi Narayanan", "Patient", "Tiruchirappalli", "Tamil Nadu", "person", "Lakshmi Narayanan"],
    ["Meena Sundaram", "Patient", "Pudukkottai", "Tamil Nadu", "person", "Meena Sundaram"],
    ["Arvind Kumar family", "Family", "Tiruchirappalli", "Tamil Nadu", "person", "Arvind Kumar"],
    ["Revathi Ganesan", "Patient", "Kumbakonam", "Tamil Nadu", "person", "Revathi Ganesan"],
    ["Farida Begum", "Patient", "Ariyalur", "Tamil Nadu", "person", "Farida Begum"],
    ["Daniel & Grace Paul", "Family", "Tiruchirappalli", "Tamil Nadu", "person", "Grace Paul"],
    ["Cauvery Delta Cooperative", "Corporate tie-up", "Thanjavur", "Tamil Nadu"],
    ["Rockfort Cement Works", "Corporate tie-up", "Ariyalur", "Tamil Nadu"],
  ],
  catalog: [
    { code: "HC-EXE", name: "Executive health check", category: "Health checks", unit: "Person", price: 4500, gst: 0, hsn: "999311" },
    { code: "HC-PRE", name: "Pre-employment screening", category: "Health checks", unit: "Person", price: 1200, gst: 0, hsn: "999311" },
    { code: "MAT-N", name: "Maternity package, normal delivery", category: "Packages", unit: "Package", price: 65000, gst: 0, hsn: "999311" },
    { code: "KNEE", name: "Knee replacement package", category: "Surgery", unit: "Package", price: 240000, gst: 0, hsn: "999311" },
    { code: "CAT", name: "Cataract surgery with lens", category: "Surgery", unit: "Eye", price: 28000, gst: 0, hsn: "999311" },
    { code: "PHY-10", name: "Physiotherapy, 10 sessions", category: "Rehab", unit: "Course", price: 9000, gst: 0, hsn: "999311" },
    { code: "DIA-12", name: "Diabetes care programme, 12 months", category: "Programmes", unit: "Year", price: 18000, gst: 0, hsn: "999311" },
    { code: "DEN-F", name: "Family dental care plan", category: "Dental", unit: "Family", price: 12000, gst: 0, hsn: "999311" },
    { code: "HOME", name: "Home sample collection", category: "Services", unit: "Visit", price: 300, gst: 0, hsn: "999311" },
  ],
  deals: [
    { title: "Annual health check for staff", for: "company", items: ["HC-EXE", "HOME"] },
    { title: "Pre-employment screening", for: "company", items: ["HC-PRE"] },
    { title: "Knee replacement", for: "person", items: ["KNEE:1", "PHY-10:2"] },
    { title: "Maternity package", for: "person", items: ["MAT-N:1"] },
    { title: "Cataract surgery, both eyes", for: "person", items: ["CAT:2"] },
    { title: "Diabetes programme enrolment", for: "person", items: ["DIA-12", "HOME"] },
    { title: "Family dental plan", for: "person", items: ["DEN-F"] },
  ],
  promises: {
    ours: ["Share treatment estimate", "Confirm surgeon availability", "Send insurance pre-auth form", "Share health check schedule", "Call back with reports"],
    theirs: ["Share insurance details", "Send employee list", "Confirm surgery date", "Share previous reports", "Approve the estimate"],
  },
  terms: "Estimate valid for 30 days. Final bill depends on length of stay and medicines. Cashless for empanelled insurers.",
};

const education: Blueprint = {
  id: "education",
  name: "Education and schools",
  line: "Admission enquiries, campus visits and fee proposals for families.",
  company: {
    name: "Greenfield International School",
    short: "Greenfield School",
    city: "Salem",
    state: "Tamil Nadu",
    about: "CBSE day and boarding school, Grade 1 to 12",
    address: "Example Campus Road, Salem 636008",
    gstin: "33AAATG0000J1ZX",
  },
  vocab: {
    enquiry: "Admission enquiry", enquiries: "Admission enquiries", deal: "Application", deals: "Applications",
    quote: "Fee proposal", quotes: "Fee proposals", account: "Family", accounts: "Families", product: "Programme", products: "Programmes",
  },
  stages: {
    new: "New", contacted: "Contacted", qualified: "Campus visit", analysis: "Assessment",
    proposal: "Fee proposal", negotiation: "Discussion", won: "Enrolled", lost: "Withdrawn",
  },
  visit: "Campus tour",
  personTitle: "Parent",
  sources: ["Website", "Walk-in", "Parent referral", "School fair", "Social media", "Phone"],
  lostReasons: ["Chose another school", "Fee concerns", "Relocated", "Transport distance", "No response"],
  contactTitles: ["Parent", "Guardian"],
  accounts: [
    ["Ramesh & Kavitha Iyer", "Family", "Salem", "Tamil Nadu", "person", "Kavitha Iyer"],
    ["Suresh Babu family", "Family", "Namakkal", "Tamil Nadu", "person", "Suresh Babu"],
    ["Nadia & Imran Khan", "Family", "Salem", "Tamil Nadu", "person", "Nadia Khan"],
    ["Venkatesh Pillai", "Family", "Erode", "Tamil Nadu", "person", "Venkatesh Pillai"],
    ["Anitha Raj", "Family", "Salem", "Tamil Nadu", "person", "Anitha Raj"],
    ["George & Mary Varghese", "Family", "Dharmapuri", "Tamil Nadu", "person", "Mary Varghese"],
    ["Harish Patel family", "Family", "Salem", "Tamil Nadu", "person", "Harish Patel"],
    ["Deepa Mohan", "Family", "Attur", "Tamil Nadu", "person", "Deepa Mohan"],
    ["Prakash & Uma Rao", "Family", "Salem", "Tamil Nadu", "person", "Uma Rao"],
    ["Sanjay Reddy family", "Family", "Hosur", "Tamil Nadu", "person", "Sanjay Reddy"],
    ["Bhuvana Senthil", "Family", "Namakkal", "Tamil Nadu", "person", "Bhuvana Senthil"],
    ["Ajay & Ritu Sharma", "Family", "Salem", "Tamil Nadu", "person", "Ritu Sharma"],
  ],
  catalog: [
    { code: "TU-P", name: "Grade 1–5 annual tuition", category: "Tuition", unit: "Year", price: 85000, gst: 0, hsn: "999210" },
    { code: "TU-M", name: "Grade 6–8 annual tuition", category: "Tuition", unit: "Year", price: 98000, gst: 0, hsn: "999210" },
    { code: "TU-S", name: "Grade 9–10 annual tuition", category: "Tuition", unit: "Year", price: 115000, gst: 0, hsn: "999210" },
    { code: "TU-HS", name: "Grade 11–12 Science tuition", category: "Tuition", unit: "Year", price: 135000, gst: 0, hsn: "999210" },
    { code: "ADM", name: "Admission fee (one time)", category: "Admission", unit: "Student", price: 25000, gst: 0, hsn: "999210" },
    { code: "TRN", name: "School transport", category: "Transport", unit: "Year", price: 24000, gst: 0, hsn: "999210" },
    { code: "HST", name: "Boarding and meals", category: "Boarding", unit: "Year", price: 140000, gst: 0, hsn: "999210" },
    { code: "ROB", name: "Robotics and coding club", category: "Activities", unit: "Year", price: 18000, gst: 0, hsn: "999210" },
    { code: "SPT", name: "Sports academy", category: "Activities", unit: "Year", price: 15000, gst: 0, hsn: "999210" },
  ],
  deals: [
    { title: "Grade 1 admission with transport", items: ["TU-P:1", "ADM:1", "TRN:1"] },
    { title: "Grade 6 admission", items: ["TU-M:1", "ADM:1", "ROB:1"] },
    { title: "Grade 11 Science with boarding", items: ["TU-HS:1", "ADM:1", "HST:1"] },
    { title: "Two siblings, Grade 3 and 7", items: ["TU-P:1", "TU-M:1", "ADM:2", "TRN:2"] },
    { title: "Grade 9 admission", items: ["TU-S:1", "ADM:1", "SPT:1"] },
  ],
  promises: {
    ours: ["Share fee structure", "Book campus tour", "Send assessment schedule", "Share transport routes", "Call back after assessment"],
    theirs: ["Submit transfer certificate", "Pay registration fee", "Confirm seat acceptance", "Share previous report card", "Complete application form"],
  },
  terms: "Fees payable in three terms. Sibling concession 10% on tuition. Admission fee is non-refundable.",
};

const construction: Blueprint = {
  id: "construction",
  name: "Construction",
  line: "Site visits, BOQ estimates and awarded projects for a contractor.",
  company: {
    name: "Stonecrest Infra Projects Pvt. Ltd.",
    short: "Stonecrest Infra",
    city: "Chennai",
    state: "Tamil Nadu",
    about: "Industrial sheds, commercial buildings and villas",
    address: "3rd Floor, Example Towers, Guindy, Chennai 600032",
    gstin: "33AAACS0000K1ZX",
  },
  vocab: {
    enquiry: "Enquiry", enquiries: "Enquiries", deal: "Project", deals: "Projects", quote: "Estimate", quotes: "Estimates",
    account: "Client", accounts: "Clients", product: "Work item", products: "Work items",
  },
  stages: {
    new: "New", contacted: "Contacted", qualified: "Site visit done", analysis: "BOQ preparation",
    proposal: "Bid submitted", negotiation: "Negotiation", won: "Awarded", lost: "Lost",
  },
  visit: "Site visit",
  personTitle: "Owner",
  sources: ["Referral", "Website", "Architect", "Tender portal", "Existing client", "Phone"],
  lostReasons: ["Price too high", "Awarded to another contractor", "Project on hold", "Approval delays", "No response"],
  contactTitles: ["Managing Director", "Project Head", "Architect", "Owner", "Facilities Manager"],
  accounts: [
    ["Harbourview Hospitals", "Healthcare", "Chennai", "Tamil Nadu"],
    ["Kumaran Spinners", "Industrial", "Rajapalayam", "Tamil Nadu"],
    ["Sapphire Retail Mall", "Commercial", "Vellore", "Tamil Nadu"],
    ["Elara Software Park", "Commercial", "Chennai", "Tamil Nadu"],
    ["TrueNorth Warehousing", "Warehousing", "Sriperumbudur", "Tamil Nadu"],
    ["Silver Oak Schools Trust", "Education", "Chengalpattu", "Tamil Nadu"],
    ["Riverside Apartments Association", "Residential", "Chennai", "Tamil Nadu"],
    ["Mohan & Priya Raghavan", "Villa", "Chennai", "Tamil Nadu", "person", "Mohan Raghavan"],
    ["Coastal Agro Foods", "Industrial", "Nellore", "Andhra Pradesh"],
    ["Bayview Resorts", "Hospitality", "Mahabalipuram", "Tamil Nadu"],
    ["Prime Auto Ancillaries", "Industrial", "Oragadam", "Tamil Nadu"],
    ["Lotus Heritage Trust", "Institution", "Kanchipuram", "Tamil Nadu"],
  ],
  catalog: [
    { code: "RCC", name: "RCC framed structure", category: "Civil", unit: "Sq ft", price: 1850, gst: 18, hsn: "995411" },
    { code: "PEB", name: "Pre-engineered steel shed", category: "Steel", unit: "Sq ft", price: 1250, gst: 18, hsn: "995421" },
    { code: "INT", name: "Interior fit-out", category: "Interiors", unit: "Sq ft", price: 1450, gst: 18, hsn: "995472" },
    { code: "CW", name: "Compound wall", category: "Civil", unit: "Rft", price: 2200, gst: 18, hsn: "995411" },
    { code: "WP", name: "Terrace waterproofing", category: "Finishing", unit: "Sq ft", price: 95, gst: 18, hsn: "995469" },
    { code: "ELE", name: "Electrical works", category: "MEP", unit: "Point", price: 1100, gst: 18, hsn: "995461" },
    { code: "PLB", name: "Plumbing works", category: "MEP", unit: "Bathroom", price: 42000, gst: 18, hsn: "995465" },
    { code: "DSN", name: "Design and statutory approvals", category: "Design", unit: "Lot", price: 180000, gst: 18, hsn: "998321" },
  ],
  deals: [
    { title: "Warehouse shed, 40,000 sq ft", for: "company", items: ["PEB:40000", "CW:1800", "ELE:220"] },
    { title: "Villa construction, 3,200 sq ft", for: "person", items: ["DSN:1", "RCC:3200", "PLB:4", "ELE:120"] },
    { title: "Office interior fit-out", for: "company", items: ["INT", "ELE"] },
    { title: "School block extension", for: "company", items: ["DSN", "RCC", "ELE", "PLB"] },
    { title: "Terrace waterproofing", items: ["WP"] },
    { title: "Factory compound and shed", for: "company", items: ["PEB", "CW"] },
  ],
  promises: {
    ours: ["Submit BOQ estimate", "Share project schedule", "Send past project photos", "Arrange structural engineer visit", "Send revised estimate"],
    theirs: ["Share architectural drawings", "Confirm site access", "Approve the BOQ", "Release mobilisation advance", "Share soil test report"],
  },
  terms: "Estimate based on drawings shared. 10% mobilisation advance, running bills monthly. Variations billed at agreed rates.",
};

const logistics: Blueprint = {
  id: "logistics",
  name: "Logistics",
  line: "Lane enquiries, rate quotes and freight contracts for a carrier.",
  company: {
    name: "Swiftline Freight Carriers",
    short: "Swiftline Freight",
    city: "Hosur",
    state: "Tamil Nadu",
    about: "Road freight, port drayage and warehousing across South India",
    address: "Example Logistics Hub, SIPCOT Phase II, Hosur 635109",
    gstin: "33AAAFS0000L1ZX",
  },
  vocab: {
    enquiry: "Enquiry", enquiries: "Enquiries", deal: "Contract", deals: "Contracts", quote: "Rate quote", quotes: "Rate quotes",
    account: "Shipper", accounts: "Shippers", product: "Service", products: "Services",
  },
  stages: {
    new: "New", contacted: "Contacted", qualified: "Qualified", analysis: "Lane study",
    proposal: "Rates sent", negotiation: "Negotiation", won: "Contracted", lost: "Lost",
  },
  visit: "Warehouse visit",
  personTitle: "Owner",
  sources: ["Website", "Referral", "Freight exchange", "LinkedIn", "Existing shipper", "Phone"],
  lostReasons: ["Rates too high", "Chose another carrier", "Volume dropped", "Service area gap", "No response"],
  contactTitles: ["Logistics Manager", "Supply Chain Head", "Dispatch Supervisor", "Plant Manager", "Owner"],
  accounts: [
    ["Pinnacle Tyres", "Automotive", "Hosur", "Tamil Nadu"],
    ["Coastal Seafood Exports", "Exports", "Thoothukudi", "Tamil Nadu"],
    ["Evergreen FMCG Distributors", "FMCG", "Bengaluru", "Karnataka"],
    ["Sunbeam Solar Panels", "Solar", "Chennai", "Tamil Nadu"],
    ["MetroMart Supermarkets", "Retail", "Coimbatore", "Tamil Nadu"],
    ["Vista Pharma", "Pharma", "Hyderabad", "Telangana"],
    ["Crown Ceramics", "Building materials", "Morbi", "Gujarat"],
    ["Kovai Garment Exports", "Apparel", "Tiruppur", "Tamil Nadu"],
    ["Northstar Electronics", "Electronics", "Sriperumbudur", "Tamil Nadu"],
    ["Golden Grain Mills", "Food", "Salem", "Tamil Nadu"],
    ["Ridgeway Paints", "Chemicals", "Pondicherry", "Puducherry"],
    ["Apex Two Wheelers", "Automotive", "Hosur", "Tamil Nadu"],
  ],
  catalog: [
    { code: "FTL-32", name: "FTL 32 ft MXL, Hosur–Chennai", category: "Road freight", unit: "Trip", price: 38000, gst: 12, hsn: "996511" },
    { code: "FTL-20", name: "FTL 20 ft, Coimbatore–Kochi", category: "Road freight", unit: "Trip", price: 21000, gst: 12, hsn: "996511" },
    { code: "PTL", name: "Part load, per tonne", category: "Road freight", unit: "Tonne", price: 2800, gst: 12, hsn: "996511" },
    { code: "DRAY", name: "Port container drayage", category: "Port", unit: "Trip", price: 9500, gst: 12, hsn: "996511" },
    { code: "REEF", name: "Reefer trip, cold chain", category: "Cold chain", unit: "Trip", price: 58000, gst: 12, hsn: "996511" },
    { code: "WH-PL", name: "Warehousing, per pallet per month", category: "Warehousing", unit: "Pallet", price: 650, gst: 18, hsn: "996729" },
    { code: "LM", name: "Last-mile delivery, per drop", category: "Last mile", unit: "Drop", price: 85, gst: 18, hsn: "996812" },
    { code: "LDU", name: "Loading and unloading", category: "Handling", unit: "Trip", price: 1800, gst: 18, hsn: "996711" },
  ],
  deals: [
    { title: "Monthly FTL contract, Hosur–Chennai", items: ["FTL-32", "LDU"] },
    { title: "Port drayage rate contract", items: ["DRAY", "LDU"] },
    { title: "Cold chain for seafood exports", items: ["REEF", "DRAY"] },
    { title: "Warehousing, 800 pallets", items: ["WH-PL:800", "LDU:20"] },
    { title: "Last-mile for 3 cities", items: ["LM", "PTL"] },
    { title: "Kerala lane, weekly trips", items: ["FTL-20", "LDU"] },
  ],
  promises: {
    ours: ["Send lane-wise rate card", "Share vehicle availability", "Arrange trial trip", "Share insurance certificate", "Send revised rates"],
    theirs: ["Share monthly volumes", "Confirm pickup schedule", "Sign the rate contract", "Share consignee list", "Release trial order"],
  },
  terms: "Rates valid for 30 days, subject to diesel price clause. Detention beyond 24 hours charged extra. Payment 15 days from POD.",
};

export const BLUEPRINTS: Record<IndustryId, Blueprint> = {
  manufacturing,
  trading,
  services,
  retail,
  healthcare,
  education,
  construction,
  logistics,
};

export const INDUSTRY_ORDER: IndustryId[] = [
  "manufacturing", "trading", "services", "retail", "healthcare", "education", "construction", "logistics",
];

export const blueprintOf = (id: IndustryId): Blueprint => BLUEPRINTS[id] ?? manufacturing;

export const isIndustry = (s: string | null | undefined): s is IndustryId => !!s && s in BLUEPRINTS;

/** Lower-case a vocabulary word for use inside a sentence ("Create a quotation"). */
export const lc = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
/** "a" or "an" for a word */
export const article = (s: string) => (/^[aeiou]/i.test(s) ? "an" : "a");
