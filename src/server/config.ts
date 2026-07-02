import { cache } from "react";
import { tenantConfig, tenants } from "@/db/schema";
import {
  DEFAULT_LABELS,
  resolveLabels,
  type TenantLabels,
} from "@/lib/labels";
import { withCurrentTenant } from "./tenant";

/**
 * Tenant configuration: defaults + per-tenant overrides from `tenant_config`.
 *
 * Reads run inside the current tenant's RLS scope, so a plain `select … limit 1`
 * already returns only this tenant's row. Results are memoized per request via
 * React `cache()` so the app shell + pages don't re-query for every `<Label />`.
 */

export interface TenantConfig {
  labels: TenantLabels;
  enabledModules: Record<string, boolean>;
  branding: Record<string, unknown>;
  customFields: Record<string, unknown>;
  pipelineStages: unknown[];
  riskRules: unknown[];
  aiDailyBudgetCents: number;
}

export const DEFAULT_TENANT_CONFIG: TenantConfig = {
  labels: DEFAULT_LABELS,
  enabledModules: {
    clients: true,
    records: true,
    transactions: true,
    pipeline: true,
    risk: true,
    intelligence: false,
  },
  branding: { primaryColor: "#111827", logoUrl: null },
  customFields: {},
  pipelineStages: [],
  riskRules: [],
  aiDailyBudgetCents: 0,
};

export interface ActiveTenant {
  id: string;
  name: string;
  slug: string;
}

export interface TenantContext {
  tenant: ActiveTenant;
  config: TenantConfig;
  labels: TenantLabels;
}

/**
 * Load the active tenant + its resolved config for the current request.
 * Memoized per request. Throws (via tenant resolution) if there is no active tenant.
 */
export const getTenantContext = cache(async (): Promise<TenantContext> => {
  return withCurrentTenant(async (tx) => {
    const [tenantRow] = await tx
      .select({ id: tenants.id, name: tenants.name, slug: tenants.slug })
      .from(tenants)
      .limit(1);

    if (!tenantRow) {
      // RLS returned no tenant row despite a resolved id — treat as misconfiguration.
      throw new Error("Active tenant row is not visible under the current RLS context.");
    }

    const [cfgRow] = await tx
      .select()
      .from(tenantConfig)
      .limit(1);

    const config: TenantConfig = cfgRow
      ? {
          labels: resolveLabels(cfgRow.labels),
          enabledModules:
            (cfgRow.enabledModules as Record<string, boolean> | null) ??
            DEFAULT_TENANT_CONFIG.enabledModules,
          branding:
            (cfgRow.branding as Record<string, unknown> | null) ??
            DEFAULT_TENANT_CONFIG.branding,
          customFields:
            (cfgRow.customFields as Record<string, unknown> | null) ??
            DEFAULT_TENANT_CONFIG.customFields,
          pipelineStages:
            (cfgRow.pipelineStages as unknown[] | null) ??
            DEFAULT_TENANT_CONFIG.pipelineStages,
          riskRules:
            (cfgRow.riskRules as unknown[] | null) ??
            DEFAULT_TENANT_CONFIG.riskRules,
          aiDailyBudgetCents:
            cfgRow.aiDailyBudgetCents ??
            DEFAULT_TENANT_CONFIG.aiDailyBudgetCents,
        }
      : DEFAULT_TENANT_CONFIG;

    return { tenant: tenantRow, config, labels: config.labels };
  });
});

/** Resolved labels for the current tenant. */
export async function getTenantLabels(): Promise<TenantLabels> {
  return (await getTenantContext()).labels;
}
