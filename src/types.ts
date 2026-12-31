export type Values = Record<string, string | number | boolean | string[]>;
export interface User {
  id: number;
  name: string;
  email: string;
  role: "staff" | "dept_admin" | "superadmin" | "requester";
  department: number | null;
  designation: string;
  username: string;
  department_code: string;
  roll: string;
  can_reports?: boolean;
  available_roles?: string[];
  dual_role?: boolean;
  has_staff?: boolean;
  has_requester?: boolean;
  is_dept_admin?: boolean;
  must_change_password?: boolean;
}
export interface Session {
  user: User | null;
  csrf: string;
}
export interface Field {
  name: string;
  label: string;
  type: string;
  required: boolean;
  disabled: boolean;
  initial: Values[string] | null;
  help: string;
  min: number | null;
  max: number | null;
  rows?: number;
  autocomplete?: string;
  autofocus?: boolean;
  maxLength: number | null;
  choices: [string, string][];
}
export interface ItemTypeOption {
  id: number;
  name: string;
  barcode: string;
  stock_type?: string;
  stock_type_display?: string;
  primary_image?: string;
  image_count?: number;
}
export interface ItemImage {
  id: number;
  item_type_id: number;
  url: string;
  label: string;
  sort_order: number;
  created_at: string;
  uploaded_by: string;
}
export interface ExistingComponentDefaults {
  item_type_id: number;
  name: string;
  department: string;
  category: string;
  sub_category?: string;
  stock_type: string;
  unit: string;
  location: string;
}
export interface Options {
  departments: { id: number; name: string; code: string }[];
  categories?: { id: number; name: string; code: string }[];
  courses: { id: number; name: string; branches: number[] }[];
  branches: { id: number; name: string; department_id: number | null }[];
  specializations: {
    id: number;
    name: string;
    course_id: number;
    academic_branch_id: number;
  }[];
  sub_categories?: {
    id: number;
    category_id: number;
    name: string;
    code: string;
  }[];
}
export interface Stock {
  id: number;
  name: string;
  barcode: string;
  department: number | null;
  department_name: string;
  department_code: string;
  department_title: string;
  stock_type_display: string;
  category: string;
  sub_category?: string;
  sub_category_id?: number | null;
  available: number;
  blocked: number;
  unit: string;
  location: string;
  stock_type: string;
  minimum_stock_level: number;
  description: string;
  stock_label: string;
  item_type_id?: number | null;
  primary_image?: string;
  image_count?: number;
}
export interface Borrowing {
  id: number;
  component: number;
  item: string;
  barcode: string;
  department: string;
  department_code: string;
  unit: string;
  roll: string;
  quantity: number;
  returned: number;
  damaged: number;
  missing: number;
  outstanding: number;
  issued_at: string;
  closed_at: string | null;
  due_date: string | null;
  remarks: string;
  staff: string;
}
export interface Event {
  id: number;
  date: string;
  staff: string;
  action: string;
  component: number;
  item: string;
  barcode: string;
  roll: string;
  recipient_name: string;
  quantity: number;
  missing: number;
  details: string;
}
export interface Detail extends Stock {
  images?: ItemImage[];
  borrowings: Borrowing[];
  events: Event[];
}
export interface Page<T> {
  results: T[];
  count: number;
  pages: number;
  page: number;
  page_size?: number;
}
export interface Inventory extends Page<Stock> {
  totals: Record<string, number | null>;
}
export interface Cart {
  revision: string | null;
  total: number;
  lines: { id: number; quantity: number; item: Stock }[];
}
export interface RequestLine {
  id: number;
  component: number;
  item: string;
  barcode: string;
  department: string;
  department_code: string;
  quantity: number;
  cancelled: number;
  remaining: number;
  available: number;
  unit: string;
  stock_type?: string;
}
export interface Requisition {
  id: number;
  reference: string;
  department: string;
  status: string;
  created_at: string;
  notes: string;
  expected_return_date?: string | null;
  has_returnable?: boolean;
  staff_notes: string;
  handled_at: string | null;
  cancelled_at: string | null;
  status_display: string;
  handled_by: string;
  requester: {
    name: string;
    roll: string;
    email: string;
    contact_number?: string;
    course: string;
    branch: string;
    specialization: string;
  };
  lines: RequestLine[];
  cancellations: {
    id: number;
    date: string;
    user: string;
    lines: { item: string; quantity: number; unit: string }[];
  }[];
}
export interface Staff {
  id: number;
  user_id: number;
  name: string;
  email: string;
  department: string;
  designation: string;
  requested_at: string;
  status: string;
  active: boolean;
  superuser: boolean;
  has_reports?: boolean;
  has_requester?: boolean;
  is_dept_admin?: boolean;
  department_title: string;
  reviewed_by: string;
  review_notes: string;
  reviewed_at: string | null;
  history: { action: string; date: string; notes: string; actor: string }[];
}
export interface StaffPage extends Page<Staff> {
  counts: Record<string, number>;
  active_count: number;
  inactive_count: number;
  unassigned: {
    username: string;
    id: number;
    name: string;
    email: string;
    active: boolean;
    superuser: boolean;
  }[];
}
export interface CatalogRow {
  id: number;
  label: string;
  fields: Values;
}

