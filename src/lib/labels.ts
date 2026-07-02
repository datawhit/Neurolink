/**
 * Tenant-configurable entity labels.
 *
 * Different verticals name the same underlying pillar differently: a dental tenant calls
 * a `client` a "Patient" and a `record` a "Case"; a generic tenant keeps "Client" and
 * "Record". Labels live in `tenant_config.labels` (jsonb) and fall back to these defaults.
 *
 * This module is pure (no server/db imports) so it can be used from client components too.
 */

export type LabelEntity =
  | "clients"
  | "records"
  | "transactions"
  | "pipeline"
  | "risk";

export type LabelForm = "singular" | "plural";

export interface EntityLabel {
  singular: string;
  plural: string;
}

export type TenantLabels = Record<LabelEntity, EntityLabel>;

export const DEFAULT_LABELS: TenantLabels = {
  clients: { singular: "Client", plural: "Clients" },
  records: { singular: "Record", plural: "Records" },
  transactions: { singular: "Transaction", plural: "Transactions" },
  pipeline: { singular: "Pipeline", plural: "Pipeline" },
  risk: { singular: "Risk Event", plural: "Risk" },
};

export const LABEL_ENTITIES: LabelEntity[] = [
  "clients",
  "records",
  "transactions",
  "pipeline",
  "risk",
];

/** True if `value` is one of the supported entity names. */
export function isLabelEntity(value: string): value is LabelEntity {
  return (LABEL_ENTITIES as string[]).includes(value);
}

/**
 * Merge partial, possibly-untrusted labels (e.g. from tenant_config jsonb) over the
 * defaults, so every entity/form always resolves to a non-empty string.
 */
export function resolveLabels(raw: unknown): TenantLabels {
  const merged: TenantLabels = structuredCloneLabels(DEFAULT_LABELS);
  if (!raw || typeof raw !== "object") return merged;

  for (const entity of LABEL_ENTITIES) {
    const override = (raw as Record<string, unknown>)[entity];
    if (!override || typeof override !== "object") continue;
    const { singular, plural } = override as Partial<EntityLabel>;
    if (typeof singular === "string" && singular.trim()) {
      merged[entity].singular = singular;
      // If only a singular is provided, derive a sensible plural default.
      if (typeof plural !== "string" || !plural.trim()) {
        merged[entity].plural = `${singular}s`;
      }
    }
    if (typeof plural === "string" && plural.trim()) {
      merged[entity].plural = plural;
    }
  }
  return merged;
}

/** Look up a single label string. */
export function labelFor(
  labels: TenantLabels,
  entity: LabelEntity,
  form: LabelForm = "singular",
): string {
  return labels[entity][form];
}

function structuredCloneLabels(labels: TenantLabels): TenantLabels {
  return {
    clients: { ...labels.clients },
    records: { ...labels.records },
    transactions: { ...labels.transactions },
    pipeline: { ...labels.pipeline },
    risk: { ...labels.risk },
  };
}
