import { useCombobox } from "downshift";
import { Search } from "lucide-react";
import { useId, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { useNavigate } from "react-router";
import { money, plural } from "../../lib/format";
import { StageDot } from "../../ui/Badge";
import searchField from "../../ui/SearchField.module.css";
import { stage } from "../deals/stages";
import { useSearch, type Found } from "./api";
import { highlight } from "./highlight";
import styles from "./SearchBox.module.css";

/**
 * One result: where it leads, its name, its detail, its place in the whole list, and what
 * screen readers call it, which is its text with a comma after the name.
 */
type Item = { path: string; name: string; detail: ReactNode; label: string; index: number };
type Group = { key: string; heading: string; items: Item[] };
type Made = Omit<Item, "index">;

// The results panel: its width, its gap under the box, and how far it keeps from the window's edges.
const WIDTH = 400;
const GAP = 6;
const EDGE = 24;

function group<T>(key: string, title: string, found: { total: number; results: T[] }, make: (r: T) => Made) {
  const { total, results } = found;
  const heading = total > results.length ? `${title}, ${results.length} of ${total}` : title;
  return { key, heading, made: results.map(make) };
}

/** Organizations, then contacts, then deals, leaving out a group with no matches (SEARCH-3, SEARCH-4). */
function groupsOf(found: Found): Group[] {
  const groups = [
    group("organizations", "Organizations", found.organizations, (o) => ({
      path: `/organizations/${o.id}`,
      name: o.name,
      detail: o.industry,
      label: o.industry ? `${o.name}, ${o.industry}` : o.name,
    })),
    group("contacts", "Contacts", found.contacts, (c) => {
      const organization = c.organization_name ?? "No organization";
      return { path: `/contacts/${c.id}`, name: c.name, detail: organization, label: `${c.name}, ${organization}` };
    }),
    group("deals", "Deals", found.deals, (d) => ({
      path: `/deals/${d.id}`,
      name: d.name,
      detail: (
        <>
          <StageDot stage={d.stage} /> {stage(d.stage).name} · <span className={styles.money}>{money(d.value)}</span>
        </>
      ),
      label: `${d.name}, ${stage(d.stage).name} · ${money(d.value)}`,
    })),
  ].filter((g) => g.made.length > 0);
  let index = 0;
  return groups.map(({ key, heading, made }) => ({ key, heading, items: made.map((m) => ({ ...m, index: index++ })) }));
}

/** What screen readers hear as the results change (SEARCH-7). */
function statusOf(found: Found, shown: number): string {
  const total = found.organizations.total + found.contacts.total + found.deals.total;
  if (total === 0) return `Nothing matches "${found.query}"`;
  const results = plural(total, "result", "results");
  return shown === total ? results : `Showing ${shown} of ${results}`;
}

/** The name with the part that matches in bold (SEARCH-4). */
function Name({ name, query }: { name: string; query: string }) {
  const part = highlight(name, query);
  if (!part) return name;
  return (
    <>
      {part.before}
      <strong>{part.match}</strong>
      {part.after}
    </>
  );
}

/** Under the box, lined up with its left edge, and kept EDGE from the window's sides and bottom. */
function usePlacement(showing: boolean, box: RefObject<HTMLElement | null>, panel: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    if (!showing) return;
    const place = () => {
      const anchor = box.current!.getBoundingClientRect();
      const top = anchor.bottom + GAP;
      const left = Math.max(EDGE, Math.min(anchor.left, window.innerWidth - EDGE - WIDTH));
      Object.assign(panel.current!.style, {
        top: `${top}px`,
        left: `${left}px`,
        maxHeight: `${window.innerHeight - top - EDGE}px`,
      });
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [showing, box, panel]);
}

/** The top bar's search for any organization, contact or deal by name (SEARCH). */
export function SearchBox() {
  const [text, setText] = useState("");
  const found = useSearch(text);
  const groups = found ? groupsOf(found) : [];
  const items = groups.flatMap((g) => g.items);
  const navigate = useNavigate();
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  const { isOpen, getInputProps, getMenuProps, getItemProps, highlightedIndex } = useCombobox<Item>({
    items,
    inputId: `${id}-input`,
    labelId: `${id}-label`,
    selectedItem: null,
    itemToString: (item) => item?.name ?? "",
    itemToKey: (item) => item?.path,
    onInputValueChange: ({ inputValue }) => setText(inputValue),
    onSelectedItemChange: ({ selectedItem }) => {
      if (selectedItem) void navigate(selectedItem.path);
    },
    stateReducer: (state, { type, changes }) => {
      // Downshift writes the chosen result's name into the box when the chosen result changes.
      // The box never keeps one, so all this would do is empty the box on the next action after
      // a choice. When that's the next key typed, the key is lost.
      if (type === useCombobox.stateChangeTypes.ControlledPropUpdatedSelectedItem) {
        return { ...changes, inputValue: state.inputValue };
      }
      // Choosing a result opens it, clears the box and closes the list (SEARCH-5).
      if (changes.selectedItem) {
        if (type === useCombobox.stateChangeTypes.InputBlur) {
          return { ...changes, selectedItem: state.selectedItem, inputValue: state.inputValue };
        }
        return { ...changes, inputValue: "", isOpen: false };
      }
      return changes;
    },
  });
  const showing = isOpen && found !== undefined;
  usePlacement(showing, box, panel);

  return (
    <div className={styles.search}>
      <label id={`${id}-label`} htmlFor={`${id}-input`} className="sr-only">
        Search organizations, contacts and deals
      </label>
      <div ref={box} className={searchField.field}>
        <Search aria-hidden="true" />
        <input type="text" placeholder="Search" {...getInputProps()} />
      </div>
      <div ref={panel} className={styles.panel} hidden={!showing}>
        <ul {...getMenuProps()} hidden={!items.length}>
          {showing &&
            groups.map((g) => (
              <li key={g.key} role="presentation" className={styles.group}>
                <span id={`${id}-${g.key}`} className={styles.heading} aria-hidden="true">
                  {g.heading}
                </span>
                <ul role="group" aria-labelledby={`${id}-${g.key}`}>
                  {g.items.map((item) => (
                    <li
                      key={item.path}
                      className={[styles.result, highlightedIndex === item.index ? styles.highlighted : ""].join(" ")}
                      {...getItemProps({ item, index: item.index, "aria-label": item.label })}
                    >
                      <span className={styles.name}>
                        <Name name={item.name} query={found!.query} />
                      </span>
                      {item.detail ? (
                        <>
                          {" "}
                          <span className={styles.detail}>{item.detail}</span>
                        </>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
        </ul>
        {showing && !items.length ? <p className={styles.empty}>Nothing matches "{found.query}"</p> : null}
      </div>
      <p role="status" className="sr-only">
        {showing ? statusOf(found, items.length) : ""}
      </p>
    </div>
  );
}
