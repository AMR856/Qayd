# Qayd UI improvements

## Ground rules
- Inspect the codebase first and reuse its components, styling and data hooks. Snippets here assume React + Tailwind; adapt if the project differs.
- Keep the dark theme and green accent. UI changes only: no changes to business logic.
- Do not invent data. If a value isn't available from the API, leave it out and tell me.

## 1. Dashboard stat cards
- Merge "Listeners" and "Running" into one card ("1 / 1 running") with a status dot: green if all run, amber or red otherwise.
- Total value: SYP as the main figure, USD on a smaller line below. Make this card wider.
- Numbers about 28px with `tabular-nums`; labels lighter for contrast; neutral icons.
- Cards stack cleanly on mobile.

## 2. Footer
- Left: **Qayd** · "Manage multiple Telegram channels from one dashboard."
- Right: "Made by **Amr Alnus**" (link only if a URL exists in the project; otherwise plain text).
- Same max width and padding as the page content, text one shade lighter, stacked and centered on mobile.

## 3. Listener detail page
- **Animated tabs:** sliding indicator for Logs/Payments and for All/Messages/Events, plus a short (~150ms) fade/slide of the content. Respect reduced motion.
- **Stat cards:** Payments, Total SYP, Total USD (`$50`), Last activity (relative time with the exact date below, or "None yet"). No colored icons, larger numbers.
- **Header:** remove the @username, channel ID, token and created date under the title. Add a "Bot info" button next to Edit that opens a dialog showing all four. It closes with the X, Escape or a click outside.
- **Security:** the browser must only ever receive the masked token.
- If the title "managment-group" is hardcoded, fix it to "management". If it is user data, leave it.

## Done when
- The project builds with no type or lint errors.
- Tabs, dialog and layouts work on desktop and mobile widths.

## Reference implementation for section 3
Needs `motion` and `lucide-react`. Untested: treat it as a starting point.

