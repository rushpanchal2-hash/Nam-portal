"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "./ui";

export type DropdownOption = { value: string; label: string; hint?: string; disabled?: boolean };

/**
 * Branded single-select. Renders in the top layer (popover API) so tables and cards never clip it,
 * posts its value through a hidden input, and follows the WAI-ARIA select-only combobox pattern.
 */
export function Dropdown({
  id,
  name,
  options,
  value: controlled,
  defaultValue = "",
  onChange,
  placeholder = "Select…",
  required,
  disabled,
  invalid,
  size = "md",
  className,
  "aria-label": ariaLabel,
}: {
  id?: string;
  name?: string;
  options: readonly DropdownOption[];
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  invalid?: boolean;
  size?: "sm" | "md";
  className?: string;
  "aria-label"?: string;
}) {
  const auto = useId();
  const buttonId = id ?? `dd-${auto}`;
  const listId = `${buttonId}-list`;
  const [inner, setInner] = useState(defaultValue);
  const value = controlled ?? inner;
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const typed = useRef({ text: "", at: 0 });

  const selectedIndex = options.findIndex((o) => o.value === value);
  const selected = options[selectedIndex];

  const choose = (i: number) => {
    const o = options[i];
    if (!o || o.disabled) return;
    if (controlled === undefined) setInner(o.value);
    onChange?.(o.value);
    list.current?.hidePopover();
    button.current?.focus();
  };

  const show = (startAt?: number) => {
    if (disabled || !list.current) return;
    setActive(startAt ?? (selectedIndex >= 0 ? selectedIndex : firstEnabled(options, 0, 1)));
    list.current.showPopover();
  };

  // Place the popover under (or above) the trigger.
  useLayoutEffect(() => {
    if (!open || !button.current || !list.current) return;
    const place = () => {
      const r = button.current!.getBoundingClientRect();
      const el = list.current!;
      const h = Math.min(el.scrollHeight, 288);
      const below = window.innerHeight - r.bottom - 8;
      const up = below < h && r.top > below;
      el.style.left = `${Math.min(r.left, document.documentElement.clientWidth - Math.max(r.width, el.offsetWidth, 200) - 12)}px`;
      el.style.top = up ? `${r.top - h - 6}px` : `${r.bottom + 6}px`;
      el.style.minWidth = `${r.width}px`;
      el.dataset.side = up ? "top" : "bottom";
    };
    place();
    // Scrolling the option list itself must not close it. When the page (or a panel) scrolls,
    // follow the trigger instead, and only close once the trigger has left the screen.
    const onScroll = (e: Event) => {
      if (e.target instanceof Node && list.current?.contains(e.target)) return;
      const r = button.current?.getBoundingClientRect();
      if (!r || r.bottom < 0 || r.top > window.innerHeight) list.current?.hidePopover();
      else place();
    };
    window.addEventListener("resize", place);
    window.addEventListener("scroll", onScroll, { capture: true, passive: true });
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", onScroll, { capture: true });
    };
  }, [open]);

  useEffect(() => {
    if (open && active >= 0) list.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [open, active]);

  const typeahead = (key: string) => {
    const now = Date.now();
    typed.current = { text: (now - typed.current.at > 600 ? "" : typed.current.text) + key.toLowerCase(), at: now };
    const from = open ? active : selectedIndex;
    const order = [...options.keys()].map((k) => (k + Math.max(from, 0) + (typed.current.text.length === 1 ? 1 : 0)) % options.length);
    return order.find((i) => !options[i]!.disabled && options[i]!.label.toLowerCase().startsWith(typed.current.text)) ?? -1;
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (disabled) return;
    const k = e.key;
    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(k)) {
        e.preventDefault();
        show(k === "ArrowUp" ? firstEnabled(options, options.length - 1, -1) : undefined);
      } else if (k.length === 1 && /\S/.test(k)) {
        const i = typeahead(k);
        if (i >= 0) choose(i);
      }
      return;
    }
    if (k === "ArrowDown" || k === "ArrowUp") {
      e.preventDefault();
      const step = k === "ArrowDown" ? 1 : -1;
      setActive((a) => firstEnabled(options, clamp(a + step, options.length), step, a));
    } else if (k === "Home" || k === "End") {
      e.preventDefault();
      setActive(k === "Home" ? firstEnabled(options, 0, 1) : firstEnabled(options, options.length - 1, -1));
    } else if (k === "Enter" || k === " ") {
      e.preventDefault();
      choose(active);
    } else if (k === "Tab") {
      list.current?.hidePopover();
    } else if (k.length === 1 && /\S/.test(k)) {
      const i = typeahead(k);
      if (i >= 0) setActive(i);
    }
  };

  return (
    <div className={cn("relative", className)}>
      {name ? <input type="hidden" name={name} value={value} /> : null}
      {required ? (
        // Lets the browser block submit when nothing is chosen; focus goes to the trigger.
        <input
          tabIndex={-1}
          aria-hidden
          required
          value={value}
          onChange={() => {}}
          onFocus={() => button.current?.focus()}
          className="pointer-events-none absolute inset-x-0 bottom-0 h-px opacity-0"
        />
      ) : null}
      <button
        ref={button}
        id={buttonId}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open && active >= 0 ? `${listId}-${active}` : undefined}
        aria-invalid={invalid || undefined}
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={() => (open ? list.current?.hidePopover() : show())}
        onKeyDown={onKeyDown}
        className={cn(
          "group flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl bg-paper text-left text-sm shadow-[inset_0_1px_2px_rgb(20_34_43/0.06)] ring-1 ring-inset ring-stone-300 transition-[box-shadow,background-color] duration-150",
          "hover:ring-brand-300 focus-visible:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:shadow-[0_0_0_4px_rgb(43_134_191/0.1)]",
          "aria-expanded:bg-white aria-expanded:ring-2 aria-expanded:ring-brand-500 aria-expanded:shadow-[0_0_0_4px_rgb(43_134_191/0.1)]",
          "aria-invalid:ring-rose-400 disabled:cursor-not-allowed disabled:opacity-60",
          size === "sm" ? "h-9 px-3" : "h-11 px-3.5",
        )}
      >
        <span className={cn("truncate", selected ? "font-medium text-ink" : "text-stone-400")}>{selected?.label ?? placeholder}</span>
        <ChevronDown
          className="size-4 shrink-0 text-stone-400 transition-transform duration-200 group-hover:text-brand-600 group-aria-expanded:rotate-180 group-aria-expanded:text-brand-600"
          aria-hidden
        />
      </button>

      <ul
        ref={list}
        data-follows-trigger
        id={listId}
        role="listbox"
        popover="auto"
        aria-labelledby={buttonId}
        onToggle={(e) => setOpen(e.newState === "open")}
        className="dropdown-pop m-0 max-h-72 overflow-y-auto rounded-xl border-0 bg-white p-1.5 text-sm shadow-[0_20px_44px_-12px_rgb(20_34_43/0.35)] ring-1 ring-stone-900/10"
      >
        {options.map((o, i) => {
          const isSelected = o.value === value;
          return (
            <li
              key={o.value}
              id={`${listId}-${i}`}
              data-index={i}
              role="option"
              aria-selected={isSelected}
              aria-disabled={o.disabled || undefined}
              onPointerEnter={() => !o.disabled && setActive(i)}
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => choose(i)}
              className={cn(
                "relative flex cursor-pointer select-none items-center gap-2 rounded-lg py-2 pl-3 pr-8 transition-colors",
                i === active && !o.disabled && "bg-brand-50 text-brand-800",
                isSelected && "font-semibold text-brand-700",
                o.disabled && "cursor-not-allowed text-stone-300",
              )}
            >
              {i === active && !o.disabled ? <span aria-hidden className="absolute inset-y-1.5 left-0 w-0.5 rounded-full bg-brand-600" /> : null}
              <span className="min-w-0 flex-1 truncate">{o.label}</span>
              {o.hint ? <span className="shrink-0 text-xs font-normal text-stone-400">{o.hint}</span> : null}
              {isSelected ? <Check className="absolute right-2.5 size-4 text-brand-600" strokeWidth={2.5} aria-hidden /> : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function clamp(i: number, n: number) {
  return Math.min(Math.max(i, 0), n - 1);
}

function firstEnabled(options: readonly DropdownOption[], from: number, step: number, fallback = -1) {
  for (let i = from; i >= 0 && i < options.length; i += step) if (!options[i]!.disabled) return i;
  return fallback;
}
