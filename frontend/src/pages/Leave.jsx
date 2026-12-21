import { useCallback, useEffect, useMemo, useState } from "react";
import api, { errText } from "@/lib/api";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { ChevronLeft, ChevronRight, Plus, Check, X as XIcon } from "lucide-react";
import { useAuth } from "@/context/AuthContext";

const TYPES = [
  { value: "earned", label: "Earned leave" },
  { value: "sick", label: "Sick leave" },
  { value: "maternity", label: "Maternity leave" },
];
const typeLabel = (value) => TYPES.find((t) => t.value === value)?.label || value;
const STATUS_STYLE = {
  pending: "bg-amber-100 text-amber-800 border-amber-300/50",
  approved: "bg-emerald-100 text-emerald-800 border-emerald-300/50",
  rejected: "bg-rose-100 text-rose-800 border-rose-300/50",
  cancelled: "bg-slate-100 text-slate-500 border-slate-200",
};
const TYPE_DOT = { earned: "bg-cyan-500", sick: "bg-orange-500", maternity: "bg-fuchsia-500" };
const emptyForm = { leave_type: "earned", start_date: "", end_date: "", half_day: false, reason: "" };

function shiftMonth(month, delta) {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return d.toISOString().slice(0, 7);
}

function monthGrid(month) {
  const [y, m] = month.split("-").map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1));
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const cells = Array(first.getUTCDay()).fill(null);
  for (let d = 1; d <= days; d += 1) cells.push(`${month}-${String(d).padStart(2, "0")}`);
  return cells;
}

function dateRange(start, end) {
  if (!start) return "";
  return start === end ? start : `${start} to ${end}`;
}

function BalanceCard({ title, big, unit = "days", lines, tone }) {
  return (
    <div className={`rounded-2xl border p-5 ${tone}`}>
      <div className="text-[11px] font-semibold uppercase tracking-[0.14em] opacity-70">{title}</div>
      <div className="font-display text-3xl font-bold mt-1">{big}<span className="text-sm font-medium ml-1 opacity-70">{unit}</span></div>
      <div className="mt-2 space-y-0.5 text-xs opacity-80">{lines.map((l) => <div key={l}>{l}</div>)}</div>
    </div>
  );
}