```tsx
// Requires: npm i motion lucide-react   (Tailwind assumed)
import { ReactNode, useId, useRef } from "react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { Info, X } from "lucide-react";

/* ---------- Sliding tabs: Logs/Payments and All/Messages/Events ---------- */
type TabsProps<T extends string> = {
  tabs: readonly { id: T; label: string }[];
  value: T;
  onChange: (id: T) => void;
  variant?: "underline" | "pill";
};

export function AnimatedTabs<T extends string>({
  tabs, value, onChange, variant = "underline",
}: TabsProps<T>) {
  const layoutId = useId(); // keeps each tab group's indicator separate
  const pill = variant === "pill";

  return (
    <MotionConfig reducedMotion="user">
      <div className={pill ? "inline-flex gap-1 rounded-lg bg-stone-800 p-1"
                           : "flex gap-6 border-b border-stone-800"}>
        {tabs.map((tab) => {
          const active = tab.id === value;
          return (
            <button
              key={tab.id}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(tab.id)}
              className={`relative text-sm font-semibold transition-colors ${
                pill ? "rounded-md px-3 py-1.5" : "px-3 py-3"
              } ${active ? (pill ? "text-white" : "text-emerald-300")
                         : "text-stone-400 hover:text-stone-200"}`}
            >
              {active && (
                <motion.span
                  layoutId={layoutId}
                  transition={{ type: "spring", stiffness: 500, damping: 38 }}
                  className={pill ? "absolute inset-0 rounded-md bg-stone-600"
                                  : "absolute inset-x-0 -bottom-px h-0.5 bg-emerald-500"}
                />
              )}
              <span className="relative">{tab.label}</span>
            </button>
          );
        })}
      </div>
    </MotionConfig>
  );
}

/* ---------- Fade/slide the content when the tab changes ---------- */
export function TabContent({ tabKey, children }: { tabKey: string; children: ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={tabKey}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.15 }}
        >
          {children}
        </motion.div>
      </AnimatePresence>
    </MotionConfig>
  );
}

/* ---------- Stat cards ---------- */
function timeAgo(date: Date) {
  const seconds = Math.round((date.getTime() - Date.now()) / 1000);
  const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
  if (Math.abs(seconds) < 60) return "just now";
  if (Math.abs(seconds) < 3600) return rtf.format(Math.round(seconds / 60), "minute");
  if (Math.abs(seconds) < 86400) return rtf.format(Math.round(seconds / 3600), "hour");
  return rtf.format(Math.round(seconds / 86400), "day");
}

function Card({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-stone-800 bg-stone-900 p-5 transition-colors hover:border-stone-700">
      <p className="text-sm text-stone-400">{label}</p>
      <p className="mt-2 text-3xl font-bold tabular-nums text-stone-50">{value}</p>
      {sub && <p className="mt-1 text-xs text-stone-500">{sub}</p>}
    </div>
  );
}

export function StatCards({ payments, totalSyp, totalUsd, lastActivity }: {
  payments: number; totalSyp: number; totalUsd: number; lastActivity: Date | null;
}) {
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <Card label="Payments" value={payments.toLocaleString("en-US")} />
      <Card
        label="Total SYP"
        value={totalSyp.toLocaleString("en-US")}
        sub="Syrian pounds"
      />
      <Card label="Total USD" value={`$${totalUsd.toLocaleString("en-US")}`} sub="US dollars" />
      <Card
        label="Last activity"
        value={lastActivity ? timeAgo(lastActivity) : "None yet"}
        sub={lastActivity?.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}
      />
    </div>
  );
}

/* ---------- "Bot info" button + popup ---------- */
export function BotInfo({ username, channelId, maskedToken, createdAt }: {
  username: string; channelId: string; maskedToken: string; createdAt: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const rows = [
    ["Username", `@${username}`],
    ["Channel ID", channelId],
    ["Token", maskedToken],
    ["Created", createdAt],
  ];

  return (
    <>
      <button
        type="button"
        onClick={() => ref.current?.showModal()}
        className="inline-flex items-center gap-2 rounded-lg border border-stone-700 px-3 py-2 text-sm font-semibold text-stone-300 hover:bg-stone-800"
      >
        <Info size={16} /> Bot info
      </button>

      <dialog
        ref={ref}
        onClick={(e) => e.target === ref.current && ref.current?.close()}
        className="m-auto w-[min(92vw,26rem)] rounded-2xl border border-stone-700 bg-stone-900 p-0 text-stone-100 backdrop:bg-black/60"
      >
        <div className="p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-bold">Bot information</h2>
            <button type="button" aria-label="Close" onClick={() => ref.current?.close()}>
              <X size={18} />
            </button>
          </div>
          <dl className="space-y-3 text-sm">
            {rows.map(([label, value]) => (
              <div key={label} className="flex justify-between gap-4">
                <dt className="text-stone-400">{label}</dt>
                <dd className="break-all text-right font-mono">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </dialog>
    </>
  );
}

/* ---------- Usage ----------
const [tab, setTab] = useState<"logs" | "payments">("logs");
const [filter, setFilter] = useState<"all" | "messages" | "events">("all");

<BotInfo username=... channelId=... maskedToken=... createdAt=... />   // next to "Edit"
<StatCards payments={27} totalSyp={39050} totalUsd={50} lastActivity={new Date(...)} />

<AnimatedTabs value={tab} onChange={setTab}
  tabs={[{ id: "logs", label: "Logs" }, { id: "payments", label: "Payments" }]} />

<TabContent tabKey={tab}>
  {tab === "logs" ? (
    <>
      <AnimatedTabs variant="pill" value={filter} onChange={setFilter}
        tabs={[{ id: "all", label: "All" }, { id: "messages", label: "Messages" }, { id: "events", label: "Events" }]} />
      <TabContent tabKey={filter}>{ your log list }</TabContent>
    </>
  ) : ( your payments table )}
</TabContent>
------------------------------ */
```