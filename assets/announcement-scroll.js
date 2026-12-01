class PortalAnnouncementText extends HTMLElement {
  connectedCallback() {
    const text = this.firstElementChild;
    this.resizeObserver = new ResizeObserver(() => {
      const distance = text.offsetWidth - this.clientWidth;
      const overflow = this.clientWidth > 0 && distance > 0;
      this.toggleAttribute("data-overflow", overflow);
      if (overflow) {
        this.style.setProperty("--announcement-end", `-${distance}px`);
        this.style.setProperty("--announcement-duration", `${Math.max(4, distance / 32 + 2)}s`);
      }
    });
    this.resizeObserver.observe(this);
    this.resizeObserver.observe(text);
  }

  disconnectedCallback() {
    this.resizeObserver.disconnect();
  }
}

customElements.define("portal-announcement-text", PortalAnnouncementText);

const announcementStripTemplate = document.createElement("template");
announcementStripTemplate.innerHTML = `
  <span class="announcement-strip-label">公告</span>
  <portal-announcement-text><span></span></portal-announcement-text>
  <a class="announcement-strip-link">查看详情
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>
  </a>
  <button class="announcement-strip-close" type="button" aria-label="关闭公告" title="关闭公告">
    <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="m3 3 10 10m0-10L3 13"/></svg>
  </button>
  <button class="announcement-strip-restore" type="button">重新预览</button>`;

class PortalAnnouncementStrip extends HTMLElement {
  static observedAttributes = ["content", "href", "empty", "inactive"];

  queue = [];
  previewDismissed = new Set();
  rotationTimer = null;

  set announcements(items) {
    this.items = items;
    this.refreshQueue();
  }

  connectedCallback() {
    if (!this.link) {
      this.replaceChildren(announcementStripTemplate.content.cloneNode(true));
      this.link = this.querySelector("a");
      this.copy = this.querySelector("portal-announcement-text > span");
      this.closeButton = this.querySelector(".announcement-strip-close");
      this.restoreButton = this.querySelector(".announcement-strip-restore");
      if (this.hasAttribute("preview")) {
        this.closeButton.setAttribute("aria-label", "关闭公告预览");
        this.closeButton.addEventListener("click", () => this.dismissPreview());
        this.restoreButton.addEventListener("click", () => {
          this.previewDismissed.clear();
          this.removeAttribute("preview-closed");
          this.refreshQueue();
          this.closeButton.focus();
        });
      } else {
        this.closeButton.id = "announcementClose";
        this.copy.parentElement.id = "announcementContent";
        this.copy.id = "announcementText";
        this.closeButton.addEventListener("click", () => {
          this.dispatchEvent(new CustomEvent("announcement-dismiss", { detail: this.currentId }));
        });
      }
    }
    this.refreshQueue();
  }

  disconnectedCallback() {
    clearTimeout(this.rotationTimer);
    this.rotationTimer = null;
  }

  attributeChangedCallback(name, previous, current) {
    if (!this.link || previous === current) return;
    if (name === "inactive") {
      this.scheduleRotation();
      return;
    }
    if (!this.items) this.removeAttribute("preview-closed");
    this.refreshQueue();
  }

  dismissPreview() {
    if (this.currentId) this.previewDismissed.add(this.currentId);
    this.refreshQueue();
    if (!this.queue.length) {
      this.setAttribute("preview-closed", "");
      this.restoreButton.focus();
    }
  }

  refreshQueue() {
    if (!this.link) return;
    const previous = this.queue;
    this.queue = (this.items || []).filter(item => !this.previewDismissed.has(item.id));
    if (this.items) {
      this.toggleAttribute("preview-closed", this.items.length > 0 && !this.queue.length && this.hasAttribute("preview"));
    }
    let index = this.queue.findIndex(item => item.id === this.currentId);
    // When the current item is dismissed or expires, continue with its successor.
    if (index < 0 && this.currentId && this.queue.length) {
      const oldIndex = previous.findIndex(item => item.id === this.currentId);
      const nextIds = previous.slice(oldIndex + 1).concat(previous.slice(0, oldIndex)).map(item => item.id);
      const available = new Set(this.queue.map(item => item.id));
      const nextId = nextIds.find(id => available.has(id));
      index = this.queue.findIndex(item => item.id === nextId);
    }
    this.showItem(Math.max(0, index));
  }

  showItem(index) {
    const item = this.queue[index];
    const changed = item?.id !== this.currentId;
    const content = item?.content ?? this.getAttribute("content") ?? "";
    const href = item?.href ?? (this.items ? null : this.getAttribute("href"));
    const animate = changed && this.currentId && item && !this.hasAttribute("inactive");
    this.currentId = item?.id;
    if (this.copy.textContent !== content || changed) {
      this.copy.textContent = content;
      this.copy.getAnimations().forEach(animation => { animation.currentTime = 0; });
    }
    if (href && !this.hasAttribute("empty")) {
      this.link.href = href;
      this.link.target = "_blank";
      this.link.rel = "noopener noreferrer";
    } else {
      this.link.removeAttribute("href");
      this.link.removeAttribute("target");
      this.link.removeAttribute("rel");
    }
    if (animate && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      this.copy.parentElement.animate(
        [{ opacity: 0, transform: "translateY(4px)" }, { opacity: 1, transform: "translateY(0)" }],
        { duration: 180, easing: "ease-out" }
      );
    }
    this.toggleAttribute("rotating", this.queue.length > 1);
    this.scheduleRotation(changed);
    if (changed) {
      this.dispatchEvent(new CustomEvent("announcement-change", { detail: this.currentId ?? null }));
    }
  }

  scheduleRotation(reset = false) {
    const rotate = this.isConnected && this.queue.length > 1 && !this.hasAttribute("inactive");
    if (reset || !rotate) {
      clearTimeout(this.rotationTimer);
      this.rotationTimer = null;
    }
    if (rotate && this.rotationTimer === null) {
      this.rotationTimer = setTimeout(() => {
        this.rotationTimer = null;
        const index = this.queue.findIndex(item => item.id === this.currentId);
        this.showItem((index + 1) % this.queue.length);
      }, 10000);
    }
  }
}

customElements.define("portal-announcement-strip", PortalAnnouncementStrip);
