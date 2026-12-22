// Prototype A: expanding grid (/projects-a/)
// - Clicking a card opens a panel that grows out of the card (FLIP animation).
// - Previous / Next (and arrow keys) move through projects without closing the panel.
// - Featured / Newest re-sorts the grid with a short reflow animation.
// Cards are plain links, so everything still works without JavaScript.
(function () {
    "use strict";

    var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var data = JSON.parse(document.getElementById("project-data").textContent);
    var byId = {};
    data.main.concat(data.earlier).forEach(function (p) { byId[p.id] = p; });

    var grid = document.getElementById("main-grid");
    var earlierGrid = document.getElementById("earlier-grid");
    var panel = document.getElementById("panel");
    var inner = document.getElementById("panel-inner");
    var body = document.getElementById("panel-body");
    var els = {
        img: document.getElementById("panel-img"),
        kicker: document.getElementById("panel-kicker"),
        title: document.getElementById("panel-title"),
        full: document.getElementById("panel-full"),
        desc: document.getElementById("panel-desc"),
        tags: document.getElementById("panel-tags"),
        link: document.getElementById("panel-link"),
        count: document.getElementById("panel-count")
    };

    var currentId = null;
    var animating = false;

    // Order used by Previous / Next: the grid as currently sorted, then earlier work.
    function sequence() {
        var ids = [];
        grid.querySelectorAll(".card").forEach(function (c) { ids.push(c.dataset.id); });
        earlierGrid.querySelectorAll(".tile").forEach(function (t) { ids.push(t.dataset.id); });
        return ids;
    }

    function cardFor(id) {
        return document.querySelector('[data-id="' + id + '"]');
    }

    function mediaRect(id) {
        var card = cardFor(id);
        if (!card) return null;
        var media = card.querySelector(".card-media, .tile-media");
        var r = media.getBoundingClientRect();
        var visible = r.bottom > 0 && r.top < window.innerHeight && r.width > 0;
        return visible ? r : null;
    }

    function fill(id) {
        var p = byId[id];
        var year = String(p.date).slice(0, 4);
        els.img.src = p.image;
        els.kicker.textContent = p.role + " \u00b7 " + year;
        els.title.textContent = p.title;
        els.full.textContent = p.full_title && p.full_title !== p.title ? p.full_title : "";
        els.full.hidden = !els.full.textContent;
        els.desc.textContent = p.description || p.summary || "";
        els.tags.innerHTML = "";
        (p.tags || []).forEach(function (t) {
            var li = document.createElement("li");
            li.textContent = t;
            els.tags.appendChild(li);
        });
        els.tags.hidden = !(p.tags && p.tags.length);
        els.link.href = p.url;
        var isExternal = /^https?:/.test(p.url) && p.url.indexOf(location.host) === -1;
        els.link.target = isExternal ? "_blank" : "";
        els.link.rel = isExternal ? "noopener" : "";
        var seq = sequence();
        els.count.textContent = (seq.indexOf(id) + 1) + " / " + seq.length;
        currentId = id;
        history.replaceState(null, "", "#" + id);
    }

    // Transform that maps the panel's final box onto the card's image box.
    function flipFrom(rect) {
        var final = inner.getBoundingClientRect();
        var sx = rect.width / final.width;
        var sy = rect.height / final.height;
        var tx = rect.left - final.left;
        var ty = rect.top - final.top;
        return "translate(" + tx + "px," + ty + "px) scale(" + sx + "," + sy + ")";
    }

    function open(id) {
        if (animating) return;
        var rect = mediaRect(id);
        fill(id);
        panel.showModal();
        inner.scrollTop = 0;
        if (reduceMotion) return;
        animating = true;
        var from = rect ? flipFrom(rect) : "translateY(24px) scale(0.98)";
        var anim = inner.animate(
            [{ transform: from, opacity: rect ? 1 : 0, borderRadius: "10px" },
             { transform: "none", opacity: 1, borderRadius: "14px" }],
            { duration: 420, easing: "cubic-bezier(0.2, 0.7, 0.2, 1)" }
        );
        body.animate([{ opacity: 0 }, { opacity: 0, offset: 0.45 }, { opacity: 1 }],
            { duration: 420, easing: "ease-out" });
        anim.onfinish = function () { animating = false; };
    }

    function close() {
        if (animating || !panel.open) return;
        var id = currentId;
        var finish = function () {
            panel.close();
            animating = false;
            history.replaceState(null, "", location.pathname);
            var card = cardFor(id);
            if (card) card.focus({ preventScroll: true });
        };
        if (reduceMotion) { finish(); return; }
        animating = true;
        var rect = mediaRect(id);
        var to = rect ? flipFrom(rect) : "translateY(24px) scale(0.98)";
        body.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: "forwards" });
        var anim = inner.animate(
            [{ transform: "none", opacity: 1 }, { transform: to, opacity: rect ? 1 : 0 }],
            { duration: 340, easing: "cubic-bezier(0.4, 0, 0.2, 1)", fill: "forwards" }
        );
        anim.onfinish = function () {
            finish();
            inner.getAnimations().forEach(function (a) { a.cancel(); });
            body.getAnimations().forEach(function (a) { a.cancel(); });
        };
    }

    function step(dir) {
        if (animating) return;
        var seq = sequence();
        var i = seq.indexOf(currentId);
        var next = seq[(i + dir + seq.length) % seq.length];
        if (reduceMotion) { fill(next); return; }
        animating = true;
        var out = body.animate(
            [{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateX(" + (-12 * dir) + "px)" }],
            { duration: 140, fill: "forwards" }
        );
        els.img.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 140, fill: "forwards" });
        out.onfinish = function () {
            fill(next);
            inner.scrollTop = 0;
            body.getAnimations().forEach(function (a) { a.cancel(); });
            els.img.getAnimations().forEach(function (a) { a.cancel(); });
            body.animate([{ opacity: 0, transform: "translateX(" + (12 * dir) + "px)" }, { opacity: 1, transform: "none" }],
                { duration: 220, easing: "ease-out" });
            els.img.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220 });
            animating = false;
        };
    }

    // Open the panel instead of following the link (modifier-clicks still open a new tab).
    document.addEventListener("click", function (e) {
        var card = e.target.closest(".card, .tile");
        if (!card || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        open(card.dataset.id);
    });

    document.getElementById("panel-close").addEventListener("click", close);
    document.getElementById("panel-prev").addEventListener("click", function () { step(-1); });
    document.getElementById("panel-next").addEventListener("click", function () { step(1); });

    // Click on the dimmed backdrop closes the panel.
    panel.addEventListener("click", function (e) { if (e.target === panel) close(); });
    // Escape: animate the close instead of the browser's instant one.
    panel.addEventListener("cancel", function (e) { e.preventDefault(); close(); });
    panel.addEventListener("keydown", function (e) {
        if (e.key === "ArrowRight") { e.preventDefault(); step(1); }
        if (e.key === "ArrowLeft") { e.preventDefault(); step(-1); }
    });

    // ---------- Featured / Newest ----------
    var sortButtons = document.querySelectorAll(".sort button");
    sortButtons.forEach(function (btn) {
        btn.addEventListener("click", function () {
            if (btn.getAttribute("aria-pressed") === "true") return;
            sortButtons.forEach(function (b) { b.setAttribute("aria-pressed", String(b === btn)); });
            resort(btn.dataset.sort);
        });
    });

    function resort(mode) {
        var cards = Array.prototype.slice.call(grid.querySelectorAll(".card"));
        var before = new Map();
        cards.forEach(function (c) { before.set(c, c.getBoundingClientRect()); });

        cards.sort(function (a, b) {
            if (mode === "newest") {
                var d = String(b.dataset.date).localeCompare(String(a.dataset.date));
                if (d !== 0) return d;
            }
            return Number(a.dataset.order) - Number(b.dataset.order);
        });
        grid.classList.toggle("is-featured", mode === "featured");
        cards.forEach(function (c) { grid.appendChild(c); });

        if (reduceMotion) return;
        cards.forEach(function (c) {
            var a = before.get(c);
            var b = c.getBoundingClientRect();
            var dx = a.left - b.left;
            var dy = a.top - b.top;
            if (Math.abs(dx) < 1 && Math.abs(dy) < 1 && Math.abs(a.width - b.width) < 1) return;
            c.animate(
                [{ transform: "translate(" + dx + "px," + dy + "px)", opacity: 0.6 },
                 { transform: "none", opacity: 1 }],
                { duration: 480, easing: "cubic-bezier(0.2, 0.7, 0.2, 1)" }
            );
        });
    }

    // ---------- Earlier work: show all ----------
    var toggle = document.getElementById("earlier-toggle");
    var total = earlierGrid.querySelectorAll(".tile").length;
    toggle.addEventListener("click", function () {
        var expanded = earlierGrid.classList.toggle("is-expanded");
        toggle.setAttribute("aria-expanded", String(expanded));
        toggle.textContent = expanded ? "Show fewer" : "Show all " + total;
    });

    // ---------- Deep link: /projects-a/#cloak opens that project ----------
    var hash = decodeURIComponent(location.hash.slice(1));
    if (hash && byId[hash]) {
        var tile = cardFor(hash);
        if (tile && tile.classList.contains("is-extra")) toggle.click();
        open(hash);
    }
})();
