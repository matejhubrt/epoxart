import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import {
  CATEGORY_KEYS,
  CATEGORY_LABELS,
  formatKc,
  MAX_PRODUCT_PHOTOS,
  MAX_PRODUCT_SPECS,
  SPEC_PRESETS,
  type CategoryKey,
  type ProductSpec,
} from "../../lib/products";
import {
  deleteProduct,
  fetchContent,
  fetchProducts,
  saveProduct,
  setProductVisible,
  swapProducts,
  type AdminProduct,
  type ProductDraft,
} from "../../lib/admin/api";
import { removeImageByUrl, uploadImage } from "../../lib/admin/media";
import { Button, Field, ImageField, inputCls, type Notify } from "./ui";

const EMPTY: ProductDraft = {
  name: "",
  cat: "prkenka",
  desc: "",
  price: null,
  image: null,
  images: [],
  specs: [],
  visible: true,
};

/** Further photos of a product: thumbnails on its page. Upload, reorder, remove. */
function ExtraPhotos({
  value,
  onChange,
  uploaded,
  notify,
}: {
  value: string[];
  onChange: (next: string[]) => void;
  /** every photo uploaded during this edit (removed from storage again on cancel) */
  uploaded: string[];
  notify: Notify;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const room = MAX_PRODUCT_PHOTOS - value.length;

  async function onFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    setBusy(true);
    const added: string[] = [];
    try {
      for (const file of Array.from(files).slice(0, room)) {
        const url = await uploadImage("products", file);
        uploaded.push(url);
        added.push(url);
      }
    } catch (e) {
      notify(e instanceof Error ? e.message : "Nahrání se nezdařilo.", "error");
    } finally {
      if (added.length) onChange([...value, ...added]);
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  const move = (i: number, d: -1 | 1) => {
    const next = [...value];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    onChange(next);
  };

  return (
    <div>
      <div className="mb-1.5 text-[11px] tracking-[0.12em] text-brown-link">DALŠÍ FOTKY</div>
      <p className="mb-3 text-xs text-muted">
        Zobrazí se jako náhledy pod hlavní fotkou na stránce produktu (nejvýše {MAX_PRODUCT_PHOTOS}).
      </p>
      <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
        {value.map((url, i) => (
          <div key={url} className="relative overflow-hidden rounded-xl bg-warm">
            <img src={url} alt="" className="aspect-square w-full object-cover" />
            <div className="absolute inset-x-1 bottom-1 flex justify-between gap-1">
              <button
                type="button"
                aria-label="Posunout doleva"
                disabled={i === 0}
                onClick={() => move(i, -1)}
                className="h-7 w-7 rounded-full bg-ink/80 text-xs text-page disabled:opacity-30"
              >
                ←
              </button>
              <button
                type="button"
                aria-label="Odebrat fotku"
                onClick={() => onChange(value.filter((u) => u !== url))}
                className="h-7 w-7 rounded-full bg-ink/80 text-xs text-page hover:bg-danger"
              >
                ✕
              </button>
              <button
                type="button"
                aria-label="Posunout doprava"
                disabled={i === value.length - 1}
                onClick={() => move(i, 1)}
                className="h-7 w-7 rounded-full bg-ink/80 text-xs text-page disabled:opacity-30"
              >
                →
              </button>
            </div>
          </div>
        ))}
        {room > 0 && (
          <button
            type="button"
            disabled={busy}
            onClick={() => input.current?.click()}
            className="flex aspect-square items-center justify-center rounded-xl border-2 border-dashed border-teal/50 text-sm text-teal hover:bg-teal-wash disabled:opacity-60"
          >
            {busy ? "Nahrávám…" : "+ Přidat"}
          </button>
        )}
      </div>
      <input
        ref={input}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => onFiles(e.target.files)}
      />
    </div>
  );
}

/** Parameters table (name + value) with the usual names offered. */
function SpecsEditor({ value, onChange }: { value: ProductSpec[]; onChange: (next: ProductSpec[]) => void }) {
  const set = (i: number, patch: Partial<ProductSpec>) =>
    onChange(value.map((s, n) => (n === i ? { ...s, ...patch } : s)));
  const unused = SPEC_PRESETS.filter((p) => !value.some((s) => s.label.trim() === p));
  return (
    <div>
      <div className="mb-1.5 text-[11px] tracking-[0.12em] text-brown-link">PARAMETRY</div>
      <p className="mb-3 text-xs text-muted">
        Tabulka pod popisem, např. Rozměry: 200 × 90 × 4 cm. Prázdné řádky se neuloží.
      </p>
      <datalist id="spec-presets">
        {SPEC_PRESETS.map((p) => (
          <option key={p} value={p} />
        ))}
      </datalist>
      <div className="flex flex-col gap-2">
        {value.map((s, i) => (
          <div key={i} className="grid grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)_auto] gap-2">
            <input
              list="spec-presets"
              maxLength={40}
              value={s.label}
              placeholder="Název"
              onChange={(e) => set(i, { label: e.target.value })}
              className={inputCls}
            />
            <input
              maxLength={200}
              value={s.value}
              placeholder="Hodnota"
              onChange={(e) => set(i, { value: e.target.value })}
              className={inputCls}
            />
            <button
              type="button"
              aria-label="Odebrat parametr"
              onClick={() => onChange(value.filter((_, n) => n !== i))}
              className="px-2 text-muted hover:text-danger"
            >
              ✕
            </button>
          </div>
        ))}
      </div>
      {value.length < MAX_PRODUCT_SPECS && (
        <div className="mt-3 flex flex-wrap gap-2">
          {unused.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => onChange([...value, { label: p, value: "" }])}
              className="rounded-full border border-border-2 px-3 py-1.5 text-xs text-body hover:border-teal hover:text-teal"
            >
              + {p}
            </button>
          ))}
          <button
            type="button"
            onClick={() => onChange([...value, { label: "", value: "" }])}
            className="rounded-full border border-dashed border-border-2 px-3 py-1.5 text-xs text-body hover:border-teal hover:text-teal"
          >
            + Vlastní
          </button>
        </div>
      )}
    </div>
  );
}

