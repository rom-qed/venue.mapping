"use client";

import { key, type Keyed } from "@/lib/editor-types";
import { DragHandle, SortableList } from "./Sortable";

type Col<T> = { field: keyof T & string; placeholder: string; width?: string; multiline?: boolean; list?: string };

/** Editable, draggable list of rows with one or more text columns. */
export function Rows<T extends Record<string, string>>({
  rows, onChange, cols, empty, addLabel = "+ Add row", presets, blank,
}: {
  rows: Keyed<T>[];
  onChange: (rows: Keyed<T>[]) => void;
  cols: Col<T>[];
  empty?: string;
  addLabel?: string;
  presets?: { label: string; row: Partial<T> }[];
  blank: T;
}) {
  const set = (i: number, field: keyof T, value: string) =>
    onChange(rows.map((r, j) => (j === i ? { ...r, [field]: value } : r)));
  const add = (row: Partial<T> = {}) => onChange([...rows, { ...blank, ...row, _k: key() } as Keyed<T>]);
  const remove = (i: number) => onChange(rows.filter((_, j) => j !== i));

  return (
    <div className="rows">
      {rows.length === 0 && empty && <p className="hint">{empty}</p>}
      <SortableList items={rows} getId={(r) => r._k} onReorder={onChange} className="rows-list">
        {(r, i, handle) => (
          <div className="row">
            <DragHandle handle={handle} />
            {cols.map((c) =>
              c.multiline ? (
                <textarea
                  key={c.field}
                  className="row-input"
                  style={{ flex: c.width ?? "1" }}
                  rows={Math.min(6, Math.max(1, String(r[c.field] ?? "").split("\n").length))}
                  placeholder={c.placeholder}
                  value={r[c.field] ?? ""}
                  onChange={(e) => set(i, c.field, e.target.value)}
                />
              ) : (
                <input
                  key={c.field}
                  className="row-input"
                  style={{ flex: c.width ?? "1" }}
                  placeholder={c.placeholder}
                  value={r[c.field] ?? ""}
                  list={c.list}
                  onChange={(e) => set(i, c.field, e.target.value)}
                />
              ),
            )}
            <button type="button" className="icon-btn" aria-label="Remove row" title="Remove" onClick={() => remove(i)}>
              ×
            </button>
          </div>
        )}
      </SortableList>
      <div className="row-actions">
        {presets?.map((p) => (
          <button key={p.label} type="button" className="chip" onClick={() => add(p.row)}>
            + {p.label}
          </button>
        ))}
        <button type="button" className="chip chip-plain" onClick={() => add()}>
          {addLabel}
        </button>
      </div>
    </div>
  );
}

/** Simple list of single text lines (pros, cons, footnotes). */
export function Lines({
  items, onChange, placeholder, addLabel, presets,
}: {
  items: Keyed<{ text: string }>[];
  onChange: (v: Keyed<{ text: string }>[]) => void;
  placeholder: string;
  addLabel: string;
  presets?: { label: string; text: string }[];
}) {
  return (
    <Rows
      rows={items}
      onChange={onChange}
      cols={[{ field: "text", placeholder, multiline: true }]}
      addLabel={addLabel}
      blank={{ text: "" }}
      presets={presets?.map((p) => ({ label: p.label, row: { text: p.text } }))}
    />
  );
}
