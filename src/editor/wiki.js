(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const pages = [...document.querySelectorAll("article")];
  const links = [...$("topics").querySelectorAll("a")];
  const search = $("search");
  function show() {
    const index = Math.max(
      0,
      pages.findIndex((p) => "#" + p.id === location.hash)
    );
    pages.forEach((page, i) => {
      page.hidden = index !== i;
      if (index === i) links[i].setAttribute("aria-current", "page");
      else links[i].removeAttribute("aria-current");
    });
    document.title = links[index].textContent + " | HoloCraft Wiki";
    for (const [button, target, arrow] of [
      [$("previous"), links[index - 1], "← "],
      [$("next"), links[index + 1], " →"],
    ]) {
      button.hidden = !target;
      if (!target) continue;
      button.href = target.hash;
      button.textContent =
        button.id === "next" ? target.textContent + arrow : arrow + target.textContent;
    }
    if (links[index].offsetParent)
      links[index].scrollIntoView({ block: "nearest", inline: "nearest" });
    window.scrollTo(0, 0);
  }
  function filter() {
    const words = search.value.toLowerCase().trim().split(/\s+/);
    links.forEach((link, i) => {
      const text = (link.textContent + " " + pages[i].textContent).toLowerCase();
      link.hidden = words.some((word) => !text.includes(word));
    });
    $("empty").hidden = links.some((link) => !link.hidden);
  }
  search.oninput = filter;
  search.onkeydown = (e) => {
    if (e.key === "Enter") links.find((link) => !link.hidden)?.click();
    if (e.key === "Escape") {
      search.value = "";
      filter();
    }
  };
  window.addEventListener("hashchange", () => {
    search.value = "";
    filter();
    show();
  });
  show();
})();
