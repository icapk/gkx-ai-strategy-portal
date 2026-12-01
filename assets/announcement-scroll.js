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
  <a class="announcement-strip-detail">
    <portal-announcement-text><span></span></portal-announcement-text>
    <span class="announcement-strip-link">查看详情
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>
    </span>
  </a>
  <button class="announcement-strip-close" type="button" aria-label="关闭公告" title="关闭公告">
    <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="m3 3 10 10m0-10L3 13"/></svg>
  </button>
  <button class="announcement-strip-restore" type="button">重新预览</button>`;

class PortalAnnouncementStrip extends HTMLElement {
  static observedAttributes = ["content", "href", "empty"];

  connectedCallback() {
    if (this.link) return;
    this.replaceChildren(announcementStripTemplate.content.cloneNode(true));
    this.link = this.querySelector("a");
    this.copy = this.querySelector("portal-announcement-text > span");
    const close = this.querySelector(".announcement-strip-close");
    const restore = this.querySelector(".announcement-strip-restore");
    if (this.hasAttribute("preview")) {
      close.setAttribute("aria-label", "关闭公告预览");
      close.addEventListener("click", () => {
        this.setAttribute("preview-closed", "");
        restore.focus();
      });
      restore.addEventListener("click", () => {
        this.removeAttribute("preview-closed");
        close.focus();
      });
    } else {
      close.id = "announcementClose";
      this.link.id = "announcementContent";
      this.copy.id = "announcementText";
      close.addEventListener("click", () => this.dispatchEvent(new Event("announcement-dismiss")));
    }
    this.updateStrip();
  }

  attributeChangedCallback(name, previous, current) {
    if (this.link && previous !== current) this.updateStrip();
  }

  updateStrip() {
    this.removeAttribute("preview-closed");
    this.copy.textContent = this.getAttribute("content") || "";
    const href = this.getAttribute("href");
    if (href && !this.hasAttribute("empty")) {
      this.link.href = href;
      this.link.target = "_blank";
      this.link.rel = "noopener noreferrer";
    } else {
      this.link.removeAttribute("href");
      this.link.removeAttribute("target");
      this.link.removeAttribute("rel");
    }
  }
}

customElements.define("portal-announcement-strip", PortalAnnouncementStrip);
