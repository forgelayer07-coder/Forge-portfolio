/**
 * Operations blueprints: what each industry's operations look like, as data.
 *
 * Manufacturing runs every module (orders, stock, purchase, production, quality, dispatch, billing). Trading and retail
 * run the warehouse modules only: they buy and resell, nothing is made. Industries without a blueprint here have no
 * Operations section (services, healthcare, education, construction and logistics run on the CRM alone).
 *
 * Engineering rule, same as the CRM: a new industry's operations = one object here, no new code.
 * All suppliers, people, vehicles and numbers are fictional.
 */
import type { IndustryId } from "../types";
import type { Godown, ItemKind } from "./types";

export interface ItemSeed {
  code: string;
  kind: ItemKind;
  /** Required for materials (sellable items take their name, unit and tax from the CRM product) */
  name?: string;
  category?: string;
  unit?: string;
  hsn?: string;
  gst?: number;
  /** Standard cost per unit, rupees */
  cost: number;
  reorderLevel: number;
  reorderQty: number;
  /** Supplier code; null for made items and services */
  supplier: string | null;
  /** Opening stock when the demo history starts */
  opening?: { MS?: number; FG?: number };
}

export interface SupplierSeed {
  code: string;
  name: string;
  city: string;
  state: string;
  supplies: string;
  contact: string;
  leadDays: number;
}

export interface BomSeed {
  item: string;
  route: string;
  components: [code: string, qty: number][];
}

export interface RepeatOrder {
  /** Customer name, must exist in the CRM blueprint's accounts */
  account: string;
  /** Working days before today (Sundays don't count). 0 = this morning, shortly before the visitor arrives. */
  ago: number;
  lines: [code: string, qty: number][];
  /** The customer also has an old invoice they never paid, so this order is held at dispatch (the credit-hold story) */
  unpaidHistory?: true;
}

export interface ErpBlueprint {
  /** Production and quality modules (manufacturers only) */
  make: boolean;
  godowns: Godown[];
  items: ItemSeed[];
  suppliers: SupplierSeed[];
  boms: BomSeed[];
  /** Routings: stations in order, with typical working days per station */
  routes: Record<string, { stations: string[]; days: number[]; checks: { name: string; spec: string; reading: string }[] }>;
  /** Shop-floor layout, in flow order (the Operations view draws one station per entry) */
  stations: string[];
  /** Payment terms on orders */
  advancePct: number;
  creditDays: number;
  /** Days from order to the promised delivery date, by what the order needs */
  promiseDays: { make: number; buy: number };
  /** Purchase officer may approve purchase orders up to this value (before GST), rupees */
  purchaseLimit: number;
  /** Orders whose customer has an invoice overdue more than this many days go on credit hold at dispatch */
  holdAfterDays: number;
  vehicles: string[];
  drivers: string[];
  /** Direct orders from existing customers (no opportunity), to keep the operations history realistic */
  repeatOrders: RepeatOrder[];
}

const PANEL_CHECKS = [
  { name: "Visual and dimensional", spec: "Finish, labels and ferrules match the GA drawing", reading: "As per drawing" },
  { name: "Earth continuity", spec: "≤ 0.1 Ω", reading: "0.04 Ω" },
  { name: "Insulation resistance, 1 kV DC", spec: "≥ 10 MΩ", reading: "280 MΩ" },
  { name: "HV withstand, 2.5 kV for 1 min", spec: "No breakdown or flashover", reading: "No breakdown" },
  { name: "Functional test", spec: "Every feeder and interlock operates per the scheme", reading: "All feeders OK" },
];

const KIT_CHECKS = [
  { name: "Count against packing list", spec: "Every item present", reading: "Complete" },
  { name: "Power-on and comms test", spec: "Every device responds", reading: "All responding" },
  { name: "Serial labels", spec: "Label on every device, matches the list", reading: "Labelled" },
];

