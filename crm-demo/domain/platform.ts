/**
 * Composition root: where the modules meet. The CRM and Operations stay separate modules; this file wires them into
 * one platform (shared ledger, shared commands pipeline, module reactions) and owns the workspace lifecycle.
 * The app's store talks to the domain only through here.
 */
import { execute, type Ctx, type Outcome, type Reaction, type Recipe } from "./commands";
import { ERP_REACTIONS } from "./erp/reactions";
import { seedOperations } from "./erp/seed";
import { generate, rebase } from "./seed";
import type { CrmData, IndustryId, Millis } from "./types";

/** Reactions of every module, run in registration order */
export const REACTIONS: readonly Reaction[] = [...ERP_REACTIONS];

/** Run one command through the platform: validate, apply, let the modules react, all-or-nothing. */
export function run<I>(data: CrmData, ctx: Ctx, recipe: Recipe<I>, input: I): Outcome {
  return execute(data, ctx, recipe, input, REACTIONS);
}

/** A fresh demo workspace: the industry's CRM, then its operations history simulated on top. */
export function createWorkspace(industry: IndustryId, now: Millis): CrmData {
  return seedOperations(generate(industry, now), now);
}

/** Persisted workspaces from earlier versions of the demo. */
export function upgrade(saved: unknown, fromVersion: number, now: Millis): CrmData | null {
  const data = saved as (Omit<CrmData, "version" | "erp"> & { version?: number; erp?: CrmData["erp"] }) | null | undefined;
  if (!data || typeof data !== "object" || !Array.isArray(data.deals)) return null;
  if (fromVersion < 2) {
    // v1 was CRM only: keep the visitor's CRM work, bring it to today, and simulate operations alongside it
    const crm = rebase({ ...data, version: 2, erp: null } as CrmData, now);
    return seedOperations(crm, now);
  }
  return data as CrmData;
}
