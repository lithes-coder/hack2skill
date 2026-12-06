import { Shield } from "lucide-react";
import type { AuditEntry } from "../types";

interface AuditViewProps {
  entries: AuditEntry[];
}

export function AuditView({ entries }: AuditViewProps) {
  return (
    <section className="rounded-2xl border border-navy-700 bg-navy-900/90 p-5">
      <div className="mb-4 flex items-center gap-2">
        <Shield className="h-4 w-4 text-sky-400" aria-hidden="true" />
        <div>
          <h2 className="text-base font-semibold text-slate-100">
            Security & Decision Audit Trail
          </h2>
          <p className="text-xs text-slate-300">
            Immutable record of every authorization, transfer dispatch, simulation, and purchase
            order.
          </p>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-navy-700 text-xs uppercase tracking-wider text-slate-400">
              <th className="py-2 pr-3">Timestamp</th>
              <th className="py-2 pr-3">Role</th>
              <th className="py-2 pr-3">Action</th>
              <th className="py-2 pr-3">Target</th>
              <th className="py-2">Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-navy-800">
            {entries.map((entry) => (
              <tr key={entry.id} className="hover:bg-navy-800/40">
                <td className="whitespace-nowrap py-2.5 pr-3 font-mono text-xs text-slate-400">
                  {entry.timestamp}
                </td>
                <td className="py-2.5 pr-3">
                  <span className="rounded-md border border-navy-700 bg-navy-950 px-2 py-0.5 text-xs uppercase text-sky-300">
                    {entry.actor_role}
                  </span>
                </td>
                <td className="py-2.5 pr-3 font-mono text-xs font-semibold text-emerald-300">
                  {entry.action}
                </td>
                <td className="py-2.5 pr-3 font-mono text-xs text-slate-300">{entry.target_id}</td>
                <td className="py-2.5 text-xs text-slate-200">{entry.details}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
