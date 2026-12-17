"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import {
  ArrowUpRight,
  BadgeCheck,
  Building2,
  CheckCircle2,
  Clock,
  Inbox,
  LoaderCircle,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
} from "lucide-react";
import { adminDemoteOfficer, adminSaveOfficer } from "@/lib/actions/admin";
import type { AdminOfficersData, OfficerWorkloadRow } from "@/lib/types";
import { cn, initials } from "@/lib/utils";
import { Button, ButtonLink } from "@/components/ui/button";
import { Alert, inputClass } from "@/components/ui/field";

export function AdminOfficersClient({ data }: { data: AdminOfficersData }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [banner, setBanner] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  // Promote / Add officer form
  const [selectedCandidateId, setSelectedCandidateId] = useState<string>(data.candidates[0]?.id ?? "");
  const [newDeptId, setNewDeptId] = useState<string>(String(data.departments[0]?.id ?? ""));
  const [newDesignation, setNewDesignation] = useState("Field Officer");

  // Filter officers list by department
  const [deptFilter, setDeptFilter] = useState<string>("all");

  // Inline edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDeptId, setEditDeptId] = useState<string>("");
  const [editDesignation, setEditDesignation] = useState<string>("");
  const [editActive, setEditActive] = useState<boolean>(true);

  const filteredOfficers = useMemo(() => {
    if (deptFilter === "all") return data.officers;
    return data.officers.filter((o) => String(o.department_id) === deptFilter);
  }, [data.officers, deptFilter]);

  const totals = useMemo(() => {
    const active = data.officers.filter((o) => o.is_active).length;
    const assigned = data.officers.reduce((sum, o) => sum + o.assignedTotal, 0);
    const resolved = data.officers.reduce((sum, o) => sum + o.resolved, 0);
    return {
      totalOfficers: data.officers.length,
      activeOfficers: active,
      assigned,
      resolved,
    };
  }, [data.officers]);

  const handlePromote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCandidateId || !newDeptId) return;
    setBanner(null);

    const fd = new FormData();
    fd.set("userId", selectedCandidateId);
    fd.set("departmentId", newDeptId);
    fd.set("designation", newDesignation.trim() || "Field Officer");
    fd.set("isActive", "true");

    startTransition(async () => {
      const res = await adminSaveOfficer(fd);
      if (res.ok) {
        setBanner({ tone: "success", text: res.message ?? "Officer added to roster." });
        setNewDesignation("Field Officer");
        router.refresh();
      } else {
        setBanner({ tone: "error", text: res.error ?? "Could not promote officer." });
      }
    });
  };

  const startEditing = (officer: OfficerWorkloadRow) => {
    setEditingId(officer.user_id);
    setEditDeptId(String(officer.department_id));
    setEditDesignation(officer.designation);
    setEditActive(officer.is_active);
    setBanner(null);
  };

  const handleSaveEdit = (userId: string) => {
    setBanner(null);
    const fd = new FormData();
    fd.set("userId", userId);
    fd.set("departmentId", editDeptId);
    fd.set("designation", editDesignation.trim() || "Field Officer");
    fd.set("isActive", editActive ? "true" : "false");

    startTransition(async () => {
      const res = await adminSaveOfficer(fd);
      if (res.ok) {
        setBanner({ tone: "success", text: "Officer assignment updated." });
        setEditingId(null);
        router.refresh();
      } else {
        setBanner({ tone: "error", text: res.error ?? "Update failed." });
      }
    });
  };

  const handleDemote = (officer: OfficerWorkloadRow) => {
    setBanner(null);
    startTransition(async () => {
      const res = await adminDemoteOfficer(officer.user_id);
      if (res.ok) {
        setBanner({ tone: "success", text: `${officer.full_name} removed from officer roster.` });
        if (editingId === officer.user_id) setEditingId(null);
        router.refresh();
      } else {
        setBanner({ tone: "error", text: res.error ?? "Could not remove officer." });
      }
    });
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      {/* Hero */}
      <section className="glass-dark relative overflow-hidden rounded-3xl p-6 text-[#30151B] sm:p-8">
        <div className="bg-grid-dark pointer-events-none absolute inset-0 opacity-65" />
        <div className="pointer-events-none absolute -top-24 right-8 size-72 rounded-full bg-electric-500/25 blur-3xl" />

        <div className="relative flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50/90 px-3 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-600/25">
                <span className="size-1.5 rounded-full bg-emerald-400" />
                {data.isLive ? "Live Officer Roster" : "Preview Mode"}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[rgba(220,38,60,0.07)] px-3 py-1 text-xs font-medium text-[#30151B] ring-1 ring-[rgba(180,35,60,0.16)]">
                <ShieldCheck className="size-3.5 text-[#B4233C]" /> Authorized Admin Only
              </span>
            </div>
            <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
              Department &amp; Officer Management
            </h1>
            <p className="max-w-2xl text-sm text-[#765B62]">
              Promote registered users to municipal officers, manage BMC department assignments, and monitor individual officer workload and resolution performance.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <ButtonLink href="/admin/issues" variant="light" size="sm">
              Assign Complaints <ArrowUpRight className="size-4" />
            </ButtonLink>
            <ButtonLink href="/admin/analytics" variant="ghost" size="sm" className="text-[#30151B] hover:bg-[rgba(220,38,60,0.07)]">
              Analytics
            </ButtonLink>
          </div>
        </div>
      </section>

      {data.migrationPending && (
        <Alert tone="warning">
          <strong>Migration required:</strong> Run{" "}
          <code className="break-all rounded bg-white/75 px-1.5 py-0.5 font-mono text-xs">
            supabase/migrations/0004_department_officers.sql
          </code>{" "}
          in your Supabase SQL Editor to enable the <code className="font-mono text-xs">public.officers</code> roster and officer complaint assignments.
        </Alert>
      )}

      {banner && <Alert tone={banner.tone}>{banner.text}</Alert>}

      {/* KPI Summary Strip */}
      <section className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        <div className="rounded-3xl bg-white/75 p-4 shadow-soft ring-1 ring-[rgba(180,35,60,0.16)] sm:p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-[#765B62]">
            <span>Total Officers</span>
            <Users className="size-4 text-[#B4233C]" />
          </div>
          <p className="mt-2.5 font-display text-2xl font-extrabold text-[#30151B] sm:text-3xl">
            {totals.totalOfficers}
          </p>
          <p className="mt-0.5 text-[11px] text-[#765B62]">{totals.activeOfficers} active on duty</p>
        </div>

        <div className="rounded-3xl bg-white/75 p-4 shadow-soft ring-1 ring-[rgba(180,35,60,0.16)] sm:p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-[#765B62]">
            <span>BMC Departments</span>
            <Building2 className="size-4 text-amber-800" />
          </div>
          <p className="mt-2.5 font-display text-2xl font-extrabold text-[#30151B] sm:text-3xl">
            {data.departments.length}
          </p>
          <p className="mt-0.5 text-[11px] text-[#765B62]">Municipal units</p>
        </div>

        <div className="rounded-3xl bg-white/75 p-4 shadow-soft ring-1 ring-[rgba(180,35,60,0.16)] sm:p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-[#765B62]">
            <span>Assigned Tickets</span>
            <Clock className="size-4 text-amber-800" />
          </div>
          <p className="mt-2.5 font-display text-2xl font-extrabold text-[#30151B] sm:text-3xl">
            {totals.assigned}
          </p>
          <p className="mt-0.5 text-[11px] text-[#765B62]">Across all officers</p>
        </div>

        <div className="rounded-3xl bg-white/75 p-4 shadow-soft ring-1 ring-[rgba(180,35,60,0.16)] sm:p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-[#765B62]">
            <span>Officer Resolved</span>
            <CheckCircle2 className="size-4 text-emerald-700" />
          </div>
          <p className="mt-2.5 font-display text-2xl font-extrabold text-[#30151B] sm:text-3xl">
            {totals.resolved}
          </p>
          <p className="mt-0.5 text-[11px] text-[#765B62]">
            {totals.assigned > 0 ? `${Math.round((totals.resolved / totals.assigned) * 100)}% closure` : "No tickets yet"}
          </p>
        </div>
      </section>

      {/* Promote Registered User to Officer */}
      <section className="rounded-3xl bg-white/75 p-5 shadow-soft ring-1 ring-[rgba(180,35,60,0.16)] sm:p-6">
        <div className="flex items-center gap-2.5">
          <span className="grid size-9 place-items-center rounded-xl bg-[rgba(220,38,60,0.10)] text-[#B4233C]">
            <UserPlus className="size-4.5" />
          </span>
          <div>
            <h2 className="font-display text-lg font-bold text-[#30151B]">Add / Promote Municipal Officer</h2>
            <p className="text-xs text-[#765B62]">
              Officers sign up normally at <code className="font-mono">/signup</code>, then an administrator assigns their officer role and BMC department here.
            </p>
          </div>
        </div>

        {data.candidates.length === 0 ? (
          <p className="mt-4 rounded-2xl bg-[#FFF1F3]/85 px-4 py-3 text-xs text-[#765B62]">
            No additional registered citizen accounts are available to promote. Ask the officer to register at{" "}
            <code className="font-mono">/signup</code> first, then refresh this page.
          </p>
        ) : (
          <form onSubmit={handlePromote} className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4 lg:items-end">
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-[#30151B]">Registered User</span>
              <select
                value={selectedCandidateId}
                onChange={(e) => setSelectedCandidateId(e.target.value)}
                disabled={isPending || data.migrationPending}
                className={cn(inputClass, "h-10 py-1.5 text-xs")}
              >
                {data.candidates.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.full_name || "Registered User"} ({c.id.slice(0, 8)})
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-[#30151B]">BMC Department</span>
              <select
                value={newDeptId}
                onChange={(e) => setNewDeptId(e.target.value)}
                disabled={isPending || data.migrationPending}
                className={cn(inputClass, "h-10 py-1.5 text-xs")}
              >
                {data.departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-[#30151B]">Designation</span>
              <input
                type="text"
                value={newDesignation}
                onChange={(e) => setNewDesignation(e.target.value)}
                maxLength={100}
                placeholder="e.g. Assistant Engineer"
                disabled={isPending || data.migrationPending}
                className={cn(inputClass, "h-10 py-1.5 text-xs")}
              />
            </label>

            <Button
              type="submit"
              variant="primary"
              size="sm"
              disabled={isPending || data.migrationPending || !selectedCandidateId}
              className="h-10"
            >
              {isPending ? <LoaderCircle className="size-4 animate-spin" /> : <UserCheck className="size-4" />}
              Promote to Officer
            </Button>
          </form>
        )}
      </section>

      {/* Officer Roster & Workload Table */}
      <section className="rounded-3xl bg-white/75 p-5 shadow-soft ring-1 ring-[rgba(180,35,60,0.16)] sm:p-6">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-display text-lg font-bold text-[#30151B]">Officer Workload &amp; Performance</h2>
            <p className="text-xs text-[#765B62]">
              Manage department assignments, active status, and track live resolution metrics.
            </p>
          </div>
          <select
            aria-label="Filter officers by department"
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            className="h-9 rounded-xl bg-[#FFF1F3]/85 px-3 text-xs font-semibold text-[#30151B] ring-1 ring-inset ring-[rgba(180,35,60,0.16)]"
          >
            <option value="all">All departments ({data.officers.length})</option>
            {data.departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </div>

        {filteredOfficers.length === 0 ? (
          <div className="mt-5 flex flex-col items-center justify-center rounded-2xl border border-dashed border-[rgba(180,35,60,0.16)] py-12 text-center">
            <Inbox className="size-9 text-[#765B62]" />
            <p className="mt-2.5 text-sm font-semibold text-[#30151B]">No officers assigned yet</p>
            <p className="mt-1 text-xs text-[#765B62]">
              Promote a registered user above to start assigning complaints to individual field officers.
            </p>
          </div>
        ) : (
          <div className="mt-5 space-y-3">
            {filteredOfficers.map((officer) => {
              const isEditing = editingId === officer.user_id;
              return (
                <div
                  key={officer.user_id}
                  className="rounded-2xl border border-[rgba(180,35,60,0.16)] bg-[rgba(220,38,60,0.07)] p-4 transition hover:bg-[#FFF1F3]"
                >
                  <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                    <div className="flex items-start gap-3">
                      <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-[#B4233C] text-xs font-bold text-white">
                        {initials(officer.full_name)}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-[#30151B]">{officer.full_name}</span>
                          <span
                            className={cn(
                              "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold",
                              officer.is_active
                                ? "bg-emerald-50/90 text-emerald-700 ring-1 ring-emerald-600/25"
                                : "bg-[#FFF1F3] text-[#765B62] ring-1 ring-[rgba(180,35,60,0.16)]",
                            )}
                          >
                            <BadgeCheck className="size-3" />
                            {officer.is_active ? "Active" : "Inactive"}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-[#765B62]">
                          {officer.designation} · <strong className="text-[#30151B]">{officer.department_name}</strong>
                        </p>
                      </div>
                    </div>

                    {/* Workload Metrics */}
                    <div className="grid grid-cols-5 gap-2 rounded-xl bg-white/75 p-2.5 text-center text-[11px] ring-1 ring-[rgba(180,35,60,0.16)] sm:min-w-[22rem]">
                      <div>
                        <p className="font-bold text-[#30151B]">{officer.assignedTotal}</p>
                        <p className="text-[#765B62]">Assigned</p>
                      </div>
                      <div>
                        <p className="font-bold text-amber-800">{officer.pending}</p>
                        <p className="text-[#765B62]">Pending</p>
                      </div>
                      <div>
                        <p className="font-bold text-[#B4233C]">{officer.inProgress}</p>
                        <p className="text-[#765B62]">In Prog.</p>
                      </div>
                      <div>
                        <p className="font-bold text-emerald-700">{officer.resolved}</p>
                        <p className="text-[#765B62]">Resolved</p>
                      </div>
                      <div>
                        <p className="font-bold text-[#30151B]">{officer.resolutionRate}%</p>
                        <p className="text-[#765B62]">
                          {officer.avgResolutionDays !== null ? `${officer.avgResolutionDays}d avg` : "Rate"}
                        </p>
                      </div>
                    </div>

                    {/* Row Actions */}
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled={isPending}
                        onClick={() => (isEditing ? setEditingId(null) : startEditing(officer))}
                      >
                        {isEditing ? "Cancel" : "Edit"}
                      </Button>
                      <Button
                        type="button"
                        variant="danger"
                        size="sm"
                        disabled={isPending}
                        onClick={() => handleDemote(officer)}
                        title="Remove officer role"
                      >
                        <Trash2 className="size-3.5" /> Remove
                      </Button>
                    </div>
                  </div>

                  {isEditing && (
                    <div className="mt-4 grid gap-3 border-t border-[rgba(180,35,60,0.16)] pt-4 sm:grid-cols-4 sm:items-end">
                      <label className="block space-y-1">
                        <span className="text-[11px] font-semibold text-[#765B62]">Department</span>
                        <select
                          value={editDeptId}
                          onChange={(e) => setEditDeptId(e.target.value)}
                          className={cn(inputClass, "h-9 py-1 text-xs")}
                        >
                          {data.departments.map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.name}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="block space-y-1">
                        <span className="text-[11px] font-semibold text-[#765B62]">Designation</span>
                        <input
                          type="text"
                          value={editDesignation}
                          onChange={(e) => setEditDesignation(e.target.value)}
                          maxLength={100}
                          className={cn(inputClass, "h-9 py-1 text-xs")}
                        />
                      </label>
                      <label className="flex h-9 items-center gap-2 text-xs font-semibold text-[#30151B]">
                        <input
                          type="checkbox"
                          checked={editActive}
                          onChange={(e) => setEditActive(e.target.checked)}
                          className="size-4 rounded border-[rgba(180,35,60,0.16)] text-[#B4233C]"
                        />
                        Active officer
                      </label>
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        disabled={isPending}
                        onClick={() => handleSaveEdit(officer.user_id)}
                        className="h-9"
                      >
                        Save changes
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
