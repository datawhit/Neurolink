import { getTenantLabels } from "@/server/config";
import { labelFor, type LabelEntity, type LabelForm } from "@/lib/labels";

/**
 * Server component that renders a tenant-configured entity label.
 *
 *   <Label entity="clients" />              → "Client"  (or "Patient" for a dental tenant)
 *   <Label entity="clients" form="plural" /> → "Clients" (or "Patients")
 *
 * Resolves against the current tenant's config; falls back to sensible defaults.
 */
export async function Label({
  entity,
  form = "singular",
}: {
  entity: LabelEntity;
  form?: LabelForm;
}) {
  const labels = await getTenantLabels();
  return <>{labelFor(labels, entity, form)}</>;
}
