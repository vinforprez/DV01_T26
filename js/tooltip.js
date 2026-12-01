(function () {
  "use strict";

  const tip = document.createElement("div");
  tip.className = "chart-tooltip";
  tip.setAttribute("role", "tooltip");
  tip.hidden = true;
  document.body.appendChild(tip);

  function setContent(content) {
    tip.replaceChildren();

    if (content.title) {
      const title = document.createElement("strong");
      title.className = "chart-tooltip-title";
      title.textContent = content.title;
      tip.appendChild(title);
    }

    (content.lines || []).forEach(text => {
      const line = document.createElement("span");
      line.className = "chart-tooltip-line";
      line.textContent = text;
      tip.appendChild(line);
    });
  }

  function place(x, y) {
    const gap = 14;
    const edge = 8;
    const box = tip.getBoundingClientRect();
    let left = x + gap;
    let top = y + gap;

    if (left + box.width > window.innerWidth - edge) {
      left = x - box.width - gap;
    }
    if (top + box.height > window.innerHeight - edge) {
      top = y - box.height - gap;
    }

    tip.style.left = `${Math.max(edge, left)}px`;
    tip.style.top = `${Math.max(edge, top)}px`;
  }

  function show(content, x, y) {
    setContent(content);
    tip.hidden = false;
    place(x, y);
  }

  function move(x, y) {
    if (!tip.hidden) {
      place(x, y);
    }
  }

  function hide() {
    tip.hidden = true;
  }

  function attach(selection, getContent) {
    selection
      .on("mouseenter.tooltip", (event, d) => show(getContent(d), event.clientX, event.clientY))
      .on("mousemove.tooltip", event => move(event.clientX, event.clientY))
      .on("mouseleave.tooltip blur.tooltip", hide)
      .on("focus.tooltip", function (event, d) {
        const box = this.getBoundingClientRect();
        show(getContent(d), box.left + box.width / 2, box.top + box.height / 2);
      });
  }

  window.addEventListener("scroll", hide, { passive: true });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape") {
      hide();
    }
  });

  window.chartTooltip = { show, move, hide, attach };
})();
