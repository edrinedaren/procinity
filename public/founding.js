/* Procinity Founding Membership — self-contained premium membership experience */
(function () {
  "use strict";

  if (window._pxFoundingInit) return;
  window._pxFoundingInit = true;

  var DISMISS_KEY = "px_founding_dismissed_v1";
  var AUTO_DELAY_MS = 7000;
  var STYLE_ID = "pxFoundingStyles";
  var OVERLAY_ID = "pxFoundingModal";

  var state = {
    status: null,
    loading: false,
    error: "",
    open: false,
    checkingOut: false,
    verifying: false,
    actionError: "",
    actionNotice: "",
    requiredConfig: null,
    autoScheduled: false,
    lastOpenerFocus: null,
    escapeBound: false,
  };

  function escHtml(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function lsGet(k) {
    try { return localStorage.getItem(k); } catch (e) { return null; }
  }
  function lsSet(k, v) {
    try { localStorage.setItem(k, v); } catch (e) {}
  }

  function safeCheckoutUrl(raw) {
    var s = String(raw || "").trim();
    if (!s) return "";
    try {
      var u = new URL(s);
      if (u.protocol === "https:") return u.toString();
      if (u.protocol === "http:" && (u.hostname === "localhost" || u.hostname === "127.0.0.1")) {
        return u.toString();
      }
    } catch (e) {}
    return "";
  }

  function fmtDate(ts) {
    var n = Number(ts);
    if (!Number.isFinite(n) || n <= 0) return "";
    try {
      return new Date(n).toLocaleDateString(undefined, {
        year: "numeric",
        month: "long",
        day: "numeric",
      });
    } catch (e) {
      return "";
    }
  }

  function isCurrentUserFounding() {
    if (state.status && state.status.user_membership && state.status.user_membership.is_founding_member) {
      return true;
    }
    return !!(window.PX && PX.u && (PX.u.is_founding_member === true || PX.u.is_founding_member === 1));
  }

  function currentUserMemberNumber() {
    if (state.status && state.status.user_membership && state.status.user_membership.member_number) {
      return Number(state.status.user_membership.member_number);
    }
    if (window.PX && PX.u && Number(PX.u.founding_member_number) > 0) {
      return Number(PX.u.founding_member_number);
    }
    return null;
  }

  function injectStyles() {
    if (document.getElementById(STYLE_ID)) return;
    var st = document.createElement("style");
    st.id = STYLE_ID;
    st.textContent = [
      "@keyframes pxfFadeIn{from{opacity:0}to{opacity:1}}",
      "@keyframes pxfPanelIn{from{opacity:0;transform:translateY(14px) scale(0.985)}to{opacity:1;transform:translateY(0) scale(1)}}",
      "#" + OVERLAY_ID + "{--pxf-surf:#121214;--pxf-hover:rgba(255,255,255,0.08);--pxf-sec-bd:#4a4a4f;--pxf-err:#ef4444;--pxf-err-bg:rgba(239,68,68,0.10);--pxf-badge-bg:rgba(46,255,185,0.08);--pxf-badge-bd:rgba(46,255,185,0.34);position:fixed;inset:0;z-index:1200;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(0,0,0,0.78);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);box-sizing:border-box;animation:pxfFadeIn 220ms cubic-bezier(0.16,1,0.3,1) both;font-family:'Inter Tight',system-ui,-apple-system,'Segoe UI',sans-serif;color:var(--tx);}",
      "html[data-theme='light'] #" + OVERLAY_ID + "{--pxf-surf:#f5f5f7;--pxf-hover:rgba(0,0,0,0.06);--pxf-sec-bd:#d4d4d8;--pxf-err:#dc2626;--pxf-err-bg:rgba(220,38,38,0.08);--pxf-badge-bg:rgba(0,163,122,0.08);--pxf-badge-bd:rgba(0,163,122,0.32);background:rgba(0,0,0,0.45);}",
      ".pxf-panel{position:relative;width:100%;max-width:520px;max-height:calc(100dvh - 32px);overflow-y:auto;-webkit-overflow-scrolling:touch;background:var(--card);color:var(--tx);border:1px solid var(--bd);border-radius:14px;box-shadow:0 24px 64px rgba(0,0,0,0.75);box-sizing:border-box;animation:pxfPanelIn 300ms cubic-bezier(0.16,1,0.3,1) both;}",
      "html[data-theme='light'] .pxf-panel{box-shadow:0 24px 64px rgba(0,0,0,0.20);}",
      ".pxf-panel::before{content:'';position:absolute;top:0;left:24px;right:24px;height:1px;background:linear-gradient(90deg,transparent,var(--act),transparent);opacity:0.55;pointer-events:none;}",
      ".pxf-inner{padding:28px 28px 24px;}",
      ".pxf-top{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;}",
      ".pxf-kicker{font-size:11px;font-weight:600;letter-spacing:0.12em;color:var(--act);line-height:1.4;padding-top:10px;}",
      ".pxf-close{flex:none;width:40px;height:40px;margin:-8px -10px 0 0;border:0;border-radius:10px;background:transparent;color:var(--mu);display:inline-flex;align-items:center;justify-content:center;cursor:pointer;transition:color 150ms ease,background-color 150ms ease;}",
      ".pxf-close:hover{color:var(--tx);background:var(--pxf-hover);}",
      ".pxf-close:focus-visible,.pxf-cta:focus-visible,.pxf-dismiss:focus-visible,.pxf-link-btn:focus-visible{outline:2px solid var(--act);outline-offset:2px;}",
      ".pxf-title{margin:12px 0 0;font-size:clamp(24px,5.2vw,30px);font-weight:700;letter-spacing:-0.025em;line-height:1.16;color:var(--tx);text-wrap:balance;}",
      ".pxf-sub{margin:14px 0 0;font-size:14.5px;line-height:1.58;color:var(--mu);letter-spacing:0.005em;}",
      ".pxf-benefits{margin:24px 0 0;border-top:1px solid var(--bd);}",
      ".pxf-benefit{display:flex;align-items:flex-start;gap:14px;padding:16px 0;border-bottom:1px solid var(--bd);}",
      ".pxf-b-icon{flex:none;width:20px;height:20px;margin-top:2px;color:var(--act);}",
      ".pxf-b-title{font-size:14.5px;font-weight:600;color:var(--tx);letter-spacing:-0.005em;line-height:1.3;}",
      ".pxf-b-desc{margin:4px 0 0;font-size:13.25px;line-height:1.52;color:var(--mu);}",
      ".pxf-price-block{margin:22px 0 0;padding:16px 0 0;display:flex;flex-direction:column;gap:8px;}",
      ".pxf-price-row{display:flex;align-items:baseline;justify-content:space-between;flex-wrap:wrap;gap:8px 16px;}",
      ".pxf-price-main{display:flex;align-items:baseline;gap:8px;font-variant-numeric:tabular-nums;}",
      ".pxf-price-amount{font-size:32px;font-weight:700;letter-spacing:-0.03em;color:var(--tx);line-height:1;}",
      ".pxf-price-cur{font-size:14px;font-weight:600;color:var(--mu);letter-spacing:0.04em;}",
      ".pxf-avail{font-size:13px;font-weight:600;color:var(--act);font-variant-numeric:tabular-nums;white-space:nowrap;}",
      ".pxf-avail-muted{font-size:13px;font-weight:500;color:var(--mu);font-variant-numeric:tabular-nums;}",
      ".pxf-price-note{font-size:13px;line-height:1.5;color:var(--mu);margin:0;}",
      ".pxf-track{width:100%;height:2px;background:var(--bd);border-radius:2px;overflow:hidden;margin-top:4px;}",
      ".pxf-track-fill{height:100%;background:var(--act);transition:transform 300ms cubic-bezier(0.16,1,0.3,1);transform-origin:left center;}",
      ".pxf-feedback{margin:14px 0 0;padding:12px 14px;border-radius:10px;border:1px solid var(--bd);border-left:3px solid var(--act);background:var(--pxf-surf);font-size:13px;line-height:1.5;color:var(--tx);}",
      ".pxf-feedback.err{border-left-color:var(--pxf-err);background:var(--pxf-err-bg);color:var(--tx);}",
      ".pxf-feedback-note{margin-top:6px;font-size:12px;color:var(--mu);}",
      ".pxf-actions{margin:20px 0 0;display:flex;flex-direction:column;gap:8px;}",
      ".pxf-cta{width:100%;min-height:48px;padding:12px 20px;border:0;border-radius:10px;background:var(--ac);color:#111;font-family:inherit;font-size:15px;font-weight:600;letter-spacing:0.005em;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:8px;transition:filter 160ms ease,background-color 160ms ease,opacity 160ms ease;}",
      "html[data-theme='light'] .pxf-cta{color:#fff;}",
      ".pxf-cta:hover:not(:disabled){filter:brightness(0.92);}",
      ".pxf-cta:disabled{opacity:0.58;cursor:not-allowed;}",
      ".pxf-cta.secondary{background:var(--card);border:1px solid var(--pxf-sec-bd);color:var(--tx);}",
      "html[data-theme='light'] .pxf-cta.secondary{color:var(--tx);}",
      ".pxf-cta.secondary:hover:not(:disabled){filter:none;background:var(--pxf-hover);}",
      ".pxf-dismiss{width:100%;min-height:42px;padding:8px 14px;border:0;border-radius:10px;background:transparent;color:var(--mu);font-family:inherit;font-size:13.5px;font-weight:500;cursor:pointer;transition:color 150ms ease;}",
      ".pxf-dismiss:hover{color:var(--tx);}",
      ".pxf-link-btn{border:0;background:none;color:var(--act);font-family:inherit;font-size:12.5px;font-weight:600;padding:0;cursor:pointer;text-decoration:underline;text-underline-offset:3px;}",
      ".pxf-confirm-box{margin:20px 0 0;padding:6px 0;border-top:1px solid var(--bd);border-bottom:1px solid var(--bd);display:grid;}",
      ".pxf-kv{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 0;font-size:13.5px;border-bottom:1px solid var(--bd);}",
      ".pxf-kv:last-child{border-bottom:0;}",
      ".pxf-kv-k{color:var(--mu);}",
      ".pxf-kv-v{color:var(--tx);font-weight:600;font-variant-numeric:tabular-nums;text-align:right;overflow-wrap:anywhere;}",
      ".pxf-badge{display:inline-flex;align-items:center;gap:5px;font-size:11.5px;font-weight:600;letter-spacing:0.015em;color:var(--tx);background:var(--pxf-badge-bg,rgba(46,255,185,0.08));border:1px solid var(--pxf-badge-bd,rgba(46,255,185,0.34));border-radius:6px;padding:2px 7px;line-height:1.35;white-space:nowrap;vertical-align:middle;font-variant-numeric:tabular-nums;}",
      "html[data-theme='light'] .pxf-badge{background:rgba(0,163,122,0.08);border-color:rgba(0,163,122,0.32);color:var(--tx);}",
      ".pxf-badge svg{flex:none;color:var(--act);}",
      ".pxf-badge-inline{display:inline-flex;align-items:center;gap:5px;font-size:12px;font-weight:600;color:var(--act);letter-spacing:0.01em;white-space:nowrap;font-variant-numeric:tabular-nums;}",
      ".pxf-badge-inline svg{flex:none;color:var(--act);}",
      "html[data-font='system'] #" + OVERLAY_ID + "{font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;}",
      "@media (max-width:480px){",
      "  #" + OVERLAY_ID + "{padding:12px 0 0;align-items:flex-end;}",
      "  .pxf-panel{max-height:calc(100dvh - 16px);border-bottom:0;border-left:0;border-right:0;border-radius:18px 18px 0 0;}",
      "  .pxf-inner{padding:22px 18px calc(20px + env(safe-area-inset-bottom,0px));}",
      "  .pxf-title{font-size:23px;}",
      "  .pxf-sub{font-size:14px;}",
      "  .pxf-benefit{padding:14px 0;gap:12px;}",
      "  .pxf-price-amount{font-size:29px;}",
      "  .pxf-close{width:44px;height:44px;margin:-10px -10px 0 0;}",
      "  .pxf-cta{min-height:48px;}",
      "}",
      "@media (prefers-reduced-motion:reduce){",
      "  #" + OVERLAY_ID + ",.pxf-panel{animation:none !important;}",
      "  .pxf-close,.pxf-cta,.pxf-dismiss,.pxf-track-fill{transition:none !important;}",
      "}"
    ].join("\n");
    document.head.appendChild(st);
  }

  function svgCrest(size) {
    var s = Number(size) || 12;
    return '<svg viewBox="0 0 24 24" width="' + s + '" height="' + s + '" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l7.5 4.2v6.1c0 4.2-3.2 7.2-7.5 8.4-4.3-1.2-7.5-4.2-7.5-8.4V7.2L12 3z"/><path d="M9.2 12.1l2 2 3.8-4"/></svg>';
  }

  // Subtle Founding Member profile badge — renders ONLY for confirmed founding members
  window.foundingBadgeHTML = function (userObj, opts) {
    if (!userObj) return "";
    var isFounding = userObj.is_founding_member === true || userObj.is_founding_member === 1;
    if (!isFounding) return "";
    injectStyles();
    var num = Number(userObj.founding_member_number || 0);
    var label = num > 0 ? "Founding Member #" + num : "Founding Member";
    var cls = opts && opts.inline ? "pxf-badge-inline" : "pxf-badge";
    return '<span class="' + cls + '" data-px-founding-badge="1" title="Verified Procinity Founding Member">' + svgCrest(12) + '<span>' + escHtml(label) + '</span></span>';
  };

  function isOverlayObstructing() {
    var blockingIds = [
      "pxGate",
      "pxSheet",
      "profilePage",
      "accountPage",
      "profileSettingsPage",
      "msgPage",
      "walletPinModal",
      "walletConfirmModal",
      "walletOtpModal",
      "walletReceiptModal",
    ];
    for (var i = 0; i < blockingIds.length; i++) {
      var el = document.getElementById(blockingIds[i]);
      if (el && el.offsetParent !== null) return true;
    }
    var m = document.getElementById("modal");
    if (m && (m.classList.contains("on") || getComputedStyle(m).display !== "none")) {
      return true;
    }
    var ae = document.activeElement;
    if (ae && (ae.tagName === "INPUT" || ae.tagName === "TEXTAREA" || ae.tagName === "SELECT" || ae.isContentEditable)) {
      return true;
    }
    return false;
  }

  function fetchStatus(force) {
    if (state.loading && !force) return Promise.resolve(state.status);
    state.loading = true;
    state.error = "";
    return fetch("/api/founding/status", {
      method: "GET",
      credentials: "include",
      cache: "no-store",
      headers: { Accept: "application/json" },
    })
      .then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (d) {
          return { ok: r.ok, status: r.status, d: d };
        });
      })
      .then(function (res) {
        state.loading = false;
        if (!res.ok || !res.d || res.d.ok === false) {
          state.error = (res.d && res.d.error) || "Unable to load live availability.";
          if (state.open) renderModalContent();
          return null;
        }
        state.status = res.d;
        // Keep local PX.u in sync if server confirms Founding Membership
        if (res.d.user_membership && res.d.user_membership.is_founding_member && window.PX && PX.u) {
          PX.u.is_founding_member = true;
          PX.u.founding_member_number = res.d.user_membership.member_number || null;
        }
        if (state.open) renderModalContent();
        return res.d;
      })
      .catch(function () {
        state.loading = false;
        state.error = "Unable to connect right now. Check your connection and retry.";
        if (state.open) renderModalContent();
        return null;
      });
  }

  function benefitIcon(kind) {
    if (kind === "lifetime") {
      return '<svg class="pxf-b-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3z"/><path d="M12 12l8-4.5M12 12v9M12 12L4 7.5"/></svg>';
    }
    if (kind === "founder") {
      return '<svg class="pxf-b-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 4h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-6.5L8.5 20.5V17H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z"/><path d="M8 9h8M8 12.5h5"/></svg>';
    }
    return '<svg class="pxf-b-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l7.5 4.2v6.1c0 4.2-3.2 7.2-7.5 8.4-4.3-1.2-7.5-4.2-7.5-8.4V7.2L12 3z"/><path d="M9.2 12.1l2 2 3.8-4"/></svg>';
  }

  function closeModal(markDismissed) {
    var el = document.getElementById(OVERLAY_ID);
    if (el) el.remove();
    state.open = false;
    state.actionError = "";
    state.actionNotice = "";
    state.requiredConfig = null;
    if (markDismissed) {
      lsSet(DISMISS_KEY, String(Date.now()));
    }
    if (state.escapeBound) {
      document.removeEventListener("keydown", onKeyDown, true);
      state.escapeBound = false;
    }
    if (state.lastOpenerFocus && typeof state.lastOpenerFocus.focus === "function") {
      try { state.lastOpenerFocus.focus(); } catch (e) {}
    }
    state.lastOpenerFocus = null;
  }

  function onKeyDown(ev) {
    if (ev.key === "Escape" && state.open) {
      ev.preventDefault();
      ev.stopPropagation();
      closeModal(true);
    }
  }

  function startCheckout() {
    if (state.checkingOut || state.verifying) return;
    state.actionError = "";
    state.actionNotice = "";
    state.requiredConfig = null;

    if (!window.PX || !PX.u) {
      closeModal(false);
      if (window.PX && typeof PX.showGate === "function") {
        PX.showGate("Sign in or create an account to secure your Founding Membership.", "in", {
          onSuccess: function () {
            setTimeout(function () {
              window.openFoundingMembership({ fromAuth: true });
            }, 150);
          },
        });
      } else if (typeof window.toast === "function") {
        window.toast("Please sign in to secure a Founding Membership.");
      }
      return;
    }

    state.checkingOut = true;
    renderModalContent();

    var idempKey = "fm_" + String(PX.u.id || "u").slice(0, 12) + "_" + Math.floor(Date.now() / 60000);
    fetch("/api/founding/checkout", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ idempotency_key: idempKey }),
    })
      .then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (d) {
          return { ok: r.ok, status: r.status, d: d };
        });
      })
      .then(function (res) {
        state.checkingOut = false;
        if (res.ok && res.d && res.d.checkout_url) {
          var targetUrl = safeCheckoutUrl(res.d.checkout_url);
          if (!targetUrl) {
            state.actionError = "Payment provider returned an invalid checkout address.";
            renderModalContent();
            return;
          }
          window.location.assign(targetUrl);
          return;
        }
        var code = (res.d && res.d.code) || "";
        if (code === "already_founding_member") {
          fetchStatus(true);
          return;
        }
        if (code === "sold_out") {
          fetchStatus(true);
          state.actionError = (res.d && res.d.error) || "All 50 Founding Membership spots have been claimed.";
          renderModalContent();
          return;
        }
        if (code === "payment_provider_unconfigured") {
          state.actionNotice = "Online USD payment checkout is not yet active. Once a payment provider is configured on the server, you can complete your one-time $25 USD Founding Membership payment here.";
          state.requiredConfig = (res.d && Array.isArray(res.d.required_env_vars)) ? res.d.required_env_vars : null;
          renderModalContent();
          return;
        }
        state.actionError = (res.d && res.d.error) || "Unable to initiate checkout right now. Please try again.";
        renderModalContent();
      })
      .catch(function () {
        state.checkingOut = false;
        state.actionError = "Connection error while starting checkout. Please try again.";
        renderModalContent();
      });
  }

  function verifyPendingPayment(reference, sessionId) {
    if (!reference && !sessionId) return;
    if (!window.PX || !PX.u) return;
    state.verifying = true;
    state.actionError = "";
    state.actionNotice = "Confirming your payment status with the payment provider...";
    if (state.open) renderModalContent();

    fetch("/api/founding/verify", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        reference: String(reference || ""),
        session_id: String(sessionId || ""),
      }),
    })
      .then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (d) {
          return { ok: r.ok, status: r.status, d: d };
        });
      })
      .then(function (res) {
        state.verifying = false;
        if (res.ok && res.d && res.d.confirmed && res.d.membership) {
          state.actionNotice = "";
          if (window.PX && PX.u) {
            PX.u.is_founding_member = true;
            PX.u.founding_member_number = res.d.membership.member_number || null;
          }
          if (!state.status) state.status = {};
          state.status.user_membership = res.d.membership;
          fetchStatus(true);
          if (typeof window.render === "function") {
            try { window.render(); } catch (e) {}
          }
          window.openFoundingMembership({ force: true });
          return;
        }
        state.actionNotice = (res.d && res.d.message) || "";
        if (!res.ok) {
          state.actionError = (res.d && res.d.error) || "Payment verification could not be completed yet.";
        }
        if (state.open) renderModalContent();
      })
      .catch(function () {
        state.verifying = false;
        state.actionError = "Unable to verify payment right now. Please reopen Founding Membership shortly.";
        if (state.open) renderModalContent();
      });
  }

  function messageFounder() {
    state.actionError = "";
    state.actionNotice = "";
    fetch("/api/founding/founder-access", {
      method: "GET",
      credentials: "include",
      headers: { Accept: "application/json" },
    })
      .then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (d) {
          return { ok: r.ok, d: d };
        });
      })
      .then(function (res) {
        if (!res.ok || !res.d || !res.d.founder) {
          state.actionError = (res.d && res.d.error) || "Direct Founder messaging is unavailable right now.";
          renderModalContent();
          return;
        }
        if (res.d.is_self) {
          state.actionNotice = "You are signed in as the Procinity founder account.";
          renderModalContent();
          return;
        }
        var f = res.d.founder;
        closeModal(false);
        if (typeof window.openConversation === "function") {
          window.openConversation(String(f.id), {
            name: String(f.name || "Procinity Founder"),
            handle: String(f.handle || ""),
            avatar: String(f.avatar || ""),
            userId: String(f.id),
          });
        } else if (typeof window.openMessages === "function") {
          window.openMessages();
        }
      })
      .catch(function () {
        state.actionError = "Unable to connect to messaging right now.";
        renderModalContent();
      });
  }

  function renderModalContent() {
    var overlay = document.getElementById(OVERLAY_ID);
    if (!overlay) return;

    var st = state.status;
    var isMember = isCurrentUserFounding();
    var memberNo = currentUserMemberNumber();
    var maxSlots = st && Number(st.max_slots) > 0 ? Number(st.max_slots) : 50;
    var hasLiveSlots = !!(st && typeof st.remaining_slots === "number" && typeof st.claimed_slots === "number");
    var remaining = hasLiveSlots ? st.remaining_slots : null;
    var claimed = hasLiveSlots ? st.claimed_slots : 0;
    var soldOut = !!(st && st.sold_out);
    var pct = hasLiveSlots ? Math.max(0, Math.min(1, claimed / maxSlots)) : 0;

    var closeSvg = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';

    var feedbackHtml = "";
    if (state.actionError) {
      feedbackHtml = '<div class="pxf-feedback err" role="alert">' + escHtml(state.actionError) + '</div>';
    } else if (state.actionNotice) {
      var adminHint = "";
      if (state.requiredConfig && state.requiredConfig.length && window.PX && PX.u && PX.u.is_admin) {
        adminHint = '<div class="pxf-feedback-note">Admin setup required: configure ' + escHtml(state.requiredConfig.join(" and ")) + ' in server environment secrets.</div>';
      }
      feedbackHtml = '<div class="pxf-feedback" role="status">' + escHtml(state.actionNotice) + adminHint + '</div>';
    }

    var html = "";
    if (isMember) {
      var mem = (st && st.user_membership) || {};
      html =
        '<div class="pxf-panel" role="dialog" aria-modal="true" aria-labelledby="pxf-title">' +
          '<div class="pxf-inner">' +
            '<div class="pxf-top">' +
              '<div class="pxf-kicker">FOUNDING MEMBERSHIP · CONFIRMED</div>' +
              '<button type="button" class="pxf-close" data-pxf-close="1" aria-label="Close">' + closeSvg + '</button>' +
            '</div>' +
            '<h2 id="pxf-title" class="pxf-title">Welcome, Founding Member' + (memberNo ? ' #' + escHtml(memberNo) : '') + '</h2>' +
            '<p class="pxf-sub">Your permanent Founding Member status is active on your Procinity account. Your profile now displays Founding Member recognition.</p>' +
            '<div class="pxf-confirm-box">' +
              '<div class="pxf-kv"><span class="pxf-kv-k">Status</span><span class="pxf-kv-v">' + window.foundingBadgeHTML({ is_founding_member: true, founding_member_number: memberNo }) + '</span></div>' +
              '<div class="pxf-kv"><span class="pxf-kv-k">Contribution</span><span class="pxf-kv-v">$25 USD (One-time)</span></div>' +
              (mem.confirmed_at ? '<div class="pxf-kv"><span class="pxf-kv-k">Confirmed</span><span class="pxf-kv-v">' + escHtml(fmtDate(mem.confirmed_at)) + '</span></div>' : '') +
              (mem.reference ? '<div class="pxf-kv"><span class="pxf-kv-k">Reference</span><span class="pxf-kv-v">' + escHtml(mem.reference) + '</span></div>' : '') +
            '</div>' +
            feedbackHtml +
            '<div class="pxf-actions">' +
              '<button type="button" class="pxf-cta" data-pxf-message-founder="1">Message the Founder</button>' +
              '<button type="button" class="pxf-dismiss" data-pxf-close="1">Continue to Procinity</button>' +
            '</div>' +
          '</div>' +
        '</div>';
    } else {
      var availHtml = "";
      if (state.loading && !st) {
        availHtml = '<span class="pxf-avail-muted">Checking availability…</span>';
      } else if (hasLiveSlots) {
        availHtml = soldOut
          ? '<span class="pxf-avail-muted">All 50 spots claimed</span>'
          : '<span class="pxf-avail">' + escHtml(remaining) + ' of ' + escHtml(maxSlots) + ' remaining</span>';
      } else if (state.error) {
        availHtml = '<button type="button" class="pxf-link-btn" data-pxf-retry="1">Retry availability</button>';
      }

      var pendingHtml = "";
      if (st && st.pending_session && st.pending_session.reference && !state.actionNotice && !state.actionError) {
        pendingHtml = '<div class="pxf-feedback" role="status">A previous checkout (' + escHtml(st.pending_session.reference) + ') is awaiting confirmation. <button type="button" class="pxf-link-btn" data-pxf-verify-pending="1">Check status</button></div>';
      }

      var ctaLabel = state.verifying
        ? "Verifying payment…"
        : (state.checkingOut
          ? "Opening secure checkout…"
          : (soldOut ? "All 50 Spots Claimed" : "Secure Founding Membership"));
      var ctaDisabled = state.checkingOut || state.verifying || soldOut;

      html =
        '<div class="pxf-panel" role="dialog" aria-modal="true" aria-labelledby="pxf-title">' +
          '<div class="pxf-inner">' +
            '<div class="pxf-top">' +
              '<div class="pxf-kicker">FOUNDING MEMBERSHIP · LIMITED AVAILABILITY</div>' +
              '<button type="button" class="pxf-close" data-pxf-close="1" aria-label="Close">' + closeSvg + '</button>' +
            '</div>' +
            '<h2 id="pxf-title" class="pxf-title">Become a Procinity Founding Member</h2>' +
            '<p class="pxf-sub">Join the first generation of Procinity members and play a defining role in shaping the future of how people discover businesses, connect and engage with opportunities.</p>' +
            '<div class="pxf-benefits">' +
              '<div class="pxf-benefit">' +
                benefitIcon("lifetime") +
                '<div>' +
                  '<div class="pxf-b-title">Lifetime Membership</div>' +
                  '<p class="pxf-b-desc">One-time payment with lifetime access to the founding membership benefits. No recurring membership subscription.</p>' +
                '</div>' +
              '</div>' +
              '<div class="pxf-benefit">' +
                benefitIcon("founder") +
                '<div>' +
                  '<div class="pxf-b-title">Direct Founder Access</div>' +
                  '<p class="pxf-b-desc">Priority communication with the Procinity founder and an opportunity to contribute feedback and feature suggestions.</p>' +
                '</div>' +
              '</div>' +
              '<div class="pxf-benefit">' +
                benefitIcon("badge") +
                '<div>' +
                  '<div class="pxf-b-title">Permanent Founding Member Recognition</div>' +
                  '<p class="pxf-b-desc">Receive an exclusive Founding Member badge displayed on your Procinity profile.</p>' +
                '</div>' +
              '</div>' +
            '</div>' +
            '<div class="pxf-price-block">' +
              '<div class="pxf-price-row">' +
                '<div class="pxf-price-main"><span class="pxf-price-amount">$25</span><span class="pxf-price-cur">USD</span></div>' +
                availHtml +
              '</div>' +
              '<p class="pxf-price-note">One-time payment. Limited to the first 50 founding members.</p>' +
              (hasLiveSlots ? '<div class="pxf-track" aria-hidden="true"><div class="pxf-track-fill" style="transform:scaleX(' + pct.toFixed(4) + ')"></div></div>' : '') +
            '</div>' +
            pendingHtml +
            feedbackHtml +
            '<div class="pxf-actions">' +
              '<button type="button" class="pxf-cta" data-pxf-cta="1"' + (ctaDisabled ? ' disabled' : '') + '>' + escHtml(ctaLabel) + '</button>' +
              '<button type="button" class="pxf-dismiss" data-pxf-dismiss="1">Continue to Procinity</button>' +
            '</div>' +
          '</div>' +
        '</div>';
    }

    overlay.innerHTML = html;

    var closeBtns = overlay.querySelectorAll("[data-pxf-close],[data-pxf-dismiss]");
    for (var i = 0; i < closeBtns.length; i++) {
      closeBtns[i].onclick = function () { closeModal(true); };
    }
    var cta = overlay.querySelector("[data-pxf-cta]");
    if (cta) cta.onclick = startCheckout;
    var retryBtn = overlay.querySelector("[data-pxf-retry]");
    if (retryBtn) retryBtn.onclick = function () { fetchStatus(true); };
    var msgBtn = overlay.querySelector("[data-pxf-message-founder]");
    if (msgBtn) msgBtn.onclick = messageFounder;
    var vfBtn = overlay.querySelector("[data-pxf-verify-pending]");
    if (vfBtn && st && st.pending_session) {
      vfBtn.onclick = function () {
        verifyPendingPayment(st.pending_session.reference, st.pending_session.session_id);
      };
    }
  }

  window.openFoundingMembership = function (opts) {
    opts = opts || {};
    injectStyles();
    var existing = document.getElementById(OVERLAY_ID);
    if (existing) {
      renderModalContent();
      return;
    }
    state.lastOpenerFocus = document.activeElement || null;
    state.open = true;
    state.actionError = "";
    if (!opts.keepNotice) {
      state.actionNotice = "";
      state.requiredConfig = null;
    }

    var overlay = document.createElement("div");
    overlay.id = OVERLAY_ID;
    overlay.addEventListener("click", function (ev) {
      if (ev.target === overlay) closeModal(true);
    });
    document.body.appendChild(overlay);
    renderModalContent();

    if (!state.escapeBound) {
      document.addEventListener("keydown", onKeyDown, true);
      state.escapeBound = true;
    }

    var focusClose = overlay.querySelector("[data-pxf-close]");
    if (focusClose && typeof focusClose.focus === "function") {
      try { focusClose.focus({ preventScroll: true }); } catch (e) {}
    }

    fetchStatus(true);
  };

  window.closeFoundingMembership = function (markDismissed) {
    closeModal(markDismissed !== false);
  };

  function handleCheckoutReturnParams() {
    try {
      var u = new URL(window.location.href);
      var fStatus = u.searchParams.get("founding_status");
      var fRef = u.searchParams.get("founding_ref");
      var fSessionId = u.searchParams.get("session_id");
      if (!fStatus && !fRef) return false;

      u.searchParams.delete("founding_status");
      u.searchParams.delete("founding_ref");
      u.searchParams.delete("session_id");
      window.history.replaceState({}, document.title, u.pathname + (u.search || "") + (u.hash || ""));

      if (fStatus === "cancelled") {
        state.actionNotice = "Checkout was cancelled. No charge was made.";
        window.openFoundingMembership({ force: true, keepNotice: true });
        return true;
      }

      if (fRef) {
        // Wait briefly for auth session to hydrate on reload, then verify server-side
        var tries = 0;
        var waitForAuth = function () {
          tries++;
          if (window.PX && PX.u) {
            window.openFoundingMembership({ force: true, keepNotice: true });
            verifyPendingPayment(fRef, fSessionId || "");
            return;
          }
          if (window.PX && PX.authSettled) {
            state.actionNotice = "Please sign in to confirm your Founding Membership payment.";
            window.openFoundingMembership({ force: true, keepNotice: true });
            return;
          }
          if (tries < 25) setTimeout(waitForAuth, 200);
        };
        setTimeout(waitForAuth, 150);
        return true;
      }
    } catch (e) {}
    return false;
  }

  function scheduleAutoPopup() {
    if (state.autoScheduled) return;
    state.autoScheduled = true;

    // Never auto-interrupt visitors who dismissed it previously
    if (lsGet(DISMISS_KEY)) return;

    setTimeout(function () {
      if (state.open || lsGet(DISMISS_KEY)) return;
      if (isCurrentUserFounding()) return;
      if (isOverlayObstructing()) return;

      fetchStatus(true).then(function (st) {
        if (!st || st.sold_out) return;
        if (st.user_membership && st.user_membership.is_founding_member) return;
        if (state.open || lsGet(DISMISS_KEY)) return;
        if (isOverlayObstructing()) return;
        window.openFoundingMembership({ auto: true });
      });
    }, AUTO_DELAY_MS);
  }

  function boot() {
    injectStyles();
    var handledReturn = handleCheckoutReturnParams();
    if (!handledReturn) {
      scheduleAutoPopup();
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
})();
