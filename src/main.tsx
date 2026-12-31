import React, {
  useEffect,
  useMemo,
  useRef,
  useState,
  createContext,
  useContext,
  type FormEvent,
  type ReactNode,
} from "react";
import { createRoot } from "react-dom/client";

import {
  api,
  apiForm,
  ApiError,
  isInstituteEmail,
  setCsrf,
  token,
  quantityValid,
  resolveReceiveSelection,
  mergeScanIntoCodes,
} from "./api";
import type {
  User,
  Session,
  Field,
  Values,
  ItemTypeOption,
  ExistingComponentDefaults,
  Options,
  Stock,
  Inventory,
  Detail,
  Event,
  Borrowing,
  Page,
  Cart,
  Requisition,
  StaffPage,
  CatalogRow,
  CatalogOverview,
  AuditLogPage,
  ActiveSessionsPage,
  RequesterPage,
  IssueRequesterOption,
  IssueItemOption,
  RequesterDetail,
  ReportsResponse,
  ItemImage,
  SearchSuggestion,
  WebScanSession,
  WebScanEventsResponse,
} from "./types";
import "./styles.css";
import originalIcons from "./theme/icons.html?raw";

const Auth = createContext<{
  user: User | null;
  refresh: () => Promise<void>;
  notice: (s: string) => void;
  cartCount: number;
  refreshCart: () => Promise<void>;
}>({
  user: null,
  refresh: async () => {},
  notice: () => {},
  cartCount: 0,
  refreshCart: async () => {},
});
function href(path: string) {
  history.pushState({}, "", path);
  dispatchEvent(new PopStateEvent("popstate"));
  window.scrollTo(0, 0);
}
function Link({
  to,
  children,
  ...props
}: {
  to: string;
  children: ReactNode;
  className?: string;
} & Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, "href">) {
  return (
    <a
      href={to}
      {...props}
      onClick={(e) => {
        if (!e.ctrlKey && !e.metaKey) {
          e.preventDefault();
          href(to);
        }
      }}
    >
      {children}
    </a>
  );
}
function usePath() {
  const [p, set] = useState(location.pathname + location.search);
  useEffect(() => {
    const f = () => set(location.pathname + location.search);
    addEventListener("popstate", f);
    return () => removeEventListener("popstate", f);
  }, []);
  return p;
}
function useResource<T>(path: string) {
  const [data, setData] = useState<T | null>(null),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [revision, reload] = useState(0);
  const base = path.split("?")[0];
  const prevBase = useRef(base);
  useEffect(() => {
    let alive = true;
    setError("");
    setLoading(true);
    if (prevBase.current !== base) {
      prevBase.current = base;
      setData(null);
    }
    api<T>(path)
      .then((x) => {
        if (alive) {
          setData(x);
          setLoading(false);
        }
      })
      .catch((e) => {
        if (alive) {
          setError(String(e.message));
          setLoading(false);
        }
      });
    return () => {
      alive = false;
    };
  }, [path, base, revision]);
  return { data, loading, error, reload: () => reload((x) => x + 1) };
}
function Icon({ name }: { name: string }) {
  return (
    <svg className="icon" aria-hidden="true">
      <use href={`#icon-${name}`} />
    </svg>
  );
}
function IconSprite() {
  return (
    <div
      className="sprite-container"
      dangerouslySetInnerHTML={{ __html: originalIcons }}
    />
  );
}
interface PendingNotif {
  count: number;
  latest: {
    id: number;
    reference: string;
    department: string;
    department_code: string;
    requester_name: string;
    requester_roll: string;
    created_at: string;
    expected_return_date: string | null;
    item_summary: string;
  }[];
}
function NotificationBell({ path }: { path: string }) {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<PendingNotif | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);

  async function load() {
    try {
      const res = await api<PendingNotif>("notifications/pending-requests/");
      setData(res);
    } catch {
      // ignore transient network errors
    }
  }
  useEffect(() => {
    void load();
    const id = window.setInterval(() => void load(), 30000);
    return () => window.clearInterval(id);
  }, [path]);
  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const count = data?.count ?? 0;
  return (
    <div className="notif-wrap" ref={wrapRef}>
      <button
        type="button"
        className="notif-bell"
        aria-label={`Pending item requests, ${count}`}
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next) void load();
        }}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
        {count > 0 && (
          <span className="notif-badge" aria-hidden="true">
            {count > 99 ? "99+" : count}
          </span>
        )}
      </button>
      {open && (
        <div className="notif-dropdown" role="menu">
          <div className="notif-header">
            <b>New item requests</b>
            <span>{count} pending</span>
          </div>
          <div className="notif-list">
            {data?.latest.length ? (
              data.latest.map((item) => (
                <Link
                  key={item.id}
                  className="notif-item"
                  to={`/requests/?status=pending&q=${encodeURIComponent(item.requester_roll)}`}
                  onClick={() => setOpen(false)}
                >
                  <div className="notif-item-top">
                    <b>{item.reference}</b>
                    <small>{item.department_code || "Lab"}</small>
                  </div>
                  <div className="notif-item-sub">
                    {item.requester_name} ({item.requester_roll})
                  </div>
                  <div className="notif-item-meta">
                    {item.item_summary}
                    {item.expected_return_date ? ` · Due ${item.expected_return_date}` : ""}
                  </div>
                </Link>
              ))
            ) : (
              <div className="notif-empty">No pending requests right now.</div>
            )}
          </div>
          <Link className="notif-footer" to="/requests/?status=pending" onClick={() => setOpen(false)}>
            View all item requests
          </Link>
        </div>
      )}
    </div>
  );
}
function DirectIssue() {
  return (
    <section className="panel direct-issue">
      <div className="heading">
        <div className="direct-issue-title">
          <Icon name="scan" />
          <div>
            <h2>Issue stock directly</h2>
            <p className="muted">
              No incoming request required. Enter the borrower and scan a shared
              barcode once per unit.
            </p>
          </div>
        </div>
        <Link className="button" to="/issue/">
          Issue items <Icon name="arrow" />
        </Link>
      </div>
    </section>
  );
}
function HelpText({ html }: { html: string }) {
  const lis = Array.from(
    new DOMParser().parseFromString(html, "text/html").querySelectorAll("li"),
  );
  return (
    <span className="helptext">
      {lis.length ? (
        <ul>
          {lis.map((li, i) => (
            <li key={i}>{li.textContent}</li>
          ))}
        </ul>
      ) : (
        html.replace(/<[^>]*>/g, " ")
      )}
    </span>
  );
}
const statusLabel = (status: string) =>
  ({
    pending: "Pending",
    fulfilled: "Issued",
    rejected: "Rejected",
    cancelled: "Cancelled",
    approved: "Approved",
    inactive: "Deactivated staff",
    all: "All requests",
  })[status] || status;
function ErrorBox({ message }: { message: string }) {
  return message ? (
    <div role="alert" className="errorlist">
      {message}
    </div>
  ) : null;
}

function Loading() {
  return (
    <p role="status" className="muted">
      Loading…
    </p>
  );
}
const date = (value: string | null) => {
  if (!value) return "—";
  const parts = new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Asia/Kolkata",
  }).formatToParts(new Date(value));
  const get = (key: string) => parts.find((p) => p.type === key)?.value;
  return `${get("day")} ${get("month")} ${get("year")}, ${get("hour")}:${get("minute")}`;
};
function Heading({
  title,
  children,
  eyebrow,
  description,
  direct = false,
}: {
  direct?: boolean;
  title: string;
  children?: ReactNode;
  eyebrow?: string;
  description?: string;
}) {
  return (
    <div className="heading">
      <div>
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1>{title}</h1>
        {description && <p className="muted">{description}</p>}
      </div>
      {children &&
        (direct ? children : <div className="actions">{children}</div>)}
    </div>
  );
}

const PAGE_SIZE_OPTIONS = [10, 20, 50, 100];

type SortOption = { value: string; label: string };