const manufacturing: ErpBlueprint = {
  make: true,
  godowns: [
    { id: "MS", name: "Main stores", purpose: "Raw materials and bought-out items" },
    { id: "FG", name: "Finished goods", purpose: "Passed QC, ready to pack" },
    { id: "QC", name: "QC hold", purpose: "Off the line, waiting for inspection" },
    { id: "RJ", name: "Rework and scrap", purpose: "Rejected at inspection" },
  ],
  items: [
    // sold as CRM products
    { code: "PLC-32", kind: "buy", cost: 51000, reorderLevel: 6, reorderQty: 10, supplier: "SAR", opening: { MS: 12 } },
    { code: "HMI-10", kind: "buy", cost: 40500, reorderLevel: 10, reorderQty: 15, supplier: "SAR", opening: { MS: 18 } },
    { code: "VFD-7", kind: "buy", cost: 28900, reorderLevel: 8, reorderQty: 12, supplier: "BHA", opening: { MS: 16 } },
    { code: "VFD-22", kind: "buy", cost: 72000, reorderLevel: 3, reorderQty: 4, supplier: "BHA", opening: { MS: 6 } },
    { code: "SRV-2K", kind: "buy", cost: 93000, reorderLevel: 2, reorderQty: 2, supplier: "BHA", opening: { MS: 3 } },
    { code: "MCC-01", kind: "make", cost: 362000, reorderLevel: 0, reorderQty: 1, supplier: null },
    { code: "APFC-200", kind: "make", cost: 198000, reorderLevel: 0, reorderQty: 1, supplier: null, opening: { FG: 1 } },
    { code: "IOT-GW", kind: "make", cost: 100000, reorderLevel: 0, reorderQty: 1, supplier: null },
    { code: "SNS-KIT", kind: "make", cost: 15000, reorderLevel: 0, reorderQty: 1, supplier: null, opening: { FG: 4 } },
    { code: "SCADA-15", kind: "service", cost: 0, reorderLevel: 0, reorderQty: 0, supplier: null },
    { code: "SVC-COM", kind: "service", cost: 0, reorderLevel: 0, reorderQty: 0, supplier: null },
    { code: "SVC-AMC", kind: "service", cost: 0, reorderLevel: 0, reorderQty: 0, supplier: null },
    { code: "SVC-TRN", kind: "service", cost: 0, reorderLevel: 0, reorderQty: 0, supplier: null },
    // raw materials and components
    { code: "RM-CRCA", kind: "material", name: "CRCA sheet, 2 mm", category: "Sheet metal", unit: "Kg", hsn: "720917", gst: 18, cost: 78, reorderLevel: 1000, reorderQty: 2000, supplier: "KON", opening: { MS: 2400 } },
    { code: "RM-PWD", kind: "material", name: "Powder coat, RAL 7035", category: "Consumables", unit: "Kg", hsn: "320890", gst: 18, cost: 420, reorderLevel: 40, reorderQty: 80, supplier: "PRL", opening: { MS: 90 } },
    { code: "RM-BB", kind: "material", name: "Copper busbar, 25 × 5 mm", category: "Copper", unit: "Kg", hsn: "740710", gst: 18, cost: 980, reorderLevel: 150, reorderQty: 300, supplier: "TAM", opening: { MS: 360 } },
    // expensive switchgear is bought against each order, never stocked
    { code: "RM-ACB", kind: "material", name: "Air circuit breaker, 800 A", category: "Switchgear", unit: "Nos", hsn: "853620", gst: 18, cost: 118000, reorderLevel: 0, reorderQty: 1, supplier: "TAM" },
    { code: "RM-MCCB", kind: "material", name: "MCCB 250 A, 3-pole", category: "Switchgear", unit: "Nos", hsn: "853620", gst: 18, cost: 14500, reorderLevel: 12, reorderQty: 24, supplier: "TAM", opening: { MS: 30 } },
    { code: "RM-CTR", kind: "material", name: "Power contactor, 95 A", category: "Switchgear", unit: "Nos", hsn: "853649", gst: 18, cost: 6200, reorderLevel: 24, reorderQty: 48, supplier: "TAM", opening: { MS: 60 } },
    { code: "RM-CAP", kind: "material", name: "Capacitor, 25 kVAR", category: "Capacitors", unit: "Nos", hsn: "853229", gst: 18, cost: 5600, reorderLevel: 16, reorderQty: 40, supplier: "TAM", opening: { MS: 48 } },
    { code: "RM-RLY", kind: "material", name: "APFC relay, 12-stage", category: "Controls", unit: "Nos", hsn: "853690", gst: 18, cost: 9800, reorderLevel: 3, reorderQty: 6, supplier: "TAM", opening: { MS: 8 } },
    { code: "RM-WIRE", kind: "material", name: "Control wire, 1.5 sq mm (90 m)", category: "Wires", unit: "Coil", hsn: "854449", gst: 18, cost: 1450, reorderLevel: 16, reorderQty: 40, supplier: "TAM", opening: { MS: 44 } },
    { code: "RM-MTR", kind: "material", name: "Multifunction meter", category: "Meters", unit: "Nos", hsn: "902830", gst: 18, cost: 6900, reorderLevel: 8, reorderQty: 16, supplier: "TAM", opening: { MS: 18 } },
    { code: "RM-GW", kind: "material", name: "IIoT gateway", category: "Monitoring", unit: "Nos", hsn: "851762", gst: 18, cost: 38000, reorderLevel: 2, reorderQty: 4, supplier: "SAR", opening: { MS: 4 } },
    { code: "RM-EM", kind: "material", name: "Energy meter, Modbus", category: "Meters", unit: "Nos", hsn: "902830", gst: 18, cost: 5400, reorderLevel: 10, reorderQty: 30, supplier: "SAR", opening: { MS: 34 } },
    { code: "RM-PRX", kind: "material", name: "Inductive proximity sensor", category: "Sensors", unit: "Nos", hsn: "853690", gst: 18, cost: 1350, reorderLevel: 24, reorderQty: 60, supplier: "SAR", opening: { MS: 72 } },
    { code: "RM-PHO", kind: "material", name: "Photoelectric sensor", category: "Sensors", unit: "Nos", hsn: "854140", gst: 18, cost: 2200, reorderLevel: 12, reorderQty: 30, supplier: "SAR", opening: { MS: 36 } },
    { code: "RM-LVL", kind: "material", name: "Float level switch", category: "Sensors", unit: "Nos", hsn: "902610", gst: 18, cost: 1600, reorderLevel: 12, reorderQty: 30, supplier: "SAR", opening: { MS: 36 } },
  ],
  suppliers: [
    { code: "SAR", name: "Sarvam Control Distributors", city: "Coimbatore", state: "Tamil Nadu", supplies: "PLCs, HMIs, gateways, meters, sensors", contact: "Ramesh Iyer", leadDays: 6 },
    { code: "BHA", name: "Bharani Drives and Motion", city: "Bengaluru", state: "Karnataka", supplies: "Drives and servo systems", contact: "Kiran Rao", leadDays: 7 },
    { code: "KON", name: "Kongu Sheet Metals", city: "Coimbatore", state: "Tamil Nadu", supplies: "CRCA sheet, cut to size", contact: "Palanisamy K", leadDays: 3 },
    { code: "PRL", name: "Pearlcoat Powders", city: "Hosur", state: "Tamil Nadu", supplies: "Powder coatings", contact: "Mahesh Kumar", leadDays: 3 },
    { code: "TAM", name: "Tamira Switchgear Supplies", city: "Chennai", state: "Tamil Nadu", supplies: "Breakers, contactors, capacitors, busbar, wire", contact: "Saravanan R", leadDays: 5 },
  ],
  boms: [
    {
      item: "MCC-01",
      route: "panel",
      components: [["RM-CRCA", 180], ["RM-PWD", 6], ["RM-BB", 40], ["RM-ACB", 1], ["RM-MCCB", 6], ["RM-CTR", 8], ["RM-WIRE", 4], ["RM-MTR", 2]],
    },
    {
      item: "APFC-200",
      route: "panel",
      components: [["RM-CRCA", 120], ["RM-PWD", 4], ["RM-BB", 18], ["RM-MCCB", 1], ["RM-CAP", 8], ["RM-CTR", 8], ["RM-RLY", 1], ["RM-WIRE", 3], ["RM-MTR", 1]],
    },
    { item: "IOT-GW", route: "kit", components: [["RM-GW", 1], ["RM-EM", 10]] },
    { item: "SNS-KIT", route: "kit", components: [["RM-PRX", 4], ["RM-PHO", 2], ["RM-LVL", 2]] },
  ],
  routes: {
    panel: { stations: ["Cutting & bending", "Powder coating", "Assembly", "Wiring", "Testing"], days: [1, 1, 2, 2, 1], checks: PANEL_CHECKS },
    kit: { stations: ["Kitting", "Testing"], days: [1, 1], checks: KIT_CHECKS },
  },
  stations: ["Cutting & bending", "Powder coating", "Assembly", "Wiring", "Kitting", "Testing"],
  advancePct: 40,
  creditDays: 30,
  promiseDays: { make: 32, buy: 8 },
  purchaseLimit: 200000,
  holdAfterDays: 30,
  vehicles: ["TN 38 BX 4417", "TN 66 C 2809", "TN 37 DM 7712"],
  drivers: ["Selvam", "Murthy", "Anbu"],
  // timed so that today the shop floor has a job at every station, one at QC, one ready to start and one waiting for material
  repeatOrders: [
    { account: "Ashoka Steel Fabricators", ago: 28, lines: [["MCC-01", 1], ["SVC-COM", 2]] },
    { account: "Velan Engineering Works", ago: 16, lines: [["SNS-KIT", 12]] },
    { account: "Coromandel Auto Components", ago: 14, lines: [["MCC-01", 1], ["SVC-COM", 2]] },
    { account: "Bhavani Dye Works", ago: 12, lines: [["IOT-GW", 3], ["SVC-COM", 4]] },
    { account: "Deccan Castings & Forgings", ago: 10, lines: [["MCC-01", 1], ["SVC-COM", 2]] },
    { account: "Karur Paper Board Mills", ago: 8, lines: [["APFC-200", 1], ["SVC-COM", 1]] },
    { account: "Palghat Rice Mills", ago: 5, lines: [["APFC-200", 1]] },
    { account: "Greenleaf Beverages", ago: 9, lines: [["VFD-22", 2], ["SRV-2K", 1]], unpaidHistory: true },
    { account: "Vaigai Food Processors", ago: 2, lines: [["APFC-200", 1], ["SVC-COM", 1]] },
    { account: "Malabar Polymers", ago: 2, lines: [["VFD-7", 2], ["SVC-COM", 1]] },
    { account: "Anaimalai Tea Estates", ago: 1, lines: [["IOT-GW", 2], ["SVC-COM", 2]] },
    { account: "Shoreline Cold Storage", ago: 1, lines: [["VFD-7", 3], ["SVC-COM", 1]] },
    { account: "Sahyadri Packaging Works", ago: 0, lines: [["MCC-01", 2], ["SVC-COM", 3]] },
  ],
};

