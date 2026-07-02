import { describe, expect, it } from "vitest";
import { DEFAULT_LABELS, labelFor, resolveLabels } from "@/lib/labels";

describe("tenant labels", () => {
  it("falls back to defaults", () => {
    expect(labelFor(DEFAULT_LABELS, "clients", "plural")).toBe("Clients");
    expect(labelFor(DEFAULT_LABELS, "records", "singular")).toBe("Record");
  });

  it("NYU dental config renders Patients / Cases", () => {
    const labels = resolveLabels({
      clients: { singular: "Patient", plural: "Patients" },
      records: { singular: "Case", plural: "Cases" },
      transactions: { singular: "Charge", plural: "Charges" },
    });
    expect(labelFor(labels, "clients", "plural")).toBe("Patients");
    expect(labelFor(labels, "records", "plural")).toBe("Cases");
    expect(labelFor(labels, "transactions", "plural")).toBe("Charges");
  });

  it("Demo generic config renders Clients", () => {
    const labels = resolveLabels({
      clients: { singular: "Client", plural: "Clients" },
      records: { singular: "Record", plural: "Records" },
      transactions: { singular: "Transaction", plural: "Transactions" },
    });
    expect(labelFor(labels, "clients", "plural")).toBe("Clients");
  });

  it("derives a plural when only a singular override is given", () => {
    const labels = resolveLabels({ clients: { singular: "Patient" } });
    expect(labelFor(labels, "clients", "plural")).toBe("Patients");
  });

  it("ignores malformed override input", () => {
    expect(labelFor(resolveLabels(null), "clients", "plural")).toBe("Clients");
    expect(labelFor(resolveLabels("nope"), "clients", "plural")).toBe("Clients");
  });
});
