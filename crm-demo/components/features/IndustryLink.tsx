"use client";

/**
 * Deep links from the website, e.g. demo.forgelayer.in/?industry=healthcare.
 * First visit: Onboarding handles it. Returning visitor on another industry:
 * switch straight away if they changed nothing, otherwise ask first, so a click
 * on the website never silently throws away someone's work.
 */
import { Repeat } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { BLUEPRINTS, isIndustry } from "@/domain/blueprints";
import { hasVisitorChanges } from "@/domain/selectors";
import type { IndustryId } from "@/domain/types";
import { useCrm, useData } from "@/store/crm";
import { useUi } from "@/store/ui";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { Modal } from "../ui/Overlay";

/** The current URL without ?industry=, keeping anything else (an open drawer, say). */
function withoutIndustry(pathname: string, params: { toString(): string }) {
  const rest = new URLSearchParams(params.toString());
  rest.delete("industry");
  const qs = rest.toString();
  return qs ? `${pathname}?${qs}` : pathname;
}

function switchTo(id: IndustryId) {
  useCrm.getState().setup(id);
  const bp = BLUEPRINTS[id];
  useUi.getState().push({ kind: "ok", title: `${bp.name} demo`, detail: `Now showing ${bp.company.name}, ${bp.company.city}.`, duration: 4000 });
}

export function IndustryLink() {
  const params = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const data = useData();
  const want = params.get("industry");
  const current = data.workspace.industry;
  const differs = isIndustry(want) && want !== current;
  const ask = differs && hasVisitorChanges(data);
  const clearParam = () => router.replace(withoutIndustry(pathname, params), { scroll: false });

  useEffect(() => {
    if (want === null || ask) return;
    if (differs) switchTo(want as IndustryId);
    router.replace(withoutIndustry(pathname, params), { scroll: false });
  }, [want, ask, differs, params, pathname, router]);

  if (!ask) return null;
  const target = BLUEPRINTS[want as IndustryId];
  const now = BLUEPRINTS[current];
  return (
    <Modal
      open
      onClose={clearParam}
      size="sm"
      icon={<Repeat />}
      title={`Switch to the ${target.name} demo?`}
      sub={`You followed a link for ${target.company.name}.`}
      footer={
        <>
          <Button variant="ghost" onClick={clearParam}>
            Keep {now.company.short}
          </Button>
          <Button
            variant="primary"
            onClick={() => {
              switchTo(target.id);
              clearParam();
            }}
          >
            Switch demo
          </Button>
        </>
      }
    >
      <div className="space-y-3 text-[13px] text-ink-2">
        <p>
          You have made changes in the <b className="font-semibold text-ink">{now.company.name}</b> demo. Switching loads fresh sample data for{" "}
          <b className="font-semibold text-ink">{target.company.name}</b> and replaces those changes.
        </p>
        <div className="flex flex-wrap gap-1.5">
          {[target.vocab.enquiry, target.vocab.deal, target.vocab.quote, target.vocab.account].map((w) => (
            <Badge key={w}>{w}</Badge>
          ))}
        </div>
      </div>
    </Modal>
  );
}