const trading: ErpBlueprint = {
  make: false,
  godowns: [
    { id: "MS", name: "Main godown", purpose: "Stock for sale" },
    { id: "RJ", name: "Damaged and returns", purpose: "Not for sale" },
  ],
  items: [
    { code: "WR-25", kind: "buy", cost: 1880, reorderLevel: 300, reorderQty: 600, supplier: "VCW", opening: { MS: 800 } },
    { code: "CB-416", kind: "buy", cost: 330, reorderLevel: 1500, reorderQty: 3000, supplier: "VCW", opening: { MS: 4000 } },
    { code: "MCB-32", kind: "buy", cost: 320, reorderLevel: 500, reorderQty: 1000, supplier: "PSA", opening: { MS: 1200 } },
    { code: "RCCB-63", kind: "buy", cost: 3050, reorderLevel: 80, reorderQty: 150, supplier: "PSA", opening: { MS: 200 } },
    { code: "DB-8", kind: "buy", cost: 1640, reorderLevel: 80, reorderQty: 160, supplier: "PSA", opening: { MS: 240 } },
    { code: "LED-18", kind: "buy", cost: 380, reorderLevel: 600, reorderQty: 1500, supplier: "LUM", opening: { MS: 2000 } },
    { code: "FL-100", kind: "buy", cost: 2150, reorderLevel: 40, reorderQty: 100, supplier: "LUM", opening: { MS: 140 } },
    { code: "FAN-BL", kind: "buy", cost: 2600, reorderLevel: 60, reorderQty: 150, supplier: "BRZ", opening: { MS: 200 } },
    { code: "DLV", kind: "service", cost: 0, reorderLevel: 0, reorderQty: 0, supplier: null },
  ],
  suppliers: [
    { code: "VCW", name: "Vaigai Cables and Wires", city: "Madurai", state: "Tamil Nadu", supplies: "Wires and armoured cables", contact: "Murugesan P", leadDays: 3 },
    { code: "PSA", name: "Pandya Switchgear Agencies", city: "Chennai", state: "Tamil Nadu", supplies: "MCBs, RCCBs, distribution boards", contact: "Sundar Rajan", leadDays: 4 },
    { code: "LUM", name: "Luminar Lighting Distributors", city: "Bengaluru", state: "Karnataka", supplies: "LED panels and flood lights", contact: "Anil Shetty", leadDays: 5 },
    { code: "BRZ", name: "Breezeline Appliances", city: "Coimbatore", state: "Tamil Nadu", supplies: "BLDC fans", contact: "Gopinath V", leadDays: 4 },
  ],
  boms: [],
  routes: {},
  stations: [],
  advancePct: 0,
  creditDays: 30,
  promiseDays: { make: 0, buy: 3 },
  purchaseLimit: 200000,
  holdAfterDays: 30,
  vehicles: ["TN 59 AZ 3318", "TN 58 K 9021"],
  drivers: ["Pandi", "Karuppasamy"],
  repeatOrders: [
    { account: "Pandian Hardware Mart", ago: 10, lines: [["WR-25", 120], ["MCB-32", 300], ["LED-18", 400]] },
    { account: "Thamarai Housing Projects", ago: 4, lines: [["DB-8", 40], ["RCCB-63", 12], ["DLV", 2]], unpaidHistory: true },
    { account: "Pandian Hardware Mart", ago: 2, lines: [["FAN-BL", 30], ["LED-18", 300]] },
    { account: "Sunbeam Solar EPC", ago: 2, lines: [["WR-25", 60], ["MCB-32", 120]] },
    { account: "Vel Murugan Electricals", ago: 1, lines: [["CB-416", 400], ["LED-18", 200]] },
  ],
};

