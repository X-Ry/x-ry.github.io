// Prototype B: split-screen showcase (/projects-b/)
// The right-hand preview follows whichever title is hovered, focused,
// or crossing the middle of the screen while scrolling.
// Titles are plain links, so everything still works without JavaScript.
(function () {
    "use strict";

    var desktop = window.matchMedia("(min-width: 901px)");
    var items = Array.prototype.slice.call(document.querySelectorAll(".show-item"));
    var images = document.querySelectorAll(".stage-img");
    var captions = document.querySelectorAll(".stage-caption");
    var activeId = items.length ? items[0].dataset.id : null;
    var hoverUntil = 0;

    function activate(id) {
        if (!id || id === activeId) return;
        activeId = id;
        items.forEach(function (el) { el.classList.toggle("is-active", el.dataset.id === id); });
        images.forEach(function (el) { el.classList.toggle("is-active", el.dataset.id === id); });
        captions.forEach(function (el) { el.classList.toggle("is-active", el.dataset.id === id); });
    }

    items.forEach(function (item) {
        item.addEventListener("mouseenter", function () {
            if (!desktop.matches) return;
            hoverUntil = Date.now() + 400;
            activate(item.dataset.id);
        });
        item.addEventListener("focus", function () { activate(item.dataset.id); });
    });

    // While scrolling, the title crossing the middle of the screen becomes active.
    if ("IntersectionObserver" in window) {
        var observer = new IntersectionObserver(function (entries) {
            if (!desktop.matches || Date.now() < hoverUntil) return;
            entries.forEach(function (entry) {
                if (entry.isIntersecting) activate(entry.target.dataset.id);
            });
        }, { rootMargin: "-50% 0px -50% 0px", threshold: 0 });
        items.forEach(function (item) { observer.observe(item); });
    }

    // Warm the browser cache so crossfades don't wait on image downloads.
    window.addEventListener("load", function () {
        images.forEach(function (img) { img.loading = "eager"; });
    });
})();
