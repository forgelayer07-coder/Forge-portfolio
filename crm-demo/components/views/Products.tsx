"use client";
/** Catalogue: one product identity shared by quotes today and inventory later. Managed by sales operations. */
import { Lock, Package, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { setProductActive } from "@/domain/commands";
import { inr } from "@/domain/money";
import { can } from "@/domain/policy";
import { cn } from "@/lib/cn";
import { useAct } from "@/lib/hooks";
import { useActor, useBlueprint, useData } from "@/store/crm";
import { Badge } from "../ui/Badge";
import { Empty } from "../ui/Bits";
import { Card, PageHeader } from "../ui/Card";
import { Input, Select } from "../ui/Field";
import { Tip } from "../ui/Menu";

export function ProductsView() {
  const data = useData();
  const bp = useBlueprint();
  const actor = useActor();
  const act = useAct();
  const v = bp.vocab;
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("all");
  const manage = can.manageCatalog(actor);
  const cats = [...new Set(data.products.map((p) => p.category))];
  const rows = useMemo(
    () =>
      data.products
        .filter((p) => cat === "all" || p.category === cat)
        .filter((p) => !q.trim() || `${p.code} ${p.name} ${p.hsn}`.toLowerCase().includes(q.trim().toLowerCase())),
    [data.products, cat, q],
  );
  const usedIn = (id: string) => data.quotes.filter((x) => x.lines.some((l) => l.productId === id)).length;

  return (
    <div>
      <PageHeader
        title={v.products}
        sub={`${data.products.length} in the catalogue · prices before GST · HSN/SAC codes drive the tax summary`}
        actions={
          !manage && (
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-1.5 text-[12.5px] text-muted">
              <Lock className="size-3.5" /> Read-only for {actor.first}. Sales operations manage this.
            </span>
          )
        }
      />
      <Card>
        <div className="flex flex-wrap items-center gap-2 border-b border-line p-3">
          <Select aria-label="Category" value={cat} onChange={(e) => setCat(e.target.value)} className="h-8 w-auto min-w-[170px] text-[13px]">
            <option value="all">All categories</option>
            {cats.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </Select>
          <div className="relative ml-auto w-full sm:w-64">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-faint" />
            <Input aria-label={`Search ${v.products.toLowerCase()}`} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Code, name or HSN" className="h-8 pl-8 text-[13px]" />
          </div>
        </div>
        {rows.length === 0 ? (
          <Empty icon={<Package />} title="No matches">
            Try another search.
          </Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-[13px]">
              <thead>
                <tr className="border-b border-line text-[11.5px] font-medium tracking-wide text-muted uppercase">
                  <th className="py-2.5 pr-3 pl-5 text-left font-medium">{v.product}</th>
                  <th className="px-3 text-left font-medium">Category</th>
                  <th className="px-3 text-left font-medium">HSN/SAC</th>
                  <th className="px-3 text-right font-medium">Price</th>
                  <th className="px-3 text-right font-medium">GST</th>
                  <th className="px-3 text-right font-medium">In quotes</th>
                  <th className="pr-5 pl-3 text-right font-medium">Available</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((p) => (
                  <tr key={p.id} className={cn("border-b border-line last:border-0", !p.active && "bg-surface-2/60")}>
                    <td className="py-2.5 pr-3 pl-5">
                      <p className={cn("font-medium", p.active ? "text-ink" : "text-muted line-through decoration-1")}>{p.name}</p>
                      <p className="font-mono text-[11.5px] text-muted">
                        {p.code} · per {p.unit}
                      </p>
                    </td>
                    <td className="px-3">
                      <Badge>{p.category}</Badge>
                    </td>
                    <td className="px-3 font-mono text-[12px] text-ink-2">{p.hsn}</td>
                    <td className="num px-3 text-right font-semibold text-ink">{inr(p.price)}</td>
                    <td className="num px-3 text-right text-ink-2">{p.gst}%</td>
                    <td className="num px-3 text-right text-muted">{usedIn(p.id)}</td>
                    <td className="pr-5 pl-3 text-right">
                      <Tip label={manage ? (p.active ? "Click to stop offering it" : "Click to offer it again") : "Only sales operations or the director can change this"}>
                        <button
                          role="switch"
                          aria-checked={p.active}
                          aria-label={`${p.name} available`}
                          onClick={() => act(setProductActive, { productId: p.id, active: !p.active })}
                          className={cn(
                            "relative inline-flex h-[22px] w-[38px] shrink-0 items-center rounded-full transition-colors",
                            p.active ? "bg-[var(--viz-1)]" : "bg-line-2",
                            !manage && "opacity-60",
                          )}
                        >
                          <span className={cn("absolute size-[18px] rounded-full bg-white shadow-[0_1px_3px_rgb(0_0_0/.25)] transition-transform duration-200", p.active ? "translate-x-[18px]" : "translate-x-[2px]")} />
                        </button>
                      </Tip>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
