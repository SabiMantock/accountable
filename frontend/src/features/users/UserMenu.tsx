import { Check, LogOut, Monitor, Moon, Pencil, Sun } from "lucide-react";
import { DropdownMenu } from "radix-ui";
import { useRef, useState } from "react";
import { readTheme, setTheme, type Theme } from "../../lib/mode";
import { signOut } from "../../lib/session";
import menu from "../../ui/Menu.module.css";
import { giveFocusBack } from "../../ui/returnFocus";
import { WithTooltip } from "../../ui/Tooltip";
import { useMe } from "../auth/api";
import { ChangeNameDialog } from "./ChangeNameDialog";
import { initials } from "./initials";
import styles from "./UserMenu.module.css";

const THEMES: { value: Theme; label: string; icon: typeof Sun }[] = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "System", icon: Monitor },
];

/** The initials button at the right end of the top bar and its menu (USER-5, MODE-1, AUTH-6). */
export function UserMenu() {
  const { data: me } = useMe();
  const [theme, setCurrent] = useState<Theme>(readTheme);
  const [renaming, setRenaming] = useState(false);
  // The dialog opens once the menu has closed and given focus back to the button, so the
  // dialog gives it back there too when it closes.
  const renameNext = useRef(false);
  const button = useRef<HTMLButtonElement>(null);
  const wentElsewhere = useRef(false);
  if (!me) return null;
  const name = me.name ?? "";

  return (
    <>
      {/* Not modal, as the card menu: a modal menu hides the page from screen readers while
          the page can still take focus. */}
      <DropdownMenu.Root modal={false}>
        <WithTooltip text={name}>
          <DropdownMenu.Trigger asChild>
            {/* Its name starts with the initials it shows, so someone using speech input can say
                them (WCAG 2.5.3, label in name). */}
            <button
              ref={button}
              type="button"
              className={styles.trigger}
              aria-label={`${initials(name)}, menu for ${name}`}
            >
              {initials(name)}
            </button>
          </DropdownMenu.Trigger>
        </WithTooltip>
        <DropdownMenu.Portal>
          <DropdownMenu.Content
            className={[menu.menu, styles.menu].join(" ")}
            align="end"
            sideOffset={6}
            collisionPadding={24}
            onInteractOutside={() => {
              wentElsewhere.current = true;
            }}
            onCloseAutoFocus={(event) => {
              // In place of Radix's own: focus goes back to the button, unless the person clicked
              // or moved elsewhere, but marked as given back so that the tooltip stays shut.
              event.preventDefault();
              if (!wentElsewhere.current) giveFocusBack(button.current);
              wentElsewhere.current = false;
              if (renameNext.current) setRenaming(true);
              renameNext.current = false;
            }}
          >
            <div className={styles.who}>
              <p className={styles.name}>{name}</p>
              {me.email ? <p className={styles.email}>{me.email}</p> : null}
            </div>
            <DropdownMenu.Separator className={menu.separator} />
            <DropdownMenu.Item
              className={menu.item}
              onSelect={() => {
                renameNext.current = true;
              }}
            >
              <Pencil aria-hidden="true" />
              Change name
            </DropdownMenu.Item>
            <DropdownMenu.Separator className={menu.separator} />
            <DropdownMenu.Label className={menu.label}>Theme</DropdownMenu.Label>
            <DropdownMenu.RadioGroup
              value={theme}
              onValueChange={(value) => {
                const chosen = THEMES.find((t) => t.value === value);
                if (!chosen) return;
                setTheme(chosen.value);
                setCurrent(chosen.value);
              }}
            >
              {THEMES.map(({ value, label, icon: Icon }) => (
                <DropdownMenu.RadioItem key={value} value={value} className={menu.item}>
                  <Icon aria-hidden="true" />
                  {label}
                  <DropdownMenu.ItemIndicator className={styles.tick}>
                    <Check aria-hidden="true" />
                  </DropdownMenu.ItemIndicator>
                </DropdownMenu.RadioItem>
              ))}
            </DropdownMenu.RadioGroup>
            <DropdownMenu.Separator className={menu.separator} />
            <DropdownMenu.Item className={menu.item} onSelect={() => void signOut()}>
              <LogOut aria-hidden="true" />
              Sign out
            </DropdownMenu.Item>
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
      <ChangeNameDialog open={renaming} onOpenChange={setRenaming} name={name} />
    </>
  );
}
