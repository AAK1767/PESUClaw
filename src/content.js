// PESUClaw — Content Script
// Injected into pesuacademy.com/Academy/* pages

(function () {
  "use strict";

  // Prevent double-init
  if (window._pesuClawInitialized) return;
  window._pesuClawInitialized = true;

  // ─── Shared state (persists across SPA navigations) ───
  // Each unit and resource type holds an ordered map of class scan results.
  var cache = {};

  // ─── Bootstrap: watch for #courselistunit to appear/reappear ───
  function boot() {
    var bodyObserver = new MutationObserver(function () {
      var el = document.getElementById("courselistunit");
      var btn = document.getElementById("pesu-dl-tab-btn");
      // Re-inject whenever #courselistunit exists but our tab button doesn't
      if (el && !btn) {
        console.log(
          "[PESUClaw] #courselistunit found without tab button — injecting",
        );
        inject();
      }
    });

    bodyObserver.observe(document.body, { childList: true, subtree: true });

    // Also try immediately if already present
    if (
      document.getElementById("courselistunit") &&
      !document.getElementById("pesu-dl-tab-btn")
    ) {
      inject();
    }
  }

  function waitForJQuery(cb) {
    if (window.jQuery) return cb(window.jQuery);
    var t = setInterval(function () {
      if (window.jQuery) {
        clearInterval(t);
        cb(window.jQuery);
      }
    }, 200);
  }

  // ─── Main injection ───
  function inject() {
    waitForJQuery(function ($) {
      if (!$("#courselistunit").length) return;
      console.log("[PESUClaw] Injecting UI");

      var PESUCLAW_VERSION = "1.5.0";
      var latestReleaseUrl =
        "https://api.github.com/repos/AAK1767/PESUClaw/releases/latest";
      var repoUrl = "https://github.com/AAK1767/PESUClaw";
      var releasePageUrl = repoUrl + "/releases/latest";
      // Fallback that avoids GitHub API rate limits (tags only, CORS-enabled)
      var jsdelivrTagsUrls = [
        "https://data.jsdelivr.com/v1/packages/gh/AAK1767/PESUClaw",
        "https://data.jsdelivr.com/v1/package/gh/AAK1767/PESUClaw",
      ];
      var updateCacheKey = "pesuclaw.latestRelease";
      var updateCacheTtl = 6 * 60 * 60 * 1000;
      var updateFailureTtl = 30 * 60 * 1000;

      // ─── State (per injection) ───
      var _fetching = false;
      var _lastRenderedTab = "";
      var _fetchVersion = 0;
      var _bulkRunning = false;
      var _bulkCancel = false;
      var unitLabels = {}; // unitKey -> display label (title or text of the tab)
      let downloadFormat = "merged";
      let scanRecovery = null;
      let downloadRecovery = null;

      // Resource types (excluding AV Summary and Live Videos)
      var RESOURCE_TYPES = [
        { id: "2", label: "Slides" },
        { id: "3", label: "Notes" },
        { id: "5", label: "Assignments" },
        { id: "6", label: "QB" },
        { id: "7", label: "QA" },
      ];
      var selectedTypes = ["2"]; // several types can be selected at once
      const mcqType = { id: "8", label: "MCQs" };
      let mcqView = false;

      // ─── Build DOM ───
      $("#pesu-dl-helper").remove();
      $("#pesu-dl-tab-btn").remove();

      // ─── Icons (inline SVG, inherit currentColor) ───
      function svg(inner) {
        return (
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
          'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
          inner +
          "</svg>"
        );
      }
      var ICONS = {
        logo: svg('<path d="M12 3v11"/><path d="m7.5 10 4.5 4.5 4.5-4.5"/><path d="M4 17v1.5A2.5 2.5 0 0 0 6.5 21h11a2.5 2.5 0 0 0 2.5-2.5V17"/>'),
        download: svg('<path d="M12 3v12"/><path d="m7 11 5 5 5-5"/><path d="M5 21h14"/>'),
        refresh: svg('<path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/>'),
        close: svg('<path d="M18 6 6 18"/><path d="m6 6 12 12"/>'),
        chevron: svg('<path d="m6 9 6 6 6-6"/>'),
        layers: svg('<path d="m12 2 10 5-10 5L2 7z"/><path d="m2 17 10 5 10-5"/><path d="m2 12 10 5 10-5"/>'),
        folder: svg('<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>'),
        alert: svg('<circle cx="12" cy="12" r="9"/><path d="M12 8v5"/><path d="M12 16.5v.01"/>'),
      };

      // ─── Build DOM ───
      $("#pesu-dl-helper").remove();
      $("#pesu-dl-tab-btn").remove();

      // Tab button (inherits PESU's own tab styling; see panel.css)
      const navBtn = $(
        '<li id="pesu-dl-tab-btn"><a href="javascript:void(0)">PESUClaw</a></li>',
      );
      $("#courselistunit").append(navBtn);

      // Panel
      const container = $(
        '<div id="pesu-dl-helper" role="dialog" aria-label="PESUClaw"></div>',
      );
      const updateNotice = $('<div class="pesu-dl-update"></div>').hide();
      const titleDiv = $('<div id="pesu-dl-title"></div>');
      const statusDiv = $(
        '<div id="pesu-dl-status" role="status" aria-live="polite"></div>',
      );

      const progressWrap = $('<div class="pesu-dl-progress-wrap"></div>');
      const progressBar = $('<div class="pesu-dl-progress-bar"></div>');
      progressWrap.append(progressBar);
      const cancelBtn = $('<button type="button" class="pesu-dl-btn-cancel"></button>')
        .text("Cancel")
        .on("click", function () {
          _bulkCancel = true;
          statusDiv.attr("data-kind", "loading").text("Cancelling...");
        });
      const statusWrap = $('<div class="pesu-statusbar"></div>')
        .append(statusDiv)
        .append(progressWrap)
        .append(cancelBtn);

      const contentArea = $('<div id="pesu-dl-content"></div>');
      const actionsArea = $('<div class="pesu-dl-actions"></div>').hide();
      const recoveryArea = $('<div class="pesu-recovery"></div>').hide();

      // Footer: version, links, update state
      const footerStatus = $('<span id="pesu-foot-status"></span>');
      const footer = $('<div class="pesu-dl-footer"></div>')
        .append($("<span></span>").text("PESUClaw v" + PESUCLAW_VERSION))
        .append(
          $('<span class="pesu-foot-links"></span>')
            .append(footerStatus)
            .append($('<span class="pesu-foot-sep">\u00b7</span>'))
            .append(
              $("<a>")
                .attr({ href: releasePageUrl, target: "_blank", rel: "noreferrer" })
                .text("Latest releases"),
            )
            .append($('<span class="pesu-foot-sep">\u00b7</span>'))
            .append(
              $("<a>")
                .attr({ href: repoUrl, target: "_blank", rel: "noreferrer" })
                .text("GitHub"),
            ),
        );

      // Header
      const topBar = $('<div class="pesu-dl-topbar"></div>');
      const refetchBtn = $(
        '<button type="button" class="pesu-dl-btn-refresh" title="Rescan this unit" aria-label="Rescan this unit"></button>',
      ).html(ICONS.refresh);
      const closeBtn = $(
        '<button type="button" class="pesu-dl-btn-close" title="Close" aria-label="Close"></button>',
      ).html(ICONS.close);
      topBar.append(refetchBtn).append(closeBtn);
      const header = $('<div class="pesu-hdr"></div>')
        .append(
          $('<div class="pesu-brand"></div>')
            .append($('<span class="pesu-logo"></span>').html(ICONS.logo))
            .append(
              $('<div class="pesu-brand-text"></div>')
                .append($('<div class="pesu-brand-name">PESUClaw</div>'))
                .append(titleDiv),
            ),
        )
        .append(topBar);

      // ─── Type toggle bar (multi-select) ───
      var typeBar = $('<div class="pesu-dl-type-bar"></div>');
      RESOURCE_TYPES.forEach(function (rt) {
        var tbtn = $('<button type="button" class="pesu-dl-type-btn"></button>')
          .append($('<span class="pesu-dl-type-label"></span>').text(rt.label))
          .append($('<span class="pesu-dl-count"></span>'))
          .attr("data-type-id", rt.id)
          .attr("aria-pressed", selectedTypes.indexOf(rt.id) >= 0 ? "true" : "false")
          .attr("title", "Click to add or remove. Select several to download them together.");
        if (selectedTypes.indexOf(rt.id) >= 0) tbtn.addClass("selected");
        tbtn.on("click", function () {
          if (_bulkRunning) return;
          var tid = $(this).attr("data-type-id");
          var pos = selectedTypes.indexOf(tid);
          if (pos >= 0) {
            if (selectedTypes.length === 1) return; // keep at least one
            selectedTypes.splice(pos, 1);
            $(this).removeClass("selected").attr("aria-pressed", "false");
          } else {
            selectedTypes.push(tid);
            $(this).addClass("selected").attr("aria-pressed", "true");
          }
          // Cancel any in-progress fetch
          if (_fetching) {
            _fetchVersion++;
            _fetching = false;
            refetchBtn.prop("disabled", false);
          }
          if (container.is(":visible")) {
            renderOrFetch();
          }
        });
        typeBar.append(tbtn);
      });
      const typeWrap = $('<div class="pesu-types"></div>')
        .append(
          $('<div class="pesu-caption"></div>')
            .text("Resources ")
            .append($("<span></span>").text("\u00b7 pick one or more")),
        )
        .append(typeBar);

      const views = $('<div class="pesu-views" role="group" aria-label="Download type"></div>');
      for (const label of ["Materials", "MCQs"]) {
        const isMcq = label === "MCQs";
        $('<button type="button"></button>').text(label)
          .attr("aria-pressed", String(!isMcq))
          .on("click", function () {
            if (_bulkRunning || mcqView === isMcq) return;
            mcqView = isMcq;
            views.children().attr("aria-pressed", "false");
            $(this).attr("aria-pressed", "true");
            typeWrap.toggle(!mcqView);
            recoveryArea.toggle(!mcqView && !!(scanRecovery || downloadRecovery));
            fetchAndRender();
          }).appendTo(views);
      }
      container
        .append(header)
        .append(updateNotice)
        .append(views)
        .append(typeWrap)
        .append(statusWrap)
        .append(contentArea)
        .append(recoveryArea)
        .append(actionsArea)
        .append(footer);
      $("body").append(container);

      function openPanel() {
        container.addClass("pesu-open");
        navBtn.addClass("active");
      }
      function closePanel() {
        container.removeClass("pesu-open");
        navBtn.removeClass("active");
      }
      closeBtn.on("click", closePanel);
      // Esc closes the panel (namespaced so re-injection doesn't stack handlers)
      $(document)
        .off("keydown.pesuclaw")
        .on("keydown.pesuclaw", function (e) {
          if (e.key === "Escape" && container.is(":visible") && !_bulkRunning) {
            closePanel();
          }
        });

      // ─── View helpers ───
      function makeBtn(cls, iconName, label) {
        return $('<button type="button" class="pesu-btn ' + cls + '"></button>')
          .append($('<span class="pesu-btn-ico"></span>').html(ICONS[iconName] || ""))
          .append($('<span class="pesu-btn-label"></span>').text(label));
      }
      function setBtnLabel($btn, text) {
        $btn.find(".pesu-btn-label").text(text);
      }
      function setBusy(on) {
        container.toggleClass("pesu-busy", !!on);
        actionsArea.find("select").prop("disabled", !!on);
      }
      function setStatus(text, kind) {
        statusDiv
          .attr("data-kind", kind || "info")
          .empty()
          .append($('<div class="pesu-status-text"></div>').text(text));
      }
      // Multi-line result summary (each line stacked under the status dot)
      function setStatusLines(lines, kind) {
        var $text = $('<div class="pesu-status-text"></div>');
        lines.forEach(function (line) {
          $text.append($("<div></div>").text(line));
        });
        statusDiv.attr("data-kind", kind || "info").empty().append($text);
      }
      function clearView() {
        contentArea.empty();
        actionsArea.empty().hide();
      }
      function showSkeleton() {
        var html = "";
        for (var k = 0; k < 4; k++) html += '<div class="pesu-skel"></div>';
        contentArea.html(html);
      }
      function showEmpty(title, hint, opts) {
        opts = opts || {};
        var box = $('<div class="pesu-empty"></div>').toggleClass("is-error", !!opts.error);
        box.append($('<div class="pesu-empty-ico"></div>').html(opts.error ? ICONS.alert : ICONS.folder));
        box.append($('<div class="pesu-empty-title"></div>').text(title));
        if (hint) box.append($('<div class="pesu-empty-hint"></div>').text(hint));
        if (opts.retry) {
          var retryBtn = makeBtn("pesu-btn-ghost", "refresh", "Try again");
          retryBtn.on("click", function () {
            fetchAndRender(true);
          });
          box.append(retryBtn);
        }
        contentArea.empty().append(box);
      }
      var _refreshSummary = function () {};

      function compareVersions(left, right) {
        var leftParts = String(left)
          .replace(/^v/i, "")
          .split(".")
          .map(function (part) {
            return parseInt(part, 10) || 0;
          });
        var rightParts = String(right)
          .replace(/^v/i, "")
          .split(".")
          .map(function (part) {
            return parseInt(part, 10) || 0;
          });
        var length = Math.max(leftParts.length, rightParts.length);
        for (var index = 0; index < length; index++) {
          if ((leftParts[index] || 0) > (rightParts[index] || 0)) return 1;
          if ((leftParts[index] || 0) < (rightParts[index] || 0)) return -1;
        }
        return 0;
      }

      function fetchJson(url, timeoutMs) {
        var controller = new AbortController();
        var timer = setTimeout(function () {
          controller.abort();
        }, timeoutMs || 8000);
        // No custom headers on purpose: keeps it a simple CORS request.
        return fetch(url, { signal: controller.signal, cache: "no-store" })
          .then(function (response) {
            if (!response.ok) {
              throw new Error(url + " responded with " + response.status);
            }
            return response.json();
          })
          .finally(function () {
            clearTimeout(timer);
          });
      }

      async function fetchLatestRelease() {
        var errors = [];

        // 1) GitHub releases API
        try {
          var release = await fetchJson(latestReleaseUrl);
          if (release && (release.tag_name || release.name)) return release;
          errors.push("GitHub API returned no release");
        } catch (e) {
          errors.push(String(e && e.message ? e.message : e));
        }

        // 2) jsDelivr tag list (no GitHub rate limit)
        for (var i = 0; i < jsdelivrTagsUrls.length; i++) {
          try {
            var data = await fetchJson(jsdelivrTagsUrls[i]);
            var versions = (data && data.versions ? data.versions : [])
              .map(function (v) {
                return String(v && v.version ? v.version : v);
              })
              .filter(function (v) {
                return /^v?\d+(\.\d+)*$/.test(v);
              });
            if (versions.length) {
              versions.sort(compareVersions);
              var newest = versions[versions.length - 1];
              return {
                tag_name: newest,
                html_url: repoUrl + "/releases/tag/" + newest,
              };
            }
            errors.push("jsDelivr returned no tags");
          } catch (e2) {
            errors.push(String(e2 && e2.message ? e2.message : e2));
          }
        }

        throw new Error(errors.join(" | "));
      }

      function setUpdateCheckFailed(message) {
        footerStatus
          .text("Update check unavailable")
          .attr({ title: message || "", "data-kind": "warn" });
      }

      async function checkForUpdate() {
        try {
          var cachedUpdate = null;
          try {
            cachedUpdate = JSON.parse(
              localStorage.getItem(updateCacheKey) || "null",
            );
          } catch (e) {
            console.warn("[PESUClaw] Could not read update cache:", e);
          }
          if (cachedUpdate && cachedUpdate.checkedAt) {
            var age = Date.now() - cachedUpdate.checkedAt;
            if (cachedUpdate.release && age < updateCacheTtl) {
              showUpdateIfAvailable(cachedUpdate.release);
              return;
            }
            if (cachedUpdate.failed && age < updateFailureTtl) {
              setUpdateCheckFailed(cachedUpdate.message);
              return;
            }
          }

          var release = await fetchLatestRelease();
          try {
            localStorage.setItem(
              updateCacheKey,
              JSON.stringify({ checkedAt: Date.now(), release: release }),
            );
          } catch (e) {
            console.warn("[PESUClaw] Could not save update cache:", e);
          }
          showUpdateIfAvailable(release);
        } catch (error) {
          console.warn("[PESUClaw] Update check failed:", error);
          setUpdateCheckFailed(String(error && error.message ? error.message : error));
          try {
            localStorage.setItem(
              updateCacheKey,
              JSON.stringify({
                checkedAt: Date.now(),
                failed: true,
                message: String(error && error.message ? error.message : error),
              }),
            );
          } catch (e) {}
        }
      }

      function showUpdateIfAvailable(release) {
        var latestVersion = String(
          release.tag_name || release.name || "",
        ).replace(/^v/i, "");
        if (!latestVersion) return;
        if (compareVersions(latestVersion, PESUCLAW_VERSION) <= 0) {
          footerStatus.text("Up to date").attr({ title: "", "data-kind": "ok" });
          return;
        }
          footerStatus
            .text("Update available")
            .attr({ title: "", "data-kind": "warn" });
          updateNotice
            .empty()
            .append(
              $("<strong>").text(
                "New PESUClaw release v" + latestVersion + " available. ",
              ),
            )
            .append(
              $("<span>").text(
                "Download and install it to update the extension. ",
              ),
            )
            .append(
              $("<a>")
                .attr({
                  href: release.html_url || releasePageUrl,
                  target: "_blank",
                  rel: "noreferrer",
                })
                .text("Download update"),
            )
            .show();
      }

      checkForUpdate();

      // ─── Render from cache or trigger fetch ───
      function renderOrFetch() {
        if (_bulkRunning) return;
        if (mcqView) return fetchAndRender();
        var unitKey = getActiveUnitKey();
        var cachedUnit = cache[unitKey];
        var missing =
          !cachedUnit ||
          selectedTypes.some(function (tid) {
            return !cachedUnit.hasOwnProperty(tid);
          });
        if (missing) {
          fetchAndRender();
        } else {
          renderItems(unitKey, cachedUnit, true);
        }
      }

      // ─── Toggle panel ───
      navBtn.on("click", function () {
        if (container.is(":visible")) {
          closePanel();
        } else {
          openPanel();
          if (_bulkRunning) return;
          var currentTab = getActiveUnitKey();
          if (currentTab !== _lastRenderedTab) {
            _lastRenderedTab = currentTab;
            fetchAndRender();
          } else {
            renderOrFetch();
          }
        }
      });

      // ─── Get active unit text (excluding PESUClaw tab) ───
      function getActiveUnitText() {
        var texts = [];
        $("#courselistunit li.active a").each(function () {
          if ($(this).closest("#pesu-dl-tab-btn").length === 0) {
            texts.push($(this).text().trim());
          }
        });
        return (
          texts.join("") ||
          $("#courselistunit li.active a").first().text().trim()
        );
      }

      // ─── Unit / selection helpers ───
      var UNIT_ROW_RE =
        /handleclasscoursecontentunit\s*\(\s*['"]([^'"]+)['"]\s*,\s*['"]([^'"]+)['"]\s*,\s*['"]([^'"]+)['"]/;

      function sleep(ms) {
        return new Promise(function (resolve) {
          setTimeout(resolve, ms);
        });
      }

      function getSelectedTypeObjs() {
        return RESOURCE_TYPES.filter(function (rt) {
          return selectedTypes.indexOf(rt.id) >= 0;
        });
      }

      function isItemSelected(item) {
        return item.selected !== false;
      }

      function getSelectedItems(items) {
        return items.map(function (item, index) {
          return { item: item, number: index + 1 };
        }).filter(function (entry) {
          return isItemSelected(entry.item);
        });
      }

      const NAME_STOP_WORDS = /^(?:a|an|and|as|at|by|for|from|in|into|of|on|or|the|to|with)$/i;
      const COURSE_CODE_RE = /\b[A-Z]{2}\d{2}[A-Z]{2,4}\d{3}[A-Z]?\b/i;
      const COURSE_LABEL_RE = /^\s*(?:subject|course)(?: name)?\s*:\s*/i;
      const COURSE_PAGE_SUFFIX_RE = /\s*[-–—|]\s*PES(?:U Academy| University)\s*$/i;
      const UNIT_NUMBER_RE = /^\s*unit\s*[-:]?\s*(\d+)\b[\s:–—.-]*/i;

      // Course code, normalized course title, and preferred filename abbreviation.
      const COURSE_ABBREVIATIONS = [
        ["UE25CS242A", "operating system", "OS"],
        ["UE25CS243A", "computer networks", "CN"],
        ["UE25CS251A", "digital logic and computer design", "DLCD"],
        ["UE25CS252A", "data structures and its applications", "DSA"],
        ["UE25MA242A", "mathematical foundation for ai and data science", "MFAD"],
        ["UZ25UZ221A", "cie essentials of innovation and entrepreneurship i", "CIE L1"],
      ];

      function getPreferredCourseAbbreviation(label) {
        const code = label.match(COURSE_CODE_RE)?.[0].toUpperCase();
        const title = label.replace(COURSE_LABEL_RE, "")
          .replace(COURSE_PAGE_SUFFIX_RE, "")
          .replace(COURSE_CODE_RE, "")
          .toLowerCase()
          .replace(/&/g, " and ")
          .replace(/[^a-z0-9]+/g, " ")
          .trim();
        const course = COURSE_ABBREVIATIONS.find(([courseCode]) => courseCode === code) ||
          COURSE_ABBREVIATIONS.find(([, courseTitle]) => courseTitle === title);
        return course?.[2];
      }

      function abbreviateName(name, fallback) {
        const words = (name.match(/[a-z0-9]+/gi) || []).filter(function (word) {
          return !NAME_STOP_WORDS.test(word);
        });
        if (!words.length) return fallback;
        if (words.length === 1) {
          const word = words[0];
          return /^(?:[A-Z0-9]{1,5}|\d+)$/.test(word)
            ? word
            : word.slice(0, 3).toUpperCase();
        }
        return words.map(function (word) {
          return /^\d+$/.test(word) ? word : word.charAt(0);
        }).join("").toUpperCase();
      }

      function getCourseAbbreviation() {
        const $name = $(
          "[data-course-name], [data-subject-name], #courseName, #subjectName, .course-title, .subject-title",
        ).filter(":visible").first();
        let name = $name.attr("data-course-name") || $name.attr("data-subject-name") || $name.text();
        if (!name.trim()) {
          const labels = $("h1, h2, h3, h4, h5, h6, .panel-title, .page-title, .breadcrumb li")
            .filter(":visible").map(function () {
              return $(this).text();
            }).get();
          labels.push(document.title || "");
          name = labels.find(function (label) {
            return COURSE_LABEL_RE.test(label) || COURSE_CODE_RE.test(label) ||
              getPreferredCourseAbbreviation(label);
          }) || "";
          if (!name) {
            const lines = (document.body.innerText || "").split(/\r?\n/);
            const courseLines = lines.filter(function (line) {
              return COURSE_CODE_RE.test(line) && line.length <= 160;
            });
            if (courseLines.length === 1) name = courseLines[0];
          }
        }
        const code = name.match(COURSE_CODE_RE);
        const title = name.replace(COURSE_LABEL_RE, "")
          .replace(COURSE_PAGE_SUFFIX_RE, "")
          .replace(COURSE_CODE_RE, "");
        return getPreferredCourseAbbreviation(name) ||
          abbreviateName(title, code ? code[0].toUpperCase() : "PESU");
      }

      function getUnitDownloadInfo($anchor) {
        const label = getUnitLabel($anchor);
        const number = label.match(UNIT_NUMBER_RE) || $anchor.text().match(UNIT_NUMBER_RE);
        const position = getUnitAnchors().index($anchor[0]) + 1;
        const topic = label.replace(UNIT_NUMBER_RE, "");
        return {
          number: number ? Number(number[1]) : position || 1,
          abbreviation: abbreviateName(topic, "TOPIC"),
        };
      }

      function getDownloadBaseName(subject, unit, type) {
        return [subject, "unit", unit.number, type.toLowerCase(), unit.abbreviation].join("_");
      }

      // Updates the status chip on a file row (row element id = item._uid)
      function setItemState(item, state, text) {
        item.downloadState = { state: state, text: text };
        if (!item._uid) return;
        $("#" + item._uid)
          .filter(function () { return $(this).data("item") === item; })
          .attr("data-state", state)
          .find(".pesu-row-state")
          .text(text)
          .attr("title", text);
      }

      function isUnitAnchor(el) {
        return (
          $(el).closest("#pesu-dl-tab-btn").length === 0 &&
          /handleclassUnit\s*\(/.test($(el).attr("onclick") || "")
        );
      }

      function getUnitAnchors() {
        return $("#courselistunit li a").filter(function () {
          return isUnitAnchor(this);
        });
      }

      function getActiveUnitAnchor() {
        return $("#courselistunit li.active a")
          .filter(function () {
            return isUnitAnchor(this);
          })
          .first();
      }

      function parseUnitId($a) {
        var m = ($a.attr("onclick") || "").match(
          /handleclassUnit\s*\(\s*['"]([^'"]+)['"]/,
        );
        return m ? m[1] : null;
      }

      function getUnitLabel($a) {
        return $a.attr("title") || $a.text().trim();
      }

      function getActiveUnitId() {
        var $a = getActiveUnitAnchor();
        return $a.length ? parseUnitId($a) : null;
      }

      function getActiveUnitKey() {
        return getActiveUnitId() || getActiveUnitText();
      }

      function countUnitRows(unitId) {
        var n = 0;
        $('#CourseContentId [onclick*="handleclasscoursecontentunit"]').each(
          function () {
            var m = ($(this).attr("onclick") || "").match(UNIT_ROW_RE);
            if (m && m[3] === unitId) n++;
          },
        );
        return n;
      }

      // PESU switches the active unit tab first and then updates
      // #CourseContentId asynchronously, so wait until the rows on screen
      // really belong to the unit we want.
      async function waitForUnitReady(unitId, isCancelled, maxAttempts) {
        for (var attempt = 0; attempt < maxAttempts; attempt++) {
          if (isCancelled()) return "cancelled";
          if (getActiveUnitId() === unitId && countUnitRows(unitId) > 0) {
            return "ready";
          }
          if (attempt === 0) {
            console.log("[PESUClaw] Waiting for PESU to update course content...");
          }
          await sleep(100);
        }
        return "timeout";
      }

      function collectClasses(unitId) {
        var classes = [];
        var seenClassIds = new Set();
        var subjectid = null;
        $('#CourseContentId [onclick*="handleclasscoursecontentunit"]').each(
          function () {
            var m = ($(this).attr("onclick") || "").match(UNIT_ROW_RE);
            if (!m) return;
            var classId = m[1];
            var currentSubjectId = m[2];
            var currentUnitId = m[3];
            // Ignore content from every other unit.
            if (currentUnitId !== unitId) return;
            if (!subjectid) subjectid = currentSubjectId;
            // Same UUID occurs several times (one link per resource type).
            if (seenClassIds.has(classId)) return;
            seenClassIds.add(classId);
            var $row = $(this).closest("tr");
            var name = $row.length
              ? $row.find("td").first().text().replace(/\s+/g, " ").trim()
              : $(this).text().replace(/\s+/g, " ").trim();
            if (!name) name = "Course Content " + (classes.length + 1);
            classes.push({
              id: classId,
              classNo: ($(this).attr("onclick").slice(m[0].length).match(/^\s*,\s*['"]?(\d+)/) || [])[1],
              name: name,
              subjectId: currentSubjectId,
              unitId: currentUnitId,
            });
          },
        );
        return { subjectid: subjectid, classes: classes };
      }

      function getScanResults(cachedUnit, typeId) {
        return Array.from(cachedUnit[typeId]?.values() || []);
      }

      function getScannedItems(cachedUnit, typeId) {
        return getScanResults(cachedUnit, typeId).flatMap(result => result.items);
      }

      function describeScanFailures(cachedUnit, types) {
        return types.flatMap(type => getScanResults(cachedUnit, type.id)
          .filter(result => result.error)
          .map(result => type.label + " · " + result.className + " · " + result.error));
      }

      async function scanUnit(cachedUnit, collected, types, options) {
        const resultsByType = new Map();
        const jobs = [];
        for (const type of types) {
          const results = new Map();
          resultsByType.set(type.id, results);
          for (const cls of collected.classes) {
            const previous = cachedUnit[type.id]?.get(cls.id);
            if (options.retry && previous && !previous.error) {
              results.set(cls.id, previous);
              continue;
            }
            results.set(cls.id, previous);
            jobs.push({ cls, type, previous, results });
          }
        }

        for (const [index, job] of jobs.entries()) {
          if (options.shouldCancel()) return false;
          const { cls, type, previous, results } = job;
          options.onProgress(index + 1, jobs.length, cls, type);
          try {
            const priorById = new Map((previous?.items || []).map(item => [getResourceKey(item), item]));
            const items = await scanClassForType(collected.subjectid, cls, type.id, type.label);
            for (const item of items) {
              const prior = priorById.get(getResourceKey(item));
              if (prior) item.selected = prior.selected;
            }
            results.set(cls.id, { items });
          } catch (error) {
            const reason = error.status ? "HTTP " + error.status : error.message || error.statusText || String(error);
            results.set(cls.id, { items: previous?.items || [], className: cls.name, error: reason });
            console.warn("[PESUClaw] Scan failed for " + cls.name + " (" + type.label + ")", error);
          }
          if (index + 1 < jobs.length && !options.shouldCancel()) await sleep(300);
        }

        if (options.shouldCancel()) return false;
        for (const [typeId, results] of resultsByType) cachedUnit[typeId] = results;
        return true;
      }

      // ─── Render items for the selected types ───
      function failureDetails(label, failures, onRetry) {
        const button = makeBtn("pesu-btn-ghost", "refresh", label);
        button.on("click", function () {
          if (!_bulkRunning && !_fetching) onRetry(button);
        });
        const list = $("<ul></ul>");
        for (const failure of failures) list.append($("<li></li>").text(failure));
        const details = $("<details></details>")
          .append($("<summary></summary>").text(failures.length + (failures.length === 1 ? " failure" : " failures")))
          .append(list);
        return $('<div class="pesu-failures"></div>').append(button).append(details);
      }

      function renderRecoveryActions() {
        recoveryArea.empty();
        if (scanRecovery) {
          const recovery = scanRecovery;
          recoveryArea.append(failureDetails("Retry failed unit scans", recovery.details, function (btn) {
            runBulk("all", recovery.types, btn, { retryUnits: recovery.unitIds });
          }));
        }
        if (downloadRecovery) {
          recoveryArea.append(failureDetails("Retry failed downloads", downloadRecovery.failures.map(failure =>
            failure.baseName + " · " + failure.entry.item.title + " · " + failure.reason,
          ), retryFailedDownloads));
        }
        recoveryArea.toggle(!!scanRecovery || !!downloadRecovery);
      }

      function renderItems(unitKey, cachedUnit, fromCache) {
        _lastRenderedTab = unitKey;
        var unitLabel = unitLabels[unitKey] || getActiveUnitText();
        var unit = getUnitDownloadInfo(getActiveUnitAnchor());
        var subject = getCourseAbbreviation();
        clearView();
        progressWrap.hide();

        var types = getSelectedTypeObjs();
        const itemsByType = new Map(types.map(type => [type.id, getScannedItems(cachedUnit, type.id)]));
        const scanFailures = describeScanFailures(cachedUnit, types);
        var totalCount = 0;
        types.forEach(function (rt) {
          totalCount += itemsByType.get(rt.id).length;
        });
        var typeNames = types
          .map(function (rt) {
            return rt.label;
          })
          .join(" + ");

        titleDiv.text(unitLabel);

        // Show how many files each (already scanned) type has on its chip
        typeBar.find(".pesu-dl-type-btn").each(function () {
          var tid = $(this).attr("data-type-id");
          $(this)
            .find(".pesu-dl-count")
            .text(cachedUnit.hasOwnProperty(tid) ? getScannedItems(cachedUnit, tid).length : "");
        });

        console.log(
          "[PESUClaw] " + typeNames + " " + unitLabel + " \u2014 " + totalCount +
            " files" + (fromCache ? " (cached)" : ""),
        );

        var rows = []; // { item, $row, $cb, haystack, visible }
        var sectionRefs = [];
        var primaryBtn = null;

        function selectedCount() {
          return rows.filter(function (r) {
            return isItemSelected(r.item);
          }).length;
        }

        function refreshSummary() {
          if (container.hasClass("pesu-busy")) return;
          var n = selectedCount();
          sectionRefs.forEach(function (sec) {
            sec.$count.text(sec.items.filter(isItemSelected).length + "/" + sec.items.length);
          });
          if (totalCount > 0) {
            setStatus(
              n + " of " + totalCount + " file" + (totalCount === 1 ? "" : "s") +
                " selected" + (fromCache ? " \u00b7 cached" : ""),
              "info",
            );
          }
          if (primaryBtn) {
            primaryBtn.removeAttr("data-state").prop("disabled", n === 0);
            setBtnLabel(
              primaryBtn,
              types.length === 1
                ? "Download " + types[0].label + " \u00b7 " + n + (n === 1 ? " file" : " files")
                : "Download " + n + (n === 1 ? " file" : " files") + " \u00b7 ZIP",
            );
          }
        }
        _refreshSummary = refreshSummary;

        if (scanFailures.length) {
          contentArea.append(failureDetails("Retry failed scans", scanFailures, function () {
            fetchAndRender("retry");
          }));
        }

        const formatSelect = $("<select></select>")
          .append($('<option value="merged">Merge PDFs</option>'))
          .append($('<option value="originals">Originals ZIP</option>'))
          .val(downloadFormat)
          .on("change", function () { downloadFormat = this.value; });
        const actionRow = $('<div class="pesu-btn-row"></div>');
        actionsArea.append($('<label class="pesu-format"></label>')
          .append($("<span></span>").text("Download format"))
          .append(formatSelect)).append(actionRow).show();

        // Action bar (primary = this unit, ghost = every unit)
        var allBtn = makeBtn("pesu-btn-ghost pesu-act-all", "layers", "All units").attr(
          "title",
          "Visit every unit and bundle the selected types into one ZIP",
        );
        allBtn.on("click", function () { runBulk("all", types, allBtn); });

        if (!totalCount) {
          setStatus(scanFailures.length ? "Scan incomplete" : "Nothing found for " + typeNames,
            scanFailures.length ? "error" : "info");
          showEmpty(
            scanFailures.length ? "No files available from this scan" : "No " + typeNames + " in this unit",
            scanFailures.length ? "Retry the failed scans to check for more files." :
              "Try another unit or resource type, or rescan if you just opened the course.",
          );
          actionRow.append(allBtn);
          return;
        }

        primaryBtn = makeBtn("pesu-btn-primary pesu-act-primary", "download", "Download");
        primaryBtn.on("click", function () { runBulk("current", types, primaryBtn); });
        actionRow.append(primaryBtn).append(allBtn);

        // Quick filter for long lists
        var filterInput = null;
        function applyFilter() {
          var q = filterInput ? filterInput.val().trim().toLowerCase() : "";
          rows.forEach(function (r) {
            r.visible = !q || r.haystack.indexOf(q) >= 0;
            r.$row.toggleClass("pesu-hidden", !r.visible);
          });
          sectionRefs.forEach(function (sec) {
            var any = sec.rows.some(function (r) {
              return r.visible !== false;
            });
            sec.$noMatch.css("display", any ? "none" : "block");
          });
        }
        if (totalCount > 6) {
          filterInput = $('<input type="search" class="pesu-filter" placeholder="Filter files\u2026" aria-label="Filter files">');
          filterInput.on("input", applyFilter);
          contentArea.append(filterInput);
        }

        // One card per selected type
        types.forEach(function (rt) {
          var items = itemsByType.get(rt.id);
          var baseName = getDownloadBaseName(subject, unit, rt.label);
          var secRows = [];
          var $sec = $('<section class="pesu-sec"></section>');
          var $count = $('<span class="pesu-sec-count"></span>');
          var $toggle = $('<button type="button" class="pesu-sec-toggle" aria-expanded="true"></button>')
            .append($('<span class="pesu-sec-chev"></span>').html(ICONS.chevron))
            .append($("<span></span>").text(rt.label))
            .append($count);
          $toggle.on("click", function () {
            var collapsed = !$sec.hasClass("is-collapsed");
            $sec.toggleClass("is-collapsed", collapsed);
            $toggle.attr("aria-expanded", collapsed ? "false" : "true");
          });

          function setAll(value) {
            secRows.forEach(function (r) {
              if (r.visible === false) return;
              r.item.selected = value;
              r.$cb.prop("checked", value);
              r.$row.toggleClass("is-off", !value);
            });
            refreshSummary();
          }

          var $tools = $('<div class="pesu-sec-tools"></div>')
            .append(
              $('<button type="button" class="pesu-link">All</button>').on("click", function () {
                setAll(true);
              }),
            )
            .append($('<span class="pesu-foot-sep">\u00b7</span>'))
            .append(
              $('<button type="button" class="pesu-link">None</button>').on("click", function () {
                setAll(false);
              }),
            );

          $sec.append($('<div class="pesu-sec-head"></div>').append($toggle).append($tools));

          var $noMatch = $('<div class="pesu-nomatch"></div>').text("No files match your filter");
          var $list = $('<ul class="pesu-list"></ul>');

          if (!items.length) {
            $list.append(
              $('<li class="pesu-row"></li>').append(
                $('<span class="pesu-row-main"></span>').append(
                  $('<span class="pesu-row-sub"></span>').text("No files found for " + rt.label),
                ),
              ),
            );
          }

          items.forEach(function (t, idx) {
            t._uid = "pesu-dl-item-" + rt.id + "-" + idx;
            var sub = t.className && t.className !== t.title ? t.className : "";

            var $cb = $('<input type="checkbox" class="pesu-chk">')
              .prop("checked", isItemSelected(t))
              .attr("aria-label", "Include " + t.title);
            var $text = $('<span class="pesu-row-text"></span>').append(
              $('<span class="pesu-row-title"></span>').text(t.title).attr("title", t.title),
            );
            if (sub) $text.append($('<span class="pesu-row-sub"></span>').text(sub).attr("title", sub));

            var $dl = $('<button type="button" class="pesu-row-dl"></button>')
              .html(ICONS.download)
              .attr({ title: "Download only this file", "aria-label": "Download " + t.title });

            var $row = $('<li class="pesu-row" id="' + t._uid + '"></li>')
              .data("item", t)
              .toggleClass("is-off", !isItemSelected(t))
              .append(
                $('<label class="pesu-row-main"></label>').append($cb).append($text),
              )
              .append($('<span class="pesu-row-state"></span>'))
              .append($dl);
            if (t.downloadState) {
              $row.attr("data-state", t.downloadState.state).find(".pesu-row-state")
                .text(t.downloadState.text).attr("title", t.downloadState.text);
            }

            $cb.on("change", function () {
              t.selected = this.checked;
              $row.toggleClass("is-off", !this.checked);
              refreshSummary();
            });

            $dl.on("click", function () {
              if (_bulkRunning) return;
              $dl.prop("disabled", true);
              setItemState(t, "busy", "fetching\u2026");
              downloadIndividualItem(t, idx + 1, baseName)
                .then(function () {
                  setItemState(t, "done", "downloaded");
                })
                .catch(function (error) {
                  console.error("[PESUClaw] Individual download failed:", error);
                  setItemState(t, "failed", error.message || "Download failed");
                })
                .then(function () {
                  $dl.prop("disabled", false);
                });
            });

            var rowRef = {
              item: t,
              $row: $row,
              $cb: $cb,
              haystack: (t.title + " " + (t.className || "")).toLowerCase(),
              visible: true,
            };
            rows.push(rowRef);
            secRows.push(rowRef);
            $list.append($row);
          });

          $sec.append($list).append($noMatch);
          contentArea.append($sec);
          sectionRefs.push({ items: items, rows: secRows, $count: $count, $noMatch: $noMatch });
        });

        refreshSummary();
      }

      // ─── Merge & download logic ───
      function getResponseFilename(resp) {
        var contentDisposition = resp.headers.get("Content-Disposition") || "";
        var match = contentDisposition.match(
          /filename\*?=(?:UTF-8''|["']?)([^;"'\n]+)/i,
        );
        if (!match) return "";

        try {
          return decodeURIComponent(match[1].trim().replace(/^["']|["']$/g, ""));
        } catch (e) {
          return match[1].trim().replace(/^["']|["']$/g, "");
        }
      }

      function getFilenameExtension(filename) {
        var dotPos = filename.lastIndexOf(".");
        return dotPos > 0 ? filename.slice(dotPos).toLowerCase() : "";
      }

      function isArchiveExtension(extension) {
        return [".zip", ".rar", ".7z", ".tar", ".gz", ".tgz"].indexOf(
          extension,
        ) >= 0;
      }

      function getArchiveExtension(header, filename, title) {
        var filenameExt = getFilenameExtension(filename);
        var titleExt = getFilenameExtension(title);
        var isZip = header[0] === 0x50 && header[1] === 0x4b;
        var isRar =
          header[0] === 0x52 &&
          header[1] === 0x61 &&
          header[2] === 0x72 &&
          header[3] === 0x21 &&
          header[4] === 0x1a;
        var is7z =
          header[0] === 0x37 &&
          header[1] === 0x7a &&
          header[2] === 0xbc &&
          header[3] === 0xaf &&
          header[4] === 0x27;
        var isGzip = header[0] === 0x1f && header[1] === 0x8b;
        var isTar =
          header.length >= 262 &&
          header[257] === 0x75 &&
          header[258] === 0x73 &&
          header[259] === 0x74 &&
          header[260] === 0x61 &&
          header[261] === 0x72;

        if (isArchiveExtension(filenameExt)) return filenameExt;
        if (isArchiveExtension(titleExt)) return titleExt;
        if (isZip) return ".zip";
        if (isRar) return ".rar";
        if (is7z) return ".7z";
        if (isGzip) return ".gz";
        if (isTar) return ".tar";
        return "";
      }

      async function getOfficeExtensionFromFile(
        arrayBuf,
        filename,
        title,
        contentType,
      ) {
        var filenameExtension = getOfficeExtension(filename);
        if (filenameExtension) return filenameExtension;

        var titleExtension = getOfficeExtension(title);
        if (titleExtension) return titleExtension;

        var mime = String(contentType || "").toLowerCase().split(";")[0].trim();
        if (
          mime === "application/msword" ||
          mime === "application/vnd.ms-word"
        ) {
          return ".doc";
        }
        if (
          mime ===
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        ) {
          return ".docx";
        }
        if (
          mime ===
          "application/vnd.openxmlformats-officedocument.presentationml.presentation"
        ) {
          return ".pptx";
        }

        if (
          mime ===
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        ) {
          return ".xlsx";
        }

        return sniffContainerExtension(arrayBuf);
      }

      // Detects Office / OpenDocument / EPUB files from their raw bytes.
      // ZIP stores entry names uncompressed, so no JSZip is needed, and it
      // also works for templates/slideshows (.dotx, .ppsx) and odd writers.
      function sniffContainerExtension(arrayBuf) {
        try {
          var h = new Uint8Array(arrayBuf.slice(0, 8));
          var isPK = h[0] === 0x50 && h[1] === 0x4b;
          var isOLE =
            h[0] === 0xd0 && h[1] === 0xcf && h[2] === 0x11 && h[3] === 0xe0;

          if (isPK) {
            var text = new TextDecoder("latin1").decode(
              new Uint8Array(arrayBuf),
            );
            if (text.indexOf("word/document.xml") >= 0) return ".docx";
            if (text.indexOf("ppt/presentation.xml") >= 0) return ".pptx";
            if (text.indexOf("xl/workbook.xml") >= 0) return ".xlsx";
            if (text.indexOf("application/vnd.oasis.opendocument.text") >= 0)
              return ".odt";
            if (
              text.indexOf("application/vnd.oasis.opendocument.presentation") >= 0
            )
              return ".odp";
            if (
              text.indexOf("application/vnd.oasis.opendocument.spreadsheet") >= 0
            )
              return ".ods";
            if (text.indexOf("application/epub+zip") >= 0) return ".epub";
            return "";
          }

          if (isOLE) {
            var len = arrayBuf.byteLength - (arrayBuf.byteLength % 2);
            var wide = new TextDecoder("utf-16le").decode(
              new Uint8Array(arrayBuf, 0, len),
            );
            if (wide.indexOf("PowerPoint Document") >= 0) return ".ppt";
            if (wide.indexOf("WordDocument") >= 0) return ".doc";
            if (
              wide.indexOf("Workbook") >= 0 ||
              wide.indexOf("Book") >= 0
            )
              return ".xls";
          }
        } catch (error) {
          console.warn("[PESUClaw] Could not sniff file type:", error);
        }
        return "";
      }

      function getGeneratedDownloadName(number, baseName, title, extension) {
        var safeTitle =
          title.replace(/[/\\:*?"<>|]/g, "_").trim() || "file";
        var safeExtension = extension || getFilenameExtension(title) || ".bin";
        if (safeTitle.toLowerCase().endsWith(safeExtension)) {
          safeTitle = safeTitle.slice(0, -safeExtension.length).trim() || "file";
        }
        return number + "_" + baseName + "_" + safeTitle + safeExtension;
      }

      async function fetchResource(item, number, baseName) {
        const url = item.isSlideUrl
          ? item.id
          : "/Academy/s/referenceMeterials/downloadcoursedoc/" + item.id;
        const response = await fetch(url, { credentials: "same-origin" });
        if (!response.ok) throw new Error("HTTP " + response.status);
        const data = await response.arrayBuffer();
        const header = new Uint8Array(data, 0, Math.min(512, data.byteLength));
        const contentType = response.headers.get("Content-Type") || "";
        const responseFilename = getResponseFilename(response);
        const isPdf = header[0] === 0x25 && header[1] === 0x50 && header[2] === 0x44 && header[3] === 0x46;
        let extension = ".pdf";
        if (!isPdf) {
          if (/^text\/html\b/i.test(contentType) &&
              /\btype\s*=\s*["']?password\b/i.test(new TextDecoder().decode(data))) {
            throw new Error("PESU Academy sign-in required");
          }
          const isOLE = header[0] === 0xd0 && header[1] === 0xcf && header[2] === 0x11 && header[3] === 0xe0;
          extension = await getOfficeExtensionFromFile(data, responseFilename, item.title, contentType) ||
            getPreservedExtension(responseFilename, item.title) ||
            getArchiveExtension(header, responseFilename, item.title) ||
            (isOLE ? ".doc" : ".bin");
        }
        return {
          name: getGeneratedDownloadName(number, baseName, item.title, extension),
          data,
          extension,
          contentType,
        };
      }

      async function downloadIndividualItem(item, number, baseName) {
        const file = await fetchResource(item, number, baseName);
        triggerDownload(new Blob([file.data], {
          type: file.contentType || "application/octet-stream",
        }), file.name);
      }

      var KNOWN_TITLE_EXTENSIONS = [
        ".pdf", ".doc", ".docx", ".ppt", ".pptx", ".xls", ".xlsx", ".csv",
        ".txt", ".rtf", ".odt", ".odp", ".ods", ".epub", ".png", ".jpg",
        ".jpeg", ".gif", ".svg", ".mp4", ".mp3", ".py", ".java", ".c",
        ".cpp", ".js", ".html", ".json", ".xml", ".md", ".ipynb", ".sql",
      ];

      // Returns the file's real (non-archive) extension from the server
      // filename or the title, or "" if none can be trusted.
      function getPreservedExtension(filename, title) {
        var fnExt = getFilenameExtension(filename || "");
        if (/^\.[a-z][a-z0-9]{0,5}$/.test(fnExt) && !isArchiveExtension(fnExt)) {
          return fnExt;
        }
        var titleExt = getFilenameExtension(title || "");
        if (KNOWN_TITLE_EXTENSIONS.indexOf(titleExt) >= 0) return titleExt;
        return "";
      }

      function getOfficeExtension(filename) {
        var extension = getFilenameExtension(filename);
        return extension === ".doc" ||
          extension === ".docx" ||
          extension === ".ppt" ||
          extension === ".pptx"
          ? extension
          : "";
      }

      // Each group is one unit and resource type. PDF ranges refer to the bundled merged PDF.
      function createOfficeMergeScript(groups) {
        var template = String.raw`#!/usr/bin/env python3
"""Merge the bundled PDFs and converted Office files in course order.

Uses LibreOffice when available. On Windows, Microsoft Word/PowerPoint can be
used instead (requires desktop Microsoft Office and pywin32).
Run the included launcher, or:  python -m pip install -r requirements.txt
"""
from pathlib import Path
import platform
import re
import shutil
import subprocess
import sys
import tempfile

try:
    from pypdf import PdfReader, PdfWriter
except ImportError:
    sys.exit('Missing PDF package. Run "python -m pip install pypdf".')

# Each group becomes one merged PDF (paths are relative to this script).
GROUPS = __GROUPS__


def convert_with_libreoffice(source, output_dir, soffice):
    subprocess.run(
        [soffice, '--headless', '--convert-to', 'pdf', '--outdir', str(output_dir), str(source)],
        check=True,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
    )
    return output_dir / (source.stem + '.pdf')


def convert_with_microsoft_office(source, output_dir):
    try:
        import win32com.client
    except ImportError:
        sys.exit('Microsoft Office fallback needs pywin32. Run "python -m pip install pywin32", then retry.')

    output = output_dir / (source.stem + '.pdf')
    extension = source.suffix.lower()
    if extension in ('.doc', '.docx'):
        word = win32com.client.DispatchEx('Word.Application')
        document = None
        try:
            word.Visible = False
            document = word.Documents.Open(str(source), ReadOnly=True, AddToRecentFiles=False)
            document.ExportAsFixedFormat(str(output), 17)
        finally:
            if document is not None:
                document.Close(False)
            word.Quit()
    elif extension in ('.ppt', '.pptx'):
        powerpoint = win32com.client.DispatchEx('PowerPoint.Application')
        presentation = None
        try:
            presentation = powerpoint.Presentations.Open(str(source), WithWindow=False, ReadOnly=True)
            presentation.SaveAs(str(output), 32)
        finally:
            if presentation is not None:
                presentation.Close()
            powerpoint.Quit()
    else:
        sys.exit(f'Unsupported Office file: {source.name}')
    return output


def bookmark_title(file_name):
    stem = Path(file_name).stem
    return re.sub(r'^\d+_(?:[^_]+_unit_\d+_[^_]+_[^_]+_)?', '', stem) or stem


def main():
    soffice = shutil.which('soffice') or shutil.which('libreoffice')
    use_microsoft_office = not soffice and platform.system() == 'Windows'
    if not soffice and not use_microsoft_office:
        sys.exit('No converter found. Install LibreOffice, or run this on Windows with desktop Microsoft Office and pywin32.')

    bundle_dir = Path(__file__).resolve().parent
    total_files = 0
    with tempfile.TemporaryDirectory(prefix='pesuclaw-') as temp_dir:
        temp_root = Path(temp_dir)
        for group_number, group in enumerate(GROUPS, start=1):
            writer = PdfWriter()
            pdf_readers = {}
            output_path = bundle_dir / group['output']
            temp_output = None
            try:
                for index, entry in enumerate(group['files'], start=1):
                    file_name = entry['path'] if isinstance(entry, dict) else entry
                    source = bundle_dir / file_name
                    if not source.is_file():
                        sys.exit(f'Missing bundled file: {file_name}')
                    if isinstance(entry, dict):
                        if source not in pdf_readers:
                            pdf_readers[source] = PdfReader(source)
                        writer.append(pdf_readers[source], pages=tuple(entry['pages']),
                                      outline_item=entry['title'], import_outline=False)
                        continue
                    pdf_path = source
                    if source.suffix.lower() != '.pdf':
                        file_temp_dir = temp_root / f'{group_number}_{index}'
                        file_temp_dir.mkdir()
                        print(f'Converting {file_name} ...')
                        if soffice:
                            pdf_path = convert_with_libreoffice(source, file_temp_dir, soffice)
                        else:
                            pdf_path = convert_with_microsoft_office(source, file_temp_dir)
                        if not pdf_path.is_file():
                            sys.exit(f'Office converter did not create a PDF for: {file_name}')
                    writer.append(str(pdf_path), outline_item=bookmark_title(file_name))
                output_path.parent.mkdir(parents=True, exist_ok=True)
                with tempfile.NamedTemporaryFile(dir=output_path.parent, delete=False) as handle:
                    temp_output = Path(handle.name)
                    writer.write(handle)
                temp_output.replace(output_path)
            finally:
                writer.close()
                if temp_output is not None:
                    temp_output.unlink(missing_ok=True)
            count = len(group['files'])
            print(f"Created {group['output']} from {count} file(s).")
            total_files += count

    print(f'Done: {total_files} file(s) merged into {len(GROUPS)} PDF(s).')


if __name__ == '__main__':
    main()
`;
        return template.replace("__GROUPS__", function () {
          return JSON.stringify(groups, null, 4);
        });
      }

      function createOfficeRequirements() {
        return ["pypdf>=4.0", "pywin32; platform_system == 'Windows'", ""].join(
          "\n",
        );
      }

      function createWindowsMergeLauncher() {
        return [
          "@echo off",
          "setlocal",
          "py -m pip install -r requirements.txt",
          "if errorlevel 1 python -m pip install -r requirements.txt",
          "if errorlevel 1 (",
          "  pause",
          "  exit /b 1",
          ")",
          "py merge_office_files.py",
          "if errorlevel 1 python merge_office_files.py",
          "pause",
          "",
        ].join("\r\n");
      }

      function createUnixMergeLauncher() {
        return [
          "#!/usr/bin/env sh",
          "set -eu",
          "python3 -m pip install -r requirements.txt",
          "python3 merge_office_files.py",
          "",
        ].join("\n");
      }

      // ─── PDF bookmarks (one outline entry per merged source file) ───
      function addPdfOutline(mergedPdf, entries) {
        var P = PDFLib;
        var valid = entries.filter(function (e) {
          return e && typeof e.pageIndex === "number";
        });
        if (!valid.length) return;
        var ctx = mergedPdf.context;
        var pages = mergedPdf.getPages();
        var outlinesRef = ctx.nextRef();
        var refs = valid.map(function () {
          return ctx.nextRef();
        });
        valid.forEach(function (e, i) {
          var page = pages[Math.min(e.pageIndex, pages.length - 1)];
          var dict = ctx.obj({
            Title: P.PDFHexString.fromText(String(e.title || "Untitled").slice(0, 200)),
            Parent: outlinesRef,
            Dest: [page.ref, P.PDFName.of("Fit")],
          });
          if (i > 0) dict.set(P.PDFName.of("Prev"), refs[i - 1]);
          if (i < valid.length - 1) dict.set(P.PDFName.of("Next"), refs[i + 1]);
          ctx.assign(refs[i], dict);
        });
        ctx.assign(
          outlinesRef,
          ctx.obj({
            Type: "Outlines",
            First: refs[0],
            Last: refs[refs.length - 1],
            Count: valid.length,
          }),
        );
        mergedPdf.catalog.set(P.PDFName.of("Outlines"), outlinesRef);
        mergedPdf.catalog.set(P.PDFName.of("PageMode"), P.PDFName.of("UseOutlines"));
      }

      // Fetch selected resources in list order so filenames and bookmarks stay in sync.
      async function processItems(items, baseName, options) {
        const mergedPdf = options.originals ? null : await PDFLib.PDFDocument.create();
        const result = { mergedPdf, files: [], failures: [], outline: [] };
        const titleCounts = new Map();
        for (const { item } of items) {
          titleCounts.set(item.title, (titleCounts.get(item.title) || 0) + 1);
        }

        for (const [index, entry] of items.entries()) {
          if (options.shouldCancel()) break;
          const { item, number } = entry;
          options.onProgress(index + 1, items.length, item);
          setItemState(item, "busy", "fetching\u2026");

          try {
            const file = await fetchResource(item, number, baseName);
            if (mergedPdf && file.extension === ".pdf") {
              const source = await PDFLib.PDFDocument.load(file.data, { ignoreEncryption: true });
              const pageIndex = mergedPdf.getPageCount();
              const pages = await mergedPdf.copyPages(source, source.getPageIndices());
              if (!pages.length) throw new Error("PDF has no pages to merge");
              for (const page of pages) mergedPdf.addPage(page);
              const title = titleCounts.get(item.title) > 1 && item.className && item.className !== item.title
                ? item.title + " [" + item.className + "]"
                : item.title;
              result.outline.push({ title, pageIndex });
              result.files.push({
                name: file.name,
                extension: file.extension,
                title,
                pages: [pageIndex, pageIndex + pages.length],
              });
              setItemState(item, "merged", pages.length + " pg merged");
            } else {
              result.files.push(file);
              setItemState(item, "zipped", "zipped " + file.extension);
            }
          } catch (error) {
            const reason = error.message || String(error);
            result.failures.push({ entry, reason });
            setItemState(item, "failed", reason);
          }
          if (index + 1 < items.length && !options.shouldCancel()) await sleep(200);
        }

        if (result.outline.length >= 2) addPdfOutline(mergedPdf, result.outline);
        return result;
      }

      async function packResourceType(zip, result, folder, baseName, fileFolder, options) {
        const hasOffice = result.files.some(file => getOfficeExtension(file.name));
        const hasPdf = result.files.some(file => file.extension === ".pdf");
        const pdfName = baseName + ".pdf";
        const pdfPath = folder + (hasOffice ? "files/" + baseName + "_pdf_sources.pdf" : pdfName);
        if (result.outline.length) {
          const bytes = await result.mergedPdf.save();
          options.totals.pdfs += result.outline.length;
          options.totals.pages += result.mergedPdf.getPageCount();
          if (options.direct && !hasOffice) {
            options.directPdf = { bytes, name: pdfName };
          } else {
            zip.file(pdfPath, bytes);
          }
        }

        const sources = [];
        for (const file of result.files) {
          if (file.pages) {
            if (hasOffice) sources.push({ path: pdfPath, pages: file.pages, title: file.title });
            continue;
          }
          const path = fileFolder + file.name;
          zip.file(path, file.data);
          options.totals.files++;
          if (hasOffice && (file.extension === ".pdf" || getOfficeExtension(file.name))) sources.push(path);
        }
        if (hasOffice) {
          options.groups.push({
            output: folder + baseName + (hasPdf ? "_combined.pdf" : "_office_merged.pdf"),
            files: sources,
          });
        }
      }

      function addMergeHelpers(zip, groups) {
        if (!groups.length) return;
        zip.file("merge_office_files.py", createOfficeMergeScript(groups));
        zip.file("requirements.txt", createOfficeRequirements());
        zip.file("run_merge_windows.bat", createWindowsMergeLauncher());
        zip.file("run_merge_linux.sh", createUnixMergeLauncher());
      }

      function beginDownload(btn) {
        _bulkRunning = true;
        _bulkCancel = false;
        _fetchVersion++;
        _fetching = false;
        setBusy(true);
        refetchBtn.prop("disabled", true);
        const buttonLabel = btn.find(".pesu-btn-label").text();
        setBtnLabel(btn, "Working\u2026");
        setStatus("Starting\u2026", "loading");
        cancelBtn.show();
        progressWrap.show();
        progressBar.css("width", "2%");
        return buttonLabel;
      }

      function endDownload(btn, buttonLabel) {
        _bulkRunning = false;
        _bulkCancel = false;
        cancelBtn.hide();
        progressWrap.hide();
        refetchBtn.prop("disabled", false);
        setBusy(false);
        setBtnLabel(btn, buttonLabel);
        renderRecoveryActions();
      }

      async function retryFailedDownloads(btn) {
        if (_bulkRunning || !downloadRecovery) return;
        const recovery = downloadRecovery;
        const buttonLabel = beginDownload(btn);
        try {
          const zip = new JSZip();
          const failures = [];
          const recovered = [];
          for (const [index, failure] of recovery.failures.entries()) {
            if (_bulkCancel) break;
            const { entry, baseName, fileFolder } = failure;
            statusDiv.text("Retrying " + (index + 1) + "/" + recovery.failures.length + " · " + entry.item.title);
            progressBar.css("width", (index + 1) / recovery.failures.length * 100 + "%");
            try {
              const file = await fetchResource(entry.item, entry.number, baseName);
              zip.file(fileFolder + file.name, file.data);
              recovered.push(entry.item);
            } catch (error) {
              const reason = error.message || String(error);
              setItemState(entry.item, "failed", reason);
              failures.push({ ...failure, reason });
            }
            if (index + 1 < recovery.failures.length && !_bulkCancel) await sleep(200);
          }
          const blob = recovered.length && !_bulkCancel ? await zip.generateAsync({ type: "blob" }) : null;
          if (_bulkCancel) {
            setStatus("Cancelled. The failed downloads are still available to retry.", "info");
            return;
          }
          if (blob) {
            triggerDownload(blob, recovery.name + "_recovered.zip");
            for (const item of recovered) setItemState(item, "done", "recovered");
          }
          downloadRecovery = failures.length ? { name: recovery.name, failures } : null;
          const status = recovered.length + " recovered" + (failures.length ? " · " + failures.length + " still failed" : "");
          setStatus(status, failures.length ? "error" : "ok");
        } catch (error) {
          setStatus("Could not save recovered files · " + (error.message || String(error)), "error");
        } finally {
          endDownload(btn, buttonLabel);
        }
      }

      // The current-unit and all-units buttons use the same scan and export flow.
      async function runBulk(mode, types, btn, options = {}) {
        if (_bulkRunning || !types.length) return;
        const $startAnchor = getActiveUnitAnchor();
        const startUnitId = $startAnchor.length ? parseUnitId($startAnchor) : null;
        const units = [];
        const seenUnitIds = new Set();
        const retryUnits = options.retryUnits;
        const scanOnly = !!retryUnits;
        const anchors = mode === "all" ? getUnitAnchors() : $startAnchor;
        anchors.each(function () {
          const $anchor = $(this);
          const id = parseUnitId($anchor);
          if (!id || seenUnitIds.has(id) || (retryUnits && !retryUnits.has(id))) return;
          seenUnitIds.add(id);
          units.push({ id, el: this, label: getUnitLabel($anchor), naming: getUnitDownloadInfo($anchor) });
        });
        if (!units.length) {
          setStatus("Could not find any units", "error");
          return;
        }

        const originals = downloadFormat === "originals";
        const direct = mode === "current" && types.length === 1 && !originals;
        const multiUnit = mode === "all" && getUnitAnchors().length > 1;
        const subject = getCourseAbbreviation();
        const typesLabel = types.map(type => type.label.toLowerCase()).join("-");
        const downloadName = mode === "all"
          ? subject + "_all_units_" + typesLabel
          : getDownloadBaseName(subject, units[0].naming, typesLabel);
        const zipName = downloadName + (originals ? "_originals" : direct ? "_files" : "");
        const zip = new JSZip();
        const output = {
          direct, directPdf: null, groups: [], totals: { pdfs: 0, pages: 0, files: 0 },
        };
        const scanFailures = [];
        const failedUnitIds = new Set();
        const downloadFailures = [];
        const summary = [];
        let kind = "info";
        const buttonLabel = beginDownload(btn);

        function cancelled() { return _bulkCancel; }
        function progress(unitIndex, fraction) {
          progressBar.css("width",
            Math.max(2, Math.round(((unitIndex + fraction) / units.length) * 100)) + "%");
        }
        function reportScanFailure(unit, reason) {
          failedUnitIds.add(unit.id);
          scanFailures.push(unit.label + " · " + reason);
        }

        try {
          for (const [unitIndex, unit] of units.entries()) {
            if (cancelled()) break;
            const prefix = multiUnit ? "Unit " + (unitIndex + 1) + "/" + units.length + " (" + unit.label + "): " : "";
            statusDiv.text(prefix + "opening...");
            progress(unitIndex, 0);
            if (getActiveUnitId() !== unit.id) unit.el.click();
            const ready = await waitForUnitReady(unit.id, cancelled, multiUnit ? 80 : 50);
            if (ready === "cancelled") break;
            if (ready !== "ready") {
              reportScanFailure(unit, "Could not load unit");
              continue;
            }

            unitLabels[unit.id] = unit.label;
            const cachedUnit = cache[unit.id] || (cache[unit.id] = {});
            const scanTypes = types.filter(type => !cachedUnit[type.id] ||
              (scanOnly && getScanResults(cachedUnit, type.id).some(result => result.error)));
            if (scanTypes.length) {
              const collected = collectClasses(unit.id);
              if (!collected.subjectid) {
                reportScanFailure(unit, "Could not detect course content");
                continue;
              }
              const completed = await scanUnit(cachedUnit, collected, scanTypes, {
                retry: scanOnly,
                shouldCancel: cancelled,
                onProgress: function (step, count, cls, type) {
                  statusDiv.text(prefix + "scanning " + type.label + " " + step + "/" + count + ": " + cls.name);
                  progress(unitIndex, (step / count) * 0.3);
                },
              });
              if (!completed) break;
            }
            for (const failure of describeScanFailures(cachedUnit, types)) reportScanFailure(unit, failure);
            if (scanOnly) continue;

            const unitFolder = multiUnit ? "unit_" + unit.naming.number + "_" + unit.naming.abbreviation + "/" : "";
            for (const [typeIndex, type] of types.entries()) {
              if (cancelled()) break;
              const chosen = getSelectedItems(getScannedItems(cachedUnit, type.id));
              if (!chosen.length) continue;

              const folder = multiUnit || types.length > 1 ? unitFolder + type.label + "/" : "";
              const fileFolder = direct ? folder : folder + "files/";
              const baseName = getDownloadBaseName(subject, unit.naming, type.label);
              const result = await processItems(chosen, baseName, {
                originals,
                shouldCancel: cancelled,
                onProgress: function (step, count, item) {
                  statusDiv.text(prefix + "fetching " + type.label + " " + step + "/" + count + ": " + item.title);
                  progress(unitIndex, 0.3 + 0.7 * ((typeIndex + step / count) / types.length));
                },
              });
              if (cancelled()) break;
              for (const failure of result.failures) downloadFailures.push({ ...failure, baseName, fileFolder });
              await packResourceType(zip, result, folder, baseName, fileFolder, output);
            }
          }

          let zipBlob = null;
          if (!cancelled() && (output.totals.files || (!direct && output.totals.pdfs))) {
            statusDiv.text("Creating ZIP...");
            addMergeHelpers(zip, output.groups);
            zipBlob = await zip.generateAsync({ type: "blob" });
          }
          if (cancelled()) {
            summary.push("Cancelled. Nothing was downloaded.");
          } else {
            if (mode === "all") {
              scanRecovery = scanFailures.length ? { types, unitIds: failedUnitIds, details: scanFailures } : null;
            }
            if (!scanOnly) {
              downloadRecovery = downloadFailures.length ? { name: zipName, failures: downloadFailures } : null;
            }
            if (output.directPdf) {
              triggerDownload(new Blob([output.directPdf.bytes], { type: "application/pdf" }), output.directPdf.name);
            }
            if (zipBlob) triggerDownload(zipBlob, zipName + ".zip");
            if (output.totals.pdfs) {
              summary.push(output.totals.pdfs + " PDF(s) merged (" + output.totals.pages + " pages)");
            }
            if (output.totals.files) {
              summary.push(output.totals.files + " source file(s) zipped" +
                (output.groups.length ? " · PDF merge helper included" : "") + " · " + formatSize(zipBlob.size));
            }
            if (scanFailures.length) summary.push(scanFailures.length + " scan failure(s)");
            if (downloadFailures.length) summary.push(downloadFailures.length + " download failure(s)");
            if (!summary.length) summary.push(scanOnly ? "Failed scans retried successfully." : "No files selected or available.");
            if (scanFailures.length || downloadFailures.length) kind = "error";
            else if (scanOnly || zipBlob || output.directPdf) kind = "ok";
          }
        } catch (error) {
          console.error("[PESUClaw] Download failed:", error);
          summary.push("Could not finish · " + (error.message || String(error)));
          kind = "error";
        } finally {
          try {
            if (startUnitId && getActiveUnitId() !== startUnitId) {
              $startAnchor[0].click();
              await waitForUnitReady(startUnitId, () => false, 50);
            }
          } finally {
            endDownload(btn, buttonLabel);
            _lastActiveTab = getActiveUnitKey();
            renderOrFetch();
            setStatusLines(summary, kind);
          }
        }
      }

      // ─── Fetch & render ───
      // Type 8 returns a quiz form, including for rows whose MCQ count is misleading.
      async function scanMcqs(cls) {
        const html = await $.ajax({
          url: "/Academy/s/studentProfilePESUAdmin",
          dataType: "text",
          timeout: 20000,
          data: {
            controllerMode: 6403, actionType: 60, id: mcqType.id,
            selectedData: cls.subjectId, unitid: cls.id,
            coursecontentid: cls.unitId, classno: cls.classNo,
            menuId: 653, subType: 3,
          },
        });
        // Keep PESU scripts and form controls inert. Never submit a quiz.
        const template = document.createElement("template");
        template.innerHTML = html;
        const root = template.content;
        if (root.querySelector('input[type="password"]')) throw new Error("Sign in to PESU Academy");
        root.querySelectorAll("script,style").forEach(node => node.remove());
        const stems = root.querySelectorAll(".qstn-elem-set");
        if (!stems.length) {
          if (/no\s+mcqs?\s+content\s+to\s+display/i.test(root.textContent)) return [];
          throw new Error("Unrecognized MCQ response");
        }

        function readContent(node) {
          if (!node) throw new Error("Missing MCQ question or option");
          if (node.querySelector("img,svg,math,canvas,table,pre,sup,sub")) {
            // Store markup as data only. Build a safe copy at export time.
            return { markup: node.innerHTML };
          }
          node.querySelectorAll("br,p,div,li,tr").forEach(el => el.after("\n"));
          node.querySelectorAll("td,th").forEach(el => el.after("   "));
          const text = node.textContent.replace(/\u00a0/g, " ").trim()
            .replace(/[ \t]*\n\s*/g, "\n").replace(/\t/g, "    ");
          if (!text) throw new Error("Empty question or option");
          return text;
        }

        const questions = Array.from(stems, stem => {
          const prompt = readContent(stem.querySelector(".qstn-content"));
          const options = [];
          const answers = [];
          // Options are siblings of the question, in the same order as on the page.
          for (let row = stem.nextElementSibling; row && !row.matches(".qstn-elem-set"); row = row.nextElementSibling) {
            for (const input of row.querySelectorAll('input[type="radio"],input[type="checkbox"]')) {
              const letter = String.fromCharCode(65 + options.length);
              options.push(readContent(input.closest("label")));
              if (input.value === "true") answers.push(letter);
            }
          }
          if (options.length < 2) throw new Error("Incomplete MCQ options");
          return { prompt, options, answer: answers.join(", ") || "Unavailable" };
        });
        return [{ id: cls.id, title: cls.name, questions }];
      }

      function renderMcqs(unitKey, cachedUnit) {
        clearView();
        progressWrap.hide();
        const label = unitLabels[unitKey] || getActiveUnitText();
        titleDiv.text(label);
        const failures = describeScanFailures(cachedUnit, [mcqType]);
        const topics = getScanResults(cachedUnit, mcqType.id)
          .filter(result => !result.error).flatMap(result => result.items);
        const questions = topics.flatMap(topic => topic.questions);
        const missing = questions.filter(q => q.answer === "Unavailable").length;
        const summary = [questions.length + " questions across " + topics.length + " topics"];
        if (missing) summary.push(missing + " answers unavailable from PESU");
        if (failures.length) {
          summary.push("Incomplete scan. Retry failed topics before downloading.");
          contentArea.append(failureDetails("Retry failed topics", failures, () => fetchAndRender("retry")));
        }
        setStatusLines(summary, failures.length ? "error" : "ok");
        for (const topic of topics) {
          contentArea.append($('<div class="pesu-mcq-topic"></div>')
            .append($("<span></span>").text(topic.title))
            .append($("<strong></strong>").text(topic.questions.length + " MCQs")));
        }
        if (failures.length) return;
        if (!topics.length) {
          showEmpty("No MCQs in this unit", "Try another unit or rescan later.");
          return;
        }
        const button = makeBtn("pesu-btn-primary", "download", "Download MCQs + answer key (PDF)");
        actionsArea.append($('<div class="pesu-btn-row"></div>').append(button)).show();
        button.on("click", async function () {
          if (getActiveUnitKey() !== unitKey) return fetchAndRender();
          const subject = getCourseAbbreviation();
          const filename = getDownloadBaseName(subject, getUnitDownloadInfo(getActiveUnitAnchor()), "MCQs");
          button.prop("disabled", true);
          setBtnLabel(button, "Creating PDF…");
          try {
            const bytes = await createMcqPdf(subject + " / " + label, topics);
            if (button[0].isConnected && getActiveUnitKey() === unitKey) {
              triggerDownload(new Blob([bytes], { type: "application/pdf" }), filename + ".pdf");
              setStatusLines(summary, "ok");
            }
          } catch (error) {
            if (button[0].isConnected) setStatus("PDF failed · " + error.message, "error");
          } finally {
            button.prop("disabled", false);
            setBtnLabel(button, "Download MCQs + answer key (PDF)");
          }
        });
      }

      // SVG image mode disables scripting. Only embed self-contained images in
      // the printable fragment, so the browser can safely read the final canvas.
      async function decodeMcqImage(src) {
        const image = new Image();
        let timer;
        try {
          await new Promise((resolve, reject) => {
            timer = setTimeout(reject, 20000);
            image.onload = resolve;
            image.onerror = reject;
            image.src = src;
          });
        } catch {
          throw new Error("Could not decode the diagram. Check your PESU session and retry.");
        } finally {
          clearTimeout(timer);
          image.onload = image.onerror = null;
        }
        return image;
      }

      async function loadMcqImage(node) {
        let src;
        if (node.localName === "svg") {
          src = "data:image/svg+xml;charset=utf-8," +
            encodeURIComponent(new XMLSerializer().serializeToString(node));
        } else {
          src = node.getAttribute("data-src") || node.getAttribute("src");
          if (!src) throw new Error("Diagram has no image source");
          const url = new URL(src, document.baseURI);
          if (url.protocol !== "data:") {
            if (url.protocol !== "https:" || !/(^|\.)pesuacademy\.com$/i.test(url.hostname)) {
              throw new Error("Diagram outside PESU Academy");
            }
            const response = await fetch(url, {
              credentials: "same-origin", signal: AbortSignal.timeout(20000),
            });
            if (!response.ok) throw new Error("Diagram request failed (HTTP " + response.status + ")");
            const blob = await response.blob();
            src = await new Promise((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => resolve(reader.result);
              reader.onerror = () => reject(reader.error);
              reader.readAsDataURL(blob);
            });
          }
        }
        const image = await decodeMcqImage(src);
        const requested = node.style.width || node.getAttribute("width");
        if (/^\d+(px|%)?$/.test(requested)) {
          image.style.width = /^\d+$/.test(requested) ? requested + "px" : requested;
        }
        image.style.maxWidth = "100%";
        image.style.height = "auto";
        image.style.verticalAlign = "middle";
        return image;
      }

      async function renderMcqBlock(markup, width, bold) {
        const template = document.createElement("template");
        template.innerHTML = markup;
        // Never attach server HTML to the page. Copy only layout elements,
        // MathML and numeric table spans. Ignore event handlers and page CSS.
        const tags = new Set("p div span br b strong i em u sup sub pre code ol ul li table tbody thead tfoot tr td th".split(" "));
        const mathTags = new Set("math mrow mi mn mo mtext mspace ms mfrac msqrt mroot mstyle mpadded mphantom msub msup msubsup munder mover munderover mmultiscripts mprescripts none mtable mtr mtd semantics".split(" "));
        async function copyChildren(source, parent) {
          for (const child of source.childNodes) {
            if (child.nodeType === Node.TEXT_NODE) {
              parent.append(child.data);
              continue;
            }
            if (child.nodeType !== Node.ELEMENT_NODE) continue;
            const tag = child.localName;
            if (["script", "style", "input", "annotation", "annotation-xml"].includes(tag)) continue;
            if (tag === "img" || tag === "svg") {
              parent.append(await loadMcqImage(child));
              continue;
            }
            if (tag === "canvas" && !child.querySelector("img,svg")) {
              throw new Error("Interactive canvas has no printable image");
            }
            const math = mathTags.has(tag);
            if (!math && !tags.has(tag)) {
              await copyChildren(child, parent);
              continue;
            }
            const el = math ? document.createElementNS("http://www.w3.org/1998/Math/MathML", tag)
              : document.createElement(tag);
            if (tag === "td" || tag === "th") {
              el.colSpan = child.colSpan;
              el.rowSpan = child.rowSpan;
              el.style.cssText = "padding:3px 6px;border:1px solid #8294a1";
            }
            if (tag === "table") el.style.cssText = "border-collapse:collapse;max-width:100%";
            if (tag === "pre") el.style.whiteSpace = "pre-wrap";
            if (tag === "p" || tag === "pre") el.style.margin = "2px 0";
            if (tag === "math" && child.getAttribute("display") === "block") el.setAttribute("display", "block");
            await copyChildren(child, el);
            parent.append(el);
          }
        }

        const block = document.createElement("div");
        block.style.cssText = "all:initial;display:block;overflow-wrap:anywhere;color:#142945;" +
          "font:15px/1.35 Arial,sans-serif;padding:3px;width:" + Math.floor(width / 0.75 - 6) + "px";
        if (bold) block.style.fontWeight = "bold";
        await copyChildren(template.content, block);
        const host = document.createElement("div");
        host.style.cssText = "position:fixed;left:-10000px;top:0;pointer-events:none";
        host.attachShadow({ mode: "closed" }).append(block);
        document.body.append(host);
        let w, h;
        try {
          w = block.scrollWidth;
          h = block.scrollHeight;
        } finally {
          host.remove();
        }
        if (!w || h <= 6) throw new Error("Empty diagram or formula");
        const scale = Math.min(3, 3000 / w, 4000 / h);
        const canvas = document.createElement("canvas");
        canvas.width = Math.ceil(w * scale);
        canvas.height = Math.ceil(h * scale);
        const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + canvas.width +
          '" height="' + canvas.height + '" viewBox="0 0 ' + w + ' ' + h +
          '"><foreignObject width="100%" height="100%">' +
          new XMLSerializer().serializeToString(block) + '</foreignObject></svg>';
        const image = await decodeMcqImage("data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg));
        canvas.getContext("2d").drawImage(image, 0, 0);
        const ratio = Math.min(width / w, 640 / h);
        return { png: canvas.toDataURL(), width: w * ratio, height: h * ratio };
      }

      async function createMcqPdf(title, topics) {
        const pdf = await PDFLib.PDFDocument.create();
        pdf.setTitle(title + " - MCQs and answer key");
        const regular = await pdf.embedFont(PDFLib.StandardFonts.Helvetica);
        const bold = await pdf.embedFont(PDFLib.StandardFonts.HelveticaBold);
        const ink = PDFLib.rgb(0.08, 0.16, 0.27);
        const teal = PDFLib.rgb(0, 0.4, 0.4);
        const margin = 42;
        const width = 595 - 2 * margin;
        let page, y;

        // Standard PDF fonts lack many mathematical symbols. Rasterize just
        // those lines with the browser's fonts, keeping other text searchable.
        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d");
        const supported = new Set(regular.getCharacterSet());
        const canEncode = text => Array.from(text).every(c => supported.has(c.codePointAt(0)));
        function measure(text, font, size) {
          if (canEncode(text)) return font.widthOfTextAtSize(text, size);
          ctx.font = size + "px sans-serif";
          return ctx.measureText(text).width;
        }

        function lines(text, indent = 0, font = regular, size = 11) {
          const result = [];
          const fits = value => measure(value, font, size) <= width - indent;
          for (const paragraph of text.split("\n")) {
            let line = "";
            for (const word of paragraph.split(/(\s+)/)) {
              if (!fits(line + word)) {
                if (line.trim()) result.push(line.trimEnd());
                line = "";
                if (!word.trim()) continue;
              }
              if (fits(word)) line += word;
              else for (const c of word) {
                if (!fits(line + c)) {
                  result.push(line);
                  line = "";
                }
                line += c;
              }
            }
            if (line.trim()) result.push(line.trimEnd());
          }
          return result.map(text => ({ text, indent, font, size, height: size + 4 }));
        }

        async function contentRows(prefix, content, indent, font) {
          if (typeof content === "string") return lines(prefix + " " + content, indent, font);
          const offset = font.widthOfTextAtSize(prefix, 11) + 5;
          const block = await renderMcqBlock(content.markup, width - indent - offset, font === bold);
          return [{
            text: prefix, indent, font, size: 11, offset, block,
            height: Math.max(15, block.height + 5),
          }];
        }

        function newPage() {
          page = pdf.addPage([595, 842]);
          y = 793;
          page.drawText("PESUClaw   /   MCQs                                      " + pdf.getPageCount(), {
            x: margin, y: 24, size: 9, font: regular, color: teal,
          });
        }

        async function draw(rows) {
          for (const { text, indent, font, size, height, block, offset } of rows) {
            if (y - height < 33) newPage();
            const x = margin + indent;
            if (block) {
              const image = await pdf.embedPng(block.png);
              page.drawImage(image, {
                x: x + offset, y: y + 10 - block.height, width: block.width, height: block.height,
              });
            }
            if (canEncode(text)) {
              page.drawText(text, { x, y, font, size, color: font === bold ? teal : ink });
            } else {
              canvas.width = Math.ceil((width - indent) * 3);
              canvas.height = (size + 5) * 3;
              ctx.scale(3, 3);
              ctx.font = size + "px sans-serif";
              ctx.fillStyle = "#142945";
              ctx.fillText(text, 0, size + 1, width - indent);
              const image = await pdf.embedPng(canvas.toDataURL());
              page.drawImage(image, { x, y: y - 4, width: width - indent, height: size + 5 });
            }
            y -= height;
          }
        }

        let number = 0;
        const key = [];
        for (const topic of topics) {
          newPage();
          await draw(lines(title, 0, bold, 10));
          await draw(lines(topic.title, 0, bold, 16));
          y -= 10;
          const entries = [];
          for (const question of topic.questions) {
            entries.push(++number + ". " + question.answer);
            try {
              const rows = await contentRows("Q" + number + ".", question.prompt, 0, bold);
              for (const [index, option] of question.options.entries()) {
                rows.push(...await contentRows(String.fromCharCode(65 + index) + ".", option, 18, regular));
              }
              const height = rows.reduce((total, row) => total + row.height, 0);
              if (height <= 760 && y - height < 33) newPage();
              await draw(rows);
            } catch (error) {
              throw new Error(topic.title + " · Q" + number + " · " + error.message);
            }
            y -= 13;
          }
          key.push({ title: topic.title, entries });
        }
        newPage();
        await draw(lines("Answer key", 0, bold, 18));
        await draw(lines(title));
        for (const group of key) {
          if (y < 105) newPage();
          y -= 14;
          await draw(lines(group.title, 0, bold, 13));
          for (let i = 0; i < group.entries.length; i += 5) {
            await draw(lines(group.entries.slice(i, i + 5).join("          ")));
          }
        }
        return pdf.save();
      }

      function getResourceKey(item) {
        return (item.isSlideUrl ? "u:" : "d:") + item.id;
      }

      // Scans one class row for downloadable resources of one type.
      // Returns a de-duplicated array of items; throws if the request fails.
      async function scanClassForType(subjectid, cls, typeId, typeLabel) {
        if (typeId === mcqType.id) return scanMcqs(cls);
        var found = [];
        var response = await $.get("/Academy/s/studentProfilePESUAdmin", {
          url: "studentProfilePESUAdmin",
          controllerMode: "6403",
          actionType: "60",
          selectedData: subjectid,
          id: typeId,
          unitid: cls.id,
        });
        if (response == null) return found;
        if (typeof response === "string") {
          var $html = $("<div>").html(response);
          if ($html.find('input[type="password"]').length) throw new Error("PESU Academy sign-in required");
          // Preserve the page order even when different patterns discover adjacent files.
          const sourceOrder = new Map();
          $html.find("[onclick], a[href], source[src], video[src], iframe[src]").each(function (index) {
            sourceOrder.set(this, index);
          });
          var itemsBefore = found.length;
          // Pattern 1: onclick with downloadcoursedoc('id')
          $html
            .find('[onclick*="downloadcoursedoc"]')
            .each(function () {
              var onclick = $(this).attr("onclick") || "";
              var m = onclick.match(/downloadcoursedoc\('([^']+)'\)/);
              if (m) {
                found.push({
                  order: sourceOrder.get(this),
                  title: $(this).text().trim() || cls.name,
                  id: m[1],
                  className: cls.name,
                  typeId: typeId,
                });
              }
            });
          // Pattern 2: onclick with downloadslidecoursedoc / loadIframe
          $html
            .find('[onclick*="downloadslidecoursedoc"]')
            .each(function () {
              var onclick = $(this).attr("onclick") || "";
              var m = onclick.match(/loadIframe\('([^']+)'/);
              if (m) {
                var slideUrl = m[1].split("#")[0];
                found.push({
                  order: sourceOrder.get(this),
                  title: $(this).text().trim() || cls.name,
                  id: slideUrl,
                  className: cls.name,
                  isSlideUrl: true,
                  typeId: typeId,
                });
              }
            });
          // Pattern 3: <a> tags with href containing downloadcoursedoc
          $html.find('a[href*="downloadcoursedoc"]').each(function () {
            var href = $(this).attr("href") || "";
            var m = href.match(/downloadcoursedoc\/([^/?#]+)/);
            if (m) {
              found.push({
                order: sourceOrder.get(this),
                title: $(this).text().trim() || cls.name,
                id: m[1],
                className: cls.name,
                typeId: typeId,
              });
            }
          });
          // Pattern 4: any onclick with download-related function calls (broad catch)
          $html.find("[onclick]").each(function () {
            var onclick = $(this).attr("onclick") || "";
            if (
              onclick.includes("downloadcoursedoc") ||
              onclick.includes("downloadslidecoursedoc")
            )
              return;
            var patterns = [
              /download[A-Za-z]*\('([^']+)'\)/,
              /downloadDoc\('([^']+)'\)/,
              /downloadFile\('([^']+)'\)/,
            ];
            for (var pi = 0; pi < patterns.length; pi++) {
              var m = onclick.match(patterns[pi]);
              if (m) {
                found.push({
                  order: sourceOrder.get(this),
                  title: $(this).text().trim() || cls.name,
                  id: m[1],
                  className: cls.name,
                  typeId: typeId,
                });
                break;
              }
            }
          });
          // Pattern 5: <a> tags with href containing referenceMeterials (PESU's spelling)
          $html.find('a[href*="referenceMeterials"]').each(function () {
            var href = $(this).attr("href") || "";
            var m = href.match(/referenceMeterials\/[^/]+\/([^/?#]+)/);
            if (m) {
              found.push({
                order: sourceOrder.get(this),
                title: $(this).text().trim() || cls.name,
                id: m[1],
                className: cls.name,
                typeId: typeId,
              });
            }
          });
          // Pattern 6: video <source> tags (for QA/QB video content)
          $html.find("source[src], video[src]").each(function () {
            var src = $(this).attr("src") || "";
            if (src) {
              found.push({
                order: sourceOrder.get(this),
                title: cls.name,
                id: src,
                className: cls.name,
                isSlideUrl: true,
                typeId: typeId,
              });
            }
          });
          // Pattern 7: video URLs in JavaScript (e.g. var videoSrc = '...')
          var videoMatches = response.match(
            /(?:src|videoSrc|videoUrl|source)\s*[:=]\s*['"]([^'"]+\.(?:mp4|webm|ogg|m3u8)[^'"]*)['"]/gi,
          );
          if (videoMatches) {
            videoMatches.forEach(function (vm) {
              var m2 = vm.match(/['"]([^'"]+)['"]\s*$/);
              if (m2) {
                found.push({
                  title: cls.name,
                  id: m2[1],
                  className: cls.name,
                  isSlideUrl: true,
                  typeId: typeId,
                });
              }
            });
          }
          // Pattern 8: iframe src URLs
          $html.find("iframe[src]").each(function () {
            var src = $(this).attr("src") || "";
            if (src && src.length > 5) {
              found.push({
                order: sourceOrder.get(this),
                title: cls.name,
                id: src,
                className: cls.name,
                isSlideUrl: true,
                typeId: typeId,
              });
            }
          });
          var itemsFound = found.length - itemsBefore;
          if (itemsFound > 0) {
            console.log(
              "[PESUClaw] Found " +
                itemsFound +
                " items for " +
                typeLabel +
                " class=" +
                cls.name +
                " (classId=" +
                cls.id +
                "). IDs: " +
                found
                  .slice(itemsBefore)
                  .map(function (it) {
                    return it.id;
                  })
                  .join(", "),
            );
          } else if (response.length > 100) {
            console.log(
              "[PESUClaw] DEBUG: No items for " +
                typeLabel +
                " class=" +
                cls.name +
                " (classId=" +
                cls.id +
                "). Response length=" +
                response.length +
                ". First 2000 chars:",
              response.substring(0, 2000),
            );
          }
        } else {
          throw new Error("Unexpected scan response from PESU Academy");
        }
        var seenKeys = new Set();
        return found.filter(function (it) {
          var key = getResourceKey(it);
          if (seenKeys.has(key)) return false;
          seenKeys.add(key);
          return true;
        }).sort(function (a, b) {
          return (a.order ?? Number.MAX_SAFE_INTEGER) - (b.order ?? Number.MAX_SAFE_INTEGER);
        });
      }

      async function fetchAndRender(mode) {
        if (_bulkRunning) return;
        const version = ++_fetchVersion;
        function cancelled() { return version !== _fetchVersion; }

        const unitKey = getActiveUnitKey();
        const cachedUnit = cache[unitKey] || (cache[unitKey] = {});
        const retry = mode === "retry";
        const types = (mcqView ? [mcqType] : getSelectedTypeObjs()).filter(type => {
          if (retry) return getScanResults(cachedUnit, type.id).some(result => result.error);
          return mode === true || !cachedUnit[type.id];
        });
        if (!types.length) {
          _fetching = false;
          refetchBtn.prop("disabled", false);
          if (mcqView) renderMcqs(unitKey, cachedUnit);
          else renderItems(unitKey, cachedUnit, true);
          return;
        }

        _fetching = true;
        refetchBtn.prop("disabled", true);
        titleDiv.text(unitLabels[unitKey] || getActiveUnitText());
        setStatus(retry ? "Retrying failed scans..." : "Detecting course content...", "loading");
        clearView();
        showSkeleton();
        progressWrap.show();
        progressBar.css("width", "20%");

        try {
          const $anchor = getActiveUnitAnchor();
          const unitId = parseUnitId($anchor);
          if (!unitId) throw new Error("Could not determine active PESU unit");
          unitLabels[unitKey] = getUnitLabel($anchor) || getActiveUnitText();
          const ready = await waitForUnitReady(unitId, cancelled, 50);
          if (ready === "cancelled" || cancelled()) return;
          if (ready !== "ready") throw new Error("PESU course content did not update for this unit");

          const collected = collectClasses(unitId);
          if (!collected.subjectid) throw new Error("Could not determine subject ID from active unit content");
          const completed = await scanUnit(cachedUnit, collected, types, {
            retry,
            shouldCancel: cancelled,
            onProgress: function (step, count, cls, type) {
              progressBar.css("width", 25 + Math.round((step / count) * 70) + "%");
              statusDiv.text("Scanning " + type.label + " " + step + "/" + count + " · " + cls.name);
            },
          });
          if (completed && !cancelled()) {
            if (mcqView) renderMcqs(unitKey, cachedUnit);
            else renderItems(unitKey, cachedUnit, false);
          }
        } catch (error) {
          if (cancelled()) return;
          console.error("[PESUClaw] Scan failed:", error);
          contentArea.empty();
          setStatus("Could not load this unit", "error");
          showEmpty("Something went wrong", error.message || String(error), { error: true, retry: true });
        } finally {
          if (!cancelled()) {
            _fetching = false;
            refetchBtn.prop("disabled", false);
            progressWrap.hide();
          }
        }
      }

      // ─── Refetch ───
      refetchBtn.on("click", function () {
        fetchAndRender(true);
      });

      // ─── Tab change observer ───
      var _lastActiveTab = getActiveUnitKey();
      var tabContainer = document.querySelector("#courselistunit");
      if (tabContainer) {
        var observer = new MutationObserver(function () {
          var newTab = getActiveUnitKey();
          if (newTab && newTab !== _lastActiveTab) {
            console.log("[PESUClaw] Tab: " + _lastActiveTab + " -> " + newTab);
            _lastActiveTab = newTab;
            if (_bulkRunning) return; // tabs are being switched by PESUClaw itself
            if (container.is(":visible")) {
              navBtn.addClass("active");
              fetchAndRender();
            }
          }
        });
        observer.observe(tabContainer, {
          subtree: true,
          attributes: true,
          attributeFilter: ["class"],
        });
      }

      console.log("[PESUClaw] Ready");

      // ─── Helpers ───
      function matchUnit(units, text) {
        var unit = null;
        for (var j = 0; j < units.length; j++) {
          var u = units[j];
          if (
            text.includes(u.name) ||
            u.name.includes(text) ||
            text.toLowerCase() === u.name.toLowerCase()
          ) {
            unit = u;
            break;
          }
        }
        if (!unit) {
          var words = text.toLowerCase().split(/\s+/);
          var best = 0;
          for (var k = 0; k < units.length; k++) {
            var uw = units[k].name.toLowerCase().split(/\s+/);
            var score = words.filter(function (w) {
              return uw.some(function (u2) {
                return u2.includes(w) || w.includes(u2);
              });
            }).length;
            if (score > best) {
              best = score;
              unit = units[k];
            }
          }
        }
        if (!unit && units.length > 0) unit = units[0];
        return unit;
      }

      function triggerDownload(blob, filename) {
        var a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(function () {
          URL.revokeObjectURL(a.href);
        }, 10000);
      }

      function formatSize(bytes) {
        return bytes > 1024 * 1024
          ? (bytes / (1024 * 1024)).toFixed(1) + " MB"
          : (bytes / 1024).toFixed(0) + " KB";
      }
    }); // end waitForJQuery
  } // end inject

  // ─── Start ───
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