const retail: ErpBlueprint = {
  make: false,
  godowns: [
    { id: "MS", name: "Central warehouse", purpose: "Stock for all four branches" },
    { id: "RJ", name: "Damaged", purpose: "Transit damage and returns" },
  ],
  items: [
    { code: "SOFA-5", kind: "buy", cost: 44800, reorderLevel: 6, reorderQty: 12, supplier: "TFW", opening: { MS: 16 } },
    { code: "BED-Q", kind: "buy", cost: 26600, reorderLevel: 14, reorderQty: 24, supplier: "TFW", opening: { MS: 36 } },
    { code: "DIN-6", kind: "buy", cost: 36400, reorderLevel: 4, reorderQty: 6, supplier: "TFW", opening: { MS: 10 } },
    { code: "WRD-3", kind: "buy", cost: 32200, reorderLevel: 5, reorderQty: 8, supplier: "TFW", opening: { MS: 12 } },
    { code: "MAT-Q", kind: "buy", cost: 15400, reorderLevel: 14, reorderQty: 24, supplier: "DRM", opening: { MS: 36 } },
    { code: "FRG-340", kind: "buy", cost: 30300, reorderLevel: 10, reorderQty: 16, supplier: "CBA", opening: { MS: 24 } },
    { code: "AC-15", kind: "buy", cost: 34900, reorderLevel: 12, reorderQty: 24, supplier: "CBA", opening: { MS: 36 } },
    { code: "CUR-RM", kind: "service", cost: 0, reorderLevel: 0, reorderQty: 0, supplier: null },
    { code: "DLV-IN", kind: "service", cost: 0, reorderLevel: 0, reorderQty: 0, supplier: null },
  ],
  suppliers: [
    { code: "TFW", name: "Teakline Furniture Works", city: "Chennai", state: "Tamil Nadu", supplies: "Sofas, beds, dining and wardrobes", contact: "Abdul Kareem", leadDays: 6 },
    { code: "DRM", name: "Dreamweave Mattresses", city: "Bengaluru", state: "Karnataka", supplies: "Mattresses", contact: "Prakash N", leadDays: 5 },
    { code: "CBA", name: "Coolbay Appliances", city: "Chennai", state: "Tamil Nadu", supplies: "Refrigerators and air conditioners", contact: "Venkatesh S", leadDays: 4 },
  ],
  boms: [],
  routes: {},
  stations: [],
  advancePct: 25,
  creditDays: 7,
  promiseDays: { make: 0, buy: 5 },
  purchaseLimit: 200000,
  holdAfterDays: 30,
  vehicles: ["TN 09 CF 6620", "TN 01 AR 4410"],
  drivers: ["Rajan", "Velu"],
  repeatOrders: [
    { account: "Harmony PG Homes", ago: 7, lines: [["BED-Q", 6], ["MAT-Q", 6], ["DLV-IN", 1]] },
    { account: "Regal Residency Hotel", ago: 3, lines: [["WRD-3", 3], ["DIN-6", 1], ["DLV-IN", 1]], unpaidHistory: true },
    { account: "Sunrise Co-working", ago: 2, lines: [["SOFA-5", 3], ["DLV-IN", 1]] },
    { account: "Anand & Meera Krishnan", ago: 1, lines: [["SOFA-5", 1], ["DLV-IN", 1]] },
  ],
};

const ERP_BLUEPRINTS: Partial<Record<IndustryId, ErpBlueprint>> = { manufacturing, trading, retail };

/** The industry's operations blueprint, or null when the industry runs on the CRM alone. */
export const erpOf = (id: IndustryId): ErpBlueprint | null => ERP_BLUEPRINTS[id] ?? null;

/** Industries that have an Operations section, in website order */
export const ERP_INDUSTRIES = Object.keys(ERP_BLUEPRINTS) as IndustryId[];
