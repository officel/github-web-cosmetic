(function () {
  "use strict";

  const EXTERNAL_LINKS = [
    {
      key: "deepwiki",
      label: "Deepwiki",
      href: (owner, repo) => `https://deepwiki.com/${owner}/${repo}`,
      icon: "https://deepwiki.com/favicon.ico",
    },
    {
      key: "gitingest",
      label: "Gitingest",
      href: (owner, repo) => `https://gitingest.com/${owner}/${repo}`,
      icon: "https://gitingest.com/static/favicon.ico",
    },
  ];

  // リポジトリではない第一セグメント（念のための除外。
  // 通常は Repository ナビが無い時点で何もしない）
  const RESERVED_OWNERS = new Set([
    "collections",
    "dashboard",
    "explore",
    "features",
    "login",
    "marketplace",
    "notifications",
    "orgs",
    "search",
    "settings",
    "signup",
    "sponsors",
    "topics",
    "trending",
  ]);

  const FALLBACK_ICON =
    'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="%23007acc" viewBox="0 0 16 16"><rect width="14" height="12" x="1" y="2" rx="2" fill="%23fff" stroke="%23007acc" stroke-width="1.5"/><path d="M4 5h8M4 8h8M4 11h5" stroke="%23007acc" stroke-width="1.2" stroke-linecap="round"/></svg>';

  function findRepositoryNav() {
    return (
      document.querySelector('nav[aria-label="Repository"] ul') ||
      document.getElementById("code-tab")?.closest("ul") ||
      null
    );
  }

  function buildNavItem(link, owner, repo, templateLi) {
    const li = document.createElement("li");
    // 既存タブのクラス（Primer のハッシュ付きクラス含む）を写す。
    // 固定の旧クラス名だと GitHub 側の刷新で見た目が崩れる。
    li.className = templateLi
      ? `${templateLi.className} ${link.key}-nav-item`
      : `d-inline-flex ${link.key}-nav-item`;
    li.setAttribute("data-view-component", "true");

    const templateA = templateLi?.querySelector("a");
    const a = document.createElement("a");
    a.setAttribute("data-view-component", "true");
    a.href = link.href(owner, repo);
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    a.className = templateA
      ? templateA.className
      : "UnderlineNav-item no-wrap js-responsive-underlinenav-item js-selected-navigation-item";

    const iconSpan = document.createElement("span");
    const templateIcon = templateA?.querySelector('[data-component="icon"]');
    if (templateIcon) {
      iconSpan.className = templateIcon.className;
      iconSpan.setAttribute("data-component", "icon");
    }
    const img = document.createElement("img");
    img.src = link.icon;
    img.alt = "";
    img.width = 16;
    img.height = 16;
    img.style.verticalAlign = "middle";
    if (!templateIcon) img.style.marginRight = "8px";
    img.onerror = function () {
      if (this.src !== FALLBACK_ICON) this.src = FALLBACK_ICON;
    };
    iconSpan.appendChild(img);
    a.appendChild(iconSpan);

    const span = document.createElement("span");
    const templateText = templateA?.querySelector('[data-component="text"]');
    if (templateText) {
      span.className = templateText.className;
      span.setAttribute("data-component", "text");
      span.setAttribute("data-content", link.label);
    }
    span.textContent = link.label;
    a.appendChild(span);

    li.appendChild(a);
    return li;
  }

  // タブが揃っている状態を「維持」する。何度呼んでもよい（冪等）。
  // GitHub のナビは React 管理下にあり、再描画で差し込んだ要素が
  // 消えることがあるため、消えたら入れ直す前提で作る。
  function ensureExternalNavLinks() {
    const pathParts = window.location.pathname.split("/").filter(Boolean);
    if (pathParts.length < 2) return;

    const [owner, repo] = pathParts;
    if (RESERVED_OWNERS.has(owner)) return;

    const ul = findRepositoryNav();
    if (!ul) return;

    const templateLi =
      ul
        .querySelector("li > a[data-tab-item]")
        ?.closest("li:not(.deepwiki-nav-item):not(.gitingest-nav-item)") ||
      ul.querySelector(
        "li:not(.deepwiki-nav-item):not(.gitingest-nav-item) > a"
      )?.closest("li");

    const items = EXTERNAL_LINKS.map((link) => {
      const existing = ul.querySelector(`.${link.key}-nav-item`);
      if (existing) {
        // SPA 遷移で別リポジトリに移ってもナビが残る場合があるので、
        // リンク先が今のリポジトリを指しているか毎回確かめる。
        const a = existing.querySelector("a");
        const expected = link.href(owner, repo);
        if (a && a.href !== expected) a.href = expected;
        return existing;
      }
      const li = buildNavItem(link, owner, repo, templateLi);
      ul.appendChild(li);
      return li;
    });

    // 片方だけ消えて入れ直した場合などに順序が崩れたら直す
    if (
      items[0].compareDocumentPosition(items[1]) &
      Node.DOCUMENT_POSITION_PRECEDING
    ) {
      ul.append(items[0], items[1]);
    }
  }

  function updatePageTypeClass() {
    if (!document.body) return;
    const path = location.pathname;

    let pageType = null;
    if (/^\/[^/]+\/[^/]+\/?$/.test(path)) {
      pageType = "is-repo-root";
    } else if (/\/issues(\/|$)/.test(path)) {
      pageType = "is-issues";
    } else if (/\/pull\/\d+/.test(path)) {
      pageType = "is-pull-request";
    } else if (/\/actions(\/|$)/.test(path)) {
      pageType = "is-actions";
    } else if (/\/blob\//.test(path)) {
      pageType = "is-code-file";
    }

    const pageTypes = [
      "is-repo-root",
      "is-issues",
      "is-pull-request",
      "is-actions",
      "is-code-file",
    ];
    for (const cls of pageTypes) {
      const shouldHave = cls === pageType;
      if (document.body.classList.contains(cls) !== shouldHave) {
        document.body.classList.toggle(cls, shouldHave);
      }
    }
  }

  function removeCiPrefix() {
    if (!document.body?.classList.contains("is-pull-request")) return;
    const regex = new RegExp("Terraform Cloud/[^/]+/"); // Matches "Terraform Cloud/project_name/"
    const ciCheckTitleSelectors = [
      "div.TimelineItem strong", // 通常の GitHub
      "ul li div a span", // GitHub EMU
    ];

    ciCheckTitleSelectors.forEach((selector) => {
      const elements = document.querySelectorAll(selector);
      elements.forEach((el) => {
        if (el.textContent && regex.test(el.textContent)) {
          el.textContent = el.textContent.replace(regex, "");
        }
      });
    });
  }

  function handlePageLoadOrTransition() {
    ensureExternalNavLinks();
    updatePageTypeClass();
    removeCiPrefix();
  }

  // DOM の変化をきっかけに、少し遅らせて状態を整え直す。
  // 変化が続いても先送りされ続けないよう、予約済みなら追加予約しない。
  // 自分が差し込んだ要素でも observer は発火するが、次回は何も
  // 変更しないのでループにはならない。
  let scheduled = false;
  function scheduleHandle() {
    if (scheduled) return;
    scheduled = true;
    setTimeout(() => {
      scheduled = false;
      handlePageLoadOrTransition();
    }, 100);
  }

  // 初回ロード + turbo.js に対応
  document.addEventListener("turbo:load", scheduleHandle);
  document.addEventListener("turbo:render", scheduleHandle);
  document.addEventListener("turbo:frame-load", scheduleHandle);
  window.addEventListener("popstate", scheduleHandle);
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", handlePageLoadOrTransition);
  } else {
    handlePageLoadOrTransition();
  }

  // SPA 遷移・React の再描画・遅れて描画されるナビへの対応。
  // body は Turbo 遷移で差し替わることがあるので documentElement を見る。
  const observer = new MutationObserver(scheduleHandle);
  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
  });

  document.addEventListener("click", function (event) {
    const potentialButton = event.target.closest(
      'button, summary, [role="button"]'
    );
    if (potentialButton) {
      setTimeout(removeCiPrefix, 300);
    }
  });
})();
