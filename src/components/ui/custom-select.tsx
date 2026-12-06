"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, X } from "lucide-react";

export interface CustomSelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface CustomSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: CustomSelectOption[];
  placeholder?: string;
  label?: string;
  required?: boolean;
  disabled?: boolean;
  variant?: "default" | "retro";
  className?: string;
  id?: string;
  "aria-label"?: string;
}

export function CustomSelect({
  value,
  onChange,
  options,
  placeholder = "Select an option",
  label,
  required = false,
  disabled = false,
  variant = "default",
  className = "",
  id,
  "aria-label": ariaLabel,
}: CustomSelectProps) {
  const generatedId = useId();
  const selectId = id || generatedId;
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState<number>(-1);
  const [menuStyle, setMenuStyle] = useState<React.CSSProperties>({});

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setMounted(true);
    const checkMobile = () => setIsMobile(window.innerWidth < 640);
    checkMobile();
    window.addEventListener("resize", checkMobile, { passive: true });
    return () => window.removeEventListener("resize", checkMobile);
  }, []);

  const selectedOption = options.find((opt) => opt.value === value);

  const updateDesktopPosition = () => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;
    const estimatedHeight = Math.min(options.length * 42 + 16, 280);
    const openUpward = spaceBelow < estimatedHeight && spaceAbove > spaceBelow;

    setMenuStyle({
      position: "fixed",
      left: `${Math.max(8, Math.min(rect.left, window.innerWidth - Math.max(rect.width, 200) - 8))}px`,
      width: `${rect.width}px`,
      minWidth: "180px",
      maxHeight: "280px",
      ...(openUpward
        ? { bottom: `${window.innerHeight - rect.top + 6}px` }
        : { top: `${rect.bottom + 6}px` }),
      zIndex: 9999,
    });
  };

  useEffect(() => {
    if (!open) return;

    const currentIdx = options.findIndex((o) => o.value === value && !o.disabled);
    setHighlightedIndex(currentIdx >= 0 ? currentIdx : 0);

    if (isMobile) {
      const prevOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      return () => {
        document.body.style.overflow = prevOverflow;
      };
    }

    updateDesktopPosition();

    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };

    const handleScrollOrResize = (e: Event) => {
      if (menuRef.current && e.target instanceof Node && menuRef.current.contains(e.target)) {
        return;
      }
      updateDesktopPosition();
    };

    document.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("scroll", handleScrollOrResize, true);
    window.addEventListener("resize", handleScrollOrResize);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("scroll", handleScrollOrResize, true);
      window.removeEventListener("resize", handleScrollOrResize);
    };
  }, [open, isMobile, options, value]);

  const handleSelect = (opt: CustomSelectOption) => {
    if (opt.disabled) return;
    onChange(opt.value);
    setOpen(false);
    triggerRef.current?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (!open) {
      if (e.key === "Enter" || e.key === " " || e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        setOpen(true);
      }
      return;
    }

    if (e.key === "Escape") {
      e.preventDefault();
      setOpen(false);
      return;
    }

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlightedIndex((prev) => {
        let next = prev + 1;
        while (next < options.length && options[next]?.disabled) next++;
        return next < options.length ? next : prev;
      });
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlightedIndex((prev) => {
        let next = prev - 1;
        while (next >= 0 && options[next]?.disabled) next--;
        return next >= 0 ? next : prev;
      });
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      const opt = options[highlightedIndex];
      if (opt && !opt.disabled) {
        handleSelect(opt);
      }
    }
  };

  const baseTriggerStyles =
    variant === "retro"
      ? "rounded-lg border-[1.5px] border-zinc-800/20 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 hover:border-zinc-800/35 dark:hover:border-zinc-600 focus:outline-none focus:border-[#2b6cb0]"
      : "rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 hover:border-zinc-400 dark:hover:border-zinc-600 focus:outline-none focus:border-[#1a73e8]";

  const openRingStyles =
    open
      ? variant === "retro"
        ? "border-[#2b6cb0] ring-2 ring-[#2b6cb0]/15"
        : "border-[#1a73e8] ring-2 ring-[#1a73e8]/15"
      : "";

  const menuContent = open && mounted ? (
    isMobile ? (
      <div
        className="fixed inset-0 z-[9999] flex flex-col justify-end bg-black/50 backdrop-blur-[2px] animate-in fade-in duration-150"
        onClick={() => setOpen(false)}
      >
        <div
          ref={menuRef}
          role="listbox"
          aria-labelledby={selectId}
          onClick={(e) => e.stopPropagation()}
          className="w-full max-h-[75dvh] flex flex-col rounded-t-2xl border-t border-zinc-200 dark:border-zinc-700/80 bg-[#FFFEFA] dark:bg-[#18191d] shadow-2xl overflow-hidden animate-in slide-in-from-bottom-4 duration-200"
        >
          {/* Mobile sheet drag handle & header */}
          <div className="pt-2.5 pb-3 px-4 border-b border-zinc-200/80 dark:border-zinc-800 flex flex-col gap-2 shrink-0">
            <div className="w-10 h-1 rounded-full bg-zinc-300 dark:bg-zinc-700 mx-auto" />
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                {label || ariaLabel || placeholder}
              </span>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close options"
                className="w-8 h-8 rounded-full flex items-center justify-center text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Mobile touch-friendly options list */}
          <div className="overflow-y-auto overscroll-contain p-2 pb-6 space-y-1">
            {options.map((opt) => {
              const isSelected = opt.value === value;
              return (
                <button
                  key={`${opt.value}-${opt.label}`}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  disabled={opt.disabled}
                  onClick={() => handleSelect(opt)}
                  className={`w-full min-h-[48px] px-3.5 py-2.5 rounded-xl flex items-center justify-between gap-3 text-left text-sm transition-colors active:scale-[0.99] ${
                    isSelected
                      ? "bg-[#1a73e8]/10 dark:bg-[#8ab4f8]/15 text-[#1a73e8] dark:text-[#8ab4f8] font-semibold"
                      : "text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800/80"
                  } ${opt.disabled ? "opacity-45 cursor-not-allowed" : "cursor-pointer"}`}
                >
                  <span className="truncate">{opt.label}</span>
                  {isSelected && (
                    <Check className="w-4 h-4 shrink-0 text-[#1a73e8] dark:text-[#8ab4f8]" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    ) : (
      <div
        ref={menuRef}
        role="listbox"
        aria-labelledby={selectId}
        style={menuStyle}
        className={`overflow-y-auto overscroll-contain p-1.5 shadow-xl ${
          variant === "retro"
            ? "rounded-xl border-[1.5px] border-zinc-800/20 dark:border-zinc-700 bg-[#FFFEFA] dark:bg-[#18191d] shadow-[4px_4px_0px_0px_rgba(24,24,27,0.12)] dark:shadow-[4px_4px_0px_0px_rgba(0,0,0,0.45)]"
            : "rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900"
        }`}
      >
        {options.map((opt, idx) => {
          const isSelected = opt.value === value;
          const isHighlighted = idx === highlightedIndex;
          return (
            <button
              key={`${opt.value}-${opt.label}`}
              type="button"
              role="option"
              aria-selected={isSelected}
              disabled={opt.disabled}
              onMouseEnter={() => setHighlightedIndex(idx)}
              onClick={() => handleSelect(opt)}
              className={`w-full px-3 py-2 rounded-lg flex items-center justify-between gap-2 text-left text-xs sm:text-sm transition-colors ${
                isSelected
                  ? "bg-[#1a73e8]/10 dark:bg-[#8ab4f8]/15 text-[#1a73e8] dark:text-[#8ab4f8] font-semibold"
                  : isHighlighted
                    ? "bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100"
                    : "text-zinc-800 dark:text-zinc-200"
              } ${opt.disabled ? "opacity-45 cursor-not-allowed" : "cursor-pointer"}`}
            >
              <span className="truncate">{opt.label}</span>
              {isSelected && (
                <Check className="w-3.5 h-3.5 shrink-0 text-[#1a73e8] dark:text-[#8ab4f8]" />
              )}
            </button>
          );
        })}
      </div>
    )
  ) : null;

  return (
    <div className="relative w-full">
      {/* Hidden native input to preserve HTML5 form `required` validation */}
      {required && (
        <input
          type="text"
          tabIndex={-1}
          required
          value={value}
          onChange={() => {}}
          aria-hidden="true"
          className="absolute inset-0 w-full h-full opacity-0 pointer-events-none -z-10"
        />
      )}

      <button
        ref={triggerRef}
        id={selectId}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel || label || placeholder}
        onClick={() => !disabled && setOpen((prev) => !prev)}
        onKeyDown={handleKeyDown}
        className={`w-full flex items-center justify-between gap-2 text-left transition-[border-color,box-shadow,background-color] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${baseTriggerStyles} ${openRingStyles} ${className}`}
      >
        <span
          className={`truncate ${
            selectedOption && selectedOption.value !== ""
              ? "text-zinc-900 dark:text-zinc-100"
              : "text-zinc-500 dark:text-zinc-400"
          }`}
        >
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <ChevronDown
          className={`w-4 h-4 shrink-0 text-zinc-500 dark:text-zinc-400 transition-transform duration-200 ${
            open ? "rotate-180 text-[#1a73e8] dark:text-[#8ab4f8]" : ""
          }`}
        />
      </button>

      {mounted && menuContent ? createPortal(menuContent, document.body) : null}
    </div>
  );
}
