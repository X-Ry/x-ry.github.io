// Projects page: expanding grid (/projects/)
// - Clicking a card opens a panel that grows out of the card (FLIP animation).
// - Previous / Next (and arrow keys) move through projects without closing the panel.
// - Featured / Newest re-sorts the grid with a short reflow animation.
// Cards are plain links, so everything still works without JavaScript.
//
// Performance notes: the panel animations only touch transform and opacity, so the
// browser can run them on the compositor like the hover effects. Images are decoded
// before an animation starts (and preloaded on hover), so decoding never blocks a frame.
(function () {
    "use strict";

    var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var data = JSON.parse(document.getElementById("project-data").textContent);
    var byId = {};
    data.main.concat(data.personal || [], data.earlier).forEach(function (p) { byId[p.id] = p; });

    var grid = document.getElementById("main-grid");
    var personalGrid = document.getElementById("personal-grid");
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

    var EASE_OUT = "cubic-bezier(0.2, 0.7, 0.2, 1)";
    var EASE_IN_OUT = "cubic-bezier(0.4, 0, 0.2, 1)";
    var currentId = null;
    var animating = false;

    function noop() {}

    // ---------- Image preloading ----------
    var decoded = {};
    // Load and decode an image once; later calls return the same promise.
    function ready(src) {
        if (!src) return Promise.resolve();
        if (!decoded[src]) {
            var im = new Image();
            im.src = src;
            decoded[src] = im.decode ? im.decode().catch(noop)
                : new Promise(function (r) { im.onload = im.onerror = r; });
        }
        return decoded[src];
    }
    // Wait for a promise, but never longer than ms.
    function within(promise, ms) {
        return Promise.race([promise, new Promise(function (r) { setTimeout(r, ms); })]);
    }
    function decodePanelImage(ms) {
        return within(els.img.decode ? els.img.decode().catch(noop) : Promise.resolve(), ms);
    }

    // Order used by Previous / Next: the grid as currently sorted, then personal projects, then earlier work.
    function sequence() {
        var ids = [];
        grid.querySelectorAll(".card").forEach(function (c) { ids.push(c.dataset.id); });
        if (personalGrid) personalGrid.querySelectorAll(".card").forEach(function (c) { ids.push(c.dataset.id); });
        earlierGrid.querySelectorAll(".tile").forEach(function (t) { ids.push(t.dataset.id); });
        return ids;
    }

    function neighbor(id, dir) {
        var seq = sequence();
        return seq[(seq.indexOf(id) + dir + seq.length) % seq.length];
    }

    function preloadAround(id) {
        [neighbor(id, 1), neighbor(id, -1)].forEach(function (n) {
            if (byId[n]) ready(byId[n].image);
        });
    }

    // Warm the image of whatever card the pointer or focus is on, so it is decoded before the click.
    function warm(e) {
        var card = e.target.closest && e.target.closest(".card, .tile");
        if (card && byId[card.dataset.id]) ready(byId[card.dataset.id].image);
    }
    document.addEventListener("pointerover", warm, { passive: true });
    document.addEventListener("pointerdown", warm, { passive: true });
    document.addEventListener("focusin", warm);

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
        var year = p.date ? String(p.date).slice(0, 4) : "";
        els.img.src = p.image;
        els.kicker.textContent = year ? p.role + " \u00b7 " + year : p.role;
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

    // Jump any running panel animations to their end, so measurements see the real layout.
    function settle(el) {
        el.getAnimations().forEach(function (a) { a.finish(); });
    }
    function clear(el) {
        el.getAnimations().forEach(function (a) { a.cancel(); });
    }

    function open(id) {
        if (animating || panel.open) return;
        animating = true;
        var rect = mediaRect(id);
        fill(id);
        // Decode first so the panel is measured at its final size and no frame waits on the image.
        decodePanelImage(120).then(function () {
            panel.showModal();
            inner.scrollTop = 0;
            preloadAround(id);
            if (reduceMotion) { animating = false; return; }
            inner.classList.add("is-animating");
            var from = rect ? flipFrom(rect) : "translateY(24px) scale(0.98)";
            var anim = inner.animate(
                [{ transform: from, opacity: rect ? 1 : 0 },
                 { transform: "none", opacity: 1 }],
                { duration: 340, easing: EASE_OUT }
            );
            body.animate([{ opacity: 0 }, { opacity: 0, offset: 0.4 }, { opacity: 1 }],
                { duration: 340, easing: "ease-out" });
            anim.onfinish = function () {
                inner.classList.remove("is-animating");
                animating = false;
            };
        });
    }

    function close() {
        if (animating || !panel.open) return;
        var id = currentId;
        var finish = function () {
            panel.close();
            panel.classList.remove("is-closing");
            inner.classList.remove("is-animating");
            animating = false;
            history.replaceState(null, "", location.pathname);
            var card = cardFor(id);
            if (card) card.focus({ preventScroll: true });
        };
        if (reduceMotion) { finish(); return; }
        animating = true;
        settle(inner);
        clear(body);
        clear(els.img);
        var rect = mediaRect(id);
        var to = rect ? flipFrom(rect) : "translateY(24px) scale(0.98)";
        inner.classList.add("is-animating");
        panel.classList.add("is-closing");
        body.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 130, fill: "forwards" });
        var anim = inner.animate(
            [{ transform: "none", opacity: 1 }, { transform: to, opacity: rect ? 1 : 0 }],
            { duration: 280, easing: EASE_IN_OUT, fill: "forwards" }
        );
        anim.onfinish = function () {
            finish();
            clear(inner);
            clear(body);
        };
    }

    function step(dir) {
        if (animating) return;
        var next = neighbor(currentId, dir);
        if (reduceMotion) { fill(next); preloadAround(next); return; }
        animating = true;
        settle(inner);
        clear(body);
        clear(els.img);

        // Fade out while the next image decodes; swap once both are done.
        var out = body.animate(
            [{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateX(" + (-12 * dir) + "px)" }],
            { duration: 110, fill: "forwards" }
        );
        els.img.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 110, fill: "forwards" });

        Promise.all([out.finished.catch(noop), within(ready(byId[next].image), 400)]).then(function () {
            var before = inner.getBoundingClientRect();
            fill(next);
            return decodePanelImage(80).then(function () { return before; });
        }).then(function (before) {
            inner.scrollTop = 0;
            var after = inner.getBoundingClientRect();
            clear(body);
            clear(els.img);
            body.animate([{ opacity: 0, transform: "translateX(" + (12 * dir) + "px)" }, { opacity: 1, transform: "none" }],
                { duration: 180, easing: "ease-out" });
            els.img.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180 });
            // If the panel changed height, ease from the old box to the new one instead of snapping.
            if (Math.abs(before.height - after.height) > 1) {
                inner.classList.add("is-animating");
                var resize = inner.animate(
                    [{ transform: "translate(0," + (before.top - after.top) + "px) scale(1," + (before.height / after.height) + ")" },
                     { transform: "none" }],
                    { duration: 220, easing: EASE_OUT }
                );
                resize.onfinish = function () { inner.classList.remove("is-animating"); };
            }
            preloadAround(next);
            animating = false;
        });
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
                { duration: 480, easing: EASE_OUT }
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

    // ---------- Deep link: /projects/#cloak opens that project ----------
    var hash = decodeURIComponent(location.hash.slice(1));
    if (hash && byId[hash]) {
        var tile = cardFor(hash);
        if (tile && tile.classList.contains("is-extra")) toggle.click();
        open(hash);
    }
})();