function ProductForm({
  initial,
  onCancel,
  onSave,
  notify,
}: {
  initial: ProductDraft;
  onCancel: () => void;
  onSave: (draft: ProductDraft) => Promise<void>;
  notify: Notify;
}) {
  const [name, setName] = useState(initial.name);
  const [cat, setCat] = useState<CategoryKey>(initial.cat);
  const [desc, setDesc] = useState(initial.desc);
  const [price, setPrice] = useState(initial.price === null ? "" : String(initial.price));
  const [image, setImage] = useState<string | null>(initial.image);
  const [images, setImages] = useState<string[]>(initial.images);
  const [specs, setSpecs] = useState<ProductSpec[]>(initial.specs);
  const uploadedExtra = useRef<string[]>([]).current;
  const [visible, setVisible] = useState(initial.visible);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const trimmed = price.trim();
    const parsed = trimmed === "" ? null : Number(trimmed.replace(/\s/g, ""));
    if (parsed !== null && (!Number.isInteger(parsed) || parsed < 0)) {
      notify("Cena musí být celé číslo v Kč (nebo nechte prázdné).", "error");
      return;
    }
    setBusy(true);
    try {
      await onSave({ id: initial.id, name, cat, desc, price: parsed, image, images, specs, visible });
      // photos uploaded in this edit and removed again before saving are not needed
      for (const url of uploadedExtra) if (!images.includes(url)) removeImageByUrl(url);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-ink/45 px-4 py-8">
      <form
        onSubmit={submit}
        className="mx-auto w-full max-w-[640px] rounded-[26px] bg-surface p-6 sm:p-8"
      >
        <h2 className="font-display text-[30px]">
          {initial.id ? "Upravit produkt" : "Nový produkt"}
        </h2>

        <div className="mt-6 flex flex-col gap-4">
          <Field label="NÁZEV">
            <input
              required
              maxLength={120}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className={inputCls}
            />
          </Field>
          <Field label="KATEGORIE">
            <select
              value={cat}
              onChange={(e) => setCat(e.target.value as CategoryKey)}
              className={inputCls}
            >
              {CATEGORY_KEYS.map((k) => (
                <option key={k} value={k}>
                  {CATEGORY_LABELS[k]}
                </option>
              ))}
            </select>
          </Field>
          <Field
            label="POPIS"
            hint="První věta se ukáže v přehledu produktů. Na stránce produktu se zobrazí celý text; odstavce oddělte prázdným řádkem."
          >
            <textarea
              rows={6}
              maxLength={2000}
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
              className={inputCls}
            />
          </Field>
          <Field
            label="CENA (KČ)"
            hint="Nechte prázdné pro „Cena na dotaz“. Produkt bez ceny nejde dát do košíku, zákazník ho poptá."
          >
            <input
              inputMode="numeric"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              placeholder="např. 1290"
              className={inputCls}
            />
          </Field>
          <ImageField
            label="FOTKA"
            value={image}
            folder="products"
            onChange={setImage}
            notify={notify}
            ratio="aspect-[16/10]"
          />
          <ExtraPhotos value={images} onChange={setImages} uploaded={uploadedExtra} notify={notify} />
          <SpecsEditor value={specs} onChange={setSpecs} />
          <label className="flex items-center gap-2.5 text-sm">
            <input
              type="checkbox"
              checked={visible}
              onChange={(e) => setVisible(e.target.checked)}
              className="h-4 w-4 accent-teal"
            />
            Zobrazit na webu
          </label>
        </div>

        <div className="mt-8 flex justify-end gap-3">
          <Button
            onClick={() => {
              // a photo uploaded during this edit is not needed any more
              if (image && image !== initial.image) removeImageByUrl(image);
              for (const url of uploadedExtra) removeImageByUrl(url);
              onCancel();
            }}
            disabled={busy}
          >
            Zrušit
          </Button>
          <Button type="submit" variant="primary" disabled={busy}>
            {busy ? "Ukládám…" : "Uložit produkt"}
          </Button>
        </div>
      </form>
    </div>
  );
}

