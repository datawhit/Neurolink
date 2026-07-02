import { Label } from "@/components/Label";

export default function DashboardPage() {
  return (
    <div className="space-y-3">
      <h1 className="text-2xl font-bold tracking-tight">Dashboard</h1>
      <p className="text-zinc-600 dark:text-zinc-400">
        Manage your <Label entity="clients" form="plural" />,{" "}
        <Label entity="records" form="plural" />, and{" "}
        <Label entity="transactions" form="plural" /> from here.
      </p>
    </div>
  );
}
