import { useCallback, useEffect, useState } from "react";
import { fetchOrders, setOrderStatus, type AdminOrder, type OrderStatus } from "../../lib/admin/api";
import { formatKc } from "../../lib/products";
import { phoneHref } from "../../lib/content";
import { Button, type Notify } from "./ui";

const STATUS: Record<OrderStatus, { label: string; cls: string }> = {
  nova: { label: "Nová – platba při předání", cls: "bg-teal-wash text-teal" },
  ceka_na_platbu: { label: "Čeká na platbu", cls: "bg-footer text-brown-link" },
  zaplaceno: { label: "Zaplaceno", cls: "bg-teal text-page" },
  zruseno: { label: "Platba neproběhla", cls: "bg-footer text-danger" },
  vyrizeno: { label: "Vyřízeno", cls: "bg-warm text-muted" },
};

function formatDate(iso: string): string {
  return new Date(iso).toLocaleString("cs-CZ", { dateStyle: "medium", timeStyle: "short" });
}

/** Orders from the checkout. The server writes them; here the owner reads them and marks them done. */
export function OrdersTab({ notify }: { notify: Notify }) {
  const [items, setItems] = useState<AdminOrder[] | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setItems(await fetchOrders());
    } catch (e) {
      notify(e instanceof Error ? e.message : "Chyba načtení.", "error");
      setItems([]);
    }
  }, [notify]);

  useEffect(() => {
    load();
  }, [load]);

  async function change(o: AdminOrder, status: OrderStatus) {
    setBusyId(o.id);
    try {
      await setOrderStatus(o.id, status);
      await load();
    } catch (e) {
      notify(e instanceof Error ? e.message : "Změna se nepodařila.", "error");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-[32px]">Objednávky</h2>
          <p className="text-sm text-muted">
            Objednávky z košíku. Zaplacené online převodem se tu označí samy, jakmile banka platbu potvrdí.
          </p>
        </div>
        <Button onClick={load}>Obnovit</Button>
      </div>

      {items === null && <p className="text-sm text-muted">Načítám…</p>}
      {items?.length === 0 && (
        <p className="rounded-[22px] bg-surface p-8 text-center text-sm text-muted">Zatím žádné objednávky.</p>
      )}

      <ul className="flex flex-col gap-4">
        {items?.map((o) => {
          const busy = busyId === o.id;
          const st = STATUS[o.status];
          return (
            <li key={o.id} className="rounded-[20px] bg-surface p-5 sm:p-6">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <span className="font-display text-[22px]">č. {o.number}</span>
                <span className={`rounded-full px-3 py-1 text-[11px] font-medium ${st.cls}`}>{st.label}</span>
                {o.test && <span className="text-[11px] font-medium text-danger">TESTOVACÍ</span>}
                <span className="ml-auto text-xs text-faint">{formatDate(o.createdAt)}</span>
              </div>

              <div className="mt-4 grid gap-5 text-sm sm:grid-cols-2">
                <div>
                  <div className="font-medium">{o.name}</div>
                  <a href={`mailto:${o.email}`} className="block text-teal hover:underline">{o.email}</a>
                  <a href={phoneHref(o.phone)} className="block text-teal hover:underline">{o.phone}</a>
                  <div className="mt-2 text-body">
                    {o.street}
                    <br />
                    {o.zip} {o.city}
                  </div>
                  {o.note && <p className="mt-2 whitespace-pre-line text-body">Poznámka: {o.note}</p>}
                </div>
                <div>
                  <ul className="space-y-1 text-body">
                    {o.items.map((i) => (
                      <li key={i.id} className="flex justify-between gap-3">
                        <span>
                          {i.qty} × {i.name}
                        </span>
                        <span>{formatKc(i.price * i.qty)}</span>
                      </li>
                    ))}
                    <li className="flex justify-between gap-3">
                      <span>Doprava</span>
                      <span>{o.shipping === 0 ? "—" : formatKc(o.shipping)}</span>
                    </li>
                  </ul>
                  <div className="mt-2 flex justify-between border-t border-border-2 pt-2 font-semibold">
                    <span>Celkem</span>
                    <span>{formatKc(o.total)}</span>
                  </div>
                  <div className="mt-1 text-xs text-muted">
                    {o.payment === "online" ? "Online převodem přes Comgate" : "Platba při osobním předání"}
                    {o.paidAt && `, zaplaceno ${formatDate(o.paidAt)}`}
                  </div>
                </div>
              </div>

              <div className="mt-5 flex flex-wrap gap-2">
                {o.status !== "vyrizeno" ? (
                  <Button className="!px-4 !py-2" disabled={busy} onClick={() => change(o, "vyrizeno")}>
                    Označit jako vyřízené
                  </Button>
                ) : (
                  <Button
                    className="!px-4 !py-2"
                    disabled={busy}
                    onClick={() => change(o, o.paidAt ? "zaplaceno" : "nova")}
                  >
                    Vrátit mezi nevyřízené
                  </Button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
