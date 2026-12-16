// Place top-layer panels beside their trigger, including inside the floating reader.
export function setupPopovers(source, target, onReaderChange) {
  const menu = document.getElementById("languageMenu");
  const instructions = document.getElementById("instructions");
  let trigger, select;
  function place(panel, button) {
    const rect = button.getBoundingClientRect();
    const gap = button.closest("header,#dock") ? 18 : 10;
    if (
      rect.bottom <= 0 ||
      rect.top >= innerHeight ||
      button.closest("[inert]")
    ) {
      panel.hidePopover();
      return;
    }
    const below = innerHeight - rect.bottom - gap - 12;
    const above = rect.top - gap - 12;
    const up = below < 320 && above > below;
    panel.style.maxHeight = Math.max(80, up ? above : below) + "px";
    panel.style.left =
      Math.max(
        12,
        Math.min(
          innerWidth - panel.offsetWidth - 12,
          rect.left + (rect.width - panel.offsetWidth) / 2,
        ),
      ) + "px";
    panel.style.top =
      (up ? rect.top - gap - panel.offsetHeight : rect.bottom + gap) + "px";
  }
  instructions.addEventListener("toggle", () => {
    if (instructions.matches(":popover-open"))
      place(instructions, document.getElementById("guide"));
  });
  for (const button of document.querySelectorAll(".language,#dockLang")) {
    button.setAttribute("aria-haspopup", "menu");
    button.setAttribute("aria-controls", menu.id);
    button.ariaExpanded = "false";
    button.popoverTargetElement = menu;
    button.onclick = (e) => {
      e.preventDefault();
      if (menu.matches(":popover-open")) {
        menu.hidePopover();
        if (trigger === button) return;
      }
      trigger = button;
      select = button.id === "sourceButton" ? source : target;
      menu.ariaLabel = select.ariaLabel;
      menu.replaceChildren(
        ...Array.from(select.options, (option) => {
          const item = document.createElement("button");
          item.textContent = option.text;
          item.role = "menuitemradio";
          item.ariaChecked = String(option.selected);
          item.tabIndex = -1;
          item.onclick = () => {
            menu.hidePopover();
            trigger.focus({ preventScroll: true });
            if (option.selected || trigger.disabled) return;
            select.value = option.value;
            select.dispatchEvent(new Event("change", { bubbles: true }));
            if (trigger.id === "dockLang") onReaderChange();
          };
          return item;
        }),
      );
      menu.showPopover();
      button.ariaExpanded = "true";
      place(menu, button);
      const selected = menu.querySelector("[aria-checked=true]");
      selected.focus({ preventScroll: true });
      selected.scrollIntoView({ block: "nearest" });
    };
  }
  menu.addEventListener("beforetoggle", (e) => {
    if (e.newState === "closed") trigger.ariaExpanded = "false";
  });
  menu.onkeydown = (e) => {
    const items = Array.from(menu.children);
    const index = items.indexOf(document.activeElement);
    const next = {
      ArrowUp: index - 1,
      ArrowDown: index + 1,
      Home: 0,
      End: items.length - 1,
    }[e.key];
    if (e.key === "Escape" || e.key === "Tab") {
      menu.hidePopover();
      trigger.focus({ preventScroll: true });
      if (e.key === "Escape") e.preventDefault();
    } else if (next !== undefined) {
      e.preventDefault();
      items[(next + items.length) % items.length].focus();
    }
  };
  function reposition() {
    if (menu.matches(":popover-open")) place(menu, trigger);
    if (instructions.matches(":popover-open"))
      place(instructions, document.getElementById("guide"));
  }
  addEventListener("scroll", reposition, { passive: true });
  addEventListener("resize", reposition);
}
