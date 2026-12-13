import { STATUS_LABEL, type OrderStatus } from "@/lib/types";

const STEPS: OrderStatus[] = ["placed", "packed", "collected"];
const SHORT: Record<OrderStatus, string> = { placed: "Placed", packed: "Packed & ready", collected: "Collected" };

export function StatusBadge({ status }: { status: OrderStatus }) {
  return <span className={`status status-${status}`}>{STATUS_LABEL[status]}</span>;
}

export function StatusTrail({ status }: { status: OrderStatus }) {
  const at = STEPS.indexOf(status);
  return (
    <ol className="trail" aria-label={`Status: ${STATUS_LABEL[status]}`}>
      {STEPS.map((s, i) => (
        <li key={s} className={i < at ? "done" : i === at ? "current" : ""}>
          <span className="dot" aria-hidden="true" />
          {SHORT[s]}
        </li>
      ))}
    </ol>
  );
}
