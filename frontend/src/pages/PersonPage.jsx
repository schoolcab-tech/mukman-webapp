import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import api, { errText } from "@/lib/api";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { Plus, Pencil, Trash2, Target } from "lucide-react";

const PERIODS = [
  { value: "daily", label: "Daily" },
  { value: "weekly", label: "Weekly" },
  { value: "monthly", label: "Monthly" },
  { value: "quarterly", label: "Quarterly" },
  { value: "yearly", label: "Yearly" },
];
const periodLabel = (value) => PERIODS.find((p) => p.value === value)?.label || value;
const emptySla = { title: "", description: "", target: "", review_period: "monthly" };

function initials(name = "") {
  return name.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase();
}

function PersonChip({ person, tone = "slate", label }) {
  if (!person) return null;
  const tones = {
    slate: "bg-white border-slate-200 hover:border-cyan-400/60",
    dark: "bg-slate-900 border-slate-900 text-white",
    soft: "bg-slate-50 border-slate-200 hover:border-cyan-400/60",
  };
  return (
    <Link
      to={`/people/${person.id}`}
      data-testid={`person-chip-${person.id}`}
      className={`inline-flex items-center gap-3 rounded-2xl border px-4 py-3 transition-colors ${tones[tone]}`}
    >
      <span className={`h-9 w-9 rounded-full flex items-center justify-center text-xs font-bold font-display shrink-0 ${tone === "dark" ? "bg-slate-800 text-cyan-400" : "bg-slate-900 text-cyan-400"}`}>
        {initials(person.name)}
      </span>
      <span className="text-left min-w-0">
        {label && <span className={`block text-[10px] font-semibold uppercase tracking-[0.12em] ${tone === "dark" ? "text-slate-400" : "text-slate-400"}`}>{label}</span>}
        <span className={`block font-semibold leading-tight truncate ${tone === "dark" ? "text-white" : "text-slate-900"}`}>{person.name}</span>
        <span className={`block text-xs truncate ${tone === "dark" ? "text-slate-400" : "text-slate-500"}`}>{person.title}</span>
      </span>
    </Link>
  );
}

