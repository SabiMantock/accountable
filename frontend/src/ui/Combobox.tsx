import { useCombobox } from "downshift";
import { ChevronDown } from "lucide-react";
import { useMemo, useState, type Ref } from "react";
import { inputClass, type ControlProps } from "./Field";
import styles from "./Combobox.module.css";

export type ComboOption = { id: number; label: string; hint?: string };
type Item = { id: number | null; label: string; hint?: string };

type Props = {
  control: ControlProps;
  labelId: string;
  /** What the options are, for the toggle button's name: "organizations". */
  noun: string;
  options: ComboOption[];
  value: number | null;
  onChange: (id: number | null) => void;
  /** React Hook Form's ref, so an error can put focus here (UI-5). */
  inputRef?: Ref<HTMLInputElement>;
};

const NONE: Item = { id: null, label: "None" };

/** A searchable picker with a "None" option (Downshift's combobox; Radix has none). */
export function Combobox({ control, labelId, noun, options, value, onChange, inputRef }: Props) {
  const [query, setQuery] = useState("");
  const all = useMemo<Item[]>(() => [NONE, ...options], [options]);
  const selected = all.find((item) => item.id === value) ?? NONE;
  const items = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return all;
    return all.filter((item) => item.id !== null && item.label.toLowerCase().includes(needle));
  }, [all, query]);

  const { isOpen, closeMenu, getMenuProps, getInputProps, getItemProps, getToggleButtonProps, highlightedIndex } =
    useCombobox<Item>({
      items,
      inputId: control.id,
      labelId,
      selectedItem: selected,
      itemToString: (item) => (item && item.id !== null ? item.label : ""),
      itemToKey: (item) => item?.id ?? "none",
      onSelectedItemChange: ({ selectedItem }) => onChange(selectedItem?.id ?? null),
      onInputValueChange: ({ inputValue, type }) => {
        if (type === useCombobox.stateChangeTypes.InputChange) setQuery(inputValue);
      },
      onIsOpenChange: ({ isOpen: open }) => {
        if (!open) setQuery("");
      },
    });

  return (
    // While the list is open, Escape closes the list, not the dialog around it (see Dialog.tsx).
    <div className={styles.combobox} data-combobox-open={isOpen || undefined}>
      <div className={styles.inputWrap}>
        <input
          className={[inputClass, styles.input].join(" ")}
          placeholder="None"
          {...getInputProps({
            ref: inputRef,
            "aria-invalid": control["aria-invalid"],
            "aria-describedby": control["aria-describedby"],
          })}
        />
        <button
          type="button"
          className={styles.toggle}
          {...getToggleButtonProps({
            "aria-label": `Show ${noun}`,
            onKeyDown: (event) => {
              if (event.key === "Escape" && isOpen) closeMenu();
            },
          })}
        >
          <ChevronDown aria-hidden="true" />
        </button>
      </div>
      <ul className={styles.menu} {...getMenuProps()} hidden={!isOpen}>
        {isOpen &&
          (items.length ? (
            items.map((item, index) => (
              <li
                key={item.id ?? "none"}
                className={[
                  styles.item,
                  highlightedIndex === index ? styles.highlighted : "",
                  item.id === value ? styles.selected : "",
                  item.id === null ? styles.none : "",
                ].join(" ")}
                {...getItemProps({ item, index })}
              >
                <span>{item.label}</span>
                {item.hint ? <span className={styles.hint}>{item.hint}</span> : null}
              </li>
            ))
          ) : (
            <li className={styles.empty}>
              No {noun} match "{query}"
            </li>
          ))}
      </ul>
    </div>
  );
}