function TableControls({
  sort,
  order,
  pageSize,
  options,
  onSort,
  onOrder,
  onPageSize,
}: {
  sort: string;
  order: "asc" | "desc";
  pageSize: number;
  options: SortOption[];
  onSort: (v: string) => void;
  onOrder: (o: "asc" | "desc") => void;
  onPageSize: (n: number) => void;
}) {
  return (
    <div className="table-controls">
      <label>
        Sort by
        <select
          aria-label="Sort by"
          value={sort}
          onChange={(e) => onSort(e.target.value)}
        >
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </label>
      <button
        type="button"
        className="secondary sort-dir-btn"
        aria-label={`Sort direction: ${order === "asc" ? "Ascending" : "Descending"}`}
        onClick={() => onOrder(order === "asc" ? "desc" : "asc")}
      >
        {order === "asc" ? "↑ Asc" : "↓ Desc"}
      </button>
      <label>
        Rows
        <select
          aria-label="Rows per page"
          className="page-size-select"
          value={pageSize}
          onChange={(e) => onPageSize(Number(e.target.value))}
        >
          {PAGE_SIZE_OPTIONS.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

function Pager({
  data,
  onPage,
  pageSize,
  onPageSize,
}: {
  data: { page: number; pages: number; count: number; page_size?: number };
  onPage: (n: number) => void;
  pageSize?: number;
  onPageSize?: (n: number) => void;
}) {
  if (!data.count) return null;
  const effSize = pageSize || data.page_size || 10;
  const start = (data.page - 1) * effSize + 1;
  const end = Math.min(data.count, data.page * effSize);
  return (
    <div className="pagination">
      <div className="pagination-left">
        <span className="pagination-range">
          Showing {start}–{end} of {data.count}
        </span>
        {onPageSize && (
          <label className="pagination-size">
            Rows per page
            <select
              className="page-size-select"
              value={effSize}
              onChange={(e) => onPageSize(Number(e.target.value))}
            >
              {PAGE_SIZE_OPTIONS.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {data.pages > 1 && (
        <div className="pagination-right">
          {data.page > 1 && (
            <a
              href={`?page=${data.page - 1}`}
              onClick={(e) => {
                e.preventDefault();
                onPage(data.page - 1);
              }}
            >
              ← Previous
            </a>
          )}
          <span>
            Page {data.page} of {data.pages}
          </span>
          {data.page < data.pages && (
            <a
              href={`?page=${data.page + 1}`}
              onClick={(e) => {
                e.preventDefault();
                onPage(data.page + 1);
              }}
            >
              Next →
            </a>
          )}
        </div>
      )}
    </div>
  );
}

function ClientPaged<T>({
  items,
  sortOptions,
  defaultSort,
  defaultOrder = "asc",
  defaultSize = 10,
  children,
}: {
  items: T[];
  sortOptions: { value: string; label: string; get: (item: T) => string | number }[];
  defaultSort: string;
  defaultOrder?: "asc" | "desc";
  defaultSize?: number;
  children: (slice: T[]) => ReactNode;
}) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(defaultSize);
  const [sort, setSort] = useState(defaultSort);
  const [order, setOrder] = useState<"asc" | "desc">(defaultOrder);

  const sorted = useMemo(() => {
    const opt = sortOptions.find((o) => o.value === sort) || sortOptions[0];
    if (!opt) return items;
    const copy = [...items];
    copy.sort((a, b) => {
      const av = opt.get(a);
      const bv = opt.get(b);
      let cmp = 0;
      if (typeof av === "number" && typeof bv === "number") cmp = av - bv;
      else
        cmp = String(av ?? "").localeCompare(String(bv ?? ""), undefined, {
          numeric: true,
          sensitivity: "base",
        });
      return order === "desc" ? -cmp : cmp;
    });
    return copy;
  }, [items, sort, order, sortOptions]);

  const pages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const curPage = Math.min(page, pages);
  const slice = sorted.slice((curPage - 1) * pageSize, curPage * pageSize);

  return (
    <>
      {items.length > 0 && (
        <TableControls
          sort={sort}
          order={order}
          pageSize={pageSize}
          options={sortOptions}
          onSort={(v) => {
            setSort(v);
            setPage(1);
          }}
          onOrder={(o) => {
            setOrder(o);
            setPage(1);
          }}
          onPageSize={(n) => {
            setPageSize(n);
            setPage(1);
          }}
        />
      )}
      {children(slice)}
      <Pager
        data={{ page: curPage, pages, count: sorted.length, page_size: pageSize }}
        pageSize={pageSize}
        onPage={setPage}
        onPageSize={(n) => {
          setPageSize(n);
          setPage(1);
        }}
      />
    </>
  );
}

function SuggestDropdown({
  query,
  scope = "all",
  open,
  activeIdx,
  onHover,
  onPick,
  onClose,
  onItems,
}: {
  query: string;
  scope?: string;
  open: boolean;
  activeIdx: number;
  onHover: (idx: number) => void;
  onPick: (s: SearchSuggestion) => void;
  onClose: () => void;
  onItems: (items: SearchSuggestion[]) => void;
}) {
  const [items, setItems] = useState<SearchSuggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const trimmed = query.trim();

  useEffect(() => {
    if (!open || trimmed.length < 3) {
      setItems([]);
      onItems([]);
      setLoading(false);
      return;
    }
    const ctrl = new AbortController();
    setLoading(true);
    const timer = window.setTimeout(async () => {
      try {
        const resp = await fetch(
          `/api/portal/v1/search-suggestions/?q=${encodeURIComponent(trimmed)}&scope=${encodeURIComponent(scope)}`,
          { credentials: "same-origin", signal: ctrl.signal },
        );
        if (!resp.ok) throw new Error("fetch failed");
        const data = (await resp.json()) as { results?: SearchSuggestion[] };
        const list = data.results ?? [];
        setItems(list);
        onItems(list);
      } catch {
        if (!ctrl.signal.aborted) {
          setItems([]);
          onItems([]);
        }
      } finally {
        if (!ctrl.signal.aborted) setLoading(false);
      }
    }, 180);
    return () => {
      window.clearTimeout(timer);
      ctrl.abort();
    };
  }, [trimmed, scope, open]);

  if (!open || trimmed.length < 3) return null;
  return (
    <ul className="suggest-list" role="listbox" aria-label="Search suggestions">
      {loading && !items.length && (
        <li className="suggest-empty">Searching…</li>
      )}
      {!loading && !items.length && (
        <li className="suggest-empty">No suggestions found for &ldquo;{trimmed}&rdquo;.</li>
      )}
      {items.map((s, idx) => (
        <li
          key={`${s.kind}-${s.value}-${s.href}-${idx}`}
          role="option"
          aria-selected={idx === activeIdx}
          className={`suggest-item${idx === activeIdx ? " active" : ""}`}
          onMouseEnter={() => onHover(idx)}
          onMouseDown={(e) => {
            e.preventDefault();
            onPick(s);
          }}
        >
          <span className="suggest-item-main">
            <span className="suggest-kind">{s.kind_label}</span>
            <span className="suggest-text">
              <b>{s.label}</b>
              {s.sub && <small>{s.sub}</small>}
            </span>
          </span>
          {s.href && (
            <span
              className="suggest-open"
              onMouseDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onClose();
                href(s.href);
              }}
            >
              Open →
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}

function Search({
  value,
  onChange,
  children,
  placeholder = "Search…",
  label = "Search",
  button = "Search",
  className = "search",
  suggestScope = "all",
}: {
  value: string;
  onChange: (s: string) => void;
  children?: ReactNode;
  placeholder?: string;
  label?: string;
  button?: string;
  className?: string;
  suggestScope?: string;
}) {
  const [draft, set] = useState(value);
  const [open, setOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(-1);
  const [suggestions, setSuggestions] = useState<SearchSuggestion[]>([]);

  useEffect(() => {
    set(value);
  }, [value]);

  function pick(s: SearchSuggestion) {
    set(s.value);
    setOpen(false);
    setActiveIdx(-1);
    onChange(s.value);
  }

  return (
    <form
      className={className}
      onSubmit={(e) => {
        e.preventDefault();
        setOpen(false);
        setActiveIdx(-1);
        onChange(draft);
      }}
    >
      <div className="suggest-wrap">
        <input
          name="q"
          autoComplete="off"
          aria-label={label}
          placeholder={placeholder}
          value={draft}
          onFocus={() => setOpen(true)}
          onBlur={() => {
            setOpen(false);
            setActiveIdx(-1);
          }}
          onChange={(e) => {
            set(e.target.value);
            setOpen(true);
            setActiveIdx(-1);
          }}
          onKeyDown={(e) => {
            if (!open || !suggestions.length) {
              if (e.key === "Escape") setOpen(false);
              return;
            }
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setActiveIdx((i) => (i + 1) % suggestions.length);
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActiveIdx((i) => (i - 1 + suggestions.length) % suggestions.length);
            } else if (e.key === "Escape") {
              setOpen(false);
              setActiveIdx(-1);
            } else if (e.key === "Enter" && activeIdx >= 0 && suggestions[activeIdx]) {
              e.preventDefault();
              pick(suggestions[activeIdx]);
            }
          }}
        />
        <SuggestDropdown
          query={draft}
          scope={suggestScope}
          open={open}
          activeIdx={activeIdx}
          onHover={setActiveIdx}
          onPick={pick}
          onClose={() => setOpen(false)}
          onItems={setSuggestions}
        />
      </div>
      {children}
      <button>{button}</button>
    </form>
  );
}

function Badge({ item }: { item: Stock }) {
  return (
    <span
      data-stock-check
      className={`badge ${item.available === 0 ? "unavailable" : item.available < 10 ? "incomplete" : "available"}`}
    >
      {item.stock_label}
    </span>
  );
}

function MobileScannerBridge({
  mode,
  department,
  onScan,
}: {
  mode: "issue" | "return";
  department?: string | number | boolean | string[];
  onScan: (barcode: string, componentName: string) => void;
}) {
  const [session, setSession] = useState<WebScanSession | null>(null);
  const [connected, setConnected] = useState(true);
  const [deviceLabel, setDeviceLabel] = useState("");
  const [lastScan, setLastScan] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const lastId = useRef(0);
  const seenIds = useRef(new Set<number>());
  const onScanRef = useRef(onScan);
  onScanRef.current = onScan;

  async function startSession(renew = false) {
    setBusy(true);
    setError("");
    try {
      const created = await api<WebScanSession>("web-scan/sessions/", "POST", {
        mode,
        department: typeof department === "string" || typeof department === "number" ? String(department) : "",
        renew,
      });
      setSession(created);
      setDeviceLabel(created.paired_device_label || "");
      setConnected(true);
      if (renew) {
        lastId.current = 0;
        seenIds.current.clear();
        setLastScan("");
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function disconnect() {
    if (!session) {
      setConnected(false);
      return;
    }
    setBusy(true);
    setError("");
    try {
      await api(`web-scan/sessions/${session.id}/`, "DELETE", {});
      setSession(null);
      setConnected(false);
      setDeviceLabel("");
      lastId.current = 0;
      seenIds.current.clear();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    void startSession(false);
  }, [mode, department]);

  useEffect(() => {
    if (!session || !connected) return;
    let cancelled = false;
    const poll = async () => {
      try {
        const res = await api<WebScanEventsResponse>(
          `web-scan/sessions/${session.id}/events/?after=${lastId.current}`,
        );
        if (cancelled) return;
        setDeviceLabel(res.paired_device_label || "");
        if (!res.active) {
          setConnected(false);
          setSession(null);
          return;
        }
        if (res.last_id > lastId.current) lastId.current = res.last_id;
        for (const ev of res.events) {
          if (seenIds.current.has(ev.id)) continue;
          seenIds.current.add(ev.id);
          setLastScan(
            `Received ${ev.barcode}${ev.component_name ? ` (${ev.component_name})` : ""} from ${ev.pushed_by || "mobile"}`,
          );
          onScanRef.current(ev.barcode, ev.component_name);
        }
      } catch {
        // Transient network issues are retried on the next poll tick.
      }
    };
    const timer = setInterval(() => {
      void poll();
    }, 1500);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [session?.id, connected]);

  if (!connected || !session) {
    return (
      <div className="mobile-bridge">
        <div className="mobile-bridge-row">
          <div className="mobile-bridge-info">
            <h3>Mobile app scanner</h3>
            <p>Connect the Android scanner app to send barcodes directly to this page.</p>
          </div>
          <button
            type="button"
            className="secondary small-action"
            disabled={busy}
            onClick={() => void startSession(true)}
          >
            Connect mobile scanner
          </button>
        </div>
        {error && <small className="shortage">{error}</small>}
      </div>
    );
  }

  return (
    <div className="mobile-bridge">
      <div className="mobile-bridge-row">
        <div className="mobile-bridge-info">
          <h3>
            Mobile scanner ready{" "}
            <span className={`badge ${deviceLabel ? "available" : "incomplete"}`}>
              {deviceLabel ? `Connected: ${deviceLabel}` : "Waiting for phone"}
            </span>
          </h3>
          <p>
            Open the app → <b>Scan for Web {mode === "issue" ? "Issue" : "Return"}</b>. Same account auto-links; or enter the pairing code or scan the QR code:
          </p>
          <span className="pairing-code-badge" data-testid="web-scan-pairing-code">
            {session.pairing_code}
          </span>
          {lastScan && (
            <p role="status">
              <b>{lastScan}</b>
            </p>
          )}
          <div className="mobile-bridge-actions">
            <button
              type="button"
              className="secondary small-action"
              disabled={busy}
              onClick={() => void startSession(true)}
            >
              New code
            </button>
            <button
              type="button"
              className="secondary small-action"
              disabled={busy}
              onClick={() => void disconnect()}
            >
              Disconnect
            </button>
          </div>
        </div>
        <img
          className="mobile-bridge-qr"
          src={`/api/portal/v1/web-scan/sessions/${session.id}/qr.svg`}
          alt="Web scanner pairing QR code"
        />
      </div>
      {error && <small className="shortage">{error}</small>}
    </div>
  );
}

function DynamicForm({
  kind,
  pk,
  endpoint,
  initial = {},
  onSuccess,
  submit = "Save",
  cancelTo,
  intro,
  className = "panel form-panel",
}: {
  kind: string;
  pk?: string;
  endpoint: string;
  initial?: Values;
  onSuccess?: (result: unknown) => void;
  submit?: string;
  cancelTo?: string;
  intro?: ReactNode;
  className?: string;
}) {
  const { refresh, notice } = useContext(Auth);
  const resource = useResource<{
    fields: Field[];
    item_types?: ItemTypeOption[];
    existing_components?: ExistingComponentDefaults[];
    requesters?: IssueRequesterOption[];
    items?: IssueItemOption[];
  }>(`schemas/${kind}/${pk ? pk + "/" : ""}`);
  const options = useResource<Options>("options/");
  const [values, setValues] = useState<Values>({}),
    [customItemName, setCustomItemName] = useState(false),
    [manualRoll, setManualRoll] = useState(false),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [scan, setScan] = useState(""),
    [scanStatus, setScanStatus] = useState(""),
    [scanSuggest, setScanSuggest] = useState<SearchSuggestion[]>([]),
    [scanOpen, setScanOpen] = useState(false),
    [scanIdx, setScanIdx] = useState(-1);
  const key = useRef(token()),
    uncertain = useRef<Values | null>(null),
    receiveDefaults = useRef<Values>({});
  const isRequesterForm = ["requester-signup", "requester-create", "requester-edit"].includes(kind);
  const itemTypes = kind === "receive" ? (resource.data?.item_types ?? []) : [];
  const existingComponents =
    kind === "receive" ? (resource.data?.existing_components ?? []) : [];
  const issueRequesters =
    kind === "issue" ? (resource.data?.requesters ?? []) : [];
  const issueItems =
    kind === "issue" ? (resource.data?.items ?? []) : [];
  const issueHasReturnable =
    kind === "issue" &&
    parseAddedCodes(String(values.codes || "")).some(
      ({ code }) => lookupIssueItem(code)?.stock_type === "reusable",
    );
  function lookupIssueItem(barcode: string): IssueItemOption | undefined {
    const code = barcode.trim().toUpperCase();
    const deptId = Number(values.department || 0);
    return (
      (deptId
        ? issueItems.find((i) => i.barcode.toUpperCase() === code && i.department === deptId)
        : undefined) || issueItems.find((i) => i.barcode.toUpperCase() === code)
    );
  }
  function parseAddedCodes(rawCodes: string): { code: string; qty: number }[] {
    const totals = new Map<string, number>();
    for (const line of String(rawCodes || "").split(/\r?\n/)) {
      const m = line.trim().toUpperCase().match(/^(TYP-\d{6,12})(?:\s*[X×*]\s*(\d+))?$/);
      if (!m) continue;
      totals.set(m[1], (totals.get(m[1]) || 0) + Number(m[2] || 1));
    }
    return Array.from(totals, ([code, qty]) => ({ code, qty }));
  }
  function updateAddedQty(code: string, nextQty: number) {
    const entries = parseAddedCodes(String(values.codes || ""));
    const updated = entries
      .map((e) => (e.code === code ? { ...e, qty: nextQty } : e))
      .filter((e) => e.qty > 0);
    change("codes", updated.map((e) => `${e.code} x ${e.qty}`).join("\n"));
  }
  useEffect(() => {
    if (kind !== "issue") return;
    const term = scan.trim();
    if (term.length < 3) {
      setScanSuggest([]);
      setScanOpen(false);
      setScanIdx(-1);
      return;
    }
    const timer = window.setTimeout(() => {
      const dept = values.department ? `&department=${encodeURIComponent(String(values.department))}` : "";
      api<{ results: SearchSuggestion[] }>(
        `search-suggestions/?q=${encodeURIComponent(term)}&scope=issue${dept}`,
      )
        .then((res) => {
          const items = (res.results || []).filter((x) => x.barcode);
          setScanSuggest(items);
          setScanOpen(items.length > 0);
          setScanIdx(-1);
        })
        .catch(() => {
          setScanSuggest([]);
          setScanOpen(false);
        });
    }, 180);
    return () => window.clearTimeout(timer);
  }, [kind, scan, values.department]);
  useEffect(() => {
    if (resource.data) {
      const v: Values = {};
      for (const f of resource.data.fields)
        v[f.name] =
          f.initial ??
          (f.type === "checkbox"
            ? false
            : f.type === "multiselect"
              ? []
              : f.type === "select"
                ? (f.choices[0]?.[0] ?? "")
                : "");
      const merged = { ...v, ...initial };
      if (kind === "receive") {
        receiveDefaults.current = {
          category: v.category ?? "",
          sub_category: v.sub_category ?? "",
          stock_type: v.stock_type ?? "reusable",
          unit: v.unit ?? "pcs",
          location: v.location ?? "Lab store",
        };
        const list = resource.data.item_types ?? [];
        const initName = String(merged.name ?? "");
        setCustomItemName(
          Boolean(initName && list.length > 0 && !list.some((t) => t.name === initName)),
        );
      } else {
        setCustomItemName(false);
      }
      if (kind === "issue") {
        const reqs = resource.data.requesters ?? [];
        const initRoll = String(merged.roll ?? "");
        setManualRoll(
          Boolean(initRoll && reqs.length > 0 && !reqs.some((r) => r.roll_number.toLowerCase() === initRoll.toLowerCase())),
        );
      } else {
        setManualRoll(false);
      }
      setValues(merged);
      key.current = token();
      uncertain.current = null;
    }
  }, [resource.data]);
  const change = (name: string, value: Values[string]) =>
    setValues((v) => ({
      ...v,
      [name]: value,
      ...(name === "course"
        ? { branch: "", specialization: "" }
        : name === "branch"
          ? { specialization: "" }
          : (kind === "receive" || kind === "component") && name === "category"
            ? { sub_category: "" }
          : kind === "receive" &&
              name === "department" &&
              !customItemName &&
              String(v.name ?? "")
            ? resolveReceiveSelection(
                String(v.name ?? ""),
                value,
                existingComponents,
                receiveDefaults.current,
                itemTypes.find((t) => t.name === String(v.name ?? ""))?.stock_type,
              )
            : {}),
    }));
  async function save(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (
      kind === "issue" &&
      issueHasReturnable &&
      !String(values.expected_return_date || "").trim()
    ) {
      setError("Expected return date is required when issuing returnable items.");
      return;
    }
    if (
      [
        "staff-signup",
        "requester-signup",
        "requester-create",
        "requester-edit",
        "assignment",
        "recipient",
      ].includes(kind) &&
      typeof values.email === "string" &&
      values.email.trim() !== "" &&
      !isInstituteEmail(values.email)
    ) {
      setError("Email address must end with @iitbhilai.ac.in.");
      return;
    }
    setBusy(true);
    const payload = uncertain.current ?? { ...values, token: key.current };
    try {
      const result = await api<unknown>(
        endpoint,
        pk &&
          [
            "component",
            "department",
            "category",
            "sub-category",
            "recipient",
            "course",
            "branch",
            "specialization",
            "requester-edit",
          ].includes(kind)
          ? "PATCH"
          : "POST",
        payload,
      );
      uncertain.current = null;
      key.current = token();
      const needsRole =
        typeof result === "object" &&
        result !== null &&
        (result as { requires_role_selection?: boolean }).requires_role_selection;
      if (!needsRole) await refresh();
      const success: Record<string, string> = {
        receive: `Received ${values.quantity} individual units. The item type keeps its shared barcode.`,
        issue: "Issue confirmed. Quantities are recorded against the borrower.",
        repair: "Repaired units are available again.",
        return:
          "Return recorded. Usable units are available immediately; shortages remain in history.",
        "requester-signup":
          "Your requester account is ready. You can request available items immediately.",
        "requester-create": "Requester account created.",
        "requester-edit": "Requester details updated.",
        assignment:
          "Staff department assigned. Inventory access now follows this department.",
      };
      if (!["login", "staff-signup"].includes(kind))
        notice(
          success[kind] ||
            `${kind.charAt(0).toUpperCase() + kind.slice(1)} saved.`,
        );
      onSuccess?.(result);
    } catch (err) {
      const ex = err as ApiError;
      setError(ex.message);
      if (ex.status === 0 || ex.status === 503) uncertain.current = payload;
    } finally {
      setBusy(false);
    }
  }
  function applyBarcodeScan(raw: string, componentName = "") {
    const resolvedName = componentName || lookupIssueItem(raw)?.name || "";
    setValues((v) => {
      try {
        const merged = mergeScanIntoCodes(String(v.codes || ""), raw);
        queueMicrotask(() =>
          setScanStatus(
            `${resolvedName ? `${resolvedName} (${merged.code})` : merged.code}: ${merged.itemTotal} unit(s). ${merged.grandTotal} units in this issue.`,
          ),
        );
        return { ...v, codes: merged.codes };
      } catch (e) {
        const msg = (e as Error).message;
        queueMicrotask(() => setScanStatus(msg));
        return v;
      }
    });
  }
  function selectSuggestion(s: SearchSuggestion) {
    if (!s.barcode) return;
    applyBarcodeScan(s.barcode, s.label);
    setScan("");
    setScanSuggest([]);
    setScanOpen(false);
    setScanIdx(-1);
    document.getElementById("scan")?.focus();
  }
  function addToList() {
    const raw = scan.trim();
    if (!raw) return;
    // If a suggestion is highlighted or raw is a product name matching a suggestion, pick it!
    if (scanOpen && scanIdx >= 0 && scanSuggest[scanIdx]?.barcode) {
      selectSuggestion(scanSuggest[scanIdx]);
      return;
    }
    if (!/^TYP-\d{6,12}$/i.test(raw)) {
      const exact = scanSuggest.find(
        (s) => s.barcode && s.label.toLowerCase() === raw.toLowerCase(),
      );
      if (exact) {
        selectSuggestion(exact);
        return;
      }
      if (scanSuggest.length === 1 && scanSuggest[0].barcode) {
        selectSuggestion(scanSuggest[0]);
        return;
      }
      const localMatch = issueItems.filter((i) =>
        i.name.toLowerCase() === raw.toLowerCase(),
      );
      if (localMatch.length === 1) {
        applyBarcodeScan(localMatch[0].barcode, localMatch[0].name);
        setScan("");
        setScanSuggest([]);
        setScanOpen(false);
        document.getElementById("scan")?.focus();
        return;
      }
    }
    try {
      const merged = mergeScanIntoCodes(String(values.codes || ""), raw);
      const itemName = lookupIssueItem(merged.code)?.name || "";
      change("codes", merged.codes);
      setScanStatus(
        `${itemName ? `${itemName} (${merged.code})` : merged.code}: ${merged.itemTotal} unit(s). ${merged.grandTotal} units in this issue.`,
      );
      setScan("");
      setScanSuggest([]);
      setScanOpen(false);
      setScanIdx(-1);
      document.getElementById("scan")?.focus();
    } catch (e) {
      setScanStatus((e as Error).message);
    }
  }
  if (resource.error) return <ErrorBox message={resource.error} />;
  if (!resource.data) return <Loading />;
  const unavailable =
    !!options.data &&
    ((kind === "staff-signup" && !options.data.departments.length) ||
      (isRequesterForm &&
        (!options.data.courses.length || !options.data.branches.length)));
  return (
    <section className={className}>
      {intro}
      <form onSubmit={save}>
        <ErrorBox message={error || options.error} />
        {unavailable && (
          <ErrorBox message="Signup options have not been set up. Ask a superadmin to create departments, courses and branches." />
        )}
        <fieldset
          disabled={busy || !!uncertain.current || unavailable}
          className="form-fields"
        >
          {kind === "issue" && (
            <div className="scanner">
              <label htmlFor="scan">Scan barcode or type product name</label>
              <div className="search">
                <div className="issue-suggest-wrap">
                  <input
                    id="scan"
                    autoComplete="off"
                    autoFocus
                    placeholder="TYP-000001 or type 3+ letters of product name"
                    value={scan}
                    onChange={(e) => setScan(e.target.value)}
                    onFocus={() => {
                      if (scanSuggest.length) setScanOpen(true);
                    }}
                    onBlur={() => {
                      window.setTimeout(() => setScanOpen(false), 160);
                    }}
                    onKeyDown={(e) => {
                      if (scanOpen && scanSuggest.length > 0) {
                        if (e.key === "ArrowDown") {
                          e.preventDefault();
                          setScanIdx((i) => Math.min(i + 1, scanSuggest.length - 1));
                          return;
                        }
                        if (e.key === "ArrowUp") {
                          e.preventDefault();
                          setScanIdx((i) => Math.max(i - 1, -1));
                          return;
                        }
                        if (e.key === "Escape") {
                          setScanOpen(false);
                          setScanIdx(-1);
                          return;
                        }
                      }
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addToList();
                      }
                    }}
                  />
                  {scanOpen && scanSuggest.length > 0 && (
                    <div className="suggest-list" role="listbox" aria-label="Product suggestions">
                      {scanSuggest.map((s, idx) => (
                        <button
                          type="button"
                          key={`${s.kind}-${s.barcode}-${idx}`}
                          role="option"
                          aria-selected={idx === scanIdx}
                          className={`suggest-item ${idx === scanIdx ? "active" : ""}`}
                          onMouseDown={(e) => {
                            e.preventDefault();
                            selectSuggestion(s);
                          }}
                        >
                          <span className="suggest-item-main">
                            <span className="suggest-kind">{s.kind_label}</span>
                            <span className="suggest-text">
                              <b>{s.label}</b>
                              {s.sub && <small>{s.sub}</small>}
                            </span>
                          </span>
                          <span className="suggest-add-hint">+ Add</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <button type="button" onClick={addToList}>
                  Add to list
                </button>
              </div>
              <small>
                Scan a barcode, type a barcode, or enter 3+ letters of a product
                name to pick from suggestions. Each add increases the quantity by 1.
              </small>
              <p role="status">{scanStatus}</p>
              {(() => {
                const added = parseAddedCodes(String(values.codes || ""));
                if (!added.length) return null;
                return (
                  <div className="issue-items-list" aria-label="Added items">
                    {added.map((entry) => {
                      const info = lookupIssueItem(entry.code);
                      return (
                        <div className="issue-item-row" key={entry.code}>
                          <div className="issue-item-info">
                            <b>
                              {info ? `${info.name} (${entry.code})` : entry.code} × {entry.qty}
                            </b>
                            <small>
                              {info
                                ? `${info.department_code} · ${info.available} ${info.unit} available`
                                : "Barcode added"}
                            </small>
                          </div>
                          <div className="issue-item-qty">
                            <button
                              type="button"
                              className="secondary small-action"
                              aria-label={`Decrease quantity for ${entry.code}`}
                              onClick={() => updateAddedQty(entry.code, entry.qty - 1)}
                            >
                              −
                            </button>
                            <span className="qty-pill">{entry.qty}</span>
                            <button
                              type="button"
                              className="secondary small-action"
                              aria-label={`Increase quantity for ${entry.code}`}
                              onClick={() => updateAddedQty(entry.code, entry.qty + 1)}
                            >
                              +
                            </button>
                            <button
                              type="button"
                              className="secondary small-action"
                              aria-label={`Remove ${entry.code}`}
                              onClick={() => updateAddedQty(entry.code, 0)}
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
              <MobileScannerBridge
                mode="issue"
                department={values.department}
                onScan={(barcode, name) => applyBarcodeScan(barcode, name)}
              />
            </div>
          )}
          {resource.data.fields.map((f) => {
            let choices = f.choices;
            if ((kind === "receive" || kind === "component") && f.name === "sub_category" && options.data) {
              const subs = (options.data.sub_categories ?? []).filter(
                (s) => s.category_id === Number(values.category),
              );
              choices = [
                [
                  "",
                  !values.category
                    ? "Select a category first (optional)"
                    : subs.length
                      ? "No sub category"
                      : "No sub categories for this category",
                ],
                ...subs.map((s) => [String(s.id), `${s.name} (${s.code})`] as [string, string]),
              ];
            }
            if (isRequesterForm && options.data) {
              if (f.name === "branch")
                choices = [
                  [
                    "",
                    !values.course
                      ? "Select a course first"
                      : options.data.branches.some((b) =>
                            options
                              .data!.courses.find(
                                (c) => c.id === Number(values.course),
                              )
                              ?.branches.includes(b.id),
                          )
                        ? "Select branch / discipline"
                        : "No branches configured for this course",
                  ],
                  ...options.data.branches
                    .filter((b) =>
                      options
                        .data!.courses.find(
                          (c) => c.id === Number(values.course),
                        )
                        ?.branches.includes(b.id),
                    )
                    .map((b) => [String(b.id), b.name] as [string, string]),
                ];
              if (f.name === "specialization")
                choices = [
                  [
                    "",
                    options.data.specializations.some(
                      (s) =>
                        s.course_id === Number(values.course) &&
                        s.academic_branch_id === Number(values.branch),
                    )
                      ? "No specialization / not applicable"
                      : "No specialization available",
                  ],
                  ...options.data.specializations
                    .filter(
                      (s) =>
                        s.course_id === Number(values.course) &&
                        s.academic_branch_id === Number(values.branch),
                    )
                    .map((s) => [String(s.id), s.name] as [string, string]),
                ];
            }
            const id = `field-${f.name}`,
              value = values[f.name] ?? "";
            const props = {
              id,
              name: f.name,
              required:
                f.required ||
                (kind === "issue" &&
                  f.name === "expected_return_date" &&
                  issueHasReturnable),
              disabled:
                f.disabled ||
                (isRequesterForm &&
                  ((f.name === "branch" &&
                    (!values.course || choices.length === 1)) ||
                    (f.name === "specialization" &&
                      (!values.course ||
                        !values.branch ||
                        choices.length === 1)))) ||
                ((kind === "receive" || kind === "component") &&
                  f.name === "sub_category" &&
                  (!values.category || choices.length === 1)),
              min: f.min ?? undefined,
              max: f.max ?? undefined,
              maxLength: f.maxLength ?? undefined,
            };
            const helpItems = f.help
              ? Array.from(
                  new DOMParser()
                    .parseFromString(f.help, "text/html")
                    .querySelectorAll("li"),
                )
              : [];
            return (
              <React.Fragment key={f.name}>
                <p className={`field ${f.type === "hidden" ? "hidden" : ""}`}>
                  <label htmlFor={id}>
                    {kind === "issue" && f.name === "expected_return_date"
                      ? issueHasReturnable
                        ? "Expected return date (required for returnable items):"
                        : "Expected return date (optional for consumables):"
                      : `${f.label}${f.label.endsWith(":") ? "" : ":"}`}
                  </label>
                  {kind === "receive" &&
                  f.name === "name" &&
                  itemTypes.length > 0 ? (
                    <>
                      <select
                        id={id}
                        name={customItemName ? "name_choice" : f.name}
                        required={!customItemName && f.required}
                        disabled={props.disabled}
                        value={customItemName ? "__new__" : String(value)}
                        onChange={(e) => {
                          const chosen = e.target.value;
                          if (chosen === "__new__") {
                            setCustomItemName(true);
                            setValues((v) => ({
                              ...v,
                              name: "",
                              ...receiveDefaults.current,
                            }));
                          } else {
                            setCustomItemName(false);
                            setValues((v) => ({
                              ...v,
                              name: chosen,
                              ...(chosen
                                ? resolveReceiveSelection(
                                    chosen,
                                    v.department,
                                    existingComponents,
                                    receiveDefaults.current,
                                    itemTypes.find((t) => t.name === chosen)?.stock_type,
                                  )
                                : receiveDefaults.current),
                            }));
                          }
                        }}
                      >
                        <option value="">Select existing item type</option>
                        {itemTypes.map((t) => (
                          <option key={t.id} value={t.name}>
                            {t.name} ({t.barcode})
                          </option>
                        ))}
                        <option value="__new__">+ Add new item type...</option>
                      </select>
                      {customItemName && (
                        <input
                          className="receive-custom-name"
                          name={f.name}
                          type="text"
                          aria-label="New item type / component name"
                          placeholder="Enter new item type / component name"
                          maxLength={props.maxLength ?? undefined}
                          required={f.required}
                          disabled={props.disabled}
                          autoFocus
                          value={String(value)}
                          onChange={(e) => change(f.name, e.target.value)}
                        />
                      )}
                    </>
                  ) : kind === "issue" &&
                    f.name === "roll" &&
                    issueRequesters.length > 0 ? (
                    (() => {
                      const selectedReq = issueRequesters.find(
                        (req) =>
                          req.roll_number.toLowerCase() ===
                          String(value).trim().toLowerCase(),
                      );
                      return (
                        <>
                          <select
                            id={id}
                            name={manualRoll ? "roll_choice" : f.name}
                            required={!manualRoll && f.required}
                            disabled={props.disabled}
                            value={manualRoll ? "__manual__" : String(value)}
                            onChange={(e) => {
                              const chosen = e.target.value;
                              if (chosen === "__manual__") {
                                setManualRoll(true);
                                change(f.name, "");
                              } else {
                                setManualRoll(false);
                                change(f.name, chosen);
                              }
                            }}
                          >
                            <option value="">
                              Select requester (ID-Name-Course)
                            </option>
                            {issueRequesters.map((req) => (
                              <option key={req.id} value={req.roll_number}>
                                {req.label}
                              </option>
                            ))}
                            <option value="__manual__">
                              + Enter student roll / employee ID manually...
                            </option>
                          </select>
                          {manualRoll && (
                            <input
                              className="receive-custom-name"
                              name={f.name}
                              type="text"
                              aria-label="Student roll / employee ID"
                              placeholder="Enter student roll / employee ID"
                              maxLength={props.maxLength ?? undefined}
                              required={f.required}
                              disabled={props.disabled}
                              autoFocus
                              value={String(value)}
                              onChange={(e) => change(f.name, e.target.value)}
                            />
                          )}
                          {!manualRoll && selectedReq && (
                            <div className="requester-summary-card">
                              <div>
                                <b>
                                  {selectedReq.roll_number} — {selectedReq.name}
                                </b>
                                <span className="meta-line">
                                  {selectedReq.course} · {selectedReq.branch}
                                  {selectedReq.specialization
                                    ? ` / ${selectedReq.specialization}`
                                    : ""}
                                </span>
                                <span className="meta-line">
                                  {selectedReq.email}
                                  {selectedReq.contact_number
                                    ? ` · ${selectedReq.contact_number}`
                                    : ""}
                                </span>
                              </div>
                              <div className="card-links">
                                <Link
                                  className="button secondary small-action"
                                  to={`/requesters/${selectedReq.id}/`}
                                >
                                  View requester profile →
                                </Link>
                              </div>
                            </div>
                          )}
                        </>
                      );
                    })()
                  ) : f.type === "select" || f.type === "multiselect" ? (
                    <select
                      {...props}
                      multiple={f.type === "multiselect"}
                      value={value as string | string[]}
                      onChange={(e) =>
                        change(
                          f.name,
                          f.type === "multiselect"
                            ? Array.from(
                                e.target.selectedOptions,
                                (o) => o.value,
                              )
                            : e.target.value,
                        )
                      }
                    >
                      {choices.map(([v, l]) => (
                        <option key={v} value={v}>
                          {l}
                        </option>
                      ))}
                    </select>
                  ) : kind === "issue" && f.name === "codes" ? (
                    <details className="raw-codes-details">
                      <summary>Edit raw barcode list</summary>
                      <textarea
                        {...props}
                        rows={f.rows || 6}
                        value={String(value)}
                        onChange={(e) => change(f.name, e.target.value)}
                      />
                    </details>
                  ) : f.type === "textarea" ? (
                    <textarea
                      {...props}
                      rows={f.rows || 10}
                      value={String(value)}
                      onChange={(e) => change(f.name, e.target.value)}
                    />
                  ) : f.type === "checkbox" ? (
                    <input
                      {...props}
                      type="checkbox"
                      checked={Boolean(value)}
                      onChange={(e) => change(f.name, e.target.checked)}
                    />
                  ) : (
                    <input
                      {...props}
                      type={f.type}
                      value={String(value)}
                      placeholder={
                        kind === "login" && f.name === "username"
                          ? ""
                          : f.type === "email" &&
                              [
                                "staff-signup",
                                "requester-signup",
                                "requester-create",
                                "requester-edit",
                                "assignment",
                                "recipient",
                              ].includes(kind)
                            ? ""
                            : undefined
                      }
                      pattern={
                        f.type === "email" &&
                        [
                          "staff-signup",
                          "requester-signup",
                          "requester-create",
                          "requester-edit",
                          "assignment",
                          "recipient",
                        ].includes(kind)
                          ? "^[^@\s]+@[iI][iI][tT][bB][hH][iI][lL][aA][iI]\.[aA][cC]\.[iI][nN]$"
                          : undefined
                      }
                      title={
                        f.type === "email" &&
                        [
                          "staff-signup",
                          "requester-signup",
                          "requester-create",
                          "requester-edit",
                          "assignment",
                          "recipient",
                        ].includes(kind)
                          ? "Email address must end with @iitbhilai.ac.in"
                          : undefined
                      }
                      autoComplete={
                        f.autocomplete ||
                        (f.type === "password"
                          ? f.name === "password"
                            ? "current-password"
                            : "new-password"
                          : undefined)
                      }
                      autoFocus={f.autofocus}
                      onChange={(e) => change(f.name, e.target.value)}
                    />
                  )}
                  {f.help &&
                    (helpItems.length ? (
                      <span className="helptext" />
                    ) : (
                      <HelpText html={f.help} />
                    ))}
                </p>
                {helpItems.length > 0 && (
                  <>
                    <ul>
                      {helpItems.map((li, i) => (
                        <li key={i}>{li.textContent}</li>
                      ))}
                    </ul>
                    <p />
                  </>
                )}
              </React.Fragment>
            );
          })}
        </fieldset>
        <button
          className={kind === "login" ? "full-width" : "primary"}
          type="submit"
          disabled={
            busy ||
            unavailable ||
            (isRequesterForm && (!values.course || !values.branch))
          }
        >
          {busy
            ? "Saving…"
            : uncertain.current
              ? "Retry original submission"
              : submit}
          {kind === "login" && <Icon name="arrow" />}
        </button>
        {cancelTo && (
          <Link className="cancel" to={cancelTo}>
            Cancel
          </Link>
        )}
      </form>
    </section>
  );
}

function InventoryScreen({ requester = false }: { requester?: boolean }) {
  const { user } = useContext(Auth);
  const sp = new URLSearchParams(location.search);
  const [q, setQ] = useState(sp.get("q") || ""),
    [department, setDept] = useState(sp.get("department") || ""),
    [category, setCategory] = useState(sp.get("category") || ""),
    [subCategory, setSubCategory] = useState(sp.get("sub_category") || ""),
    [imageFilter, setImageFilter] = useState(sp.get("has_image") || ""),
    [p, setP] = useState(1),
    [pageSize, setPageSize] = useState(10),
    [sort, setSort] = useState("name"),
    [order, setOrder] = useState<"asc" | "desc">("asc");
  const r = useResource<Inventory>(
      `inventory/?q=${encodeURIComponent(q)}&department=${department}&category=${category}&sub_category=${subCategory}&has_image=${imageFilter}&page=${p}&page_size=${pageSize}&sort=${sort}&order=${order}`,
    ),
    o = useResource<Options>("options/"),
    filterBar = (
      <div className="inventory-filter-bar">
        <select
          name="category"
          aria-label="Category"
          value={category}
          onChange={(e) => {
            setCategory(e.target.value);
            setSubCategory("");
            setP(1);
          }}
        >
          <option value="">All categories</option>
          {(o.data?.categories ?? []).map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <select
          name="sub_category"
          aria-label="Sub category"
          value={subCategory}
          onChange={(e) => {
            setSubCategory(e.target.value);
            setP(1);
          }}
        >
          <option value="">All sub categories</option>
          {(o.data?.sub_categories ?? [])
            .filter((s) => !category || String(s.category_id) === category)
            .map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
        </select>
        <select
          name="has_image"
          aria-label="Image status"
          value={imageFilter}
          onChange={(e) => {
            setImageFilter(e.target.value);
            setP(1);
          }}
        >
          <option value="">All items (images)</option>
          <option value="without">Without image</option>
          <option value="with">With image</option>
        </select>
        {(department || category || subCategory || imageFilter || q) && (
          <button
            type="button"
            className="secondary clear-filters-btn"
            onClick={() => {
              setQ("");
              setDept("");
              setCategory("");
              setSubCategory("");
              setImageFilter("");
              setP(1);
            }}
          >
            Clear filters
          </button>
        )}
      </div>
    );
  return (
    <>
      {requester ? (
        <>
          <Heading
            title="Available items"
            eyebrow="EXPLORE YOUR LABS"
            description="Find what you need, across every department."
          >
            <Link className="button secondary" to="/requester/request/new/">
              Custom request
            </Link>
            <CartShortcut />
          </Heading>
          <div className="callout">
            Add items to your cart and request them together, or use{" "}
            <b>Request now</b> for one item. All quantities are individual
            pieces or units. Every item type has one common barcode, with stock
            kept per department. Requests and carts do not reserve stock; staff
            check availability again before issue.
          </div>
          <div className="catalog-toolbar">
            <Search
              value={q}
              onChange={(x) => {
                setQ(x);
                setP(1);
              }}
              suggestScope="inventory"
              label="Search available items"
              placeholder="Search items, categories, or departments"
            />
            <span className="catalog-results">
              {r.data?.count || 0} item{r.data?.count !== 1 ? "s" : ""}
            </span>
          </div>
          {filterBar}
          <TableControls
            sort={sort}
            order={order}
            pageSize={pageSize}
            options={[
              { value: "name", label: "Name" },
              { value: "barcode", label: "Barcode" },
              { value: "department", label: "Department" },
              { value: "category", label: "Category" },
              { value: "sub_category", label: "Sub category" },
              { value: "available", label: "Available" },
              { value: "location", label: "Location" },
              { value: "stock_type", label: "Stock type" },
            ]}
            onSort={(v) => { setSort(v); setP(1); }}
            onOrder={(v) => { setOrder(v); setP(1); }}
            onPageSize={(n) => { setPageSize(n); setP(1); }}
          />
          <ErrorBox message={r.error} />
          {r.data ? (
            <>
              <section className={`product-grid${r.loading ? " table-refreshing" : ""}`} aria-label="Lab inventory">
                {r.data.results.map((item) => (
                  <Product key={item.id} item={item} />
                ))}
                {!r.data.count && (
                  <div className="product-empty">
                    <h2>No items found</h2>
                    <p>
                      Try another search or check back when new stock arrives.
                    </p>
                  </div>
                )}
              </section>
              <Pager data={r.data} pageSize={pageSize} onPage={setP} onPageSize={(n) => { setPageSize(n); setP(1); }} />
            </>
          ) : (
            !r.error && <Loading />
          )}
        </>
      ) : (
        <>
          <Heading
            title="Inventory"
            eyebrow="LAB STORE / OVERVIEW"
            description="Individual pieces and units · one shared barcode per item type."
          >
            <Link className="button secondary" to="/catalog/component/new/">
              + Item type
            </Link>
            <Link className="button" to="/stock/receive/">
              + Receive stock
            </Link>
          </Heading>
          <div className="stats">
            {[
              ["available", "Available units", "Ready to issue"],
              ["issued", "On loan", "Outstanding with borrowers"],
              ["blocked", "Unavailable units", "Damaged / awaiting repair"],
              ["missing", "Missing units", "Historical borrower shortages"],
            ].map(([key, label, help]) => (
              <article key={key}>
                <span>{label}</span>
                <strong>{r.data?.totals[key] || 0}</strong>
                <small>{help}</small>
              </article>
            ))}
          </div>
          {user?.role !== "dept_admin" && <DirectIssue />}
          <section className="panel">
            <div className="panel-heading">
              <h2>Stock by item type and department</h2>
              <span className="table-count">
                {r.data?.count || 0} stock records
              </span>
            </div>
            <Search
              value={q}
              onChange={(x) => {
                setQ(x);
                setP(1);
              }}
              suggestScope="inventory"
              label="Search inventory"
              placeholder="Item name, shared barcode, or department"
            >
              <select
                name="department"
                aria-label="Department"
                value={department}
                onChange={(e) => {
                  setDept(e.target.value);
                  setP(1);
                }}
              >
                <option value="">All permitted departments</option>
                {o.data?.departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.code}
                  </option>
                ))}
              </select>
            </Search>
            {filterBar}
            <TableControls
              sort={sort}
              order={order}
              pageSize={pageSize}
              options={[
              { value: "name", label: "Name" },
              { value: "barcode", label: "Barcode" },
              { value: "department", label: "Department" },
              { value: "category", label: "Category" },
              { value: "sub_category", label: "Sub category" },
              { value: "available", label: "Available" },
              { value: "location", label: "Location" },
              { value: "stock_type", label: "Stock type" },
            ]}
              onSort={(v) => { setSort(v); setP(1); }}
              onOrder={(v) => { setOrder(v); setP(1); }}
              onPageSize={(n) => { setPageSize(n); setP(1); }}
            />
            <ErrorBox message={r.error} />
            {r.data ? (
              <>
                <div className={`table-scroll${r.loading ? " table-refreshing" : ""}`}>
                  <table>
                    <thead>
                      <tr>
                        {[
                          "Shared barcode",
                          "Item type / department",
                          "Available",
                          "Unavailable",
                          "Location",
                          "Actions",
                        ].map((x) => (
                          <th key={x}>{x}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {r.data.results.map((x) => (
                        <tr key={x.id}>
                          <td>
                            <Link className="mono" to={`/stock/${x.id}/`}>
                              {x.barcode}
                            </Link>
                          </td>
                          <td>
                            <Link to={`/stock/${x.id}/`} className="item-cell" style={{ color: "inherit", textDecoration: "none" }}>
                              <img
                                className="item-thumb"
                                src={x.primary_image || PLACEHOLDER_IMAGE}
                                alt={x.name}
                              />
                              <span>
                                <b>{x.name}</b>
                                <small>
                                  {x.department_code} · {x.stock_type_display}
                                  {x.image_count ? ` · ${x.image_count} photo${x.image_count === 1 ? "" : "s"}` : ""}
                                </small>
                              </span>
                            </Link>
                          </td>
                          <td>
                            {x.available} {x.unit}
                          </td>
                          <td>
                            {x.blocked} {x.unit}
                          </td>
                          <td>{x.location}</td>
                          <td>
                            <Link to={`/labels/?ids=${x.id}`}>
                              Print shared label
                            </Link>
                          </td>
                        </tr>
                      ))}
                      {!r.data.count && (
                        <tr>
                          <td colSpan={6} className="empty">
                            No matching stock. Receive incoming units to begin.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
                <Pager data={r.data} pageSize={pageSize} onPage={setP} onPageSize={(n) => { setPageSize(n); setP(1); }} />
              </>
            ) : (
              !r.error && <Loading />
            )}
          </section>
        </>
      )}
    </>
  );
}

function CartShortcut() {
  const { cartCount } = useContext(Auth);
  return (
    <Link className="button" to="/requester/cart/">
      <Icon name="cart" />
      Cart ({cartCount})
    </Link>
  );
}
function Product({ item }: { item: Stock }) {
  const [quantity, set] = useState(1),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [showReturnDate, setShowReturnDate] = useState(false),
    [returnDate, setReturnDate] = useState("");
  const isReturnable = item.stock_type === "reusable";
  const { notice, refreshCart } = useContext(Auth);
  const [previewImages, setPreviewImages] = useState<ItemImage[] | null>(null);
  const [previewIdx, setPreviewIdx] = useState(0);
  const keys = useRef({ cart: token(), request: token() });
  async function openGallery() {
    if (!item.item_type_id || !item.image_count) return;
    try {
      const data = await api<{ results: ItemImage[] }>(`item-types/${item.item_type_id}/images/`);
      if (data.results.length) {
        setPreviewImages(data.results);
        setPreviewIdx(0);
      }
    } catch {
      /* ignore preview errors */
    }
  }
  async function act(mode: "cart" | "request") {
    if (mode === "request" && isReturnable && !returnDate.trim()) {
      setShowReturnDate(true);
      setError("");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await api(
        mode === "cart" ? "cart/" : "requests/",
        "POST",
        mode === "cart"
          ? { component: item.id, quantity, token: keys.current[mode] }
          : {
              lines: [{ component: item.id, quantity }],
              token: keys.current[mode],
              notes: "",
              expected_return_date: isReturnable ? returnDate : null,
            },
      );
      keys.current[mode] = token();
      await refreshCart();
      notice(
        mode === "cart"
          ? "Added to cart."
          : "Request submitted to the department.",
      );
      if (mode === "request") href("/requester/requests/");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <article
      className={`product-card${!item.available ? " out-of-stock" : ""}`}
    >
      <button
        type="button"
        className="product-cover-btn"
        onClick={() => void openGallery()}
        disabled={!item.image_count}
        aria-label={item.image_count ? `View ${item.image_count} photo(s) of ${item.name}` : item.name}
      >
        <img
          className="product-cover"
          src={item.primary_image || PLACEHOLDER_IMAGE}
          alt={item.name}
        />
        {!!item.image_count && (
          <span className="product-image-count">
            {item.image_count} photo{item.image_count === 1 ? "" : "s"}
          </span>
        )}
      </button>
      <div className="product-top">
        <span className="product-kind">{item.stock_type_display}</span>
      </div>
      {previewImages && (
        <ImageLightbox
          images={previewImages}
          index={previewIdx}
          title={item.name}
          onClose={() => setPreviewImages(null)}
          onChangeIndex={setPreviewIdx}
        />
      )}
      <h2>{item.name}</h2>
      <div className="product-category">
        {item.category
          ? `${item.category}${item.sub_category ? ` → ${item.sub_category}` : ""}`
          : "Lab essentials"}
      </div>
      <div className="product-meta">
        <span className="mono">{item.barcode}</span>
        <span>
          {item.department_code === "Unassigned"
            ? "Lab store"
            : item.department_code}
        </span>
      </div>
      <div className="product-stock">
        <Badge item={item} />
      </div>
      <ErrorBox message={error} />
      <form
        className="item-request-actions"
        onSubmit={(e) => {
          e.preventDefault();
          void act("cart");
        }}
      >
        <div>
          <label htmlFor={`quantity-${item.id}`}>Quantity (units)</label>
          <input
            id={`quantity-${item.id}`}
            aria-label={`Quantity for ${item.name}`}
            type="number"
            min={1}
            max={item.available}
            disabled={!item.available || busy}
            value={quantity}
            onChange={(e) => set(Number(e.target.value))}
          />
        </div>
        <div className="actions">
          <button
            type="submit"
            className="secondary"
            disabled={busy || !quantityValid(quantity, item.available)}
          >
            Add to cart
          </button>
          <button
            type="button"
            disabled={busy || !quantityValid(quantity, item.available)}
            aria-expanded={isReturnable ? showReturnDate : undefined}
            onClick={() => {
              if (isReturnable) {
                setError("");
                setShowReturnDate((v) => !v);
              } else {
                void act("request");
              }
            }}
          >
            Request now
          </button>
        </div>
        {isReturnable && (
          <div className={`request-due-drawer${showReturnDate ? " open" : ""}`} aria-hidden={!showReturnDate}>
            <div className="request-due-drawer-inner">
              <div className="request-due-box">
                <label htmlFor={`due-now-${item.id}`}>
                  Expected return date (required):
                </label>
                <input
                  id={`due-now-${item.id}`}
                  type="date"
                  min={new Date().toISOString().slice(0, 10)}
                  value={returnDate}
                  tabIndex={showReturnDate ? 0 : -1}
                  onChange={(e) => {
                    setReturnDate(e.target.value);
                    if (error) setError("");
                  }}
                />
                <div className="actions">
                  <button
                    type="button"
                    disabled={busy || !returnDate.trim() || !quantityValid(quantity, item.available)}
                    tabIndex={showReturnDate ? 0 : -1}
                    onClick={() => void act("request")}
                  >
                    {busy ? "Submitting…" : "Confirm request"}
                  </button>
                  <button
                    type="button"
                    className="secondary"
                    disabled={busy}
                    tabIndex={showReturnDate ? 0 : -1}
                    onClick={() => {
                      setShowReturnDate(false);
                      setError("");
                    }}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </form>
    </article>
  );
}

function Events({ events }: { events: Event[] }) {
  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            {[
              "Date (IST) / staff",
              "Action",
              "Item",
              "Recipient",
              "Quantity",
              "Missing",
              "Details",
            ].map((x) => (
              <th key={x}>{x}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {events.map((e) => (
            <tr key={e.id}>
              <td className="nowrap">
                {date(e.date)}
                <small>{e.staff}</small>
              </td>
              <td>{e.action}</td>
              <td>
                <Link className="mono" to={`/stock/${e.component}/`}>
                  {e.barcode}
                </Link>
                <small>{e.item}</small>
              </td>
              <td>
                {e.roll || "—"}
                <small>{e.recipient_name}</small>
              </td>
              <td>{e.quantity}</td>
              <td>
                {e.missing ? <b className="shortage">{e.missing}</b> : "—"}
              </td>
              <td>{e.details || "—"}</td>
            </tr>
          ))}
          {!events.length && (
            <tr>
              <td colSpan={7} className="empty">
                No transactions found.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

function HistoryScreen() {
  const [q, setQ] = useState(
      new URLSearchParams(location.search).get("q") || "",
    ),
    [p, setP] = useState(1),
    [pageSize, setPageSize] = useState(10),
    [sort, setSort] = useState("date"),
    [order, setOrder] = useState<"asc" | "desc">("desc");
  const r = useResource<Page<Event>>(
    `history/?q=${encodeURIComponent(q)}&page=${p}&page_size=${pageSize}&sort=${sort}&order=${order}`,
  );
  return (
    <>
      <p className="eyebrow">LAB STORE / AUDIT TRAIL</p>
      <h1>Transaction history</h1>
      <p className="muted">
        Receipts, quantity issues, returns, shortages, and repairs. All stock
        quantities are individual units. Catalog changes have quantity 0.
      </p>
      <section className="panel">
        <Search
          value={q}
          onChange={(x) => {
            setQ(x);
            setP(1);
          }}
          suggestScope="history"
          label="Search history"
          placeholder="Roll / employee ID, recipient name, item name, or shared barcode"
        />
        <ErrorBox message={r.error} />
        {r.data ? (
          <>
            <TableControls
              sort={sort}
              order={order}
              pageSize={pageSize}
              options={[
                { value: "date", label: "Date" },
                { value: "component", label: "Component" },
                { value: "action", label: "Action" },
                { value: "roll", label: "Roll / ID" },
                { value: "quantity", label: "Quantity" },
                { value: "staff", label: "Staff" },
              ]}
              onSort={(v) => { setSort(v); setP(1); }}
              onOrder={(v) => { setOrder(v); setP(1); }}
              onPageSize={(n) => { setPageSize(n); setP(1); }}
            />
            <Events events={r.data.results} />
            <Pager data={r.data} pageSize={pageSize} onPage={setP} onPageSize={(n) => { setPageSize(n); setP(1); }} />
          </>
        ) : (
          !r.error && <Loading />
        )}
      </section>
    </>
  );
}


function SendReminderButton({
  borrowingId,
  label = "Send reminder",
}: {
  borrowingId: number;
  label?: string;
}) {
  const { notice } = useContext(Auth);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const k = useRef(token());

  async function send() {
    setBusy(true);
    setErr("");
    try {
      const res = await api<{ detail: string }>(
        `borrowings/${borrowingId}/send-reminder/`,
        "POST",
        { token: k.current },
      );
      k.current = token();
      notice(res.detail || "Return reminder email sent.");
    } catch (e) {
      const msg = (e as Error).message;
      setErr(msg);
      notice(msg);
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      className="secondary small-action"
      disabled={busy}
      title={err || "Email a return reminder to this borrower"}
      onClick={() => void send()}
    >
      {busy ? "Sending…" : label}
    </button>
  );
}

function Borrowings({
  loans,
  onSelect,
}: {
  loans: Borrowing[];
  onSelect?: (b: Borrowing) => void;
}) {
  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            {(onSelect
              ? [
                  "Item / department",
                  "Borrower",
                  "Issued",
                  "Outstanding",
                  "Action",
                ]
              : [
                  "Borrower / issue date",
                  "Issued",
                  "Returned usable",
                  "Damaged",
                  "Missing",
                  "Outstanding",
                  "Status",
                ]
            ).map((x) => (
              <th key={x}>{x}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {loans.map((b) =>
            onSelect ? (
              <tr key={b.id}>
                <td>
                  {b.item}
                  <small>
                    {b.barcode} · {b.department_code}
                  </small>
                </td>
                <td>{b.roll}</td>
                <td>
                  {date(b.issued_at).replace(",", "")}
                  <small>
                    {b.quantity} {b.unit}
                  </small>
                </td>
                <td>{b.outstanding}</td>
                <td>
                  <div className="catalog-actions">
                    <a
                      href={`?borrowing_id=${b.id}`}
                      onClick={(e) => {
                        e.preventDefault();
                        onSelect(b);
                      }}
                    >
                      Record return
                    </a>
                    {!b.closed_at && <SendReminderButton borrowingId={b.id} />}
                  </div>
                </td>
              </tr>
            ) : (
              <tr key={b.id}>
                <td>
                  {b.roll}
                  <small>
                    {date(b.issued_at).replace(",", "")} · {b.staff}
                  </small>
                </td>
                <td>{b.quantity}</td>
                <td>{b.returned}</td>
                <td>{b.damaged}</td>
                <td>{b.missing}</td>
                <td>{b.outstanding}</td>
                <td>
                  {b.closed_at ? (
                    "Closed"
                  ) : (
                    <div className="catalog-actions">
                      <Link to={`/return/?borrowing_id=${b.id}`}>
                        Accept return
                      </Link>
                      <SendReminderButton borrowingId={b.id} />
                    </div>
                  )}
                </td>
              </tr>
            ),
          )}
          {!loans.length && (
            <tr>
              <td colSpan={onSelect ? 5 : 7} className="empty">
                {onSelect
                  ? "No open issues match. Closed issues cannot be returned again."
                  : "No loans for this item type."}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}


const PLACEHOLDER_IMAGE = "/static/portal/placeholder-component.svg";

function ImageLightbox({
  images,
  index,
  title,
  onClose,
  onChangeIndex,
}: {
  images: ItemImage[];
  index: number;
  title: string;
  onClose: () => void;
  onChangeIndex: (next: number) => void;
}) {
  if (!images.length || index < 0 || index >= images.length) return null;
  const current = images[index];
  return (
    <div
      className="image-lightbox"
      role="dialog"
      aria-modal="true"
      aria-label={`Images for ${title}`}
      onClick={onClose}
    >
      <div className="image-lightbox-card" onClick={(e) => e.stopPropagation()}>
        <img src={current.url} alt={current.label || title} />
        <div className="image-lightbox-bar">
          <div>
            <b>{current.label || `${title} — Photo ${index + 1}`}</b>
            <small className="muted" style={{ display: "block" }}>
              {index + 1} of {images.length}
              {current.uploaded_by ? ` · Uploaded by ${current.uploaded_by}` : ""}
            </small>
          </div>
          <div className="catalog-actions">
            {images.length > 1 && (
              <>
                <button
                  type="button"
                  className="secondary small-action"
                  onClick={() =>
                    onChangeIndex((index - 1 + images.length) % images.length)
                  }
                >
                  ← Prev
                </button>
                <button
                  type="button"
                  className="secondary small-action"
                  onClick={() => onChangeIndex((index + 1) % images.length)}
                >
                  Next →
                </button>
              </>
            )}
            <button type="button" className="secondary small-action" onClick={onClose}>
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function ItemImagesManager({
  itemTypeId,
  title,
  readOnly = false,
  onChanged,
}: {
  itemTypeId: number;
  title: string;
  readOnly?: boolean;
  onChanged?: () => void;
}) {
  const { notice } = useContext(Auth);
  const res = useResource<{ results: ItemImage[] }>(`item-types/${itemTypeId}/images/`);
  const [files, setFiles] = useState<File[]>([]);
  const [label, setLabel] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editLabel, setEditLabel] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const replaceInputRef = useRef<HTMLInputElement>(null);
  const replaceTargetRef = useRef<number | null>(null);

  const images = res.data?.results ?? [];

  async function uploadSelected(e: FormEvent) {
    e.preventDefault();
    if (!files.length) {
      setError("Choose one or more PNG, JPG, GIF, or WebP images.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const fd = new FormData();
      for (const f of files) fd.append("images", f);
      if (label.trim()) fd.append("label", label.trim());
      await apiForm(`item-types/${itemTypeId}/images/`, "POST", fd);
      setFiles([]);
      setLabel("");
      if (fileInputRef.current) fileInputRef.current.value = "";
      notice(`Uploaded ${files.length} image${files.length === 1 ? "" : "s"}.`);
      res.reload();
      onChanged?.();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleReplaceFile(file: File | undefined) {
    const imgId = replaceTargetRef.current;
    if (!file || imgId === null) return;
    setBusy(true);
    setError("");
    try {
      const fd = new FormData();
      fd.append("image", file);
      await apiForm(`item-types/${itemTypeId}/images/${imgId}/`, "PATCH", fd);
      notice("Image replaced.");
      res.reload();
      onChanged?.();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
      replaceTargetRef.current = null;
      if (replaceInputRef.current) replaceInputRef.current.value = "";
    }
  }

  async function saveLabel(imgId: number) {
    setBusy(true);
    setError("");
    try {
      await api(`item-types/${itemTypeId}/images/${imgId}/`, "PATCH", {
        label: editLabel.trim(),
      });
      setEditingId(null);
      notice("Image caption updated.");
      res.reload();
      onChanged?.();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function deleteImage(imgId: number) {
    setBusy(true);
    setError("");
    try {
      await api(`item-types/${itemTypeId}/images/${imgId}/`, "DELETE", {});
      setConfirmDeleteId(null);
      notice("Image deleted.");
      res.reload();
      onChanged?.();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel spares">
      <div className="heading">
        <div>
          <h2>Images</h2>
          <p className="muted">
            Shared photos for <b>{title}</b> across departments (e.g. with box, without box, front view).
          </p>
        </div>
        <span className="table-count">
          {images.length} photo{images.length === 1 ? "" : "s"}
        </span>
      </div>
      <ErrorBox message={error || res.error} />
      {!readOnly && (
        <form className="image-upload-bar" onSubmit={uploadSelected}>
          <label>
            Add image(s) (PNG, JPG, GIF, WebP · max 10 MB)
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/png,image/jpeg,image/webp,image/gif"
              disabled={busy}
              onChange={(e) => setFiles(Array.from(e.target.files ?? []))}
            />
          </label>
          <label>
            Label / caption (optional)
            <input
              type="text"
              placeholder="e.g. With box / Without box"
              maxLength={120}
              disabled={busy}
              value={label}
              onChange={(e) => setLabel(e.target.value)}
            />
          </label>
          <button type="submit" disabled={busy || !files.length}>
            {busy ? "Uploading…" : `Upload${files.length ? ` (${files.length})` : ""}`}
          </button>
        </form>
      )}
      <input
        ref={replaceInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        className="hidden"
        onChange={(e) => void handleReplaceFile(e.target.files?.[0])}
      />
      {images.length > 0 ? (
        <div className="images-grid">
          {images.map((img, idx) => (
            <article className="image-card" key={img.id}>
              <button
                type="button"
                className="image-card-preview"
                onClick={() => setLightboxIdx(idx)}
                aria-label={`View ${img.label || title}`}
              >
                <img src={img.url} alt={img.label || title} />
              </button>
              <div className="image-card-body">
                {editingId === img.id ? (
                  <div className="catalog-actions">
                    <input
                      type="text"
                      value={editLabel}
                      maxLength={120}
                      placeholder="Caption"
                      onChange={(e) => setEditLabel(e.target.value)}
                      style={{ flex: 1, minWidth: 100, padding: "4px 6px", fontSize: 11 }}
                    />
                    <button
                      type="button"
                      className="small-action"
                      disabled={busy}
                      onClick={() => void saveLabel(img.id)}
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      className="secondary small-action"
                      onClick={() => setEditingId(null)}
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <div className="image-card-meta">
                    <b>{img.label || `Photo ${idx + 1}`}</b>
                    <small>
                      {date(img.created_at)}
                      {img.uploaded_by ? ` · ${img.uploaded_by}` : ""}
                    </small>
                  </div>
                )}
                {!readOnly && editingId !== img.id && (
                  <div className="image-card-actions">
                    {confirmDeleteId === img.id ? (
                      <>
                        <small className="confirm-text">Are you sure?</small>
                        <button
                          type="button"
                          className="danger small-action"
                          disabled={busy}
                          onClick={() => void deleteImage(img.id)}
                        >
                          Delete
                        </button>
                        <button
                          type="button"
                          className="secondary small-action"
                          onClick={() => setConfirmDeleteId(null)}
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          className="secondary small-action"
                          disabled={busy}
                          onClick={() => {
                            replaceTargetRef.current = img.id;
                            replaceInputRef.current?.click();
                          }}
                        >
                          Replace
                        </button>
                        <button
                          type="button"
                          className="secondary small-action"
                          disabled={busy}
                          onClick={() => {
                            setEditingId(img.id);
                            setEditLabel(img.label);
                          }}
                        >
                          Label
                        </button>
                        <button
                          type="button"
                          className="danger small-action"
                          disabled={busy}
                          onClick={() => setConfirmDeleteId(img.id)}
                        >
                          Delete
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="image-placeholder-empty">
          <img src={PLACEHOLDER_IMAGE} alt="No photo uploaded yet" />
          <div>
            <b>No photos uploaded yet</b>
            <small className="muted" style={{ display: "block" }}>
              An abstract placeholder is shown in inventory and requester catalogs until you upload an image.
            </small>
          </div>
        </div>
      )}
      {lightboxIdx !== null && (
        <ImageLightbox
          images={images}
          index={lightboxIdx}
          title={title}
          onClose={() => setLightboxIdx(null)}
          onChangeIndex={setLightboxIdx}
        />
      )}
    </section>
  );
}

function DetailScreen({ id }: { id: string }) {
  const r = useResource<Detail>(`inventory/${id}/`);
  return (
    <>
      <Heading
        direct
        title={r.data?.name || "Item record"}
        eyebrow="ITEM TYPE / STOCK RECORD"
        description={
          r.data ? `${r.data.barcode} · ${r.data.department_title}` : undefined
        }
      >
        <Link className="button secondary" to={`/labels/?ids=${id}`}>
          Print shared barcode
        </Link>
      </Heading>
      <ErrorBox message={r.error} />
      {r.data ? (
        <>
          <section className="panel item-summary">
            <img
              src={`/api/portal/v1/barcodes/${id}.svg`}
              alt={r.data.barcode}
            />
            <dl>
              <dt>Available</dt>
              <dd>
                {r.data.available} {r.data.unit}
              </dd>
              <dt>Unavailable</dt>
              <dd>
                {r.data.blocked} {r.data.unit}
              </dd>
              <dt>Stock type</dt>
              <dd>{r.data.stock_type_display}</dd>
              <dt>Category</dt>
              <dd>
                {r.data.category
                  ? `${r.data.category}${r.data.sub_category ? ` → ${r.data.sub_category}` : ""}`
                  : "—"}
              </dd>
              <dt>Location</dt>
              <dd>{r.data.location}</dd>
            </dl>
          </section>
          {r.data.item_type_id && (
            <ItemImagesManager
              itemTypeId={r.data.item_type_id}
              title={r.data.name}
              onChanged={r.reload}
            />
          )}
          <section className="panel spares">
            <h2>Borrower history</h2>
            <Borrowings loans={r.data.borrowings} />
          </section>
          <section className="panel spares">
            <h2>Transaction history</h2>
            <Events events={r.data.events} />
          </section>
        </>
      ) : (
        !r.error && <Loading />
      )}
    </>
  );
}

function StockForm({ kind }: { kind: "receive" | "issue" | "repair" }) {
  const config = {
    receive: {
      title: "Receive stock",
      description:
        "Enter the count of individual pieces or units. Every receipt of the same item type uses the same barcode.",
      button: "Receive stock & print label",
    },
    issue: {
      title: "Issue items",
      description:
        "Scan the shared barcode once per piece or unit. Three scans of Keyboard issue three keyboards. Review quantities before confirming.",
      button: "Confirm issue",
    },
    repair: {
      title: "Release repaired stock",
      description:
        "Move a recorded quantity from unavailable stock back into available stock.",
      button: "Confirm repaired quantity",
    },
  }[kind];
  return (
    <div className="narrow">
      <p className="eyebrow">LAB STORE / STOCK OPERATIONS</p>
      <h1>{config.title}</h1>
      <p className="muted">{config.description}</p>
      <DynamicForm
        kind={kind}
        endpoint={`stock/${kind}/`}
        submit={config.button}
        cancelTo="/"
        onSuccess={(result) =>
          href(
            kind === "receive" ? `/labels/?ids=${(result as Stock).id}` : "/",
          )
        }
      />
    </div>
  );
}

function ReturnScreen() {
  const [code, setCode] = useState(""),
    [roll, setRoll] = useState(""),
    [filter, setFilter] = useState(""),
    [p, setP] = useState(1),
    [selected, setSelected] = useState<Borrowing | null>(null);
  const [pageSize, setPageSize] = useState(10),
    [sort, setSort] = useState("issued_at"),
    [order, setOrder] = useState<"asc" | "desc">("desc");
  const r = useResource<Page<Borrowing>>(
    `borrowings/?${filter}&page=${p}&page_size=${pageSize}&sort=${sort}&order=${order}`,
  );
  useEffect(() => {
    const id = new URLSearchParams(location.search).get("borrowing_id");
    if (id && /^\d+$/.test(id))
      api<Borrowing>(`borrowings/${id}/`)
        .then(setSelected)
        .catch(() => {});
  }, []);
  return (
    <>
      <Heading
        title="Accept return"
        eyebrow="STOCK OPERATIONS / RETURNS"
        description="Find the borrower’s issue using the common barcode and roll number."
      />
      <section className="panel">
        <form
          className="search"
          onSubmit={(e) => {
            e.preventDefault();
            setFilter(
              `code=${encodeURIComponent(code)}&roll=${encodeURIComponent(roll)}`,
            );
            setP(1);
          }}
        >
          <input
            name="code"
            aria-label="Shared barcode"
            placeholder="Shared barcode TYP-000001"
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
          <input
            name="roll"
            aria-label="Borrower roll number"
            placeholder="Student roll / employee ID"
            value={roll}
            onChange={(e) => setRoll(e.target.value)}
          />
          <button>Find open issues</button>
        </form>
        <div className="return-bridge-wrap">
          <MobileScannerBridge
            mode="return"
            onScan={(barcode) => {
              setCode(barcode);
              setFilter(
                `code=${encodeURIComponent(barcode)}&roll=${encodeURIComponent(roll)}`,
              );
              setP(1);
            }}
          />
        </div>
        <ErrorBox message={r.error} />
        {r.data ? (
          <>
            <TableControls
              sort={sort}
              order={order}
              pageSize={pageSize}
              options={[
                { value: "issued_at", label: "Issued date" },
                { value: "due_date", label: "Due date" },
                { value: "component", label: "Component" },
                { value: "roll", label: "Roll / ID" },
                { value: "quantity", label: "Quantity" },
                { value: "department", label: "Department" },
              ]}
              onSort={(v) => { setSort(v); setP(1); }}
              onOrder={(v) => { setOrder(v); setP(1); }}
              onPageSize={(n) => { setPageSize(n); setP(1); }}
            />
            <Borrowings loans={r.data.results} onSelect={setSelected} />
            <Pager data={r.data} pageSize={pageSize} onPage={setP} onPageSize={(n) => { setPageSize(n); setP(1); }} />
          </>
        ) : (
          !r.error && <Loading />
        )}
      </section>
      {selected && (
        <DynamicForm
          className="panel form-panel narrow"
          key={selected.id}
          kind="return"
          endpoint="stock/return/"
          initial={{
            borrowing_id: selected.id,
            received: selected.outstanding,
          }}
          submit="Record received quantity"
          intro={
            <>
              <h2>
                {selected.item} · {selected.roll}
              </h2>
              <p>
                {selected.outstanding} units outstanding on issue #{selected.id}
                . Usable returns become available immediately. Uncheck “Close”
                to accept a partial return and keep the remainder on loan.
              </p>
            </>
          }
          onSuccess={() => {
            setSelected(null);
            r.reload();
          }}
        />
      )}
    </>
  );
}

function LabelsScreen() {
  const ids = new URLSearchParams(location.search).get("ids") || "";
  const r = useResource<Stock[]>(`labels/?ids=${encodeURIComponent(ids)}`);
  return (
    <>
      <div className="heading no-print">
        <div>
          <h1>Shared item-type labels</h1>
          <p className="muted">
            Print one label and use it for every piece or unit of that item
            type. One scan adds one unit.
          </p>
        </div>
        <button onClick={() => window.print()}>Print labels</button>
      </div>
      <ErrorBox message={r.error} />
      <div className="labels">
        {r.data?.map((c) => (
          <article key={c.id} className="label">
            <small>IIT BHILAI · LAB INVENTORY</small>
            <b>{c.name}</b>
            <img src={`/api/portal/v1/barcodes/${c.id}.svg`} alt={c.barcode} />
            <strong>{c.barcode}</strong>
            <span>1 scan = 1 individual unit</span>
            <small>
              Common across departments · select the issuing department
            </small>
          </article>
        ))}
        {r.data && !r.data.length && <p>No permitted stock selected.</p>}
      </div>
    </>
  );
}

function CartScreen() {
  const r = useResource<Cart>("cart/");
  const { notice, refreshCart } = useContext(Auth);
  const [drafts, setDrafts] = useState<Record<number, number>>({}),
    [states, setStates] = useState<Record<number, string>>({}),
    [error, setError] = useState(""),
    [notes, setNotes] = useState(""),
    [due, setDue] = useState(""),
    [busy, setBusy] = useState(false);
  const timers = useRef<Record<number, ReturnType<typeof setTimeout>>>({}),
    versions = useRef<Record<number, number>>({}),
    queue = useRef(Promise.resolve()),
    cartRevision = useRef<string | null>(null);
  useEffect(() => {
    if (r.data) cartRevision.current = r.data.revision;
  }, [r.data]);
  useEffect(
    () => () => {
      Object.values(timers.current).forEach(clearTimeout);
    },
    [],
  );
  const pending = Object.values(states).some((s) => s !== "Saved");
  useEffect(() => {
    const f = (e: BeforeUnloadEvent) => {
      if (pending) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", f);
    return () => window.removeEventListener("beforeunload", f);
  }, [pending]);
  function update(id: number, quantity: number, max: number) {
    setDrafts((v) => ({ ...v, [id]: quantity }));
    clearTimeout(timers.current[id]);
    const version = (versions.current[id] || 0) + 1;
    versions.current[id] = version;
    if (!quantityValid(quantity, max)) {
      setStates((v) => ({ ...v, [id]: "Enter an available quantity." }));
      return;
    }
    setStates((v) => ({ ...v, [id]: "Saving…" }));
    const key = token();
    timers.current[id] = setTimeout(() => {
      queue.current = queue.current
        .catch(() => {})
        .then(async () => {
          try {
            const saved = await api<{ revision: string }>(
              `cart/${id}/`,
              "PATCH",
              { quantity, token: key },
            );
            cartRevision.current = saved.revision;
            if (versions.current[id] === version)
              setStates((v) => ({ ...v, [id]: "Saved" }));
            await refreshCart();
          } catch (e) {
            if (versions.current[id] === version)
              setStates((v) => ({ ...v, [id]: (e as Error).message }));
          }
        });
    }, 350);
  }
  async function remove(id: number) {
    setBusy(true);
    setError("");
    try {
      await api(`cart/${id}/`, "DELETE", { token: token() });
      setStates((v) => {
        const n = { ...v };
        delete n[id];
        return n;
      });
      r.reload();
      await refreshCart();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const cartHasReturnable = Boolean(
    r.data?.lines.some((l) => l.item.stock_type === "reusable"),
  );
  async function checkout() {
    if (!cartRevision.current) return;
    if (cartHasReturnable && !due.trim()) {
      setError("Expected return date is required for returnable items.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await api("cart/checkout/", "POST", {
        revision: cartRevision.current,
        notes,
        expected_return_date: due || null,
      });
      await refreshCart();
      notice("Department requests submitted.");
      href("/requester/requests/");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Heading
        direct
        title="My cart"
        eyebrow="REQUESTER / CART"
        description="Choose individual quantities by item type and department."
      >
        <Link className="button secondary" to="/requester/">
          Continue browsing
        </Link>
      </Heading>
      <div className="callout">
        Your cart is saved to your account and does not reserve stock. One
        quantity means one piece or unit, including LEDs, keyboards, and
        monitors. Items from different departments are submitted as separate
        requests to their respective staff.
      </div>
      <ErrorBox message={error || r.error} />
      {r.data ? (
        <>
          <section className="panel">
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    {[
                      "Item / department",
                      "Shared barcode",
                      "Individual quantity",
                      "Stock check",
                      "",
                    ].map((x) => (
                      <th key={x}>{x}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {r.data.lines.map((l) => {
                    const quantity = drafts[l.id] ?? l.quantity,
                      status = states[l.id] || "Saved";
                    return (
                      <tr key={l.id}>
                        <td>
                          <b>{l.item.name}</b>
                          <small>
                            {l.item.department_code} · {l.item.unit}
                          </small>
                        </td>
                        <td data-cart-barcodes className="mono">
                          {l.item.barcode}
                        </td>
                        <td>
                          <form
                            className="cart-update"
                            onSubmit={(e) => e.preventDefault()}
                          >
                            <label
                              className="sr-only"
                              htmlFor={`cart-quantity-${l.id}`}
                            >
                              Quantity for {l.item.name}
                            </label>
                            <input
                              id={`cart-quantity-${l.id}`}
                              type="number"
                              min={1}
                              max={l.item.available}
                              value={Number.isNaN(quantity) ? "" : quantity}
                              disabled={busy}
                              onChange={(e) =>
                                update(
                                  l.id,
                                  e.target.valueAsNumber,
                                  l.item.available,
                                )
                              }
                            />
                            <span
                              className="save-status"
                              role="status"
                              aria-live="polite"
                            >
                              {status}
                            </span>
                            {status !== "Saved" && status !== "Saving…" && (
                              <button
                                type="button"
                                className="secondary"
                                onClick={() =>
                                  update(l.id, quantity, l.item.available)
                                }
                              >
                                Retry save
                              </button>
                            )}
                          </form>
                        </td>
                        <td data-stock-check>
                          <Badge item={l.item} />
                          {quantity > l.item.available && (
                            <span className="shortage" role="status">
                              Stock changed. Reduce the quantity.
                            </span>
                          )}
                        </td>
                        <td>
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              void remove(l.id);
                            }}
                          >
                            <button
                              className="danger"
                              disabled={busy || pending}
                            >
                              Remove
                            </button>
                          </form>
                        </td>
                      </tr>
                    );
                  })}
                  {!r.data.lines.length && (
                    <tr>
                      <td colSpan={5} className="empty">
                        Your cart is empty. Browse item types to add something.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
          {!!r.data.lines.length && (
            <section className="panel form-panel narrow" data-cart-checkout>
              <h2>Submit cart as a request</h2>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void checkout();
                }}
              >
                <p>
                  <label htmlFor="checkout-due">
                    {cartHasReturnable
                      ? "Expected return date (required for returnable items):"
                      : "Expected return date (optional):"}
                  </label>
                  <input
                    id="checkout-due"
                    type="date"
                    required={cartHasReturnable}
                    min={new Date().toISOString().slice(0, 10)}
                    value={due}
                    onChange={(e) => setDue(e.target.value)}
                  />
                </p>
                <p>
                  <label htmlFor="checkout-notes">Purpose / notes:</label>
                  <textarea
                    id="checkout-notes"
                    rows={3}
                    maxLength={400}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                  />
                </p>
                <div data-cart-warning>
                  {r.data.lines.some(
                    (l) =>
                      !quantityValid(
                        drafts[l.id] ?? l.quantity,
                        l.item.available,
                      ),
                  ) && (
                    <p className="shortage">
                      Adjust quantities or remove unavailable stock before
                      submitting.
                    </p>
                  )}
                </div>
                <button
                  disabled={
                    busy ||
                    pending ||
                    r.data.lines.some(
                      (l) =>
                        !quantityValid(
                          drafts[l.id] ?? l.quantity,
                          l.item.available,
                        ),
                    )
                  }
                >
                  {pending
                    ? "Waiting for quantity saves…"
                    : busy
                      ? "Submitting…"
                      : "Submit cart request"}
                </button>
              </form>
            </section>
          )}
        </>
      ) : (
        !r.error && <Loading />
      )}
    </>
  );
}

function CustomRequestScreen() {
  const r = useResource<{
    fields: Field[];
    items?: { id: number; stock_type: string; name: string; barcode: string; department_code: string }[];
  }>("schemas/request-line/");
  const [lines, setLines] = useState(
      Array.from({ length: 3 }, () => ({ component: "", quantity: 1 })),
    ),
    [notes, setNotes] = useState(""),
    [due, setDue] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const key = useRef(token());
  const { notice } = useContext(Auth);
  const hasReturnable = lines.some((l) => {
    if (!l.component) return false;
    const meta = r.data?.items?.find((it) => it.id === Number(l.component));
    return meta?.stock_type === "reusable";
  });
  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (hasReturnable && !due.trim()) {
      setError("Expected return date is required for returnable items.");
      return;
    }
    setBusy(true);
    try {
      await api("requests/", "POST", {
        token: key.current,
        notes,
        expected_return_date: due || null,
        lines: lines
          .filter((l) => l.component)
          .map((l) => ({
            component: Number(l.component),
            quantity: l.quantity,
          })),
      });
      notice("Requests submitted to the selected departments.");
      href("/requester/requests/");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="narrow">
      <p className="eyebrow">REQUESTER / NEW REQUEST</p>
      <h1>Request lab items</h1>
      <p className="muted">
        Select item types from any department and enter the individual
        quantities needed. One LED is one piece; one keyboard is one unit.
      </p>
      <section className="panel form-panel">
        <ErrorBox message={error || r.error} />
        <form onSubmit={submit}>
          <fieldset className="form-fields" disabled={busy}>
            <div id="request-lines">
              {lines.map((l, i) => (
                <fieldset className="request-line" key={i}>
                  <legend>Item {i + 1}</legend>
                  <p>
                    <label htmlFor={`request-item-${i}`}>Item:</label>
                    <select
                      id={`request-item-${i}`}
                      aria-label={`Item ${i + 1}`}
                      value={l.component}
                      onChange={(e) =>
                        setLines((v) =>
                          v.map((x, j) =>
                            i === j ? { ...x, component: e.target.value } : x,
                          ),
                        )
                      }
                    >
                      {r.data?.fields
                        .find((f) => f.name === "item")
                        ?.choices.map(([v, label]) => (
                          <option key={v} value={v}>
                            {v ? label.replace(/\s*·\s*\d+\s+[^·]+$/, "") : label}
                          </option>
                        ))}
                    </select>
                  </p>
                  <p>
                    <label htmlFor={`request-quantity-${i}`}>Quantity:</label>
                    <input
                      id={`request-quantity-${i}`}
                      aria-label={`Quantity ${i + 1}`}
                      type="number"
                      min={1}
                      max={1000000}
                      value={l.quantity}
                      onChange={(e) =>
                        setLines((v) =>
                          v.map((x, j) =>
                            j === i
                              ? { ...x, quantity: Number(e.target.value) }
                              : x,
                          ),
                        )
                      }
                    />
                  </p>
                </fieldset>
              ))}
            </div>
            <button
              type="button"
              className="secondary"
              disabled={lines.length >= 10}
              onClick={() =>
                setLines((v) => [...v, { component: "", quantity: 1 }])
              }
            >
              + Add another item
            </button>
            <p className="muted request-help">
              Leave unused rows blank. Each shared barcode identifies an item
              type; quantity counts individual units. Requests do not reserve
              stock. Items from different departments are split into separate
              requests for each department.
            </p>
            <p>
              <label htmlFor="request-due">
                {hasReturnable
                  ? "Expected return date (required for returnable items):"
                  : "Expected return date (optional):"}
              </label>
              <input
                id="request-due"
                type="date"
                required={hasReturnable}
                min={new Date().toISOString().slice(0, 10)}
                value={due}
                onChange={(e) => setDue(e.target.value)}
              />
            </p>
            <p>
              <label htmlFor="request-notes">Purpose / notes:</label>
              <textarea
                id="request-notes"
                rows={3}
                maxLength={400}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </p>
          </fieldset>
          <button disabled={busy}>Submit request</button>
          <Link className="cancel" to="/requester/">
            Cancel
          </Link>
        </form>
      </section>
    </div>
  );
}

function RequestsScreen() {
  const { user, notice } = useContext(Auth);
  const staff = user?.role !== "requester";
  const isDeptAdmin = user?.role === "dept_admin";
  const canHandle = staff && !isDeptAdmin;
  const sp = new URLSearchParams(location.search);
  const [status, setStatus] = useState(sp.get("status") || (staff ? "pending" : "all")),
    [q, setQ] = useState(sp.get("q") || ""),
    [p, setP] = useState(1),
    [pageSize, setPageSize] = useState(10),
    [sort, setSort] = useState("date"),
    [order, setOrder] = useState<"asc" | "desc">("desc"),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const r = useResource<Page<Requisition> & { pending_count?: number }>(
    `requests/?status=${status}&q=${encodeURIComponent(q)}&page=${p}&page_size=${pageSize}&sort=${sort}&order=${order}`,
  );
  const allKey = useRef(token());
  async function cancelAll() {
    setBusy(true);
    setError("");
    try {
      await api("requests/cancel-all/", "POST", { token: allKey.current });
      allKey.current = token();
      r.reload();
      notice("All pending requests cancelled. History is retained.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      {staff ? (
        <>
          <p className="eyebrow">LAB STORE / REQUEST QUEUE</p>
          <h1>Item requests</h1>
          <p className="muted">
            {isDeptAdmin
              ? "View pending and historical item requests for your department. Department Admin accounts have view-only access."
              : "Issue the remaining quantities together, or reject a request. Cancelled units are excluded. Stock is checked again before issue."}
          </p>
          <Search
            className="search panel"
            value={q}
            suggestScope="requests"
            label="Search requests"
            placeholder="Requester name, roll number, or email"
            onChange={(v) => {
              setQ(v);
              setP(1);
            }}
          >
            <select
              aria-label="Request status"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setP(1);
              }}
            >
              {["pending", "fulfilled", "rejected", "cancelled", "all"].map(
                (v) => (
                  <option key={v} value={v}>
                    {statusLabel(v)}
                  </option>
                ),
              )}
            </select>
          </Search>
        </>
      ) : (
        <>
          <Heading
            title="My requests"
            eyebrow="REQUESTER / MY REQUESTS"
            description="Track your submitted requests and staff decisions."
          >
            {!!r.data?.pending_count && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void cancelAll();
                }}
              >
                <button className="danger" disabled={busy}>
                  Cancel all pending requests ({r.data.pending_count})
                </button>
              </form>
            )}
            <Link className="button" to="/requester/request/new/">
              + Create a request
            </Link>
          </Heading>
          {!!r.data?.pending_count && (
            <p className="muted">
              Cancel all applies to your pending requests across every page.
            </p>
          )}
        </>
      )}
      <ErrorBox message={error || r.error} />
      {r.data ? (
        <>
          {r.data.results.map((req) => (
            <RequestCard
              key={req.id}
              request={req}
              staff={staff}
              canHandle={canHandle}
              isDeptAdmin={isDeptAdmin}
              reload={r.reload}
            />
          ))}
          {!r.data.count && (
            <section className="panel empty">
              {staff
                ? "No requests match this filter."
                : "No requests yet. Select an in-stock item to get started."}
            </section>
          )}
          <TableControls
            sort={sort}
            order={order}
            pageSize={pageSize}
            options={[
              { value: "date", label: "Date" },
              { value: "status", label: "Status" },
              { value: "requester", label: "Requester" },
              { value: "roll", label: "Roll / ID" },
              { value: "department", label: "Department" },
            ]}
            onSort={(v) => { setSort(v); setP(1); }}
            onOrder={(v) => { setOrder(v); setP(1); }}
            onPageSize={(n) => { setPageSize(n); setP(1); }}
          />
          <Pager data={r.data} pageSize={pageSize} onPage={setP} onPageSize={(n) => { setPageSize(n); setP(1); }} />
        </>
      ) : (
        !r.error && <Loading />
      )}
    </>
  );
}

function RequestCard({
  request: r,
  staff,
  canHandle,
  isDeptAdmin,
  reload,
}: {
  request: Requisition;
  staff: boolean;
  canHandle: boolean;
  isDeptAdmin: boolean;
  reload: () => void;
}) {
  const [quantities, setQuantities] = useState<Record<number, number>>({}),
    [notes, setNotes] = useState(""),
    [due, setDue] = useState(r.expected_return_date || ""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const keys = useRef({ cancel: token(), "cancel-units": token() });
  const { notice } = useContext(Auth);
  async function act(
    action: "handle" | "cancel" | "cancel-units",
    decision?: string,
  ) {
    if (action === "handle" && decision === "fulfill" && r.has_returnable && !due.trim()) {
      setError("Expected return date is required when issuing returnable items.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const body =
        action === "handle"
          ? { decision, staff_notes: notes, expected_return_date: due }
          : action === "cancel"
            ? { token: keys.current.cancel }
            : {
                token: keys.current["cancel-units"],
                ...Object.fromEntries(
                  Object.entries(quantities).map(([id, n]) => [
                    "line_" + id,
                    n,
                  ]),
                ),
              };
      await api(`requests/${r.id}/${action}/`, "POST", body);
      notice("Request updated.");
      reload();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel spares">
      <div className="heading">
        <div>
          <h2>
            {r.reference} <small>{r.department}</small>
            <span
              className={`badge ${r.status === "pending" ? "incomplete" : r.status === "cancelled" ? "cancelled" : r.status === "rejected" ? "damaged" : "available"}`}
            >
              {r.status_display}
            </span>
          </h2>
          {staff ? (
            <>
              <p>
                <b>
                  {r.requester.name} · {r.requester.roll}
                </b>
                <small>
                  {r.requester.branch} · {r.requester.course}
                  {r.requester.specialization
                    ? ` / ${r.requester.specialization}`
                    : ""}{" "}
                  · {r.requester.email}
                  {r.requester.contact_number
                    ? ` · ${r.requester.contact_number}`
                    : ""}
                </small>
              </p>
              <small>Requested {date(r.created_at)} IST</small>
            </>
          ) : (
            <small>Submitted {date(r.created_at)} IST</small>
          )}
        </div>
        {!staff && r.status === "pending" && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void act("cancel");
            }}
          >
            <button className="danger" disabled={busy}>
              Cancel request
            </button>
          </form>
        )}
      </div>
      <ErrorBox message={error} />
      {r.notes && <p>{r.notes}</p>}
      {r.expected_return_date && (
        <p className="muted">
          Requested return date: <b>{r.expected_return_date}</b>
        </p>
      )}
      {r.lines.some((l) => l.remaining > 0) && (
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                {[
                  "Item / department",
                  "Shared barcode",
                  "Originally requested",
                  "Cancelled",
                  "Remaining quantity",
                  staff ? "Current available" : "Stock status",
                ].map((x) => (
                  <th key={x}>{x}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {r.lines
                .filter((l) => l.remaining > 0)
                .map((l) => (
                  <tr key={l.id}>
                    <td>
                      {l.item}
                      <small>{l.department_code}</small>
                    </td>
                    <td className="mono">{l.barcode}</td>
                    <td>
                      {l.quantity} {l.unit}
                    </td>
                    <td>
                      {l.cancelled} {l.unit}
                    </td>
                    <td>
                      <b>
                        {l.remaining} {l.unit}
                      </b>
                    </td>
                    <td>
                      {staff ? (
                        <>
                          {l.available} {l.unit}
                        </>
                      ) : (
                        <span
                          className={`badge ${l.available === 0 ? "unavailable" : l.available < 10 ? "incomplete" : "available"}`}
                        >
                          {l.available === 0 ? "Out of stock" : l.available < 10 ? "Few stocks" : "In stock"}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      )}
      {!staff && r.status === "pending" && (
        <details className="unit-cancellation">
          <summary>Cancel units from this request</summary>
          <div className="form-panel">
            <p className="muted">
              Enter the number of units to cancel for each item. Leave other
              items at zero. The rest of your request stays pending.
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void act("cancel-units");
              }}
            >
              {r.lines
                .filter((l) => l.remaining > 0)
                .map((l) => (
                  <p key={l.id}>
                    <label htmlFor={`cancel-${l.id}`}>
                      {l.item} ({l.department_code || "Lab store"}):
                    </label>
                    <input
                      id={`cancel-${l.id}`}
                      aria-label={`Cancel units of ${l.item}`}
                      type="number"
                      min={0}
                      max={l.remaining}
                      value={quantities[l.id] || 0}
                      onChange={(e) =>
                        setQuantities((v) => ({
                          ...v,
                          [l.id]: Number(e.target.value),
                        }))
                      }
                    />
                    <span className="helptext">
                      {l.remaining} {l.unit} remaining. Enter how many to
                      cancel.
                    </span>
                  </p>
                ))}
              <button
                className="danger"
                disabled={busy || !Object.values(quantities).some((x) => x > 0)}
              >
                Cancel selected units
              </button>
            </form>
          </div>
        </details>
      )}
      {!!r.cancellations.length && (
        <div className="cancellation-history">
          <h3>Cancellation history</h3>
          <ul>
            {r.cancellations.map((c) => (
              <li key={c.id}>
                {date(c.date)} IST · {c.user} cancelled{" "}
                {c.lines
                  .map((l) => `${l.quantity} ${l.unit} of ${l.item}`)
                  .join(", ")}
                .
              </li>
            ))}
          </ul>
        </div>
      )}
      {canHandle && r.status === "pending" ? (
        <form className="handle-request" onSubmit={(e) => e.preventDefault()}>
          <input type="hidden" value="" readOnly />
          <div>
            <label htmlFor={`due-${r.id}`}>
              {r.has_returnable
                ? "Expected return date (required for returnable items)"
                : "Expected return date (optional for consumables)"}
            </label>
            <input
              id={`due-${r.id}`}
              type="date"
              required={Boolean(r.has_returnable)}
              value={due}
              onChange={(e) => setDue(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor={`notes-${r.id}`}>Staff notes</label>
            <input
              id={`notes-${r.id}`}
              maxLength={400}
              placeholder="Optional issue / rejection notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
          <div className="actions">
            <button disabled={busy} onClick={() => act("handle", "fulfill")}>
              Issue requested items
            </button>
            <button
              className="danger"
              disabled={busy}
              onClick={() => act("handle", "reject")}
            >
              Reject request
            </button>
          </div>
        </form>
      ) : isDeptAdmin && r.status === "pending" ? (
        <p className="muted">
          Pending department staff action (view-only for Department Admin).
        </p>
      ) : r.status === "cancelled" ? (
        <p className="muted">
          {staff ? "Cancelled by requester" : "Cancelled by you"} on{" "}
          {date(r.cancelled_at)} IST
        </p>
      ) : r.handled_at ? (
        <p className="muted">
          {r.status_display}
          {staff ? ` by ${r.handled_by}` : ""} on {date(r.handled_at)} IST
          {r.staff_notes ? ` · ${r.staff_notes}` : ""}
        </p>
      ) : null}
    </section>
  );
}

const kindLabels: Record<string, string> = {
  component: "Item types",
  department: "Departments",
  category: "Categories",
  recipient: "Recipients",
  course: "Courses",
  branch: "Branches",
  specialization: "Specializations",
};
function AcademicSections({ data, onReload }: { data: CatalogOverview; onReload: () => void }) {
  return (
    <>
      {[
        {
          kind: "course",
          title: "Courses",
          description:
            "Manage the courses available to requesters and students.",
          heads: ["Course", "Status", ""],
          empty: "Add a course so students can select it during signup.",
          rows: (data.courses || []).map((c) => ({
            id: c.id,
            cells: [c.name, c.active ? "Active" : "Inactive"],
          })),
        },
        {
          kind: "specialization",
          title: "Specializations",
          description:
            "Each specialization belongs to one course. Selection is optional for students.",
          heads: ["Course", "Specialization", "Status", ""],
          empty: "No specializations configured.",
          rows: (data.specializations || []).map((c) => ({
            id: c.id,
            cells: [c.course, c.name, c.active ? "Active" : "Inactive"],
          })),
        },
        {
          kind: "branch",
          title: "Academic branches / disciplines",
          description:
            "Student branches are listed separately from inventory-owning departments.",
          heads: ["Branch", "Offering department", "Status", ""],
          empty: "Add academic branches for requester signup.",
          rows: (data.branches || []).map((c) => ({
            id: c.id,
            cells: [c.name, c.department, c.active ? "Active" : "Inactive"],
          })),
        },
      ].map((group) => (
        <section className="panel spares" key={group.kind}>
          <div className="heading">
            <div>
              <h2>{group.title}</h2>
              <p className="muted">{group.description}</p>
            </div>
            <Link
              className="button secondary"
              to={`/accounts/superadmin/education/${group.kind}/new/`}
            >
              + Add {group.kind}
            </Link>
          </div>
          <ClientPaged
            items={group.rows}
            defaultSort="col0"
            sortOptions={group.heads
              .filter(Boolean)
              .map((h, i) => ({
                value: `col${i}`,
                label: h,
                get: (row: { id: number; cells: string[] }) => row.cells[i] || "",
              }))}
          >
            {(slice) => (
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      {group.heads.map((h, i) => (
                        <th key={i}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {slice.map((row) => (
                      <tr key={row.id}>
                        {row.cells.map((value, i) => (
                          <td key={i}>{value}</td>
                        ))}
                        <td>
                          <div className="catalog-actions">
                            <Link
                              to={`/accounts/superadmin/education/${group.kind}/${row.id}/`}
                            >
                              Edit
                            </Link>
                            <SoftDeleteAction
                              kind={group.kind as "course" | "branch" | "specialization"}
                              id={row.id}
                              label={String(row.cells[group.kind === "specialization" ? 1 : 0])}
                              onDone={onReload}
                            />
                          </div>
                        </td>
                      </tr>
                    ))}
                    {!group.rows.length && (
                      <tr>
                        <td colSpan={group.heads.length} className="empty">
                          {group.empty}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </ClientPaged>
        </section>
      ))}
    </>
  );
}
function SoftDeleteAction({
  kind,
  id,
  label,
  notes = "",
  onDone,
}: {
  kind: "item-type" | "department" | "category" | "sub-category" | "course" | "branch" | "specialization" | "staff" | "requester";
  id: number;
  label: string;
  notes?: string;
  onDone: () => void;
}) {
  const { notice } = useContext(Auth);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const actionKey = useRef(token());
  const displayKind =
    kind === "item-type"
      ? "Item type"
      : kind === "sub-category"
        ? "Sub category"
        : kind.charAt(0).toUpperCase() + kind.slice(1);
  async function remove() {
    setBusy(true);
    setError("");
    try {
      if (kind === "staff") {
        await api(`staff/${id}/delete/`, "POST", {
          token: actionKey.current,
          notes,
        });
      } else if (kind === "requester") {
        await api(`requesters/${id}/delete/`, "POST", {
          token: actionKey.current,
          notes,
        });
      } else {
        await api(`catalog/${kind}/${id}/`, "DELETE", {
          token: actionKey.current,
        });
      }
      actionKey.current = token();
      setConfirming(false);
      notice(`${displayKind} "${label}" deleted.`);
      onDone();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <span className="inline-confirm">
      {confirming ? (
        <span className="confirm-prompt" role="alertdialog" aria-label={`Confirm delete ${label}`}>
          <small className="confirm-text">Are you sure? This can&apos;t be undone.</small>
          <button
            type="button"
            className="danger small-action"
            disabled={busy}
            onClick={remove}
          >
            {busy ? "Deleting…" : "Yes, delete"}
          </button>
          <button
            type="button"
            className="secondary small-action"
            disabled={busy}
            onClick={() => {
              setConfirming(false);
              setError("");
            }}
          >
            Cancel
          </button>
        </span>
      ) : (
        <button
          type="button"
          className="danger small-action"
          onClick={() => setConfirming(true)}
        >
          Delete
        </button>
      )}
      {error && <small className="shortage">{error}</small>}
    </span>
  );
}

function RestoreAction({
  kind,
  id,
  label,
  onDone,
}: {
  kind: "item-type" | "department";
  id: number;
  label: string;
  onDone: () => void;
}) {
  const { notice } = useContext(Auth);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const actionKey = useRef(token());
  async function restore() {
    setBusy(true);
    setError("");
    try {
      await api(`catalog/${kind}/${id}/restore/`, "POST", {
        token: actionKey.current,
      });
      actionKey.current = token();
      notice(
        kind === "department"
          ? `Department "${label}" restored.`
          : `Item type "${label}" restored.`,
      );
      onDone();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <span className="inline-confirm">
      <button
        type="button"
        className="secondary small-action"
        disabled={busy}
        onClick={restore}
      >
        {busy ? "Restoring…" : "Restore"}
      </button>
      {error && <small className="shortage">{error}</small>}
    </span>
  );
}

function CatalogScreen({ academic = false }: { academic?: boolean }) {
  const { user } = useContext(Auth);
  const [q, setQ] = useState(
      new URLSearchParams(location.search).get("q") || "",
    ),
    [p, setP] = useState(1),
    [recSize, setRecSize] = useState(10),
    [recSort, setRecSort] = useState("identifier"),
    [recOrder, setRecOrder] = useState<"asc" | "desc">("asc");
  const r = useResource<CatalogOverview>(
    `catalog-overview/?q=${encodeURIComponent(q)}&page=${p}&page_size=${recSize}&sort=${recSort}&order=${recOrder}`,
  );
  if (academic) return <AdminScreen />;
  return (
    <>
      <Heading
        title="Catalog & recipients"
        eyebrow="LAB STORE / CATALOG"
        description="Organize components by department and category, set stock alerts, and register borrowers."
      >
        <Link className="button secondary" to="/catalog/component/new/">
          + Component
        </Link>
        <Link className="button" to="/catalog/recipient/new/">
          + Recipient
        </Link>
      </Heading>
      <ErrorBox message={r.error} />
      {r.data ? (
        <>
          <section className="panel spares">
            <h2>Components & stock alerts</h2>
            <ClientPaged
              items={r.data.summary}
              defaultSort="name"
              sortOptions={[
                { value: "name", label: "Component", get: (c) => c.name },
                { value: "department", label: "Department", get: (c) => c.department_code },
                { value: "category", label: "Category", get: (c) => c.category || "" },
                { value: "stock_type", label: "Stock type", get: (c) => c.stock_type_display || "" },
                { value: "available", label: "Available", get: (c) => c.available },
                { value: "issued", label: "On loan", get: (c) => c.issued },
                { value: "blocked", label: "Unavailable", get: (c) => c.blocked },
              ]}
            >
              {(summarySlice) => (
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    {[
                      "Component",
                      "Stock type",
                      "Available",
                      "On loan",
                      "Unavailable units",
                      "Minimum / alert",
                      "Settings",
                    ].map((x) => (
                      <th key={x}>{x}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {summarySlice.map((c) => (
                    <tr key={c.id}>
                      <td>
                        {c.name}
                        <small>
                          {c.department_code} · {c.category || "Uncategorized"}
                        </small>
                      </td>
                      <td>
                        {c.stock_type_display}
                        <small>Unit: {c.unit}</small>
                      </td>
                      <td>{c.available}</td>
                      <td>{c.issued}</td>
                      <td>{c.blocked}</td>
                      <td>
                        {c.minimum_stock_level}
                        {c.low_stock && (
                          <>
                            {" "}
                            <span className="badge incomplete">Low stock</span>
                          </>
                        )}
                      </td>
                      <td>
                        <Link to={`/catalog/component/${c.id}/`}>Edit</Link>
                      </td>
                    </tr>
                  ))}
                  {!summarySlice.length && (
                    <tr>
                      <td colSpan={7} className="empty">
                        No components registered.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
              )}
            </ClientPaged>
          </section>
          <div className="catalog-grid">
            <section className="panel spares">
              <div className="heading">
                <h2>Departments</h2>
                {user?.role === "superadmin" && (
                  <Link to="/accounts/superadmin/departments/new/">
                    + Add department
                  </Link>
                )}
              </div>
              <ClientPaged
                items={r.data.departments}
                defaultSort="code"
                sortOptions={[
                  { value: "code", label: "Code", get: (d) => d.code },
                  { value: "name", label: "Name", get: (d) => d.name },
                ]}
              >
                {(deptSlice) => (
                  <>
                    {deptSlice.map((d) => (
                      <div className="catalog-row" key={d.id}>
                        <div>
                          <b>
                            {d.code} · {d.name}
                          </b>
                          <small>{d.description}</small>
                        </div>
                        {user?.role === "superadmin" && (
                          <div className="catalog-actions">
                            <Link to={`/catalog/department/${d.id}/`}>Edit</Link>
                            <SoftDeleteAction
                              kind="department"
                              id={d.id}
                              label={d.name}
                              onDone={r.reload}
                            />
                          </div>
                        )}
                      </div>
                    ))}
                  </>
                )}
              </ClientPaged>
              {!r.data.departments.length && (
                <p className="muted">
                  Ask a superadmin to add your department before assigning
                  stock.
                </p>
              )}
              {user?.role === "superadmin" &&
                !!r.data.archived_departments?.length && (
                  <details className="archived-details">
                    <summary>
                      Deleted departments ({r.data.archived_departments.length})
                    </summary>
                    {r.data.archived_departments.map((d) => (
                      <div className="catalog-row" key={d.id}>
                        <div>
                          <b>
                            {d.code} · {d.name}
                          </b>
                          <small>
                            Deleted{" "}
                            {d.deleted_at ? date(d.deleted_at) : "previously"}
                          </small>
                        </div>
                        <RestoreAction
                          kind="department"
                          id={d.id}
                          label={d.name}
                          onDone={r.reload}
                        />
                      </div>
                    ))}
                  </details>
                )}
            </section>
            <section className="panel spares">
              <div className="heading">
                <h2>Categories</h2>
                <Link to="/catalog/category/new/">+ Add category</Link>
              </div>
              <ClientPaged
                items={r.data.categories}
                defaultSort="name"
                sortOptions={[
                  { value: "name", label: "Name", get: (c) => c.name },
                  { value: "code", label: "Code", get: (c) => c.code },
                ]}
              >
                {(catSlice) => (
                  <>
                    {catSlice.map((c) => (
                      <div className="catalog-row" key={c.id}>
                        <div>
                          <b>
                            {c.name} · {c.code}
                          </b>
                          <small>
                            {c.department_code ? `${c.department_code} · ` : ""}
                            {c.description}
                          </small>
                        </div>
                        {(user?.role !== "dept_admin" || c.department_id === user?.department) && (
                          <Link to={`/catalog/category/${c.id}/`}>Edit</Link>
                        )}
                      </div>
                    ))}
                  </>
                )}
              </ClientPaged>
              {!r.data.categories.length && (
                <p className="muted">
                  Add categories such as Electronic Components or Computing
                  Hardware.
                </p>
              )}
                          <div className="heading" style={{ marginTop: 22, paddingTop: 18, borderTop: "1px solid var(--line)" }}>
                <h2>Sub categories</h2>
                <Link to="/catalog/sub-category/new/">+ Add sub category</Link>
              </div>
              <ClientPaged
                items={r.data.sub_categories ?? []}
                defaultSort="name"
                sortOptions={[
                  { value: "name", label: "Sub category", get: (s) => s.name },
                  { value: "category", label: "Category", get: (s) => s.category_name },
                  { value: "code", label: "Code", get: (s) => s.code },
                ]}
              >
                {(subSlice) => (
                  <>
                    {subSlice.map((s) => (
                      <div className="catalog-row" key={s.id}>
                        <div>
                          <b>
                            {s.category_name} → {s.name} · {s.code}
                          </b>
                          <small>{s.description}</small>
                        </div>
                        {(user?.role !== "dept_admin" || s.category_department_id === user?.department) && (
                          <div className="catalog-actions">
                            <Link to={`/catalog/sub-category/${s.id}/`}>Edit</Link>
                            <SoftDeleteAction
                              kind="sub-category"
                              id={s.id}
                              label={s.name}
                              onDone={r.reload}
                            />
                          </div>
                        )}
                      </div>
                    ))}
                  </>
                )}
              </ClientPaged>
              {!(r.data.sub_categories ?? []).length && (
                <p className="muted">
                  Optional sub categories help refine items (e.g. Department Consumables → Computer Peripherals).
                </p>
              )}
            </section>
          </div>
          <section className="panel spares">
            <div className="heading">
              <h2>Item types</h2>
              <Link to="/catalog/item-type/new/">+ Add item type</Link>
            </div>
            <ClientPaged
              items={r.data.item_types ?? []}
              defaultSort="name"
              sortOptions={[
                { value: "name", label: "Name", get: (t) => t.name },
                { value: "barcode", label: "Barcode", get: (t) => t.barcode },
                { value: "stock_type", label: "Stock type", get: (t) => t.stock_type_display || "" },
                { value: "photos", label: "Photos", get: (t) => t.image_count || 0 },
              ]}
            >
              {(typeSlice) => (
                <>
                  {typeSlice.map((t) => (
                    <div className="catalog-row" key={t.id}>
                      <div className="item-cell">
                        <img
                          className="item-thumb"
                          src={t.primary_image || PLACEHOLDER_IMAGE}
                          alt={t.name}
                        />
                        <div>
                          <b>
                            <span className="mono">{t.barcode}</span> · {t.name}
                          </b>
                          <small>
                            {t.stock_type_display || ""}
                            {t.stock_type_display ? " · " : ""}
                            {t.image_count || 0} photo{(t.image_count || 0) === 1 ? "" : "s"}
                          </small>
                        </div>
                      </div>
                      <div className="catalog-actions">
                        <Link to={`/catalog/item-type/${t.id}/`}>Edit</Link>
                        <SoftDeleteAction
                          kind="item-type"
                          id={t.id}
                          label={t.name}
                          onDone={r.reload}
                        />
                      </div>
                    </div>
                  ))}
                </>
              )}
            </ClientPaged>
            {!(r.data.item_types ?? []).length && (
              <p className="muted">
                No item types registered yet. Add one here or via Receive stock.
              </p>
            )}
            {!!r.data.archived_item_types?.length && (
              <details className="archived-details">
                <summary>
                  Deleted item types ({r.data.archived_item_types.length})
                </summary>
                {r.data.archived_item_types.map((t) => (
                  <div className="catalog-row" key={t.id}>
                    <div>
                      <b>
                        <span className="mono">{t.barcode}</span> · {t.name}
                      </b>
                      <small>
                        Deleted {t.deleted_at ? date(t.deleted_at) : "previously"}
                      </small>
                    </div>
                    <RestoreAction
                      kind="item-type"
                      id={t.id}
                      label={t.name}
                      onDone={r.reload}
                    />
                  </div>
                ))}
              </details>
            )}
          </section>
          <h2>Recipient directory</h2>
          <p className="muted">
            These are borrower profiles, separate from staff sign-in accounts.
            Issue by roll / employee ID to link a registered profile.
          </p>
          <section className="panel">
            <Search
              value={q}
              onChange={(v) => {
                setQ(v);
                setP(1);
              }}
              suggestScope="catalog"
              label="Search recipients"
              placeholder="Roll / employee ID, name, or email"
              button="Search recipients"
            />
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    {[
                      "Roll / employee ID",
                      "Name",
                      "Department",
                      "Email",
                      "History",
                      "",
                    ].map((x, i) => (
                      <th key={i}>{x}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {r.data.recipients.results.map((c) => (
                    <tr key={c.id}>
                      <td className="mono">{c.identifier}</td>
                      <td>{c.name}</td>
                      <td>{c.department}</td>
                      <td>{c.email}</td>
                      <td>
                        <Link
                          to={`/history/?q=${encodeURIComponent(c.identifier)}`}
                        >
                          View transactions
                        </Link>
                      </td>
                      <td>
                        <Link to={`/catalog/recipient/${c.id}/`}>Edit</Link>
                      </td>
                    </tr>
                  ))}
                  {!r.data.recipients.count && (
                    <tr>
                      <td colSpan={6} className="empty">
                        No recipients found. You can still issue to a typed roll
                        number.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <TableControls
              sort={recSort}
              order={recOrder}
              pageSize={recSize}
              options={[
                { value: "identifier", label: "Roll / ID" },
                { value: "name", label: "Name" },
                { value: "department", label: "Department" },
                { value: "email", label: "Email" },
              ]}
              onSort={(v) => { setRecSort(v); setP(1); }}
              onOrder={(v) => { setRecOrder(v); setP(1); }}
              onPageSize={(n) => { setRecSize(n); setP(1); }}
            />
            <Pager data={r.data.recipients} pageSize={recSize} onPage={setP} onPageSize={(n) => { setRecSize(n); setP(1); }} />
          </section>
        </>
      ) : (
        !r.error && <Loading />
      )}
    </>
  );
}

function CatalogEditor({ kind, id }: { kind: string; id?: string }) {
  const { user, notice } = useContext(Auth);
  const [createdDeptAdmin, setCreatedDeptAdmin] = useState<{
    departmentLabel: string;
    email: string;
    temporary_password: string | null;
    must_change_password: boolean;
  } | null>(null);
  const isSuper = user?.role === "superadmin";
  const education = ["course", "branch", "specialization"].includes(kind),
    newDepartment =
      kind === "department" &&
      !id &&
      location.pathname.startsWith("/accounts/"),
    kindLabel = kind === "item-type" ? "item type" : kind === "sub-category" ? "sub category" : kind;
  const title = newDepartment
    ? "Create department"
    : `${id ? "Edit" : "Add"} ${kindLabel}`;
  return (
    <div className="narrow">
      <p className="eyebrow">
        {education
          ? `${isSuper ? "SUPERADMIN" : "DEPARTMENT ADMIN"} / STUDENT OPTIONS`
          : newDepartment
            ? "SUPERADMIN / DEPARTMENTS"
            : "LAB STORE / STOCK OPERATIONS"}
      </p>
      <h1>{title}</h1>
      <p className="muted">
        {education
          ? "Active courses and specializations appear in requester signup. Disable an option to stop new selections while preserving existing student records."
          : newDepartment
            ? "This department will appear in staff signup and department assignment, and in the inventory catalog."
            : kind === "item-type"
              ? "Item types define shared names, returnable/consumable categories, and TYP barcodes across departments. Editing updates linked department stock records."
              : "Catalog records organize stock and link recipients to their loans. Component names stay linked to their shared item type."}
      </p>
      <DynamicForm
        kind={kind}
        pk={id}
        endpoint={`catalog/${kind}/${id ? id + "/" : ""}`}
        submit={
          education
            ? "Save option"
            : newDepartment
              ? "Create department"
              : "Save record"
        }
        cancelTo={education || newDepartment ? "/accounts/superadmin/" : "/catalog/"}
        onSuccess={(res) => {
          const payload = res as {
            label?: string;
            dept_admin?: {
              email: string;
              temporary_password: string | null;
              must_change_password: boolean;
            };
          } | null;
          if (newDepartment && payload?.dept_admin) {
            setCreatedDeptAdmin({
              departmentLabel: payload.label || "New department",
              ...payload.dept_admin,
            });
            return;
          }
          href(
            education || newDepartment ? "/accounts/superadmin/" : "/catalog/",
          );
        }}
      />
      {createdDeptAdmin && (
        <section className="panel form-panel" style={{ marginTop: 18 }}>
          <h2>Department Admin account created</h2>
          <p className="muted">
            Save these credentials for <b>{createdDeptAdmin.departmentLabel}</b>.
            {createdDeptAdmin.must_change_password
              ? " The department admin will be prompted to set a new password on first login."
              : " The password you entered is active immediately."}
          </p>
          <dl className="detail-grid" style={{ marginTop: 12 }}>
            <div>
              <dt>Sign-in email</dt>
              <dd className="mono">{createdDeptAdmin.email}</dd>
            </div>
            {createdDeptAdmin.temporary_password && (
              <div>
                <dt>Temporary password</dt>
                <dd className="mono">
                  {createdDeptAdmin.temporary_password}{" "}
                  <button
                    type="button"
                    className="secondary small-action"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(createdDeptAdmin.temporary_password || "");
                        notice("Temporary password copied.");
                      } catch {
                        notice("Select and copy the temporary password manually.");
                      }
                    }}
                  >
                    Copy
                  </button>
                </dd>
              </div>
            )}
          </dl>
          <div className="actions" style={{ marginTop: 16 }}>
            <Link className="button" to="/accounts/superadmin/">Done — Back to Superadmin</Link>
          </div>
        </section>
      )}
      {id && kind === "item-type" && (
        <ItemImagesManager itemTypeId={Number(id)} title={`Item type #${id}`} />
      )}
      {id && ["item-type", "department", "category", "sub-category", "course", "branch", "specialization"].includes(kind) && (
        <section className="panel form-panel">
          <div className="catalog-row">
            <div>
              <b>Delete this {kindLabel}</b>
              <small>
                Are you sure? This can&apos;t be undone. Removes this {kindLabel} from active lists and dropdowns (soft delete in database).
              </small>
            </div>
            <SoftDeleteAction
              kind={kind as "item-type" | "department" | "category" | "sub-category" | "course" | "branch" | "specialization"}
              id={Number(id)}
              label={`${kindLabel} #${id}`}
              onDone={() =>
                href(
                  ["item-type", "category", "sub-category"].includes(kind) ? "/catalog/" : "/accounts/superadmin/",
                )
              }
            />
          </div>
        </section>
      )}
    </div>
  );
}



function ResetPasswordModal({
  userId,
  name,
  email,
  onClose,
}: {
  userId: number;
  name: string;
  email: string;
  onClose: () => void;
}) {
  const [mode, setMode] = useState<"random" | "custom">("random"),
    [pw1, setPw1] = useState(""),
    [pw2, setPw2] = useState(""),
    [mustChange, setMustChange] = useState(true),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [tempPassword, setTempPassword] = useState<string | null>(null),
    [copied, setCopied] = useState(false),
    [doneMsg, setDoneMsg] = useState("");
  const k = useRef(token());
  const { notice } = useContext(Auth);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (mode === "custom") {
      if (!pw1 || !pw2) {
        setError("Enter and confirm the new password.");
        return;
      }
      if (pw1 !== pw2) {
        setError("Passwords do not match.");
        return;
      }
    }
    setBusy(true);
    try {
      const res = await api<{
        detail: string;
        temporary_password: string | null;
        must_change_password: boolean;
      }>(`users/${userId}/reset-password/`, "POST", {
        token: k.current,
        mode,
        new_password: mode === "custom" ? pw1 : "",
        must_change: mode === "random" ? true : mustChange,
      });
      if (res.temporary_password) {
        setTempPassword(res.temporary_password);
        setDoneMsg(res.detail);
        notice("Temporary password generated. Previous sessions signed out.");
      } else {
        notice(res.detail || `Password updated for ${name}.`);
        onClose();
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function copyTemp() {
    if (!tempPassword) return;
    try {
      await navigator.clipboard.writeText(tempPassword);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <h3>Reset password</h3>
        <p className="muted" style={{ fontSize: 12 }}>
          Reset credentials for <b>{name}</b> ({email}). All active sessions for
          this user will be signed out immediately.
        </p>
        <ErrorBox message={error} />
        {tempPassword ? (
          <div>
            <p style={{ fontSize: 13, marginBottom: 6 }}>
              <b>{doneMsg}</b>
            </p>
            <div className="temp-password-box">
              <span>{tempPassword}</span>
              <button type="button" className="secondary small-action" onClick={() => void copyTemp()}>
                {copied ? "Copied!" : "Copy"}
              </button>
            </div>
            <p className="muted" style={{ fontSize: 12 }}>
              Share this temporary password securely with the user. It will not
              be shown again. On their next sign-in they will be required to set
              a new password before accessing the workspace.
            </p>
            <div className="catalog-actions" style={{ marginTop: 16 }}>
              <button type="button" onClick={onClose}>
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={submit}>
            <div className="mode-toggle" role="radiogroup" aria-label="Password reset mode">
              <label className={`mode-option ${mode === "random" ? "selected" : ""}`}>
                <input
                  type="radio"
                  name="reset-mode"
                  checked={mode === "random"}
                  onChange={() => setMode("random")}
                />
                <span className="mode-option-body">
                  <b>Generate random temporary password</b>
                  <small>Creates a secure one-time password and requires the user to reset it on next sign-in.</small>
                </span>
              </label>
              <label className={`mode-option ${mode === "custom" ? "selected" : ""}`}>
                <input
                  type="radio"
                  name="reset-mode"
                  checked={mode === "custom"}
                  onChange={() => setMode("custom")}
                />
                <span className="mode-option-body">
                  <b>Set a new password manually</b>
                  <small>Choose a password directly, with an option to require a change on next sign-in.</small>
                </span>
              </label>
            </div>
            {mode === "custom" && (
              <>
                <p>
                  <label>New password</label>
                  <input
                    type="password"
                    required
                    autoComplete="new-password"
                    value={pw1}
                    onChange={(e) => setPw1(e.target.value)}
                  />
                </p>
                <p>
                  <label>Confirm new password</label>
                  <input
                    type="password"
                    required
                    autoComplete="new-password"
                    value={pw2}
                    onChange={(e) => setPw2(e.target.value)}
                  />
                </p>
                <p>
                  <label className="checkbox-inline">
                    <input
                      type="checkbox"
                      checked={mustChange}
                      onChange={(e) => setMustChange(e.target.checked)}
                    />
                    Require user to change password on next login
                  </label>
                </p>
              </>
            )}
            <div className="modal-actions">
              <button type="submit" disabled={busy}>
                {busy
                  ? "Resetting…"
                  : mode === "random"
                    ? "Generate temp password"
                    : "Save new password"}
              </button>
              <button type="button" className="secondary" onClick={onClose}>
                Cancel
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

function ForcePasswordChangeScreen({ user }: { user: User }) {
  const { refresh, notice } = useContext(Auth);
  const [pw1, setPw1] = useState(""),
    [pw2, setPw2] = useState(""),
    [show1, setShow1] = useState(false),
    [show2, setShow2] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");

  const mismatch = pw2.length > 0 && pw1 !== pw2;
  const matched = pw2.length > 0 && pw1 === pw2;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (pw1 !== pw2) {
      setError("The new passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      await api("auth/change-password/", "POST", {
        new_password1: pw1,
        new_password2: pw2,
      });
      await refresh();
      notice("Password updated successfully.");
      href(
        user.role === "superadmin" || user.role === "dept_admin"
          ? "/accounts/superadmin/"
          : user.role === "requester"
            ? "/requester/"
            : "/",
      );
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    await api("auth/logout/", "POST", {});
    await refresh();
    href("/accounts/login/");
  }

  return (
    <div className="narrow login">
      <p className="eyebrow">SECURITY UPDATE REQUIRED</p>
      <h1>Set a new password</h1>
      <p className="muted">
        Welcome, <b>{user.name}</b>. You signed in with a temporary password.
        Please set a permanent password to access your workspace.
      </p>
      <section className="force-pw-card">
        <div className="pw-rules">
          Use at least 8 characters, avoid common passwords, and choose
          something different from your temporary password.
        </div>
        <ErrorBox message={error} />
        <form onSubmit={submit}>
          <div className="force-pw-field">
            <label htmlFor="force-pw1">New password</label>
            <div className="pw-input-wrap">
              <input
                id="force-pw1"
                type={show1 ? "text" : "password"}
                required
                autoFocus
                autoComplete="new-password"
                value={pw1}
                onChange={(e) => setPw1(e.target.value)}
              />
              <button
                type="button"
                className="pw-toggle-btn"
                aria-label={show1 ? "Hide new password" : "Show new password"}
                onClick={() => setShow1((s) => !s)}
              >
                {show1 ? "Hide" : "Show"}
              </button>
            </div>
          </div>
          <div className="force-pw-field">
            <label htmlFor="force-pw2">Confirm new password</label>
            <div className="pw-input-wrap">
              <input
                id="force-pw2"
                type={show2 ? "text" : "password"}
                required
                autoComplete="new-password"
                value={pw2}
                onChange={(e) => setPw2(e.target.value)}
              />
              <button
                type="button"
                className="pw-toggle-btn"
                aria-label={show2 ? "Hide confirmation password" : "Show confirmation password"}
                onClick={() => setShow2((s) => !s)}
              >
                {show2 ? "Hide" : "Show"}
              </button>
            </div>
            {mismatch && <span className="pw-hint bad">Passwords do not match.</span>}
            {matched && <span className="pw-hint ok">Passwords match.</span>}
          </div>
          <button
            type="submit"
            className="full-width"
            style={{ marginTop: 18, minHeight: 44 }}
            disabled={busy || mismatch}
          >
            {busy ? "Updating…" : "Update password & continue"}
          </button>
        </form>
        <div className="force-pw-footer">
          <span>Signed in as <b>{user.email || user.username}</b></span>
          <button
            type="button"
            className="secondary small-action"
            onClick={() => void signOut()}
          >
            Sign out
          </button>
        </div>
      </section>
    </div>
  );
}

function GrantRequesterModal({
  userId,
  name,
  onClose,
  onDone,
}: {
  userId: number;
  name: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const options = useResource<Options>("options/");
  const [roll, setRoll] = useState(""),
    [contact, setContact] = useState(""),
    [course, setCourse] = useState(""),
    [branch, setBranch] = useState(""),
    [spec, setSpec] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const k = useRef(token());
  const { notice } = useContext(Auth);

  const branches = (options.data?.branches ?? []).filter((b) =>
    (options.data?.courses ?? [])
      .find((c) => c.id === Number(course))
      ?.branches.includes(b.id),
  );
  const specs = (options.data?.specializations ?? []).filter(
    (s) =>
      s.course_id === Number(course) &&
      s.academic_branch_id === Number(branch),
  );

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api(`users/${userId}/grant-requester/`, "POST", {
        token: k.current,
        roll_number: roll,
        contact_number: contact,
        course: Number(course),
        branch: Number(branch),
        specialization: spec ? Number(spec) : null,
      });
      notice(`Requester access granted to ${name}.`);
      onDone();
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <h3>Grant requester access</h3>
        <p className="muted" style={{ fontSize: 12 }}>
          Enable <b>{name}</b> to also sign in as a Requester.
        </p>
        <ErrorBox message={error || options.error} />
        <form onSubmit={submit}>
          <p>
            <label>Roll / employee ID</label>
            <input required value={roll} onChange={(e) => setRoll(e.target.value)} placeholder="e.g. EMP1042" />
          </p>
          <p>
            <label>Contact no. (optional)</label>
            <input type="tel" value={contact} onChange={(e) => setContact(e.target.value)} placeholder="+91 9876543210" />
          </p>
          <p>
            <label>Course / category</label>
            <select
              required
              value={course}
              onChange={(e) => {
                setCourse(e.target.value);
                setBranch("");
                setSpec("");
              }}
            >
              <option value="">Select course</option>
              {(options.data?.courses ?? []).map((c) => (
                <option key={c.id} value={String(c.id)}>
                  {c.name}
                </option>
              ))}
            </select>
          </p>
          <p>
            <label>Branch / discipline</label>
            <select
              required
              disabled={!course}
              value={branch}
              onChange={(e) => {
                setBranch(e.target.value);
                setSpec("");
              }}
            >
              <option value="">{course ? "Select branch" : "Select a course first"}</option>
              {branches.map((b) => (
                <option key={b.id} value={String(b.id)}>
                  {b.name}
                </option>
              ))}
            </select>
          </p>
          {specs.length > 0 && (
            <p>
              <label>Specialization (optional)</label>
              <select value={spec} onChange={(e) => setSpec(e.target.value)}>
                <option value="">No specialization</option>
                {specs.map((s) => (
                  <option key={s.id} value={String(s.id)}>
                    {s.name}
                  </option>
                ))}
              </select>
            </p>
          )}
          <div className="catalog-actions" style={{ marginTop: 16 }}>
            <button type="submit" disabled={busy}>
              {busy ? "Granting…" : "Grant requester access"}
            </button>
            <button type="button" className="secondary" onClick={onClose}>
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function GrantStaffModal({
  userId,
  name,
  onClose,
  onDone,
}: {
  userId: number;
  name: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const options = useResource<Options>("options/");
  const [department, setDepartment] = useState(""),
    [designation, setDesignation] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const k = useRef(token());
  const { notice } = useContext(Auth);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api(`users/${userId}/grant-staff/`, "POST", {
        token: k.current,
        department: Number(department),
        designation,
      });
      notice(`Staff access granted to ${name}.`);
      onDone();
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <h3>Grant staff access</h3>
        <p className="muted" style={{ fontSize: 12 }}>
          Enable <b>{name}</b> to also sign in as Lab Staff.
        </p>
        <ErrorBox message={error || options.error} />
        <form onSubmit={submit}>
          <p>
            <label>Department</label>
            <select required value={department} onChange={(e) => setDepartment(e.target.value)}>
              <option value="">Select department</option>
              {(options.data?.departments ?? []).map((d) => (
                <option key={d.id} value={String(d.id)}>
                  {d.code} — {d.name}
                </option>
              ))}
            </select>
          </p>
          <p>
            <label>Designation</label>
            <input required value={designation} onChange={(e) => setDesignation(e.target.value)} placeholder="e.g. Junior Technical Assistant" />
          </p>
          <div className="catalog-actions" style={{ marginTop: 16 }}>
            <button type="submit" disabled={busy}>
              {busy ? "Granting…" : "Grant staff access"}
            </button>
            <button type="button" className="secondary" onClick={onClose}>
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function AdminScreen() {
  const [status, setStatus] = useState(
      new URLSearchParams(location.search).get("status") || "pending",
    ),
    [q, setQ] = useState(new URLSearchParams(location.search).get("q") || ""),
    [p, setP] = useState(1),
    [pageSize, setPageSize] = useState(10),
    [sort, setSort] = useState("requested_at"),
    [order, setOrder] = useState<"asc" | "desc">("desc"),
    [notes, setNotes] = useState<Record<number, string>>({}),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [grantReqTarget, setGrantReqTarget] = useState<{ userId: number; name: string } | null>(null),
    [resetPwTarget, setResetPwTarget] = useState<{ userId: number; name: string; email: string } | null>(null);
  const r = useResource<StaffPage>(
      `staff/?status=${status}&q=${encodeURIComponent(q)}&page=${p}&page_size=${pageSize}&sort=${sort}&order=${order}`,
    ),
    keys = useRef<Record<string, string>>({});
  const { user, notice } = useContext(Auth);
  const isSuper = user?.role === "superadmin";
  const isDeptAdmin = user?.role === "dept_admin";
  const overview = useResource<CatalogOverview>("catalog-overview/");
  async function toggleReports(id: number, enabled: boolean) {
    const k = `${id}-reports-${enabled}`;
    keys.current[k] ??= token();
    setBusy(true);
    setError("");
    try {
      await api(`staff/${id}/reports/`, "POST", {
        token: keys.current[k],
        enabled,
      });
      delete keys.current[k];
      notice(
        enabled
          ? "Reports/Analytics group assigned."
          : "Reports/Analytics group removed.",
      );
      r.reload();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function act(id: number, action: string, decision?: string) {
    const k = `${id}-${action}-${decision}`;
    keys.current[k] ??= token();
    setBusy(true);
    setError("");
    try {
      await api(`staff/${id}/${action}/`, "POST", {
        token: keys.current[k],
        notes: notes[id] || "",
        ...(decision ? { decision } : {}),
      });
      delete keys.current[k];
      notice("Staff account updated.");
      r.reload();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Heading
        title={isSuper ? "Superadmin panel" : "Department Admin panel"}
        eyebrow={isSuper ? "IIT BHILAI / ACCESS MANAGEMENT" : `IIT BHILAI / ${user?.department_code || "DEPARTMENT"} ADMIN`}
        description={isSuper ? "Review staff account requests, manage requesters, and configure departments." : "Approve department staff, manage requesters, academics, categories, active sessions, and audit logs for your department."}
      >
        <Link className="button secondary" to="/reports/">
          Reports
        </Link>
        <Link className="button secondary" to="/accounts/superadmin/requesters/">
          Requesters
        </Link>
        <Link className="button secondary" to="/accounts/superadmin/sessions/">
          Active sessions
        </Link>
        <Link className="button secondary" to="/accounts/superadmin/audit-logs/">
          Audit logs
        </Link>
        {isSuper && (
          <Link className="button" to="/accounts/superadmin/departments/new/">
            + Create department
          </Link>
        )}
      </Heading>
      <div className="stats">
        {[
          ["pending", "Pending requests", "Waiting for your review"],
          [
            "approved",
            "Approved staff",
            `${r.data?.active_count || 0} active · ${r.data?.inactive_count || 0} deactivated`,
          ],
          ["rejected", "Rejected requests", "Access remains disabled"],
          ["departments", "Departments", "Available for staff selection"],
        ].map(([key, label, help]) => (
          <article key={key}>
            <span>{label}</span>
            <strong>{r.data?.counts[key] || 0}</strong>
            <small>{help}</small>
          </article>
        ))}
      </div>
      {isSuper && <DirectIssue />}
      <h2>Staff applications</h2>
      <section className="panel">
        <Search
          value={q}
          onChange={(v) => {
            setQ(v);
            setP(1);
          }}
          suggestScope="staff"
          label="Search staff applications"
          placeholder="Search name, email, designation, or department"
        >
          <select
            aria-label="Application status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setP(1);
            }}
          >
            {[
              ["pending", "Pending approval"],
              ["approved", "Approved"],
              ["rejected", "Rejected"],
              ["inactive", "Deactivated staff"],
              ["all", "All applications"],
            ].map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </Search>
        <ErrorBox message={error || r.error} />
        {r.data ? (
          <>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    {[
                      "Name / email",
                      "Department / designation",
                      "Requested (IST)",
                      "Status / review",
                      "Action",
                    ].map((x) => (
                      <th key={x}>{x}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {r.data.results.map((a) => (
                    <tr key={a.id}>
                      <td>
                        <b>{a.name}</b>{" "}
                        {a.is_dept_admin && <span className="badge info">Dept Admin</span>}
                        <small>{a.email}</small>
                      </td>
                      <td>
                        {a.department_title}
                        <small>{a.designation}</small>
                      </td>
                      <td className="nowrap">{date(a.requested_at)}</td>
                      <td>
                        <span
                          className={`badge ${a.status === "pending" ? "incomplete" : a.status === "rejected" ? "damaged" : "available"}`}
                        >
                          {a.status === "pending"
                            ? "Pending approval"
                            : statusLabel(a.status)}
                        </span>
                        {a.status === "approved" && (
                          <small>
                            {a.active ? (
                              "Active"
                            ) : (
                              <b className="shortage">Deactivated</b>
                            )}
                          </small>
                        )}
                        {a.reviewed_at && (
                          <small>
                            {a.reviewed_by} · {date(a.reviewed_at)}
                          </small>
                        )}
                        {a.review_notes && <small>{a.review_notes}</small>}
                      </td>
                      <td className="staff-actions-cell">
                        <div className="staff-actions">
                          {!a.superuser && !(isDeptAdmin && a.is_dept_admin) && (
                            <>
                              <form
                                className="review-form"
                                onSubmit={(e) => e.preventDefault()}
                              >
                                <label
                                  className="sr-only"
                                  htmlFor={`access-notes-${a.id}`}
                                >
                                  {a.status === "pending"
                                    ? "Review notes"
                                    : "Account action notes"}{" "}
                                  for {a.name}
                                </label>
                                {a.status === "pending" ? (
                                  <textarea
                                    id={`access-notes-${a.id}`}
                                    rows={2}
                                    maxLength={500}
                                    placeholder="Optional review notes"
                                    value={notes[a.id] || ""}
                                    onChange={(e) =>
                                      setNotes((v) => ({
                                        ...v,
                                        [a.id]: e.target.value,
                                      }))
                                    }
                                  />
                                ) : (
                                  <input
                                    id={`access-notes-${a.id}`}
                                    maxLength={500}
                                    placeholder="Optional action notes"
                                    value={notes[a.id] || ""}
                                    onChange={(e) =>
                                      setNotes((v) => ({
                                        ...v,
                                        [a.id]: e.target.value,
                                      }))
                                    }
                                  />
                                )}
                                <div className="actions">
                                  {a.status === "pending" ? (
                                    <>
                                      <button
                                        disabled={busy}
                                        onClick={() =>
                                          act(a.id, "review", "approve")
                                        }
                                      >
                                        Approve staff
                                      </button>
                                      <button
                                        className="danger"
                                        disabled={busy}
                                        onClick={() =>
                                          act(a.id, "review", "reject")
                                        }
                                      >
                                        Reject
                                      </button>
                                    </>
                                  ) : a.status === "rejected" ? (
                                    <button
                                      disabled={busy}
                                      onClick={() => act(a.id, "reapprove")}
                                    >
                                      Revert rejection &amp; approve
                                    </button>
                                  ) : (
                                    <button
                                      className={a.active ? "danger" : ""}
                                      disabled={busy}
                                      onClick={() =>
                                        act(
                                          a.id,
                                          a.active ? "deactivate" : "activate",
                                        )
                                      }
                                    >
                                      {a.active
                                        ? "Deactivate account"
                                        : "Activate account"}
                                    </button>
                                  )}
                                  {a.status === "approved" && !a.superuser && (
                                    <button
                                      type="button"
                                      className="secondary small-action"
                                      disabled={busy}
                                      onClick={() =>
                                        toggleReports(a.id, !a.has_reports)
                                      }
                                    >
                                      {a.has_reports
                                        ? "Revoke Reports"
                                        : "Grant Reports"}
                                    </button>
                                  )}
                                  <SoftDeleteAction
                                    kind="staff"
                                    id={a.id}
                                    label={a.name}
                                    notes={notes[a.id] || ""}
                                    onDone={r.reload}
                                  />
                                </div>
                              </form>
                              {a.status === "approved" && a.active && (
                                <div className="catalog-actions" style={{ marginTop: 4 }}>
                                  {isSuper && (
                                    <Link
                                      className="staff-department-link"
                                      to={`/accounts/superadmin/staff/${a.user_id}/department/`}
                                    >
                                      Change department
                                    </Link>
                                  )}
                                  {a.has_reports && (
                                    <span className="badge info">
                                      Reports/Analytics
                                    </span>
                                  )}
                                  {a.has_requester ? (
                                    <>
                                      <span className="badge ok">Requester access</span>
                                      <button
                                        type="button"
                                        className="secondary small-action"
                                        disabled={busy}
                                        onClick={async () => {
                                          setBusy(true);
                                          setError("");
                                          try {
                                            await api(`users/${a.user_id}/revoke-requester/`, "POST", { token: token() });
                                            notice("Requester access revoked.");
                                            r.reload();
                                          } catch (err) {
                                            setError((err as Error).message);
                                          } finally {
                                            setBusy(false);
                                          }
                                        }}
                                      >
                                        Revoke Requester
                                      </button>
                                    </>
                                  ) : (
                                    <button
                                      type="button"
                                      className="secondary small-action"
                                      disabled={busy}
                                      onClick={() =>
                                        setGrantReqTarget({ userId: a.user_id, name: a.name })
                                      }
                                    >
                                      Grant Requester
                                    </button>
                                  )}
                                  {!a.superuser && (
                                    <button
                                      type="button"
                                      className="secondary small-action"
                                      disabled={busy}
                                      onClick={() =>
                                        setResetPwTarget({ userId: a.user_id, name: a.name, email: a.email })
                                      }
                                    >
                                      Reset password
                                    </button>
                                  )}
                                </div>
                              )}
                            </>
                          )}
                          <details>
                            <summary>Account history</summary>
                            {a.history.map((entry, i) => (
                              <p key={i}>
                                <b>{entry.action}</b>
                                <small>
                                  {date(entry.date)} · {entry.actor}
                                </small>
                                {entry.notes && <small>{entry.notes}</small>}
                              </p>
                            ))}
                            {!a.history.length && (
                              <p className="muted">No account actions yet.</p>
                            )}
                          </details>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {!r.data.count && (
                    <tr>
                      <td colSpan={5} className="empty">
                        No staff applications match this filter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <TableControls
              sort={sort}
              order={order}
              pageSize={pageSize}
              options={[
                { value: "requested_at", label: "Requested date" },
                { value: "name", label: "Name" },
                { value: "email", label: "Email" },
                { value: "department", label: "Department" },
                { value: "designation", label: "Designation" },
                { value: "status", label: "Status" },
              ]}
              onSort={(v) => { setSort(v); setP(1); }}
              onOrder={(v) => { setOrder(v); setP(1); }}
              onPageSize={(n) => { setPageSize(n); setP(1); }}
            />
            <Pager data={r.data} pageSize={pageSize} onPage={setP} onPageSize={(n) => { setPageSize(n); setP(1); }} />
          </>
        ) : (
          !r.error && <Loading />
        )}
      </section>
      <ErrorBox message={overview.error} />
      {overview.data && (
        <>
          {isSuper && (
          <section className="panel spares">
            <div className="heading">
              <div>
                <h2>Departments</h2>
                <p className="muted">
                  Created departments appear immediately in staff signup and
                  department assignment.
                </p>
              </div>
              <Link to="/accounts/superadmin/departments/new/">
                + Create department
              </Link>
            </div>
            <ClientPaged
              items={overview.data.departments}
              defaultSort="code"
              sortOptions={[
                { value: "code", label: "Code", get: (d) => d.code },
                { value: "name", label: "Name", get: (d) => d.name },
              ]}
            >
              {(dSlice) => (
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Code</th>
                    <th>Name</th>
                    <th>Description</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {dSlice.map((d) => (
                    <tr key={d.id}>
                      <td className="mono">{d.code}</td>
                      <td>{d.name}</td>
                      <td>{d.description || "—"}</td>
                      <td>
                        <div className="catalog-actions">
                          <Link to={`/catalog/department/${d.id}/`}>Edit</Link>
                          <SoftDeleteAction
                            kind="department"
                            id={d.id}
                            label={d.name}
                            onDone={overview.reload}
                          />
                        </div>
                      </td>
                    </tr>
                  ))}
                  {!dSlice.length && (
                    <tr>
                      <td colSpan={4} className="empty">
                        Create the first department so staff can sign up.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
              )}
            </ClientPaged>
            {!!overview.data.archived_departments?.length && (
              <details className="archived-details" style={{ padding: "0 23px 16px" }}>
                <summary>
                  Deleted departments ({overview.data.archived_departments.length})
                </summary>
                {overview.data.archived_departments.map((d) => (
                  <div className="catalog-row" key={d.id}>
                    <div>
                      <b>
                        {d.code} · {d.name}
                      </b>
                      <small>
                        Deleted {d.deleted_at ? date(d.deleted_at) : "previously"}
                      </small>
                    </div>
                    <RestoreAction
                      kind="department"
                      id={d.id}
                      label={d.name}
                      onDone={overview.reload}
                    />
                  </div>
                ))}
              </details>
            )}
          </section>
          )}
          {resetPwTarget && (
            <ResetPasswordModal
              userId={resetPwTarget.userId}
              name={resetPwTarget.name}
              email={resetPwTarget.email}
              onClose={() => setResetPwTarget(null)}
            />
          )}
          {grantReqTarget && (
            <GrantRequesterModal
              userId={grantReqTarget.userId}
              name={grantReqTarget.name}
              onClose={() => setGrantReqTarget(null)}
              onDone={r.reload}
            />
          )}
          <AcademicSections data={overview.data} onReload={overview.reload} />
          <section className="panel spares">
            <div className="heading">
              <div>
                <h2>Categories (item categories)</h2>
                <p className="muted">
                  Manage inventory item categories used across stock receiving
                  and reports filtering.
                </p>
              </div>
              <Link className="button secondary" to="/catalog/category/new/">
                + Add category
              </Link>
            </div>
            <ClientPaged
              items={overview.data.categories}
              defaultSort="name"
              sortOptions={[
                { value: "name", label: "Name", get: (c) => c.name },
                { value: "code", label: "Code", get: (c) => c.code },
              ]}
            >
              {(cSlice) => (
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Code</th>
                    <th>Name</th>
                    <th>Description</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {cSlice.map((c) => (
                    <tr key={c.id}>
                      <td>{c.code}</td>
                      <td>{c.name}</td>
                      <td>{c.description || "—"}</td>
                      <td>
                        {(isSuper || c.department_id === user?.department) ? (
                          <Link to={`/catalog/category/${c.id}/`}>Edit</Link>
                        ) : (
                          <span className="muted">Global</span>
                        )}
                      </td>
                    </tr>
                  ))}
                  {!cSlice.length && (
                    <tr>
                      <td colSpan={4} className="empty">
                        No categories configured yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
              )}
            </ClientPaged>
            <div className="heading" style={{ marginTop: 22, paddingTop: 18, borderTop: "1px solid var(--line)" }}>
              <div>
                <h2>Sub categories (optional)</h2>
                <p className="muted">
                  Organize items under a category (e.g. Department Consumables → Computer Peripherals).
                </p>
              </div>
              <Link className="button secondary" to="/catalog/sub-category/new/">
                + Add sub category
              </Link>
            </div>
            <ClientPaged
              items={overview.data.sub_categories ?? []}
              defaultSort="name"
              sortOptions={[
                { value: "name", label: "Sub category", get: (s) => s.name },
                { value: "category", label: "Category", get: (s) => s.category_name },
                { value: "code", label: "Code", get: (s) => s.code },
              ]}
            >
              {(sSlice) => (
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Category</th>
                    <th>Sub category</th>
                    <th>Code</th>
                    <th>Description</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {sSlice.map((s) => (
                    <tr key={s.id}>
                      <td>{s.category_name}</td>
                      <td>{s.name}</td>
                      <td>{s.code}</td>
                      <td>{s.description || "—"}</td>
                      <td>
                        {(isSuper || s.category_department_id === user?.department) ? (
                          <div className="catalog-actions">
                            <Link to={`/catalog/sub-category/${s.id}/`}>Edit</Link>
                            <SoftDeleteAction
                              kind="sub-category"
                              id={s.id}
                              label={s.name}
                              onDone={overview.reload}
                            />
                          </div>
                        ) : (
                          <span className="muted">Global</span>
                        )}
                      </td>
                    </tr>
                  ))}
                  {!sSlice.length && (
                    <tr>
                      <td colSpan={5} className="empty">
                        No sub categories configured yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
              )}
            </ClientPaged>
          </section>
        </>
      )}
      {isSuper && !!r.data?.unassigned.length && (
        <section className="panel spares">
          <h2>Existing staff accounts</h2>
          <p className="muted">
            Superadmins can access all departments. Other accounts need a
            department assignment before they can access inventory.
          </p>
          <ClientPaged
            items={r.data.unassigned}
            defaultSort="name"
            sortOptions={[
              { value: "name", label: "Name", get: (u) => u.name },
              { value: "username", label: "Username", get: (u) => u.username },
              { value: "email", label: "Email", get: (u) => u.email || "" },
            ]}
          >
            {(uSlice) => (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Name / username</th>
                  <th>Email</th>
                  <th>Role</th>
                </tr>
              </thead>
              <tbody>
                {uSlice.map((u) => (
                  <tr key={u.id}>
                    <td>
                      {u.name}
                      <small>{u.username}</small>
                    </td>
                    <td>{u.email || "—"}</td>
                    <td>
                      {u.superuser ? "Superadmin" : "Staff"}
                      {!u.active ? " · Inactive" : ""}
                      {!u.superuser && (
                        <small style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginTop: 4 }}>
                          {u.active && (
                            <Link
                              to={`/accounts/superadmin/staff/${u.id}/department/`}
                            >
                              Assign department
                            </Link>
                          )}
                          <button
                            type="button"
                            className="secondary small-action"
                            onClick={() =>
                              setResetPwTarget({ userId: u.id, name: u.name, email: u.email || u.username })
                            }
                          >
                            Reset password
                          </button>
                        </small>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
            )}
          </ClientPaged>
        </section>
      )}
    </>
  );
}


function RequestersScreen() {
  const [status, setStatus] = useState("all"),
    [q, setQ] = useState(""),
    [p, setP] = useState(1),
    [pageSize, setPageSize] = useState(10),
    [sort, setSort] = useState("created_at"),
    [order, setOrder] = useState<"asc" | "desc">("desc"),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [grantStaffTarget, setGrantStaffTarget] = useState<{ userId: number; name: string } | null>(null),
    [resetPwTarget, setResetPwTarget] = useState<{ userId: number; name: string; email: string } | null>(null);
  const r = useResource<RequesterPage>(
    `requesters/?status=${status}&q=${encodeURIComponent(q)}&page=${p}&page_size=${pageSize}&sort=${sort}&order=${order}`,
  );
  const keys = useRef<Record<string, string>>({});
  const { notice } = useContext(Auth);

  async function toggleActive(id: number, active: boolean) {
    const action = active ? "activate" : "deactivate";
    const k = `${id}-${action}`;
    keys.current[k] ??= token();
    setBusy(true);
    setError("");
    try {
      await api(`requesters/${id}/${action}/`, "POST", {
        token: keys.current[k],
      });
      delete keys.current[k];
      notice(
        active
          ? "Requester account activated."
          : "Requester account deactivated.",
      );
      r.reload();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Heading
        title="Requester accounts"
        eyebrow="ADMINISTRATION / REQUESTERS"
        description="Create, edit, deactivate, or delete student and requester accounts."
      >
        <Link className="button secondary" to="/accounts/superadmin/">
          Back to Admin
        </Link>
        <Link className="button" to="/accounts/superadmin/requesters/new/">
          + Create requester
        </Link>
      </Heading>
      {resetPwTarget && (
        <ResetPasswordModal
          userId={resetPwTarget.userId}
          name={resetPwTarget.name}
          email={resetPwTarget.email}
          onClose={() => setResetPwTarget(null)}
        />
      )}
      {grantStaffTarget && (
        <GrantStaffModal
          userId={grantStaffTarget.userId}
          name={grantStaffTarget.name}
          onClose={() => setGrantStaffTarget(null)}
          onDone={r.reload}
        />
      )}
      <div className="stats">
        {[
          ["all", "Total requesters", "Active & deactivated accounts"],
          ["active", "Active", "Can sign in and submit requests"],
          ["inactive", "Deactivated", "Access paused"],
        ].map(([k, label, help]) => (
          <article key={k}>
            <span>{label}</span>
            <strong>{r.data?.counts[k as "all" | "active" | "inactive"] || 0}</strong>
            <small>{help}</small>
          </article>
        ))}
      </div>
      <section className="panel">
        <Search
          value={q}
          onChange={(v) => {
            setQ(v);
            setP(1);
          }}
          suggestScope="requesters"
          label="Search requesters"
          placeholder="Search name, roll number, email, contact, or branch"
        >
          <select
            aria-label="Requester status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setP(1);
            }}
          >
            <option value="all">All requesters</option>
            <option value="active">Active</option>
            <option value="inactive">Deactivated</option>
          </select>
        </Search>
        <ErrorBox message={error || r.error} />
        {r.data ? (
          <>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Name / email</th>
                    <th>Roll number</th>
                    <th>Contact no.</th>
                    <th>Course / branch</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {r.data.results.map((req) => (
                    <tr key={req.id}>
                      <td>
                        <b>{req.name}</b>
                        <small>{req.email}</small>
                      </td>
                      <td>{req.roll_number}</td>
                      <td>{req.contact_number || "—"}</td>
                      <td>
                        {req.course} · {req.branch}
                        {req.specialization ? ` / ${req.specialization}` : ""}
                      </td>
                      <td>
                        <span
                          className={`badge ${req.active ? "ok" : "bad"}`}
                        >
                          {req.active ? "Active" : "Deactivated"}
                        </span>
                      </td>
                      <td>
                        <div className="catalog-actions">
                          <Link
                            className="button secondary small-action"
                            to={`/accounts/superadmin/requesters/${req.id}/`}
                          >
                            Edit
                          </Link>
                          {req.has_staff ? (
                            <button
                              type="button"
                              className="secondary small-action"
                              disabled={busy}
                              onClick={async () => {
                                setBusy(true);
                                setError("");
                                try {
                                  await api(`users/${req.user_id}/revoke-staff/`, "POST", { token: token() });
                                  notice("Staff access revoked.");
                                  r.reload();
                                } catch (err) {
                                  setError((err as Error).message);
                                } finally {
                                  setBusy(false);
                                }
                              }}
                            >
                              Revoke Staff
                            </button>
                          ) : (
                            req.active && (
                              <button
                                type="button"
                                className="secondary small-action"
                                disabled={busy}
                                onClick={() =>
                                  setGrantStaffTarget({ userId: req.user_id, name: req.name })
                                }
                              >
                                Grant Staff
                              </button>
                            )
                          )}
                          <button
                            type="button"
                            className="secondary small-action"
                            disabled={busy}
                            onClick={() =>
                              setResetPwTarget({ userId: req.user_id, name: req.name, email: req.email })
                            }
                          >
                            Reset password
                          </button>
                          <button
                            type="button"
                            className="secondary small-action"
                            disabled={busy}
                            onClick={() => toggleActive(req.id, !req.active)}
                          >
                            {req.active ? "Deactivate" : "Activate"}
                          </button>
                          <SoftDeleteAction
                            kind="requester"
                            id={req.id}
                            label={`${req.name} (${req.roll_number})`}
                            onDone={r.reload}
                          />
                        </div>
                      </td>
                    </tr>
                  ))}
                  {!r.data.results.length && (
                    <tr>
                      <td colSpan={6} className="empty">
                        No requester accounts match this filter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <TableControls
              sort={sort}
              order={order}
              pageSize={pageSize}
              options={[
                { value: "created_at", label: "Created date" },
                { value: "name", label: "Name" },
                { value: "roll_number", label: "Roll / ID" },
                { value: "email", label: "Email" },
                { value: "course", label: "Course" },
                { value: "branch", label: "Branch" },
              ]}
              onSort={(v) => { setSort(v); setP(1); }}
              onOrder={(v) => { setOrder(v); setP(1); }}
              onPageSize={(n) => { setPageSize(n); setP(1); }}
            />
            <Pager data={r.data} pageSize={pageSize} onPage={setP} onPageSize={(n) => { setPageSize(n); setP(1); }} />
          </>
        ) : (
          <Loading />
        )}
      </section>
    </>
  );
}

function RequesterEditorScreen({ id }: { id?: string }) {
  return (
    <>
      <Heading
        title={id ? "Edit requester" : "Create requester"}
        eyebrow="ADMINISTRATION / REQUESTERS"
        description={
          id
            ? "Update requester profile details. Changes sync to linked login and recipient records."
            : "Create a new requester account. An account-created email is queued if SMTP credentials are configured."
        }
      >
        <Link className="button secondary" to="/accounts/superadmin/requesters/">
          Back to requesters
        </Link>
      </Heading>
      <DynamicForm
        kind={id ? "requester-edit" : "requester-create"}
        pk={id}
        endpoint={id ? `requesters/${id}/` : "requesters/"}
        submit={id ? "Save changes" : "Create requester"}
        cancelTo="/accounts/superadmin/requesters/"
        onSuccess={() => href("/accounts/superadmin/requesters/")}
      />
    </>
  );
}


function RequesterDetailScreen({ id }: { id: string }) {
  const { user } = useContext(Auth);
  const r = useResource<RequesterDetail>(`requester-lookup/${id}/`);
  return (
    <>
      <Heading
        title={r.data ? `${r.data.name}` : "Requester profile"}
        eyebrow="REQUESTER / PROFILE"
        description={
          r.data ? `${r.data.roll_number} · ${r.data.course}` : undefined
        }
      >
        {r.data?.can_edit && (
          <Link
            className="button"
            to={`/accounts/superadmin/requesters/${id}/`}
          >
            Edit requester
          </Link>
        )}
        {user?.role !== "dept_admin" && (
          <Link className="button secondary" to="/issue/">
            Issue items
          </Link>
        )}
      </Heading>
      <ErrorBox message={r.error} />
      {!r.data && !r.error && <Loading />}
      {r.data && (
        <>
          <section className="panel spares">
            <div className="profile-grid">
              <div>
                <span>Full name</span>
                <strong>{r.data.name}</strong>
              </div>
              <div>
                <span>Roll / Employee ID</span>
                <strong>{r.data.roll_number}</strong>
              </div>
              <div>
                <span>Course / Category</span>
                <strong>{r.data.course}</strong>
              </div>
              <div>
                <span>Branch / Discipline</span>
                <strong>{r.data.branch}</strong>
              </div>
              <div>
                <span>Specialization</span>
                <strong>{r.data.specialization || "—"}</strong>
              </div>
              <div>
                <span>Email</span>
                <strong>{r.data.email}</strong>
              </div>
              <div>
                <span>Contact no.</span>
                <strong>{r.data.contact_number || "—"}</strong>
              </div>
              <div>
                <span>Account status</span>
                <strong>
                  <span className={`badge ${r.data.active ? "ok" : "bad"}`}>
                    {r.data.active ? "Active" : "Deactivated"}
                  </span>
                </strong>
              </div>
            </div>
          </section>
          <section className="panel spares">
            <h2>Recent borrowings</h2>
            <ClientPaged
              items={r.data.borrowings}
              defaultSort="issued_at"
              defaultOrder="desc"
              sortOptions={[
                { value: "issued_at", label: "Issued date", get: (b) => b.issued_at || "" },
                { value: "item", label: "Component", get: (b) => b.item },
                { value: "department", label: "Department", get: (b) => b.department_code || b.department },
                { value: "quantity", label: "Qty", get: (b) => b.quantity },
                { value: "outstanding", label: "Outstanding", get: (b) => b.outstanding },
                { value: "due_date", label: "Due date", get: (b) => b.due_date || "" },
              ]}
            >
              {(bSlice) => (
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Component</th>
                    <th>Department</th>
                    <th>Qty</th>
                    <th>Outstanding</th>
                    <th>Issued at</th>
                    <th>Due date</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {bSlice.map((b) => (
                    <tr key={b.id}>
                      <td>
                        <Link to={`/stock/${b.component}/`}>
                          {b.item}
                        </Link>
                        <small>{b.barcode}</small>
                      </td>
                      <td>{b.department_code || b.department}</td>
                      <td>
                        {b.quantity} {b.unit}
                      </td>
                      <td>{b.outstanding}</td>
                      <td>{date(b.issued_at)}</td>
                      <td>{b.due_date || "—"}</td>
                      <td>
                        <span
                          className={`badge ${b.closed_at ? "ok" : "warn"}`}
                        >
                          {b.closed_at ? "Closed" : "Open"}
                        </span>
                      </td>
                    </tr>
                  ))}
                  {!bSlice.length && (
                    <tr>
                      <td colSpan={7} className="empty">
                        No borrowing records for this requester in your department.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
              )}
            </ClientPaged>
          </section>
        </>
      )}
    </>
  );
}

function ReportsScreen() {
  const [department, setDepartment] = useState(""),
    [status, setStatus] = useState("all"),
    [qOpen, setQOpen] = useState(false),
    [qIdx, setQIdx] = useState(-1),
    [qSuggest, setQSuggest] = useState<SearchSuggestion[]>([]),
    [stockType, setStockType] = useState("all"),
    [category, setCategory] = useState(""),
    [subCategory, setSubCategory] = useState(""),
    [course, setCourse] = useState(""),
    [dateFrom, setDateFrom] = useState(""),
    [dateTo, setDateTo] = useState(""),
    [q, setQ] = useState(""),
    [p, setP] = useState(1),
    [pageSize, setPageSize] = useState(10),
    [sort, setSort] = useState("issued_at"),
    [order, setOrder] = useState<"asc" | "desc">("desc");

  const queryParams = new URLSearchParams();
  if (department) queryParams.set("department", department);
  if (status && status !== "all") queryParams.set("status", status);
  if (stockType && stockType !== "all") queryParams.set("stock_type", stockType);
  if (category) queryParams.set("category", category);
  if (subCategory) queryParams.set("sub_category", subCategory);
  if (course) queryParams.set("course", course);
  if (dateFrom) queryParams.set("date_from", dateFrom);
  if (dateTo) queryParams.set("date_to", dateTo);
  if (q.trim()) queryParams.set("q", q.trim());

  const listQuery = new URLSearchParams(queryParams);
  listQuery.set("page", String(p));
  listQuery.set("page_size", String(pageSize));
  listQuery.set("sort", sort);
  listQuery.set("order", order);
  const r = useResource<ReportsResponse>(`reports/?${listQuery.toString()}`);

  const exportUrl = (fmt: "csv" | "xlsx") => {
    const ep = new URLSearchParams(queryParams);
    ep.set("export_format", fmt);
    return `/api/portal/v1/reports/export/?${ep.toString()}`;
  };

  const statusBadgeClass = (s: string) => {
    if (s === "overdue") return "bad";
    if (s === "due_soon") return "warn";
    if (s === "open") return "info";
    if (s === "closed") return "ok";
    return "muted";
  };

  return (
    <>
      <Heading
        title="Reports & analytics"
        eyebrow="LAB TRACKING / COMPONENT ISSUANCES"
        description="Track every issued component, recipient, expected return date, and status. Export filtered results to Excel or CSV."
      >
        <a
          className="button secondary"
          href={exportUrl("csv")}
          download
        >
          Export CSV
        </a>
        <a
          className="button"
          href={exportUrl("xlsx")}
          download
        >
          Export Excel (.xlsx)
        </a>
      </Heading>
      {r.data && (
        <div className="stats">
          <article>
            <span>Total records</span>
            <strong>{r.data.summary.total_records}</strong>
            <small>
              {r.data.summary.total_issued} total units issued
            </small>
          </article>
          <article>
            <span>Open borrowings</span>
            <strong>{r.data.summary.open_count}</strong>
            <small>
              {r.data.summary.total_outstanding} units outstanding
            </small>
          </article>
          <article>
            <span>Due soon / overdue</span>
            <strong>
              {r.data.summary.due_soon_count + r.data.summary.overdue_count}
            </strong>
            <small>
              {r.data.summary.overdue_count} overdue ·{" "}
              {r.data.summary.due_soon_count} due in ≤5 days
            </small>
          </article>
          <article>
            <span>Returned / exceptions</span>
            <strong>{r.data.summary.total_returned}</strong>
            <small>
              {r.data.summary.total_damaged} damaged ·{" "}
              {r.data.summary.total_missing} missing
            </small>
          </article>
        </div>
      )}
      <section className="panel">
        <div className="reports-filters">
          {r.data?.meta.can_choose_department && (
            <label>
              Department
              <select
                value={department}
                onChange={(e) => {
                  setDepartment(e.target.value);
                  setP(1);
                }}
              >
                <option value="">All departments</option>
                {r.data.meta.departments.map((d) => (
                  <option key={d.id} value={String(d.id)}>
                    {d.code} — {d.name}
                  </option>
                ))}
                <option value="unassigned">Unassigned</option>
              </select>
            </label>
          )}
          <label>
            Status
            <select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setP(1);
              }}
            >
              <option value="all">All statuses</option>
              <option value="open">Issued / Open</option>
              <option value="due_soon">Due soon (≤5 days)</option>
              <option value="overdue">Overdue</option>
              <option value="closed">Returned / Closed</option>
              <option value="consumed">Consumed</option>
            </select>
          </label>
          <label>
            Stock type
            <select
              value={stockType}
              onChange={(e) => {
                setStockType(e.target.value);
                setP(1);
              }}
            >
              <option value="all">All types</option>
              <option value="reusable">Returnable</option>
              <option value="consumable">Consumable</option>
            </select>
          </label>
          <label>
            Category
            <select
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                setSubCategory("");
                setP(1);
              }}
            >
              <option value="">All categories</option>
              {r.data?.meta.categories.map((c) => (
                <option key={c.id} value={String(c.id)}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Sub category
            <select
              value={subCategory}
              onChange={(e) => {
                setSubCategory(e.target.value);
                setP(1);
              }}
            >
              <option value="">All sub categories</option>
              {(r.data?.meta.sub_categories ?? [])
                .filter((s) => !category || s.category_id === Number(category))
                .map((s) => (
                  <option key={s.id} value={String(s.id)}>
                    {s.name}
                  </option>
                ))}
            </select>
          </label>
          <label>
            Course / Category
            <select
              value={course}
              onChange={(e) => {
                setCourse(e.target.value);
                setP(1);
              }}
            >
              <option value="">All courses</option>
              {r.data?.meta.courses.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
          <label>
            Issued from
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => {
                setDateFrom(e.target.value);
                setP(1);
              }}
            />
          </label>
          <label>
            Issued to
            <input
              type="date"
              value={dateTo}
              onChange={(e) => {
                setDateTo(e.target.value);
                setP(1);
              }}
            />
          </label>
          <label className="reports-filter-search">
            Search
            <div className="suggest-wrap">
              <input
                type="text"
                autoComplete="off"
                placeholder="Component, barcode, roll/ID, name, email..."
                value={q}
                onFocus={() => setQOpen(true)}
                onBlur={() => {
                  setQOpen(false);
                  setQIdx(-1);
                }}
                onChange={(e) => {
                  setQ(e.target.value);
                  setP(1);
                  setQOpen(true);
                  setQIdx(-1);
                }}
                onKeyDown={(e) => {
                  if (!qOpen || !qSuggest.length) return;
                  if (e.key === "ArrowDown") {
                    e.preventDefault();
                    setQIdx((i) => (i + 1) % qSuggest.length);
                  } else if (e.key === "ArrowUp") {
                    e.preventDefault();
                    setQIdx((i) => (i - 1 + qSuggest.length) % qSuggest.length);
                  } else if (e.key === "Escape") {
                    setQOpen(false);
                  } else if (e.key === "Enter" && qIdx >= 0 && qSuggest[qIdx]) {
                    e.preventDefault();
                    setQ(qSuggest[qIdx].value);
                    setP(1);
                    setQOpen(false);
                    setQIdx(-1);
                  }
                }}
              />
              <SuggestDropdown
                query={q}
                scope="reports"
                open={qOpen}
                activeIdx={qIdx}
                onHover={setQIdx}
                onPick={(s) => {
                  setQ(s.value);
                  setP(1);
                  setQOpen(false);
                  setQIdx(-1);
                }}
                onClose={() => setQOpen(false)}
                onItems={setQSuggest}
              />
            </div>
          </label>
        </div>
        <ErrorBox message={r.error} />
        {r.data ? (
          <>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Issued at</th>
                    <th>Component</th>
                    <th>Dept / Category</th>
                    <th>Type</th>
                    <th>Issued to</th>
                    <th>Qty</th>
                    <th>Ret / Dmg / Miss</th>
                    <th>Outstanding</th>
                    <th>Expected return</th>
                    <th>Status</th>
                    <th>Issued by</th>
                  </tr>
                </thead>
                <tbody>
                  {r.data.results.map((row) => (
                    <tr key={row.key}>
                      <td>{date(row.issued_at)}</td>
                      <td>
                        <Link to={`/stock/${row.component_id}/`}>
                          <b>{row.component_name}</b>
                        </Link>
                        <small>{row.barcode}</small>
                      </td>
                      <td>
                        {row.department_code}
                        <small>
                          {row.category
                            ? `${row.category}${row.sub_category ? ` → ${row.sub_category}` : ""}`
                            : "—"}
                        </small>
                      </td>
                      <td>{row.stock_type_label}</td>
                      <td>
                        {row.requester_id ? (
                          <Link to={`/requesters/${row.requester_id}/`}>
                            <b>
                              {row.roll} — {row.name}
                            </b>
                          </Link>
                        ) : (
                          <b>
                            {row.roll}
                            {row.name && row.name !== row.roll
                              ? ` — ${row.name}`
                              : ""}
                          </b>
                        )}
                        <small>
                          {[row.course, row.branch, row.contact_number]
                            .filter(Boolean)
                            .join(" · ") || row.email || "—"}
                        </small>
                      </td>
                      <td>
                        {row.quantity} {row.unit}
                      </td>
                      <td>
                        {row.stock_type === "reusable"
                          ? `${row.returned} / ${row.damaged} / ${row.missing}`
                          : "—"}
                      </td>
                      <td>
                        {row.stock_type === "reusable" ? row.outstanding : "—"}
                      </td>
                      <td>{row.due_date || "—"}</td>
                      <td>
                        <span className={`badge ${statusBadgeClass(row.status)}`}>
                          {row.status_label}
                        </span>
                      </td>
                      <td>
                        <div>{row.issued_by}</div>
                        {row.borrowing_id && row.outstanding > 0 && (
                          <div style={{ marginTop: 4 }}>
                            <SendReminderButton borrowingId={row.borrowing_id} />
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                  {!r.data.results.length && (
                    <tr>
                      <td colSpan={11} className="empty">
                        No component issuance records match the selected filters.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <TableControls
              sort={sort}
              order={order}
              pageSize={pageSize}
              options={[
                { value: "issued_at", label: "Issued date" },
                { value: "component_name", label: "Component" },
                { value: "department_code", label: "Department" },
                { value: "category", label: "Category" },
                { value: "sub_category", label: "Sub category" },
                { value: "roll", label: "Roll / ID" },
                { value: "name", label: "Name" },
                { value: "quantity", label: "Qty" },
                { value: "returned", label: "Returned" },
                { value: "outstanding", label: "Outstanding" },
                { value: "due_date", label: "Due date" },
                { value: "status", label: "Status" },
              ]}
              onSort={(v) => { setSort(v); setP(1); }}
              onOrder={(v) => { setOrder(v); setP(1); }}
              onPageSize={(n) => { setPageSize(n); setP(1); }}
            />
            <Pager data={r.data} pageSize={pageSize} onPage={setP} onPageSize={(n) => { setPageSize(n); setP(1); }} />
          </>
        ) : (
          <Loading />
        )}
      </section>
    </>
  );
}


function ActiveSessionsScreen() {
  const { user } = useContext(Auth);
  const [role, setRole] = useState("all"),
    [q, setQ] = useState(""),
    [p, setP] = useState(1),
    [pageSize, setPageSize] = useState(10),
    [sort, setSort] = useState("last_seen_at"),
    [order, setOrder] = useState<"asc" | "desc">("desc"),
    [busyId, setBusyId] = useState<number | null>(null),
    [error, setError] = useState("");
  const { notice } = useContext(Auth);
  const r = useResource<ActiveSessionsPage>(
    `active-sessions/?role=${encodeURIComponent(role)}&q=${encodeURIComponent(q)}&page=${p}&page_size=${pageSize}&sort=${sort}&order=${order}`,
  );
  const keys = useRef<Record<number, string>>({});

  async function forceLogout(id: number, label: string) {
    if (!window.confirm(`Force logout ${label}? Their active session will end immediately.`))
      return;
    keys.current[id] ??= token();
    setBusyId(id);
    setError("");
    try {
      const res = await api<{ detail: string }>(
        `active-sessions/${id}/force-logout/`,
        "POST",
        { token: keys.current[id] },
      );
      delete keys.current[id];
      notice(res.detail || `${label} signed out.`);
      r.reload();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <Heading
        title="Active sessions"
        eyebrow="ADMINISTRATION / LIVE LOGIN CONTROL"
        description="Each account is limited to one active session at a time. Signing in on another device automatically ends the previous session. You can also force logout any user below."
      >
        <button type="button" className="secondary" onClick={r.reload}>
          Refresh
        </button>
        <Link className="button secondary" to="/accounts/superadmin/">
          Back to Admin
        </Link>
      </Heading>
      <div className="stats">
        {(user?.role === "superadmin"
          ? [
              ["all", "Active logins", "Currently signed in"],
              ["superadmin", "Superadmins", "Active admin sessions"],
              ["dept_admin", "Dept Admins", "Active dept admin sessions"],
              ["staff", "Lab staff", "Active staff sessions"],
              ["requester", "Requesters", "Active requester sessions"],
            ]
          : [
              ["all", "Active logins", "Your department"],
              ["staff", "Lab staff", "Active staff sessions"],
              ["requester", "Requesters", "Active requester sessions"],
            ]
        ).map(([k, title, sub]) => (
          <button
            type="button"
            className={`stat stat-filter ${role === k ? "selected" : ""}`}
            key={k}
            onClick={() => {
              setRole(k);
              setP(1);
            }}
          >
            <span>{title}</span>
            <b>{r.data?.counts?.[k as keyof ActiveSessionsPage["counts"]] ?? 0}</b>
            <small>{sub}</small>
          </button>
        ))}
      </div>
      <section className="panel spares">
        <Search
          value={q}
          onChange={(x) => {
            setQ(x);
            setP(1);
          }}
          label="Search active sessions"
          placeholder="Name, username, email, IP address, or device"
        />
        <ErrorBox message={error || r.error} />
        {r.data ? (
          <>
            <TableControls
              sort={sort}
              order={order}
              pageSize={pageSize}
              options={[
                { value: "last_seen_at", label: "Last active" },
                { value: "logged_in_at", label: "Signed in" },
                { value: "name", label: "Name" },
                { value: "username", label: "Username" },
                { value: "role", label: "Role" },
                { value: "ip", label: "IP address" },
              ]}
              onSort={(v) => { setSort(v); setP(1); }}
              onOrder={(v) => { setOrder(v); setP(1); }}
              onPageSize={(n) => { setPageSize(n); setP(1); }}
            />
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>User</th>
                    <th>Role</th>
                    <th>IP address</th>
                    <th>Browser / Device</th>
                    <th>Signed in</th>
                    <th>Last active</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {r.data.results.map((s) => (
                    <tr key={s.id}>
                      <td>
                        <b>{s.name}</b>
                        <small>{s.email || s.username}</small>
                      </td>
                      <td>
                        <span
                          className={`badge ${
                            s.active_role === "superadmin" || s.active_role === "dept_admin"
                              ? "info"
                              : s.active_role === "staff"
                                ? "ok"
                                : "warn"
                          }`}
                        >
                          {s.active_role}
                        </span>
                      </td>
                      <td className="mono">{s.ip_address}</td>
                      <td>{s.device_label}</td>
                      <td>{date(s.logged_in_at)}</td>
                      <td>{date(s.last_seen_at)}</td>
                      <td>
                        {s.is_current ? (
                          <span className="badge ok">This session</span>
                        ) : (
                          <button
                            type="button"
                            className="danger small-action"
                            disabled={busyId === s.id}
                            onClick={() => void forceLogout(s.id, s.name)}
                          >
                            {busyId === s.id ? "Ending…" : "Force logout"}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                  {!r.data.results.length && (
                    <tr>
                      <td colSpan={7} className="empty">
                        No active sessions match this filter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <Pager
              data={r.data}
              pageSize={pageSize}
              onPage={setP}
              onPageSize={(n) => { setPageSize(n); setP(1); }}
            />
          </>
        ) : (
          !r.error && <Loading />
        )}
      </section>
    </>
  );
}

function AuditLogsScreen() {
  const [category, setCategory] = useState(
      new URLSearchParams(location.search).get("category") || "all",
    ),
    [q, setQ] = useState(new URLSearchParams(location.search).get("q") || ""),
    [p, setP] = useState(1),
    [pageSize, setPageSize] = useState(10),
    [sort, setSort] = useState("date"),
    [order, setOrder] = useState<"asc" | "desc">("desc");
  const r = useResource<AuditLogPage>(
    `audit-logs/?category=${encodeURIComponent(category)}&q=${encodeURIComponent(q)}&page=${p}&page_size=${pageSize}&sort=${sort}&order=${order}`,
  );
  const categories: [string, string][] = [
    ["all", "All"],
    ["stock", "Stock"],
    ["catalog", "Catalog"],
    ["request", "Requests"],
    ["admin", "Administration"],
    ["auth", "Authentication"],
    ["scanner", "Scanner"],
  ];
  return (
    <>
      <Heading
        title="Audit logs"
        eyebrow="ADMINISTRATION / AUDIT TRAIL"
        description="Monitor every authentication, stock, catalog, requisition, scanner, and administration operation."
      >
        <Link className="button secondary" to="/accounts/superadmin/">
          Back to Admin
        </Link>
      </Heading>
      <section className="panel">
        <div className="audit-filters">
          {categories.map(([key, label]) => (
            <button
              key={key}
              type="button"
              className={`secondary small-action ${category === key ? "active" : ""}`}
              onClick={() => {
                setCategory(key);
                setP(1);
              }}
            >
              {label}
              {r.data?.counts && key in r.data.counts
                ? ` (${r.data.counts[key]})`
                : ""}
            </button>
          ))}
        </div>
        <Search
          value={q}
          onChange={(x) => {
            setQ(x);
            setP(1);
          }}
          suggestScope="audit"
          label="Search audit logs"
          placeholder="Actor, action, target, department, details, or IP"
        />
        <ErrorBox message={r.error} />
        {r.data ? (
          <>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    {[
                      "Date (IST) / Actor",
                      "Category",
                      "Action",
                      "Target",
                      "Department",
                      "Details",
                    ].map((x) => (
                      <th key={x}>{x}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {r.data.results.map((entry) => (
                    <tr key={entry.id}>
                      <td className="nowrap">
                        {date(entry.created_at)}
                        <small>
                          {entry.actor_name} ({entry.actor_role})
                          {entry.ip_address ? ` · ${entry.ip_address}` : ""}
                        </small>
                      </td>
                      <td>
                        <span className="badge available">
                          {entry.category_display}
                        </span>
                      </td>
                      <td className="mono">{entry.action}</td>
                      <td>
                        {entry.target_label || "—"}
                        {entry.target_type && (
                          <small>
                            {entry.target_type}
                            {entry.target_id ? ` #${entry.target_id}` : ""}
                          </small>
                        )}
                      </td>
                      <td className="mono">{entry.department_code || "—"}</td>
                      <td>{entry.details || "—"}</td>
                    </tr>
                  ))}
                  {!r.data.results.length && (
                    <tr>
                      <td colSpan={6} className="empty">
                        No audit log entries match this filter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <TableControls
              sort={sort}
              order={order}
              pageSize={pageSize}
              options={[
                { value: "date", label: "Date" },
                { value: "actor", label: "Actor" },
                { value: "category", label: "Category" },
                { value: "action", label: "Action" },
                { value: "department", label: "Department" },
                { value: "target", label: "Target" },
              ]}
              onSort={(v) => { setSort(v); setP(1); }}
              onOrder={(v) => { setOrder(v); setP(1); }}
              onPageSize={(n) => { setPageSize(n); setP(1); }}
            />
            <Pager data={r.data} pageSize={pageSize} onPage={setP} onPageSize={(n) => { setPageSize(n); setP(1); }} />
          </>
        ) : (
          !r.error && <Loading />
        )}
      </section>
    </>
  );
}

function AuthScreen({
  kind,
}: {
  kind: "login" | "staff-signup" | "requester-signup";
}) {
  const { refresh } = useContext(Auth);
  const [rolePrompt, setRolePrompt] = useState<{
    available_roles: string[];
    user_name: string;
  } | null>(null);
  const [roleBusy, setRoleBusy] = useState(false);
  const [roleError, setRoleError] = useState("");
  const login = kind === "login",
    staff = kind === "staff-signup";

  async function chooseRole(chosen: string) {
    setRoleBusy(true);
    setRoleError("");
    try {
      const res = await api<Session>("auth/select-role/", "POST", {
        role: chosen,
      });
      await refresh();
      const user = res.user;
      href(
        user?.role === "superadmin" || user?.role === "dept_admin"
          ? "/accounts/superadmin/"
          : user?.role === "requester"
            ? "/requester/"
            : "/",
      );
    } catch (e) {
      setRoleError((e as Error).message);
    } finally {
      setRoleBusy(false);
    }
  }

  return (
    <div className="narrow login">
      <p className="eyebrow">
        {rolePrompt
          ? "SELECT WORKSPACE"
          : login
            ? "WELCOME TO YOUR WORKSPACE"
            : staff
              ? "IIT BHILAI / STAFF ACCESS"
              : "IIT BHILAI / REQUESTER ACCESS"}
      </p>
      <h1>
        {rolePrompt
          ? `Continue as…`
          : login
            ? "Sign in"
            : staff
              ? "Request a staff account"
              : "Create a requester account"}
      </h1>
      <p className="muted">
        {rolePrompt
          ? `Welcome, ${rolePrompt.user_name}. Your account has both staff and requester access — choose which workspace to open.`
          : login
            ? "Access your lab inventory, requests, and records."
            : staff
              ? "Enter your details below. A superadmin will review your request before you can sign in."
              : "Select Course → Branch → Specialization, then register to request in-stock lab items. Your account is active immediately; no approval is needed."}
      </p>
      {rolePrompt ? (
        <div className="role-picker">
          <ErrorBox message={roleError} />
          {rolePrompt.available_roles.includes("superadmin") && (
            <button
              type="button"
              className="role-choice-btn"
              disabled={roleBusy}
              onClick={() => void chooseRole("superadmin")}
            >
              <Icon name="admin" />
              <span>
                <b>Superadmin / Staff</b>
                <small>Manage inventory, users, departments, and approvals</small>
              </span>
            </button>
          )}
          {rolePrompt.available_roles.includes("dept_admin") && (
            <button
              type="button"
              className="role-choice-btn"
              disabled={roleBusy}
              onClick={() => void chooseRole("dept_admin")}
            >
              <Icon name="admin" />
              <span>
                <b>Department Admin</b>
                <small>Manage department staff, requesters, catalog, sessions, and audit logs</small>
              </span>
            </button>
          )}
          {rolePrompt.available_roles.includes("staff") && (
            <button
              type="button"
              className="role-choice-btn"
              disabled={roleBusy}
              onClick={() => void chooseRole("staff")}
            >
              <Icon name="admin" />
              <span>
                <b>Lab Staff</b>
                <small>Receive, issue, return stock and handle requests</small>
              </span>
            </button>
          )}
          {rolePrompt.available_roles.includes("requester") && (
            <button
              type="button"
              className="role-choice-btn"
              disabled={roleBusy}
              onClick={() => void chooseRole("requester")}
            >
              <Icon name="requests" />
              <span>
                <b>Requester</b>
                <small>Browse available lab items and submit requests</small>
              </span>
            </button>
          )}
          <button
            type="button"
            className="secondary"
            disabled={roleBusy}
            onClick={() => {
              setRolePrompt(null);
              setRoleError("");
            }}
          >
            Use a different account
          </button>
        </div>
      ) : (
        <DynamicForm
          kind={kind}
          endpoint={
            login
              ? "auth/login/"
              : `auth/signup/${staff ? "staff" : "requester"}/`
          }
          submit={
            login
              ? "Sign in to workspace"
              : staff
                ? "Submit for approval"
                : "Create account & continue"
          }
          onSuccess={(result) => {
            if (staff) {
              href("/accounts/signup/submitted/");
              return;
            }
            const rObj = result as Session & {
              requires_role_selection?: boolean;
              available_roles?: string[];
              user_name?: string;
            };
            if (rObj.requires_role_selection && rObj.available_roles?.length) {
              setRolePrompt({
                available_roles: rObj.available_roles,
                user_name: rObj.user_name || "User",
              });
              return;
            }
            const user = rObj.user;
            href(
              user?.role === "superadmin"
                ? "/accounts/superadmin/"
                : user?.role === "requester"
                  ? "/requester/"
                  : "/",
            );
          }}
        />
      )}
      {login ? (
        <>
          <div className="auth-divider">
            <span>New to Lab Inventory?</span>
          </div>
          <div className="signup-choices">
            <Link to="/accounts/requester/signup/">
              <Icon name="requests" />
              <span>
                <b>Requester account</b>
                <small>Students and borrowers · Instant access</small>
              </span>
              <span aria-hidden="true">↗</span>
            </Link>
            <Link to="/accounts/signup/">
              <Icon name="admin" />
              <span>
                <b>Request staff access</b>
                <small>Lab staff · Superadmin approval</small>
              </span>
              <span aria-hidden="true">↗</span>
            </Link>
          </div>
        </>
      ) : staff ? (
        <>
          <p className="muted">
            Student / requester?{" "}
            <Link to="/accounts/requester/signup/">
              Create a requester account
            </Link>
          </p>
          <p className="muted">
            Already approved? <Link to="/accounts/login/">Sign in</Link>
          </p>
        </>
      ) : (
        <p className="muted">
          Already registered? <Link to="/accounts/login/">Sign in</Link> · Lab
          staff? <Link to="/accounts/signup/">Request staff access</Link>
        </p>
      )}
    </div>
  );
}

function AssignmentScreen({ id }: { id: string }) {
  const r = useResource<{ subject: string }>(`schemas/assignment/${id}/`);
  return (
    <div className="narrow">
      <p className="eyebrow">SUPERADMIN / STAFF DEPARTMENT</p>
      <h1>Assign staff department</h1>
      <p className="muted">
        Set the department for {r.data?.subject}. This account can access stock
        only in the assigned department. Its username and password stay the
        same.
      </p>
      <DynamicForm
        kind="assignment"
        pk={id}
        endpoint={`assignments/${id}/`}
        submit="Save department assignment"
        cancelTo="/accounts/superadmin/"
        onSuccess={() => href("/accounts/superadmin/")}
      />
    </div>
  );
}
function Screen({ path, user }: { path: string; user: User }) {
  if (path === "/accounts/login/") return <AuthScreen kind="login" />;
  const isAdmin = user.role === "superadmin" || user.role === "dept_admin";
  if (path === "/accounts/superadmin/requesters/")
    return isAdmin ? (
      <RequestersScreen />
    ) : (
      <ErrorBox message="Admin access required." />
    );
  if (path === "/accounts/superadmin/requesters/new/")
    return isAdmin ? (
      <RequesterEditorScreen />
    ) : (
      <ErrorBox message="Admin access required." />
    );
  const reqEdit = path.match(/^\/accounts\/superadmin\/requesters\/(\d+)\/$/);
  if (reqEdit)
    return isAdmin ? (
      <RequesterEditorScreen id={reqEdit[1]} />
    ) : (
      <ErrorBox message="Admin access required." />
    );
  if (path === "/accounts/superadmin/sessions/")
    return isAdmin ? (
      <ActiveSessionsScreen />
    ) : (
      <ErrorBox message="Admin access required." />
    );
  if (path === "/accounts/superadmin/audit-logs/")
    return isAdmin ? (
      <AuditLogsScreen />
    ) : (
      <ErrorBox message="Admin access required." />
    );
  if (path === "/accounts/superadmin/academics/")
    return isAdmin ? (
      <CatalogScreen academic />
    ) : (
      <ErrorBox message="Admin access required." />
    );
  if (path === "/accounts/superadmin/" || path === "/accounts/dept-admin/")
    return isAdmin ? (
      <AdminScreen />
    ) : (
      <ErrorBox message="Admin access required." />
    );
  const assignment = path.match(
    /^\/accounts\/superadmin\/(?:assignment\/(\d+)\/|staff\/(\d+)\/department\/)$/,
  );
  if (assignment)
    return user.role === "superadmin" ? <AssignmentScreen id={assignment[1] || assignment[2]} /> : <ErrorBox message="Superadmin access required." />;
  const education = path.match(
    /^\/accounts\/superadmin\/education\/(branch|course|specialization)\/(new|\d+)\/$/,
  );
  if (education)
    return (
      <CatalogEditor
        kind={education[1]}
        id={education[2] === "new" ? undefined : education[2]}
      />
    );
  if (path === "/accounts/superadmin/departments/new/")
    return user.role === "superadmin" ? <CatalogEditor kind="department" /> : <ErrorBox message="Superadmin access required." />;
  if (path === "/requester/cart/") return <CartScreen />;
  if (path === "/requester/request/new/") return <CustomRequestScreen />;
  if (path === "/requester/requests/" || path === "/requests/")
    return <RequestsScreen />;
  if (path === "/stock/receive/") return <StockForm kind="receive" />;
  if (path === "/issue/")
    return user.role === "dept_admin" ? <ErrorBox message="Department Admin accounts cannot issue or return items." /> : <StockForm kind="issue" />;
  if (path === "/maintenance/") return <StockForm kind="repair" />;
  if (path === "/return/")
    return user.role === "dept_admin" ? <ErrorBox message="Department Admin accounts cannot issue or return items." /> : <ReturnScreen />;
  if (path === "/history/") return <HistoryScreen />;
  if (path === "/reports/")
    return user.role === "superadmin" || user.role === "dept_admin" || user.can_reports ? (
      <ReportsScreen />
    ) : (
      <ErrorBox message="Reports/Analytics access required. Ask a superadmin to assign the Reports/Analytics group." />
    );
  const reqProfile = path.match(/^\/requesters\/(\d+)\/$/);
  if (reqProfile)
    return user.role !== "requester" ? (
      <RequesterDetailScreen id={reqProfile[1]} />
    ) : (
      <ErrorBox message="Staff access required." />
    );
  if (path === "/labels/") return <LabelsScreen />;
  const detail = path.match(/^\/stock\/(\d+)\/$/);
  if (detail) return <DetailScreen id={detail[1]} />;
  const catalog = path.match(/^\/catalog\/([^/]+)\/(new|\d+)\/$/);
  if (catalog)
    return (
      <CatalogEditor
        kind={catalog[1]}
        id={catalog[2] === "new" ? undefined : catalog[2]}
      />
    );
  if (path === "/catalog/") return <CatalogScreen />;
  if (path === "/" || path === "/requester/")
    return <InventoryScreen requester={user.role === "requester"} />;
  return (
    <>
      <Heading title="Page not found" />
      <Link to="/">Return to inventory</Link>
    </>
  );
}
function pageTitle(path: string) {
  if (path === "/") return "Inventory overview";
  if (path === "/requester/") return "Available items";
  if (path === "/requester/cart/") return "My cart";
  if (path === "/requester/requests/") return "My requests";
  if (path === "/requester/request/new/") return "Custom request";
  if (path === "/requests/") return "Item requests";
  if (path === "/stock/receive/") return "Receive stock";
  if (/^\/stock\/\d+/.test(path)) return "Item record";
  if (path === "/issue/") return "Issue items";
  if (path === "/return/") return "Accept return";
  if (path === "/maintenance/") return "Release repaired stock";
  if (path === "/history/") return "Transaction history";
  if (path === "/reports/") return "Reports & analytics";
  if (path.startsWith("/requesters/")) return "Requester profile";
  if (path === "/labels/") return "Print labels";
  if (path === "/catalog/") return "Catalog & recipients";
  if (path.startsWith("/catalog/"))
    return path.includes("/new/")
      ? "Add catalog record"
      : "Edit catalog record";
  if (path.includes("/departments/new/")) return "Create department";
  if (path.includes("/education/")) return "Academic options";
  if (path.includes("/assignment/") || path.includes("/staff/"))
    return "Staff department";
  if (path === "/accounts/superadmin/requesters/new/") return "Create requester";
  if (path.startsWith("/accounts/superadmin/requesters/")) return "Requesters";
  if (path === "/accounts/superadmin/sessions/") return "Active sessions";
  if (path === "/accounts/superadmin/audit-logs/") return "Audit logs";
  if (path.startsWith("/accounts/superadmin")) return "Administration";
  return "Lab workspace";
}
function Footer() {
  return (
    <footer className="workspace-footer">
      <span>IIT Bhilai · Lab operations</span>
      <span>
        Internal workspace <span className="footer-dot">·</span> All times IST
      </span>
    </footer>
  );
}
function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="auth-layout">
      <aside className="auth-hero">
        <Link className="brand" to="/accounts/login/">
          <span className="brand-mark">
            <Icon name="box" />
          </span>
          <span>
            Lab Inventory<small>IIT BHILAI</small>
          </span>
        </Link>
        <div className="auth-hero-content">
          <span className="auth-kicker">A WORKSPACE FOR YOUR LAB</span>
          <h2>
            Every item.
            <br />
            Every issue.
            <br />
            <em>Accounted for.</em>
          </h2>
          <p>
            A clear view of lab stock, from the moment it arrives to the moment
            it returns.
          </p>
          <div className="auth-features">
            <span>
              <Icon name="scan" /> Barcode-based inventory
            </span>
            <span>
              <Icon name="requests" /> Simple requests and issues
            </span>
            <span>
              <Icon name="history" /> A complete transaction history
            </span>
          </div>
        </div>
        <div className="auth-hero-footer">
          <img
            className="auth-institute-logo"
            src="/static/portal/iit-bhilai-logo.png"
            alt="IIT Bhilai logo"
          />
          <span>Indian Institute of Technology Bhilai</span>
        </div>
      </aside>
      <div className="auth-content">
        <main id="main-content" tabIndex={-1}>
          {children}
        </main>
        <Footer />
      </div>
    </div>
  );
}
function App() {
  const route = usePath(),
    path = route.split("?")[0];
  const [user, setUser] = useState<User | null>(null),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [message, setMessage] = useState(""),
    [cartCount, setCount] = useState(0),
    [menu, setMenu] = useState(false);
  const messageRoute = useRef("");
  function notice(text: string) {
    setMessage(text);
    queueMicrotask(() => {
      messageRoute.current = location.pathname + location.search;
    });
  }
  async function refresh() {
    const current = await api<Session>("session/");
    setCsrf(current.csrf);
    setUser(current.user);
  }
  async function refreshCart() {
    try {
      setCount((await api<Cart>("cart/")).total);
    } catch {
      setCount(0);
    }
  }
  useEffect(() => {
    const expired = () => {
      notice("Your session ended. Please sign in again.");
      setUser(null);
      href("/accounts/login/");
    };
    window.addEventListener("portal-session-expired", expired);
    return () => window.removeEventListener("portal-session-expired", expired);
  }, []);
  useEffect(() => {
    refresh()
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
    document.documentElement.classList.add("js");
  }, []);
  useEffect(() => {
    if (user?.role === "requester") void refreshCart();
    else setCount(0);
  }, [user?.id]);
  useEffect(() => {
    setMenu(false);
    if (messageRoute.current !== route) setMessage("");
    document.title = `${pageTitle(path)} · IIT Bhilai Lab Inventory`;
  }, [route]);
  useEffect(() => {
    document.body.classList.toggle("nav-open", menu);
  }, [menu]);
  useEffect(() => {
    document.body.classList.toggle("app-page", !!user);
    document.body.classList.toggle("auth-page", !user);
  }, [user]);
  useEffect(() => {
    const resize = () => {
        if (window.innerWidth > 1050) setMenu(false);
      },
      escape = (e: KeyboardEvent) => {
        if (e.key === "Escape") setMenu(false);
      };
    window.addEventListener("resize", resize);
    window.addEventListener("keydown", escape);
    return () => {
      window.removeEventListener("resize", resize);
      window.removeEventListener("keydown", escape);
    };
  }, []);
  async function signOut() {
    try {
      await api("auth/logout/", "POST", {});
      setMessage("");
      await refresh();
      href("/accounts/login/");
    } catch (e) {
      setError((e as Error).message);
    }
  }
  if (loading)
    return (
      <main>
        <Loading />
      </main>
    );
  if (error)
    return (
      <main>
        <ErrorBox message={error} />
        <button onClick={() => location.reload()}>Retry connection</button>
      </main>
    );
  const context = { user, refresh, notice, cartCount, refreshCart };
  const feedback = message ? (
    <div role="status" className="notice success">
      <Icon name="check" />
      <span>{message}</span>
    </div>
  ) : null;
  const submitted = (
    <div className="narrow login">
      <p className="eyebrow">IIT BHILAI / STAFF ACCESS</p>
      <h1>Request submitted</h1>
      <section className="panel form-panel">
        <span className="badge incomplete">Pending approval</span>
        <p>
          Your staff account is awaiting superadmin approval. You can sign in
          with your email and password after it is approved.
        </p>
        <Link className="button" to="/accounts/login/">
          Go to sign in
        </Link>
      </section>
    </div>
  );
  if (user && user.must_change_password)
    return (
      <Auth.Provider value={context}>
        <IconSprite />
        <AuthLayout>
          {feedback}
          <ForcePasswordChangeScreen user={user} />
        </AuthLayout>
      </Auth.Provider>
    );
  if (!user)
    return (
      <Auth.Provider value={context}>
        <IconSprite />
        <a href="#main-content" className="skip-link">
          Skip to content
        </a>
        <AuthLayout>
          {feedback}
          {path === "/accounts/signup/submitted/" ? (
            submitted
          ) : (
            <AuthScreen
              kind={
                path === "/accounts/signup/"
                  ? "staff-signup"
                  : path === "/accounts/requester/signup/"
                    ? "requester-signup"
                    : "login"
              }
            />
          )}
        </AuthLayout>
      </Auth.Provider>
    );
  const role =
    user.role === "superadmin"
      ? "Superadmin"
      : user.role === "dept_admin"
        ? "Department Admin"
        : user.role === "staff"
          ? "Staff"
          : "Requester";
  const scope =
    user.role === "superadmin"
      ? "All departments"
      : user.role === "staff" || user.role === "dept_admin"
        ? user.department_code || "Department not assigned"
        : user.roll || "Lab workspace";
  const initials = user.name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((x) => x[0])
    .join("")
    .toUpperCase();
  const nav = (to: string, label: string, icon: string, active: boolean) => (
    <Link
      to={to}
      className={`side-link${active ? " is-active" : ""}`}
      aria-current={active ? "page" : undefined}
    >
      <Icon name={icon} />
      {label}
    </Link>
  );
  const inventoryActive =
    path === "/" ||
    path.startsWith("/stock/") ||
    path === "/labels/" ||
    path === "/maintenance/";
  return (
    <Auth.Provider value={context}>
      <IconSprite />
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <aside
        className="app-sidebar"
        id="app-sidebar"
        aria-label="Workspace navigation"
      >
        <div className="sidebar-brand">
          <Link
            className="brand"
            to={user.role === "requester" ? "/requester/" : "/"}
          >
            <span className="brand-mark">
              <Icon name="box" />
            </span>
            <span>
              Lab Inventory<small>IIT BHILAI</small>
            </span>
          </Link>
          <button
            className="icon-button nav-close"
            type="button"
            aria-label="Close navigation"
            onClick={() => setMenu(false)}
          >
            <Icon name="close" />
          </button>
        </div>
        <nav className="sidebar-nav" aria-label="Main navigation">
          <p className="nav-section-title">Workspace</p>
          {user.role !== "requester" ? (
            <>
              {nav("/", "Inventory", "grid", inventoryActive)}
              {nav(
                "/requests/",
                "Item requests",
                "requests",
                path === "/requests/",
              )}
              <p className="nav-section-title">Stock operations</p>
              {user.role !== "dept_admin" && nav("/issue/", "Issue items", "issue", path === "/issue/")}
              {nav(
                "/stock/receive/",
                "Receive stock",
                "box",
                path === "/stock/receive/",
              )}
              {user.role !== "dept_admin" && nav("/return/", "Accept return", "return", path === "/return/")}
              {nav(
                "/maintenance/",
                "Release repaired stock",
                "repair",
                path === "/maintenance/",
              )}
              <p className="nav-section-title">Records</p>
              {nav(
                "/history/",
                "Transaction history",
                "history",
                path === "/history/",
              )}
              {nav(
                "/catalog/",
                "Catalog & recipients",
                "catalog",
                path.startsWith("/catalog/"),
              )}
              {(user.role === "superadmin" || user.role === "dept_admin" || user.can_reports) &&
                nav(
                  "/reports/",
                  "Reports & analytics",
                  "requests",
                  path === "/reports/",
                )}
              {(user.role === "superadmin" || user.role === "dept_admin") && (
                <>
                  <p className="nav-section-title">Administration</p>
                  {nav(
                    "/accounts/superadmin/",
                    user.role === "superadmin" ? "Superadmin" : "Dept Admin",
                    "admin",
                    path.startsWith("/accounts/superadmin/") &&
                      path !== "/accounts/superadmin/audit-logs/" &&
                      path !== "/accounts/superadmin/sessions/" &&
                      !path.startsWith("/accounts/superadmin/requesters/"),
                  )}
                  {nav(
                    "/accounts/superadmin/requesters/",
                    "Requesters",
                    "users",
                    path.startsWith("/accounts/superadmin/requesters/"),
                  )}
                  {nav(
                    "/accounts/superadmin/sessions/",
                    "Active sessions",
                    "admin",
                    path === "/accounts/superadmin/sessions/",
                  )}
                  {nav(
                    "/accounts/superadmin/audit-logs/",
                    "Audit logs",
                    "history",
                    path === "/accounts/superadmin/audit-logs/",
                  )}
                </>
              )}
            </>
          ) : (
            <>
              {nav(
                "/requester/",
                "Available items",
                "grid",
                path === "/requester/",
              )}
              {nav(
                "/requester/cart/",
                "My cart",
                "cart",
                path === "/requester/cart/",
              )}
              {nav(
                "/requester/requests/",
                "My requests",
                "requests",
                path === "/requester/requests/",
              )}
              <p className="nav-section-title">Requests</p>
              {nav(
                "/requester/request/new/",
                "Custom request",
                "plus",
                path === "/requester/request/new/",
              )}
            </>
          )}
        </nav>
        <div className="sidebar-bottom">
          <div className="workspace-label">
            <span className="status-dot" /> {role} workspace
          </div>
          {user.dual_role && (
            <button
              type="button"
              className="secondary switch-role-btn"
              onClick={async () => {
                const target =
                  user.role === "requester"
                    ? user.available_roles?.includes("superadmin")
                      ? "superadmin"
                      : user.available_roles?.includes("dept_admin")
                        ? "dept_admin"
                        : "staff"
                    : "requester";
                await api("auth/switch-role/", "POST", { role: target });
                await refresh();
                href(
                  target === "requester"
                    ? "/requester/"
                    : target === "superadmin" || target === "dept_admin"
                      ? "/accounts/superadmin/"
                      : "/",
                );
              }}
            >
              Switch to {user.role === "requester" ? "Staff" : "Requester"}
            </button>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void signOut();
            }}
          >
            <button className="signout" type="submit">
              <Icon name="logout" />
              Sign out
            </button>
          </form>
          <small className="sidebar-institute">
            Indian Institute of Technology Bhilai
          </small>
        </div>
      </aside>
      <button
        className="nav-backdrop"
        aria-label="Close navigation"
        hidden={!menu}
        onClick={() => setMenu(false)}
      />
      <div className="workspace" id="workspace">
        <header className="topbar">
          <div className="topbar-start">
            <button
              type="button"
              className="icon-button menu-toggle"
              aria-label="Open navigation"
              aria-controls="app-sidebar"
              aria-expanded={menu}
              onClick={() => setMenu(true)}
            >
              <Icon name="menu" />
            </button>
            <div className="breadcrumbs">
              <span>Workspace</span>
              <span className="breadcrumb-divider">/</span>
              <b>{pageTitle(path)}</b>
            </div>
          </div>
          <div className="topbar-end">
            <span className="scope-chip">
              <Icon name="building" />
              {scope}
            </span>
            {(user.role === "staff" || user.role === "dept_admin" || user.role === "superadmin") && (
              <NotificationBell path={path} />
            )}
            <div className="account">
              <span className="avatar">{initials}</span>
              <span className="account-name">
                {user.name}
                <small>{user.designation || role}</small>
              </span>
            </div>
            {user.role === "requester" && (
              <Link
                className="header-cart"
                to="/requester/cart/"
                aria-label={`View cart, ${cartCount} item${cartCount === 1 ? "" : "s"}`}
                aria-current={path === "/requester/cart/" ? "page" : undefined}
              >
                <span className="header-cart-symbol">
                  <Icon name="cart" />
                  <span className="header-cart-count" aria-hidden="true">
                    {cartCount}
                  </span>
                </span>
                <span className="header-cart-label">Cart</span>
              </Link>
            )}
          </div>
        </header>
        <main id="main-content" tabIndex={-1}>
          {feedback}
          <Screen key={route} path={path} user={user} />
        </main>
        <Footer />
      </div>
    </Auth.Provider>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