export default function PersonPage() {
  const { id = "me" } = useParams();
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState("");
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptySla);
  const [saving, setSaving] = useState(false);
  const [removing, setRemoving] = useState(null);

  const load = useCallback(() => {
    setFailed("");
    api.get(`/people/${id}`)
      .then((r) => setData(r.data))
      .catch((e) => setFailed(errText(e.response?.data?.detail)));
  }, [id]);

  useEffect(() => {
    setData(null);
    load();
  }, [load]);

  const openNew = () => {
    setForm(emptySla);
    setEditing("new");
  };

  const openEdit = (sla) => {
    setForm({ title: sla.title, description: sla.description || "", target: sla.target || "", review_period: sla.review_period || "monthly" });
    setEditing(sla);
  };

  const save = async () => {
    setSaving(true);
    try {
      if (editing === "new") await api.post(`/people/${data.person.id}/slas`, form);
      else await api.put(`/slas/${editing.id}`, form);
      toast.success(editing === "new" ? "SLA added" : "SLA updated");
      setEditing(null);
      load();
    } catch (e) {
      toast.error(errText(e.response?.data?.detail));
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!removing) return;
    try {
      await api.post(`/slas/${removing.id}/remove`);
      toast.success("SLA removed");
      setRemoving(null);
      load();
    } catch (e) {
      toast.error(errText(e.response?.data?.detail));
    }
  };

  if (failed) return <div className="text-sm text-rose-600" data-testid="person-error">{failed}</div>;
  if (!data) return <div className="text-sm text-slate-500" data-testid="person-loading">Loading…</div>;

  const { person, is_me: isMe, manager, skip_manager: skip, also_reports_to: also, chain, reportees } = data;

  return (
    <div className="space-y-6" data-testid="person-page">
      <div>
        <div className="text-xs font-semibold tracking-[0.15em] uppercase text-slate-400">{isMe ? "MY CHART" : "TEAM MEMBER"}</div>
        <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 mt-2">{person.name}</h1>
        <p className="text-sm text-slate-500 mt-2">{person.title}{person.department ? ` · ${person.department}` : ""}</p>
      </div>

      <section className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8" data-testid="person-reporting-line">
        <h2 className="font-display text-xl font-semibold text-slate-900">Reporting line</h2>
        <div className="mt-5 flex flex-col items-center gap-0">
          {chain.length === 0 && <p className="text-xs text-slate-400 mb-2">Top of the hierarchy</p>}
          {chain.map((boss) => (
            <div key={boss.id} className="flex flex-col items-center">
              <PersonChip
                person={boss}
                tone="soft"
                label={manager && boss.id === manager.id ? "Manager" : skip && boss.id === skip.id ? "Skip manager" : ""}
              />
              <div className="w-px h-5 bg-slate-300" />
            </div>
          ))}
          <PersonChip person={person} tone="dark" label={isMe ? "You" : ""} />
          {reportees.length > 0 && (
            <>
              <div className="w-px h-5 bg-slate-300" />
              <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400 mb-2">Reportees ({reportees.length})</div>
              <div className="flex flex-wrap justify-center gap-2">
                {reportees.map((r) => <PersonChip key={r.id} person={r} />)}
              </div>
            </>
          )}
        </div>
        {also.length > 0 && (
          <div className="mt-6 border-t border-slate-100 pt-4">
            <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400 mb-2">Also reports to</div>
            <div className="flex flex-wrap gap-2">{also.map((m) => <PersonChip key={m.id} person={m} />)}</div>
          </div>
        )}
      </section>

      <section className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8" data-testid="person-slas">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-semibold text-slate-900">SLAs</h2>
            <p className="text-xs text-slate-500 mt-1">
              Work commitments. Set by the manager or skip manager. Visible to {isMe ? "you" : person.name} and everyone above in the reporting line.
            </p>
          </div>
          {data.can_edit_slas && (
            <Button data-testid="sla-add-button" onClick={openNew} className="bg-slate-900 hover:bg-slate-800 text-white">
              <Plus className="h-4 w-4 mr-1" /> Add SLA
            </Button>
          )}
        </div>

        {!data.can_view_slas ? (
          <p className="text-sm text-slate-500 mt-5" data-testid="sla-hidden">SLAs are visible only to {person.name} and the people above them.</p>
        ) : data.slas.length === 0 ? (
          <p className="text-sm text-slate-500 mt-5" data-testid="sla-empty">No SLAs set yet.</p>
        ) : (
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {data.slas.map((sla) => (
              <div key={sla.id} className="rounded-2xl border border-slate-200 p-4" data-testid={`sla-card-${sla.id}`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2 min-w-0">
                    <Target className="h-4 w-4 text-cyan-600 mt-0.5 shrink-0" />
                    <div className="font-semibold text-slate-900 leading-tight">{sla.title}</div>
                  </div>
                  <span className="text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200 shrink-0">
                    {periodLabel(sla.review_period)}
                  </span>
                </div>
                {sla.target && <p className="text-sm text-slate-800 mt-2"><span className="text-slate-500">Target:</span> {sla.target}</p>}
                {sla.description && <p className="text-sm text-slate-600 mt-1 whitespace-pre-line">{sla.description}</p>}
                <div className="flex items-center justify-between mt-3">
                  <span className="text-[11px] text-slate-400">
                    Updated {String(sla.updated_at || "").slice(0, 10)}{sla.updated_by_name ? ` by ${sla.updated_by_name}` : ""}
                  </span>
                  {data.can_edit_slas && (
                    <span className="flex gap-1">
                      <Button size="sm" variant="ghost" data-testid={`sla-edit-${sla.id}`} onClick={() => openEdit(sla)}>
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button size="sm" variant="ghost" data-testid={`sla-remove-${sla.id}`} onClick={() => setRemoving(sla)} className="text-rose-600 hover:text-rose-700">
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {data.can_view_slas && data.sla_history.length > 0 && (
          <details className="mt-6 border-t border-slate-100 pt-4" data-testid="sla-history">
            <summary className="text-xs font-semibold text-slate-500 cursor-pointer">Change history ({data.sla_history.length})</summary>
            <ul className="mt-3 space-y-1.5">
              {data.sla_history.map((h) => (
                <li key={h.id} className="text-xs text-slate-600">
                  <span className="text-slate-400">{String(h.created_at).slice(0, 16).replace("T", " ")}</span>{" "}
                  {h.changed_by_name || "Someone"} {h.action} “{(h.after || h.before || {}).title}”
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent data-testid="sla-dialog" className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-display">{editing === "new" ? `Add SLA for ${person.name}` : "Edit SLA"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="sla-title">Title</Label>
              <Input id="sla-title" data-testid="sla-title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Resolve parent complaints" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="sla-target">Target</Label>
              <Input id="sla-target" data-testid="sla-target" value={form.target} onChange={(e) => setForm({ ...form, target: e.target.value })} placeholder="e.g. Within 2 hours" />
            </div>
            <div className="space-y-1.5">
              <Label>Review period</Label>
              <Select value={form.review_period} onValueChange={(v) => setForm({ ...form, review_period: v })}>
                <SelectTrigger data-testid="sla-period"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {PERIODS.map((p) => <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="sla-description">Details</Label>
              <Textarea id="sla-description" data-testid="sla-description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)}>Cancel</Button>
            <Button data-testid="sla-save" onClick={save} disabled={saving || form.title.trim().length < 3} className="bg-slate-900 hover:bg-slate-800 text-white">
              {saving ? "Saving…" : "Save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!removing} onOpenChange={(o) => !o && setRemoving(null)}>
        <DialogContent data-testid="sla-remove-dialog" className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="font-display">Remove this SLA?</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-slate-600">“{removing?.title}” will be removed from {person.name}'s SLAs. The change history keeps a record.</p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRemoving(null)}>Cancel</Button>
            <Button data-testid="sla-remove-confirm" onClick={remove} className="bg-rose-600 hover:bg-rose-500 text-white">Remove</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