export default function Leave() {
  const { user } = useAuth();
  const [month, setMonth] = useState(null);
  const [data, setData] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [applying, setApplying] = useState(false);
  const [saving, setSaving] = useState(false);
  const [comments, setComments] = useState({});
  const [admin, setAdmin] = useState([]);
  const [openingEdits, setOpeningEdits] = useState({});
  const [holiday, setHoliday] = useState({ date: "", name: "" });
  const isAdmin = user?.role === "admin";

  const load = useCallback(() => {
    api.get("/leave", { params: month ? { month } : {} })
      .then((r) => {
        setData(r.data);
        if (!month) setMonth(r.data.month);
      })
      .catch((e) => toast.error(errText(e.response?.data?.detail)));
    if (isAdmin) {
      api.get("/admin/leave/balances").then((r) => setAdmin(Array.isArray(r.data) ? r.data : [])).catch(() => {});
    }
  }, [month, isAdmin]);

  useEffect(() => { load(); }, [load]);

  const byDay = useMemo(() => {
    const map = {};
    if (!data || !month) return map;
    for (const leave of data.team) {
      for (const day of monthGrid(month)) {
        if (!day || day < leave.start_date || day > leave.end_date) continue;
        if (!map[day]) map[day] = [];
        map[day].push(leave);
      }
    }
    return map;
  }, [data, month]);

  const holidayByDay = useMemo(() => Object.fromEntries((data?.holidays || []).map((h) => [String(h.date), h.name])), [data]);

  const openApply = (date = "") => {
    setForm({ ...emptyForm, start_date: date, end_date: date });
    setApplying(true);
  };

  const apply = async () => {
    setSaving(true);
    try {
      const r = await api.post("/leave/requests", { ...form, end_date: form.end_date || form.start_date });
      const unpaid = Number(r.data.unpaid_days) > 0 ? ` ${r.data.unpaid_days} day(s) will be unpaid.` : "";
      toast.success(`${r.data.days} day(s) ${r.data.status === "approved" ? "booked" : "sent for approval"}.${unpaid}`);
      setApplying(false);
      load();
    } catch (e) {
      toast.error(errText(e.response?.data?.detail));
    } finally {
      setSaving(false);
    }
  };

  const act = async (id, action) => {
    try {
      await api.post(`/leave/requests/${id}/${action}`, { comment: comments[id] || "" });
      toast.success(action === "cancel" ? "Leave cancelled" : `Leave ${action === "approve" ? "approved" : "rejected"}`);
      load();
    } catch (e) {
      toast.error(errText(e.response?.data?.detail));
    }
  };

  const saveOpening = async (row) => {
    const edit = openingEdits[row.id] || {};
    try {
      await api.put(`/admin/leave/opening/${row.id}`, {
        as_of: edit.as_of ?? row.opening?.as_of ?? "2027-01-01",
        earned: edit.earned ?? row.opening?.earned ?? 0,
        sick: edit.sick ?? row.opening?.sick ?? "",
      });
      toast.success(`Opening balance saved for ${row.name}`);
      setOpeningEdits({ ...openingEdits, [row.id]: undefined });
      load();
    } catch (e) {
      toast.error(errText(e.response?.data?.detail));
    }
  };

  const addHoliday = async () => {
    try {
      await api.post("/admin/holidays", holiday);
      toast.success("Holiday saved");
      setHoliday({ date: "", name: "" });
      load();
    } catch (e) {
      toast.error(errText(e.response?.data?.detail));
    }
  };

  const removeHoliday = async (date) => {
    try {
      await api.post(`/admin/holidays/${date}/remove`);
      toast.success("Holiday removed");
      load();
    } catch (e) {
      toast.error(errText(e.response?.data?.detail));
    }
  };

  if (!data || !month) return <div className="text-sm text-slate-500" data-testid="leave-loading">Loading leave…</div>;

  const { balances, today } = data;
  const singleDay = form.start_date && (!form.end_date || form.end_date === form.start_date);
  const monthLabel = new Date(`${month}-01T00:00:00Z`).toLocaleString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });

  return (
    <div className="space-y-6" data-testid="leave-page">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="text-xs font-semibold tracking-[0.15em] uppercase text-slate-400">WORK & COMPLIANCE</div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 mt-2">Leave Calendar</h1>
          <p className="text-sm text-slate-500 mt-2">
            Plan your leave ahead. Sundays and public holidays are not counted; Saturdays are working days.
            {data.has_manager ? " Your manager approves each request." : ""}
          </p>
        </div>
        <Button data-testid="leave-apply-button" onClick={() => openApply()} className="bg-slate-900 hover:bg-slate-800 text-white">
          <Plus className="h-4 w-4 mr-1" /> Apply for leave
        </Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-3" data-testid="leave-balances">
        <BalanceCard
          title="Earned leave available"
          big={balances.earned.available}
          tone="bg-cyan-50 border-cyan-200 text-cyan-950"
          lines={[
            `Carried in to ${balances.year}: ${balances.earned.carried_in}`,
            `Credited this year: ${balances.earned.accrued} (1.5 on the 1st of each month)`,
            `Taken: ${balances.earned.taken} · Booked: ${balances.earned.booked}`,
            "Up to 10 unused days carry into next year",
          ]}
        />
        <BalanceCard
          title="Sick leave available"
          big={balances.sick.available}
          tone="bg-orange-50 border-orange-200 text-orange-950"
          lines={[
            `${balances.sick.allowance} for ${balances.year} · Taken: ${balances.sick.taken} · Booked: ${balances.sick.booked}`,
            `Expires on ${balances.sick.expires_on}`,
          ]}
        />
        <BalanceCard
          title="Maternity leave"
          big={balances.maternity.allowance}
          tone="bg-fuchsia-50 border-fuchsia-200 text-fuchsia-950"
          lines={["Calendar days per request", "Leave beyond any balance is marked unpaid"]}
        />
      </div>

      <section className="bg-white rounded-3xl border border-slate-200 p-6" data-testid="leave-calendar">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display text-xl font-semibold text-slate-900">{monthLabel}</h2>
          <div className="flex gap-1">
            <Button size="sm" variant="outline" data-testid="leave-prev-month" onClick={() => setMonth(shiftMonth(month, -1))}><ChevronLeft className="h-4 w-4" /></Button>
            <Button size="sm" variant="outline" data-testid="leave-next-month" onClick={() => setMonth(shiftMonth(month, 1))}><ChevronRight className="h-4 w-4" /></Button>
          </div>
        </div>
        <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-semibold tracking-wider text-slate-400 mb-2">
          {["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"].map((d) => <div key={d}>{d}</div>)}
        </div>
        <div className="grid grid-cols-7 gap-1.5">
          {monthGrid(month).map((day, i) => {
            if (!day) return <div key={`b-${i}`} />;
            const sunday = new Date(`${day}T00:00:00Z`).getUTCDay() === 0;
            const holidayName = holidayByDay[day];
            const leaves = byDay[day] || [];
            return (
              <button
                key={day}
                type="button"
                data-testid={`leave-day-${day}`}
                onClick={() => !sunday && !holidayName && day >= today && openApply(day)}
                className={`min-h-[78px] rounded-xl border p-1.5 text-left text-xs transition-colors ${
                  holidayName ? "bg-amber-50 border-amber-200" : sunday ? "bg-slate-50 border-slate-100 text-slate-400" : "border-slate-200 hover:bg-slate-50"
                } ${day === today ? "ring-2 ring-cyan-400" : ""}`}
              >
                <div className="font-semibold">{Number(day.slice(-2))}</div>
                {holidayName && <div className="text-[10px] text-amber-800 leading-tight mt-0.5">{holidayName}</div>}
                {leaves.slice(0, 3).map((l) => (
                  <div key={l.id} className="flex items-center gap-1 mt-0.5 truncate" title={`${l.user_name}: ${typeLabel(l.leave_type)}${l.status === "pending" ? " (pending)" : ""}`}>
                    <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${TYPE_DOT[l.leave_type]} ${l.status === "pending" ? "opacity-40" : ""}`} />
                    <span className={`truncate ${l.status === "pending" ? "italic text-slate-400" : "text-slate-700"}`}>
                      {l.user_id === user?.id ? "You" : l.user_name.split(" ")[0]}{l.half_day ? " ½" : ""}
                    </span>
                  </div>
                ))}
                {leaves.length > 3 && <div className="text-[10px] text-slate-400 mt-0.5">+{leaves.length - 3} more</div>}
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap gap-4 mt-4 text-xs text-slate-500">
          {TYPES.map((t) => <span key={t.value} className="flex items-center gap-1.5"><span className={`h-2 w-2 rounded-full ${TYPE_DOT[t.value]}`} /> {t.label}</span>)}
          <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-amber-50 border border-amber-200" /> Public holiday</span>
          <span className="italic">Faded = waiting for approval</span>
        </div>
        <p className="text-[11px] text-slate-400 mt-2">Shows your leave and your team's. Click a future working day to apply.</p>
      </section>

      {data.approvals.length > 0 && (
        <section data-testid="leave-approvals">
          <h2 className="font-display text-xl font-semibold text-slate-900 mb-3">Leave requests to approve ({data.approvals.length})</h2>
          <div className="space-y-3">
            {data.approvals.map((l) => (
              <div key={l.id} className="bg-white rounded-2xl border border-slate-200 p-5" data-testid={`leave-approval-${l.id}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-slate-900">{l.user_name} · {typeLabel(l.leave_type)}</div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {dateRange(l.start_date, l.end_date)}{l.half_day ? " (half day)" : ""} · {l.days} day(s)
                      {Number(l.unpaid_days) > 0 ? ` · ${l.unpaid_days} unpaid` : ""}
                    </div>
                    {l.reason && <div className="text-xs text-slate-600 mt-1">Reason: {l.reason}</div>}
                  </div>
                </div>
                <div className="mt-3 flex flex-col sm:flex-row gap-2">
                  <Input placeholder="Comment (optional)" value={comments[l.id] || ""} onChange={(e) => setComments({ ...comments, [l.id]: e.target.value })} className="sm:flex-1" />
                  <div className="flex gap-2">
                    <Button data-testid={`leave-approve-${l.id}`} onClick={() => act(l.id, "approve")} className="bg-emerald-600 hover:bg-emerald-500 text-white"><Check className="h-4 w-4 mr-1" /> Approve</Button>
                    <Button data-testid={`leave-reject-${l.id}`} onClick={() => act(l.id, "reject")} variant="outline" className="border-rose-300 text-rose-600 hover:bg-rose-50"><XIcon className="h-4 w-4 mr-1" /> Reject</Button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="bg-white rounded-3xl border border-slate-200 p-6" data-testid="leave-my-requests">
        <h2 className="font-display text-xl font-semibold text-slate-900 mb-3">My leave</h2>
        {data.requests.length === 0 ? (
          <p className="text-sm text-slate-500">No leave applied yet.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {data.requests.map((l) => (
              <div key={l.id} className="py-3 flex flex-wrap items-center justify-between gap-2" data-testid={`leave-request-${l.id}`}>
                <div>
                  <div className="text-sm font-semibold text-slate-900">{typeLabel(l.leave_type)} · {dateRange(l.start_date, l.end_date)}{l.half_day ? " (half day)" : ""}</div>
                  <div className="text-xs text-slate-500">
                    {l.days} day(s){Number(l.unpaid_days) > 0 ? ` · ${l.unpaid_days} unpaid` : ""}{l.comment ? ` · ${l.comment}` : ""}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`text-[11px] px-2.5 py-1 rounded-full border font-semibold uppercase tracking-wide ${STATUS_STYLE[l.status]}`}>{l.status}</span>
                  {(l.status === "pending" || (l.status === "approved" && l.start_date > today)) && (
                    <Button size="sm" variant="ghost" data-testid={`leave-cancel-${l.id}`} onClick={() => act(l.id, "cancel")} className="text-slate-500">Cancel</Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {isAdmin && (
        <section className="bg-white rounded-3xl border border-slate-200 p-6 space-y-6" data-testid="leave-admin">
          <div>
            <h2 className="font-display text-xl font-semibold text-slate-900">Admin: opening balances</h2>
            <p className="text-xs text-slate-500 mt-1">Earned leave carried in on the opening date (the 1st of a month, default 1 Jan 2027). Leave sick blank to use the standard 4 for that year.</p>
            <div className="overflow-x-auto mt-3">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-[11px] uppercase tracking-wide text-slate-400">
                    <th className="py-2 pr-3">Person</th><th className="py-2 pr-3">Opening date</th><th className="py-2 pr-3">Earned</th><th className="py-2 pr-3">Sick</th>
                    <th className="py-2 pr-3">Earned now</th><th className="py-2 pr-3">Sick now</th><th />
                  </tr>
                </thead>
                <tbody>
                  {admin.map((row) => {
                    const edit = openingEdits[row.id] || {};
                    const set = (patch) => setOpeningEdits({ ...openingEdits, [row.id]: { ...edit, ...patch } });
                    return (
                      <tr key={row.id} className="border-t border-slate-100" data-testid={`leave-admin-row-${row.id}`}>
                        <td className="py-2 pr-3"><div className="font-medium text-slate-900">{row.name}</div><div className="text-xs text-slate-400">{row.title}</div></td>
                        <td className="py-2 pr-3"><Input type="date" className="w-40" value={edit.as_of ?? row.opening?.as_of ?? "2027-01-01"} onChange={(e) => set({ as_of: e.target.value })} /></td>
                        <td className="py-2 pr-3"><Input type="number" step="0.5" min="0" className="w-24" value={edit.earned ?? row.opening?.earned ?? 0} onChange={(e) => set({ earned: e.target.value })} /></td>
                        <td className="py-2 pr-3"><Input type="number" step="0.5" min="0" className="w-24" placeholder="4" value={edit.sick ?? row.opening?.sick ?? ""} onChange={(e) => set({ sick: e.target.value })} /></td>
                        <td className="py-2 pr-3">{row.balances.earned.available}</td>
                        <td className="py-2 pr-3">{row.balances.sick.available}</td>
                        <td className="py-2"><Button size="sm" variant="outline" onClick={() => saveOpening(row)} disabled={!openingEdits[row.id]}>Save</Button></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
          <div>
            <h2 className="font-display text-xl font-semibold text-slate-900">Admin: public holidays {month.slice(0, 4)}</h2>
            <p className="text-xs text-slate-500 mt-1">Delhi gazetted holidays are preloaded for 2027. Moon-dependent dates can shift; edit them here.</p>
            <div className="flex flex-wrap gap-2 mt-3">
              <Input type="date" className="w-44" value={holiday.date} onChange={(e) => setHoliday({ ...holiday, date: e.target.value })} data-testid="holiday-date" />
              <Input placeholder="Holiday name" className="w-64" value={holiday.name} onChange={(e) => setHoliday({ ...holiday, name: e.target.value })} data-testid="holiday-name" />
              <Button variant="outline" onClick={addHoliday} disabled={!holiday.date || !holiday.name.trim()} data-testid="holiday-add">Add or update</Button>
            </div>
            <ul className="mt-3 grid sm:grid-cols-2 gap-1.5">
              {data.holidays.map((h) => (
                <li key={h.date} className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-1.5 text-sm">
                  <span><span className="text-slate-400 mr-2">{h.date}</span>{h.name}</span>
                  <Button size="sm" variant="ghost" className="text-rose-600" onClick={() => removeHoliday(h.date)}>Remove</Button>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      <Dialog open={applying} onOpenChange={setApplying}>
        <DialogContent data-testid="leave-apply-dialog" className="max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display">Apply for leave</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>Leave type</Label>
              <Select value={form.leave_type} onValueChange={(v) => setForm({ ...form, leave_type: v, half_day: v === "maternity" ? false : form.half_day })}>
                <SelectTrigger data-testid="leave-type"><SelectValue /></SelectTrigger>
                <SelectContent>{TYPES.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1.5">
                <Label htmlFor="leave-start">From</Label>
                <Input id="leave-start" type="date" data-testid="leave-start" value={form.start_date}
                  onChange={(e) => setForm({ ...form, start_date: e.target.value, end_date: form.end_date && form.end_date >= e.target.value ? form.end_date : e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="leave-end">To</Label>
                <Input id="leave-end" type="date" data-testid="leave-end" min={form.start_date} value={form.end_date}
                  onChange={(e) => setForm({ ...form, end_date: e.target.value, half_day: e.target.value === form.start_date ? form.half_day : false })} />
              </div>
            </div>
            {singleDay && form.leave_type !== "maternity" && (
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <Checkbox checked={form.half_day} onCheckedChange={(v) => setForm({ ...form, half_day: v === true })} data-testid="leave-half-day" />
                Half day
              </label>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="leave-reason">Reason (optional)</Label>
              <Textarea id="leave-reason" data-testid="leave-reason" value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} />
            </div>
            <p className="text-xs text-slate-500">
              Days beyond your available balance are marked unpaid. Earned and maternity leave can't be applied for past dates; sick leave can.
            </p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setApplying(false)}>Cancel</Button>
            <Button data-testid="leave-submit" onClick={apply} disabled={saving || !form.start_date} className="bg-slate-900 hover:bg-slate-800 text-white">
              {saving ? "Sending…" : "Apply"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
