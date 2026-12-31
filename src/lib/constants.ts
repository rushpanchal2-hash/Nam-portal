// Shared by client and server. Values copied from the original portal.

export const PETTY_CASH_GROUPS = [
  {
    slNo: 1,
    head: "Printing & Stationery",
    subHeads: [
      "A4 Size Papers", "Legal Size Papers", "Pens", "Pencils", "Sharpners", "Eraser",
      "Carbon Papers", "Rubber Bands", "Staplers (Mini & Medium)", "Staplers (BIG)",
      "Stapler Pins (Small)", "Stapler Pins (BIG)", "Stamp Pad", "Stamp Pad Ink",
      "White Board", "Notice Board", "Marker Pen", "Highlighter Pen", "Thermocol Sheets",
      "U - Pins", "Cello Tape (White)", "Cello Tape (Brown)", "Office Files", "Box Files",
      "Office Registers (BIG)", "Office Registers (Small)", "Office Treys", "Scissor",
      "Scale", "Calculator", "Rubber Stamps (Office Seals)", "Xerox Charges", "Glue Sticks",
      "Gum Bottle", "Punching Machine", "Drawing Sheets", "Whitener", "MAP", "Paper Weighter",
      "Table Cloth", "Envolops", "Courier Covers", "Note Books", "Fevi Stick", "Fevicol",
      "Flex Board",
    ],
  },
  {
    slNo: 2,
    head: "Computer & Maintenance",
    subHeads: [
      "Cartridge Refilling Charges", "Printer Drum Charges",
      "Printer Repairing Charges (With IT Depart. Approval)", "Data Cable Charges",
      "Power Card Charges", "Mouce Charges", "Key Board Charges",
      "Computer Repairing & Installation Charges", "Data Card Charges",
    ],
  },
  {
    slNo: 3,
    head: "Postage & Telegrams",
    subHeads: ["Courier Charges", "Revenue stamps"],
  },
  {
    slNo: 4,
    head: "Telephone Expenses",
    subHeads: ["Data Card Recharge", "Broadband Charges", "New sim Card Charges"],
  },
  {
    slNo: 5,
    head: "General & Office Maintenance",
    subHeads: [
      "Sweeper Charges", "Rent Agreement Preparation charges", "Stamp Paper Charges",
      "Branch Office Shifting Expenses", "Phenol Charges", "HARPIK", "Acid Charges",
      "broomstick (Jhadu)", "Wipes (Pocha)", "Dustpan", "Bucket", "Jug", "Toilet Brush",
      "Door Mats", "Curtains", "Lunch Plates (With Approval concern dept.)", "Water Glasses",
      "Tea Cups", "Water Usage Expenses (Approval Concern Dept.)", "News Paper",
      "Office Repair Expenses (Approval Concern Dept.)",
    ],
  },
  {
    slNo: 6,
    head: "Staff Welfare Expenses",
    subHeads: [
      "Tea/Coffee/Milk Expenses", "Drinking Water Expenses",
      "Staff Meeting Expenses",
    ],
  },
  {
    slNo: 7,
    head: "Electricity Charges",
    subHeads: [
      "Electricity Bill Expenses (Light Bill/Current Bill)", "Lights (Tube Lights)",
      "Lights (Tube Light Set)", "Lights (LED Lights)", "Normal Lights",
      "Electrical Goods Fitting / Repairs", "Flex Box or Multi Plug Socket",
    ],
  },
  {
    slNo: 8,
    head: "Rates & Taxes",
    subHeads: [
      "House Tax (Approval Concern Dept.)", "Water Taxes ((Approval Concern Dept.))",
      "Shops & Establshment New / Renewals Expenses", "Labour Certificate Charges / Renewals",
    ],
  },
] as const;

export const ROLE_LABEL = {
  pending: "Pending Assignment",
  branch: "Branch",
  area_manager: "Area Manager",
  regional_manager: "Regional Manager",
  head_office: "Head Office",
  admin: "Super Admin",
} as const;

export const USER_STATUS_LABEL = {
  pending: "Pending",
  approved: "Approved",
  rejected: "Rejected",
  disabled: "Disabled",
} as const;

export const MODULE_LABEL = { petty_cash: "Petty Cash", rent: "Rent" } as const;

export const SUBMISSION_STATUS_LABEL = {
  pending_area_manager: "Pending Area Manager",
  pending_regional_manager: "Pending Regional Manager",
  pending_head_office: "Initiated to Head Office",
  approved: "Approved by Head Office",
  rejected_area_manager: "Rejected by Area Manager",
  rejected_regional_manager: "Rejected by Regional Manager",
  rejected_head_office: "Rejected by Head Office",
} as const;

/** Where a rent agreement stands today. The last four are all approved ones. */
export const AGREEMENT_STATE_LABEL = {
  pending: "With Head Office",
  rejected: "Rejected",
  active: "Active",
  expiring: "Expires this month",
  expired: "Expired",
  replaced: "Replaced",
} as const;

/** Remembers that a person closed the expiry popup today. */
export const EXPIRY_COOKIE = "afsl_expiry_seen";

export const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024;
export const MAX_ATTACHMENTS = 5;
/** Every bill must be 200 KB or smaller (client's rule). Photos are shrunk in the browser to fit; larger PDFs are refused. */
export const MAX_BILL_BYTES = 200 * 1024;
/** A rent agreement is one PDF of up to 1 MB, so a scan of many pages stays readable. */
export const MAX_AGREEMENT_BYTES = 1024 * 1024;
export const ALLOWED_ATTACHMENT_TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"] as const;
/** What each form accepts. Petty Cash takes many small bills; Rent keeps its original limits. */
export const ATTACHMENT_LIMITS = {
  petty_cash: { count: 20, bytes: MAX_BILL_BYTES, types: ALLOWED_ATTACHMENT_TYPES },
  rent: { count: MAX_ATTACHMENTS, bytes: MAX_BILL_BYTES, types: ALLOWED_ATTACHMENT_TYPES },
  agreement: { count: 1, bytes: MAX_AGREEMENT_BYTES, types: ["application/pdf"] },
} as const;
export type UploadKind = keyof typeof ATTACHMENT_LIMITS;

/** How Head Office paid an approved Rent claim. */
export const PAYMENT_MODE_LABEL = { regular: "Regular", voucher: "Voucher" } as const;