export function ProductsTab({ notify }: { notify: Notify }) {
  const [products, setProducts] = useState<AdminProduct[] | null>(null);
  const [editing, setEditing] = useState<ProductDraft | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [hiddenCats, setHiddenCats] = useState<CategoryKey[]>([]);

  const load = useCallback(async () => {
    try {
      setProducts(await fetchProducts());
      // only used for a hint label, so a failure here is not worth an error message
      fetchContent()
        .then((c) => setHiddenCats(c.categories.hidden))
        .catch(() => undefined);
    } catch (e) {
      notify(e instanceof Error ? e.message : "Chyba načtení.", "error");
      setProducts([]);
    }
  }, [notify]);

  useEffect(() => {
    load();
  }, [load]);

  async function run(id: string, action: () => Promise<void>, okMessage?: string) {
    setBusyId(id);
    try {
      await action();
      await load();
      if (okMessage) notify(okMessage);
    } catch (e) {
      notify(e instanceof Error ? e.message : "Něco se nepovedlo.", "error");
    } finally {
      setBusyId(null);
    }
  }

  async function handleSave(draft: ProductDraft) {
    try {
      await saveProduct(draft, products ?? []);
      setEditing(null);
      await load();
      notify(draft.id ? "Produkt uložen." : "Produkt přidán.");
    } catch (e) {
      notify(e instanceof Error ? e.message : "Uložení se nezdařilo.", "error");
    }
  }

  function handleDelete(p: AdminProduct) {
    if (!window.confirm(`Opravdu smazat „${p.name}“? Tuto akci nelze vrátit.`)) return;
    run(p.id, () => deleteProduct(p), "Produkt smazán.");
  }

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-[32px]">Produkty</h2>
          <p className="text-sm text-muted">
            Přidávejte, upravujte a mažte produkty. Změny se na webu objeví zhruba do minuty.
          </p>
        </div>
        <Button variant="primary" onClick={() => setEditing(EMPTY)}>
          + Přidat produkt
        </Button>
      </div>

      {products === null && <p className="text-sm text-muted">Načítám…</p>}
      {products?.length === 0 && (
        <p className="rounded-[22px] bg-surface p-8 text-center text-sm text-muted">
          Zatím žádné produkty. Klikněte na „Přidat produkt“.
        </p>
      )}

      <ul className="flex flex-col gap-3">
        {products?.map((p, i) => {
          const busy = busyId === p.id;
          return (
            <li
              key={p.id}
              className={`flex flex-wrap items-center gap-4 rounded-[20px] bg-surface p-3.5 pr-5 ${
                p.visible ? "" : "opacity-60"
              }`}
            >
              <div className="hatch h-16 w-16 shrink-0 overflow-hidden rounded-xl">
                {p.image && <img src={p.image} alt="" className="h-full w-full object-cover" />}
              </div>
              <div className="min-w-[160px] flex-1">
                <div className="font-display text-[20px] leading-tight">{p.name}</div>
                <div className="text-xs text-faint">
                  {CATEGORY_LABELS[p.cat]} · {p.price === null ? "Cena na dotaz" : formatKc(p.price)}
                  {!p.visible && " · skryto"}
                  {hiddenCats.includes(p.cat) && " · kategorie je vypnutá (Nastavení)"}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  className="!px-3 !py-2"
                  disabled={busy || i === 0}
                  onClick={() => run(p.id, () => swapProducts(p, products[i - 1]))}
                  aria-label="Posunout nahoru"
                >
                  ↑
                </Button>
                <Button
                  className="!px-3 !py-2"
                  disabled={busy || i === products.length - 1}
                  onClick={() => run(p.id, () => swapProducts(p, products[i + 1]))}
                  aria-label="Posunout dolů"
                >
                  ↓
                </Button>
                <Button
                  className="!px-4 !py-2"
                  disabled={busy}
                  onClick={() => run(p.id, () => setProductVisible(p.id, !p.visible))}
                >
                  {p.visible ? "Skrýt" : "Zobrazit"}
                </Button>
                <Button
                  className="!px-4 !py-2"
                  disabled={busy}
                  onClick={() =>
                    setEditing({
                      id: p.id,
                      name: p.name,
                      cat: p.cat,
                      desc: p.desc,
                      price: p.price,
                      image: p.image,
                      images: p.images,
                      specs: p.specs,
                      visible: p.visible,
                    })
                  }
                >
                  Upravit
                </Button>
                <Button
                  variant="danger"
                  className="!px-4 !py-2"
                  disabled={busy}
                  onClick={() => handleDelete(p)}
                >
                  Smazat
                </Button>
              </div>
            </li>
          );
        })}
      </ul>

      {editing && (
        <ProductForm
          key={editing.id ?? "new"}
          initial={editing}
          onCancel={() => setEditing(null)}
          onSave={handleSave}
          notify={notify}
        />
      )}
    </div>
  );
}