export interface AuditLogEntry {
  id: number;
  created_at: string;
  actor_name: string;
  actor_role: string;
  category: string;
  category_display: string;
  action: string;
  target_type: string;
  target_id: string;
  target_label: string;
  department_code: string;
  details: string;
  ip_address: string;
}
export interface AuditLogPage extends Page<AuditLogEntry> {
  counts: Record<string, number>;
}
export interface CatalogOverview {
  summary: (Stock & { issued: number; low_stock: boolean })[];
  departments: {
    id: number;
    code: string;
    name: string;
    description: string;
  }[];
  archived_departments?: {
    id: number;
    code: string;
    name: string;
    description: string;
    deleted_at: string | null;
  }[];
  item_types?: ItemTypeOption[];
  archived_item_types?: (ItemTypeOption & { deleted_at: string | null })[];
  categories: { id: number; code: string; name: string; description: string; department_id?: number | null; department_code?: string }[];
  sub_categories?: {
    id: number;
    category_id: number;
    category_name: string;
    category_department_id?: number | null;
    code: string;
    name: string;
    description: string;
  }[];
  recipients: Page<{
    id: number;
    identifier: string;
    name: string;
    email: string;
    department: string;
  }>;
  courses?: { id: number; name: string; active: boolean }[];
  branches?: {
    id: number;
    name: string;
    department: string;
    active: boolean;
  }[];
  specializations?: {
    id: number;
    name: string;
    course: string;
    active: boolean;
  }[];
}
export interface WebScanSession {
  id: string;
  pairing_code: string;
  qr_payload: string;
  mode: "issue" | "return";
  department: number | null;
  department_code: string;
  paired_device_label: string;
  paired_at: string | null;
  expires_at: string;
}
export interface WebScanEvent {
  id: number;
  barcode: string;
  component_name: string;
  pushed_by: string;
  created_at: string;
}
export interface WebScanEventsResponse {
  active: boolean;
  expired: boolean;
  pairing_code: string;
  paired_device_label: string;
  paired_at: string | null;
  events: WebScanEvent[];
  last_id: number;
}

export interface RequesterRow {
  id: number;
  user_id: number;
  name: string;
  roll_number: string;
  email: string;
  contact_number: string;
  course: string;
  course_id: number | null;
  branch: string;
  branch_id: number | null;
  specialization: string;
  specialization_id: number | null;
  active: boolean;
  has_staff?: boolean;
  created_at: string;
}
export interface RequesterPage extends Page<RequesterRow> {
  counts: { all: number; active: number; inactive: number };
}

export interface IssueRequesterOption {
  id: number;
  roll_number: string;
  name: string;
  course: string;
  branch: string;
  specialization: string;
  email: string;
  contact_number: string;
  active: boolean;
  label: string;
}
export interface RequesterDetail extends RequesterRow {
  can_edit: boolean;
  borrowings: Borrowing[];
}
export interface ReportRow {
  key: string;
  borrowing_id: number | null;
  issued_at: string;
  component_id: number;
  component_name: string;
  barcode: string;
  category: string;
  sub_category?: string;
  department: string;
  department_code: string;
  stock_type: "reusable" | "consumable";
  stock_type_label: string;
  unit: string;
  roll: string;
  requester_id: number | null;
  name: string;
  email: string;
  contact_number: string;
  course: string;
  branch: string;
  specialization: string;
  quantity: number;
  returned: number;
  damaged: number;
  missing: number;
  outstanding: number;
  due_date: string;
  status: "open" | "due_soon" | "overdue" | "closed" | "consumed";
  status_label: string;
  issued_by: string;
  remarks: string;
}
export interface ReportsResponse extends Page<ReportRow> {
  summary: {
    total_records: number;
    open_count: number;
    overdue_count: number;
    due_soon_count: number;
    closed_count: number;
    consumed_count: number;
    total_issued: number;
    total_returned: number;
    total_outstanding: number;
    total_damaged: number;
    total_missing: number;
  };
  meta: {
    can_choose_department: boolean;
    selected_department: string;
    departments: { id: number; code: string; name: string }[];
    categories: { id: number; name: string; code: string }[];
    sub_categories?: { id: number; category_id: number; name: string; code: string }[];
    courses: string[];
  };
}
export interface SearchSuggestion {
  kind: string;
  kind_label: string;
  value: string;
  label: string;
  sub: string;
  href: string;
  barcode?: string;
  available?: number;
}
export interface IssueItemOption {
  id: number;
  name: string;
  barcode: string;
  department: number | null;
  department_code: string;
  available: number;
  unit: string;
  stock_type?: string;
  stock_type_display: string;
}

export interface ActiveSessionRow {
  id: number;
  user_id: number;
  name: string;
  username: string;
  email: string;
  active_role: "superadmin" | "staff" | "requester" | string;
  ip_address: string;
  device_label: string;
  logged_in_at: string;
  last_seen_at: string;
  is_current: boolean;
}
export interface ActiveSessionsPage extends Page<ActiveSessionRow> {
  counts: { all: number; superadmin: number; dept_admin?: number; staff: number; requester: number };
}
