(() => {
  "use strict";

  const storageKey = "gkx-portal-literature-entry-guide-v1";
  const steps = [
    {
      title: "文献服务入口已迁移",
      description: "原门户 1.0 的用户可从“科学研究”下的“文献资源申请”继续办理业务。",
      action: "查看入口"
    },
    {
      title: "点击“文献资源申请”",
      description: "从这里进入原文献服务系统，继续办理业务。",
      action: "我知道了"
    }
  ];

  function initialize({ root, home, trigger, menu, openMenu, closeMenu, homeTab }) {
    if (!trigger || home.hidden) return;
    const desktop = matchMedia("(min-width: 1280px)");
    const card = root.querySelector(".literature-guide__card");
    const action = root.querySelector(".literature-guide__action");
    const spotlight = root.querySelector(".literature-guide__spotlight");
    const shields = Object.fromEntries([...root.querySelectorAll("[data-side]")].map(el => [el.dataset.side, el]));
    let acknowledged = false;
    let target = trigger;
    let previousFocus;
    let pendingLayout = 0;
    let listeners;

    function remembered() {
      if (acknowledged) return true;
      for (const name of ["localStorage", "sessionStorage"]) {
        try { if (window[name].getItem(storageKey) === "1") return true; } catch { /* storage is optional */ }
      }
      return false;
    }

    function remember() {
      acknowledged = true;
      for (const name of ["localStorage", "sessionStorage"]) {
        try { window[name].setItem(storageKey, "1"); break; } catch { /* try the available store */ }
      }
    }

    function targetBounds() {
      const item = target.getBoundingClientRect();
      const label = target.querySelector(".entry-label");
      if (!label) return item;
      const range = document.createRange();
      range.selectNodeContents(label);
      const text = range.getBoundingClientRect();
      if (!text.width || !text.height) return item;
      return {
        left: Math.max(item.left, text.left - 12), right: Math.min(item.right, text.right + 12),
        top: Math.max(item.top, text.top - 7), bottom: Math.min(item.bottom, text.bottom + 7)
      };
    }

    function layout() {
      pendingLayout = 0;
      if (root.hidden) return;
      const rect = targetBounds();
      const width = document.documentElement.clientWidth;
      const height = document.documentElement.clientHeight;
      const top = Math.max(0, rect.top);
      const left = Math.max(0, rect.left);
      const right = Math.min(width, rect.right);
      const bottom = Math.min(height, rect.bottom);
      if (!desktop.matches || right <= left || bottom <= top) {
        dismiss();
        return;
      }

      Object.assign(spotlight.style, {
        left: left + "px", top: top + "px", width: right - left + "px", height: bottom - top + "px"
      });
      shields.top.style.inset = `0 0 ${height - top}px 0`;
      shields.bottom.style.inset = `${bottom}px 0 0 0`;
      shields.left.style.inset = `${top}px ${width - left}px ${height - bottom}px 0`;
      shields.right.style.inset = `${top}px 0 ${height - bottom}px ${right}px`;

      const centerX = (left + right) / 2;
      const centerY = (top + bottom) / 2;
      const gap = 18;
      let cardLeft;
      let cardTop;
      if (root.dataset.step === "2" && right + gap + card.offsetWidth <= width - 12) {
        card.dataset.placement = "right";
        cardLeft = right + gap;
        cardTop = centerY - card.offsetHeight / 2;
      } else {
        const above = bottom + gap + card.offsetHeight > height && top >= gap + card.offsetHeight;
        card.dataset.placement = above ? "above" : "below";
        cardLeft = Math.max(12, Math.min(centerX - 48, width - card.offsetWidth - 12));
        cardTop = above ? top - gap - card.offsetHeight : bottom + gap;
      }
      cardTop = Math.max(8, Math.min(cardTop, height - card.offsetHeight - 8));
      card.style.left = cardLeft + "px";
      card.style.top = cardTop + "px";
      card.style.setProperty("--guide-arrow-x", centerX - cardLeft + "px");
      card.style.setProperty("--guide-arrow-y", centerY - cardTop + "px");
    }

    function scheduleLayout() {
      if (!pendingLayout && !root.hidden) pendingLayout = requestAnimationFrame(layout);
    }

    function present(step) {
      const copy = steps[step - 1];
      root.dataset.step = String(step);
      root.querySelector(".literature-guide__progress").textContent = step + "/2";
      root.querySelector(".literature-guide__title").textContent = copy.title;
      root.querySelector(".literature-guide__description").textContent = copy.description;
      action.textContent = copy.action;
      root.hidden = false;
      layout();
      if (!root.hidden) card.focus({ preventScroll: true });
    }

    function dismiss(keepMenu = false, restoreFocus = true) {
      if (root.hidden) return;
      delete root.dataset.step;
      root.hidden = true;
      listeners?.abort();
      resizeObserver.disconnect();
      cancelAnimationFrame(pendingLayout);
      pendingLayout = 0;
      if (keepMenu) openMenu(); // Cancel any pending pointer-leave timer before handing back focus.
      else closeMenu();
      if (restoreFocus) {
        const fallback = previousFocus && previousFocus !== document.body && previousFocus.isConnected ? previousFocus : homeTab;
        (keepMenu ? target : fallback).focus({ preventScroll: true });
      }
    }

    function next() {
      remember();
      if (root.dataset.step === "2") {
        dismiss(true);
        return;
      }
      // The actual menu owns the links and their normal navigation behavior.
      root.dataset.step = "2";
      openMenu();
      target = menu.querySelector("a[data-literature-entry]");
      if (!target || menu.hidden) {
        dismiss();
        return;
      }
      resizeObserver.observe(target);
      present(2);
    }

    function handlePointerClick(event) {
      if (!target.contains(event.target)) return;
      if (root.dataset.step === "1") {
        event.preventDefault();
        event.stopPropagation();
        next();
      } else {
        dismiss(true, false);
      }
    }

    function handleKey(event) {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        remember();
        dismiss();
      } else if (event.key === "Tab") {
        event.preventDefault();
        const onCard = document.activeElement === card;
        const focusTarget = document.activeElement === target || (onCard && !event.shiftKey) ? action : target;
        focusTarget.focus({ preventScroll: true });
      } else if (event.target === trigger && root.dataset.step === "1") {
        if (["Enter", " ", "ArrowDown"].includes(event.key)) {
          event.preventDefault();
          event.stopPropagation();
          next();
        } else if (["Home", "End", "ArrowLeft", "ArrowRight"].includes(event.key)) {
          // The navigation normally moves focus to adjacent menu tabs with these keys.
          event.preventDefault();
          event.stopPropagation();
        }
      }
    }

    if (remembered()) return;
    const resizeObserver = new ResizeObserver(scheduleLayout);
    function start() {
      if (!root.hidden || !desktop.matches || home.hidden || location.hash || remembered()) return;
      if (getComputedStyle(root).position !== "fixed") return;
      previousFocus = document.activeElement;
      target = trigger;
      closeMenu();
      listeners = new AbortController();
      const options = { signal: listeners.signal };
      action.addEventListener("click", next, options);
      document.addEventListener("click", handlePointerClick, { ...options, capture: true });
      document.addEventListener("keydown", handleKey, { ...options, capture: true });
      document.addEventListener("wheel", event => {
        if (!event.ctrlKey && !card.contains(event.target)) event.preventDefault();
      }, { ...options, capture: true, passive: false });
      window.addEventListener("hashchange", () => { if (location.hash) dismiss(false, false); }, options);
      window.addEventListener("resize", scheduleLayout, options);
      document.addEventListener("scroll", scheduleLayout, { ...options, capture: true, passive: true });
      resizeObserver.observe(card);
      resizeObserver.observe(trigger);
      present(1);
    }

    // A returning tab can have a saved DOM or receive an acknowledgement from a different tab.
    window.addEventListener("pageshow", event => {
      if (event.persisted && remembered()) dismiss();
    });
    window.addEventListener("storage", event => {
      if (event.key === storageKey && event.newValue === "1" && root.dataset.step === "1") dismiss();
    });
    desktop.addEventListener("change", () => desktop.matches ? start() : dismiss());
    const visibility = new MutationObserver(() => { if (home.hidden) dismiss(false, false); });
    visibility.observe(home, { attributes: true, attributeFilter: ["hidden"] });
    start();
  }

  window.PortalLiteratureGuide = { initialize };
})();
