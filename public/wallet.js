// Procinity Wallet Frontend UI & Admin Wallet Management
// Integrated into Me tab navigation and Admin Dashboard (#adminTopNav)
(function () {
  if (window.__pxWalletInit) return;
  window.__pxWalletInit = true;

  var W = (window._wallet = {
    uid: "",
    loading: false,
    err: "",
    data: null,
    sub: "overview", // overview | send | receive | add | withdraw | request | history | security
    historyFilter: "all", // all | pending | successful | failed | reversed
    historyQuery: "",
    receiptTx: null,
    recipientQuery: "",
    recipientMatches: [],
    selectedRecipient: null,
    lookupLoading: false,
    lookupErr: "",
    amount: "",
    currency: "UGX",
    note: "",
    method: "mtn_momo_ug",
    accountNumber: "",
    paymentRequestId: "",
    quote: null,
    quoteErr: "",
    pinInput: "",
    otpChallengeId: "",
    otpTargetMask: "",
    otpCode: "",
    otpSending: false,
    idempotencyKey: "",
    submitting: false,
    actionMsg: "",
    actionErr: "",
    // Security & linked methods form
    pinFormCurrent: "",
    pinFormNext: "",
    pinFormPassword: "",
    pinFormMsg: "",
    pinFormErr: "",
    pmMethodType: "mtn_momo_ug",
    pmLabel: "",
    pmAccount: "",
    pmCurrency: "UGX",
    pmDefault: true,
    pmMsg: "",
    pmErr: "",
    menuOpen: false,
  });

  var AW = (window._adminWallet = {
    loading: false,
    err: "",
    tab: "accounts", // accounts | transactions | withdrawals | alerts | audit
    overview: null,
    accounts: [],
    accountsQuery: "",
    accountsStatus: "all",
    transactions: [],
    txStatus: "all",
    txQuery: "",
    alerts: [],
    alertsFilter: "open",
    audit: [],
    freezeTarget: null,
    freezeReason: "",
    reviewTarget: null,
    reviewDecision: "reject",
    reviewNote: "",
    submitting: false,
    msg: "",
    actionErr: "",
  });

  function escHtml(v) {
    var s = v == null ? "" : String(v);
    if (typeof window.esc === "function") s = window.esc(s);
    else {
      s = s.replace(/[&<>"]/g, function (c) {
        return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
      });
    }
    return s.replace(/'/g, "&#39;");
  }

  function apiReq(method, path, body) {
    if (typeof window._premRequest === "function") return window._premRequest(method, path, body);
    if (window.PX && typeof PX.api === "function") return PX.api(method, path, body);
    return fetch("/api/" + path, {
      method: method,
      credentials: "include",
      cache: "no-store",
      headers: body ? { "content-type": "application/json" } : {},
      body: body ? JSON.stringify(body) : undefined,
    }).then(
      function (res) {
        return res.json().catch(function () { return {}; }).then(function (d) {
          return { ok: res.ok, status: res.status, d: d };
        });
      },
      function () {
        return { ok: false, status: 0, d: { error: "Network error. Please try again." } };
      }
    );
  }

  function reRender() {
    if (typeof window.render === "function") window.render();
  }

  function notify(msg) {
    if (typeof window.toast === "function") window.toast(msg);
  }

  function newIdemKey(prefix) {
    var rnd = "";
    try {
      var arr = new Uint8Array(6);
      crypto.getRandomValues(arr);
      rnd = Array.prototype.map.call(arr, function (b) { return b.toString(16).padStart(2, "0"); }).join("");
    } catch (e) {
      rnd = String(Math.random()).slice(2, 14);
    }
    return (prefix || "wtx") + "_" + Date.now().toString(36) + "_" + rnd;
  }

  function fmtDate(ts) {
    if (!ts) return "—";
    try {
      return new Date(Number(ts)).toLocaleString([], {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch (e) {
      return "—";
    }
  }

  function copyText(text, label) {
    if (!text) return;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(String(text)).then(function () {
          notify((label || "Copied") + ": " + text);
        }).catch(function () {
          notify(String(text));
        });
        return;
      }
    } catch (e) {}
    notify(String(text));
  }

  function statusLabelColor(status) {
    if (status === "successful" || status === "active" || status === "accepted") return "var(--act)";
    if (status === "pending") return "#eab308";
    if (status === "failed" || status === "frozen" || status === "declined") return "#ef4444";
    if (status === "reversed" || status === "restricted" || status === "cancelled") return "#f59e0b";
    return "var(--mu)";
  }

  function txTypeLabel(t) {
    if (t === "p2p_send") return "Wallet Transfer";
    if (t === "p2p_receive") return "Money Received";
    if (t === "deposit") return "Deposit";
    if (t === "withdrawal") return "Withdrawal";
    if (t === "payment_request") return "Payment Request";
    if (t === "reversal") return "Reversal";
    return String(t || "Transaction");
  }

  function ensureWalletStyles() {
    if (typeof document === "undefined" || document.getElementById("pxWalletStyles")) return;
    var s = document.createElement("style");
    s.id = "pxWalletStyles";
    s.textContent = [
      ".pxw-root{--pxw-div:rgba(255,255,255,.09);--pxw-surf:rgba(255,255,255,.075);--pxw-surf-h:rgba(255,255,255,.12);--pxw-soft:rgba(255,255,255,.045);--pxw-warn:#eab308;--pxw-warn-bg:rgba(234,179,8,.08);--pxw-err:#ef4444;box-sizing:border-box;display:grid;grid-template-columns:minmax(0,1fr);width:100%;max-width:100%;min-width:0;overflow-x:clip;gap:0;padding:2px 0 calc(28px + env(safe-area-inset-bottom,0px));color:var(--tx)}",
      ".pxw-root *,.pxw-root *::before,.pxw-root *::after{box-sizing:border-box}",
      ".pxw-root>*{min-width:0;max-width:100%}",
      "html[data-theme='light'] .pxw-root{--pxw-div:rgba(0,0,0,.09);--pxw-surf:rgba(0,0,0,.055);--pxw-surf-h:rgba(0,0,0,.09);--pxw-soft:rgba(0,0,0,.035);--pxw-warn:#a16207;--pxw-warn-bg:rgba(234,179,8,.10);--pxw-err:#dc2626}",
      ".pxw-notice{display:flex;gap:10px;align-items:flex-start;width:100%;max-width:100%;min-width:0;padding:10px 12px;margin:4px 0 14px;border-radius:10px;background:var(--pxw-warn-bg);font-size:12.5px;line-height:1.45;color:var(--tx)}",
      ".pxw-notice>div{min-width:0;flex:1 1 auto;overflow-wrap:anywhere}",
      ".pxw-notice-err{background:rgba(239,68,68,.10)}",
      ".pxw-notice svg{flex:none;width:16px;height:16px;margin-top:2px}",
      ".pxw-notice-title{font-weight:650;color:var(--pxw-warn);margin-bottom:2px;overflow-wrap:anywhere}",
      ".pxw-notice-err .pxw-notice-title{color:var(--pxw-err)}",
      ".pxw-notice-body{color:var(--mu);font-size:12px;line-height:1.4;overflow-wrap:anywhere}",
      ".pxw-hero{display:grid;grid-template-columns:minmax(0,1fr);width:100%;max-width:100%;min-width:0;padding:6px 0 18px;border-bottom:1px solid var(--pxw-div);gap:14px}",
      ".pxw-hero-top{display:flex;flex-wrap:wrap;align-items:flex-start;justify-content:space-between;gap:10px 12px;width:100%;min-width:0}",
      ".pxw-hero-top>div{min-width:0;flex:1 1 160px}",
      ".pxw-hero-label{font-size:13px;font-weight:500;color:var(--mu);letter-spacing:.005em}",
      ".pxw-balance{font-size:clamp(28px,8vw,40px);font-weight:700;letter-spacing:-.03em;line-height:1.12;margin-top:4px;font-variant-numeric:tabular-nums;color:var(--tx);overflow-wrap:anywhere}",
      ".pxw-pending-line{font-size:12px;color:var(--mu);margin-top:6px;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}",
      ".pxw-pin-btn{display:inline-flex;align-items:center;gap:6px;flex:0 0 auto;max-width:100%;min-height:38px;padding:0 12px;border-radius:999px;border:1px solid var(--pxw-div);background:var(--pxw-soft);color:var(--tx);font:inherit;font-size:12.5px;font-weight:600;cursor:pointer;white-space:nowrap;transition:background .15s ease,border-color .15s ease}",
      ".pxw-pin-btn:hover,.pxw-pin-btn:active{background:var(--pxw-surf-h)}",
      ".pxw-pin-btn svg{flex:none;width:14px;height:14px;color:var(--act)}",
      ".pxw-id-row{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px 8px;width:100%;min-width:0;padding-top:2px}",
      ".pxw-id-inline{display:inline-flex;flex-wrap:nowrap;align-items:center;gap:6px;min-width:0;max-width:100%;font-size:12.5px;color:var(--mu)}",
      ".pxw-id-val{color:var(--tx);font-weight:600;font-variant-numeric:tabular-nums;letter-spacing:.015em;white-space:nowrap}",
      ".pxw-icon-btn{display:inline-flex;align-items:center;justify-content:center;flex:none;min-width:32px;min-height:32px;padding:0 4px;border:0;border-radius:999px;background:transparent;color:var(--mu);font:inherit;cursor:pointer;transition:background .15s ease,color .15s ease}",
      ".pxw-icon-btn:hover,.pxw-icon-btn:active{background:var(--pxw-surf);color:var(--tx)}",
      ".pxw-icon-btn svg{width:15px;height:15px}",
      ".pxw-menu-wrap{position:relative;display:inline-block}",
      ".pxw-more-btn{display:inline-flex;align-items:center;justify-content:center;width:36px;height:36px;border-radius:999px;border:0;background:transparent;color:var(--tx);cursor:pointer;transition:background .15s ease}",
      ".pxw-more-btn:hover{background:var(--pxw-surf)}",
      ".pxw-more-btn svg{width:18px;height:18px}",
      ".pxw-menu-dropdown{position:absolute;right:0;top:44px;z-index:50;width:200px;background:var(--bg, #121816);border:1px solid var(--pxw-div);border-radius:14px;box-shadow:0 10px 25px rgba(0,0,0,.5);padding:6px;display:grid;gap:2px}",
      "html[data-theme='light'] .pxw-menu-dropdown{background:#ffffff;box-shadow:0 10px 25px rgba(0,0,0,.12)}",
      ".pxw-menu-item{display:flex;align-items:center;gap:8px;width:100%;padding:10px 12px;border:0;background:transparent;color:var(--tx);font:inherit;font-size:13px;font-weight:600;text-align:left;border-radius:10px;cursor:pointer;transition:background .15s ease}",
      ".pxw-menu-item:hover{background:var(--pxw-surf)}",
      ".pxw-withdraw-btn{display:inline-flex;align-items:center;justify-content:center;flex:none;width:38px;height:38px;border-radius:999px;border:1px solid var(--pxw-div);background:var(--pxw-soft);color:var(--tx);font:inherit;cursor:pointer;transition:background .15s ease,border-color .15s ease,color .15s ease,transform .12s ease}",
      ".pxw-withdraw-btn:hover,.pxw-withdraw-btn:active{background:var(--pxw-surf-h);transform:scale(.97)}",
      ".pxw-withdraw-btn svg{flex:none;width:17px;height:17px;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round;color:var(--tx)}",
      ".pxw-withdraw-btn.on{background:var(--ac);border-color:var(--ac);color:#0b0f0d}",
      ".pxw-withdraw-btn.on svg{color:#0b0f0d}",
      ".pxw-actions{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;width:100%;max-width:100%;min-width:0;padding:16px 0 12px}",
      ".pxw-act{display:flex;flex-direction:column;align-items:center;justify-content:flex-start;gap:6px;width:100%;min-width:0;min-height:44px;padding:2px 2px;border:0;background:transparent;color:var(--tx);font:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent}",
      ".pxw-act-circle{width:clamp(42px,11.8vw,48px);height:clamp(42px,11.8vw,48px);border-radius:999px;background:var(--pxw-surf);color:var(--tx);display:grid;place-items:center;flex:none;transition:transform .12s ease,background .15s ease,color .15s ease}",
      ".pxw-act-circle svg{width:19px;height:19px;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round}",
      ".pxw-act:hover .pxw-act-circle,.pxw-act:active .pxw-act-circle{background:var(--pxw-surf-h);transform:scale(.97)}",
      ".pxw-act.on .pxw-act-circle{background:var(--ac);color:#0b0f0d}",
      ".pxw-act-label{font-size:clamp(11px,3vw,12px);font-weight:600;line-height:1.22;text-align:center;color:var(--tx);white-space:normal;overflow:visible;overflow-wrap:break-word;max-width:100%}",
      ".pxw-act.on .pxw-act-label{color:var(--act)}",
      ".pxw-section{display:grid;grid-template-columns:minmax(0,1fr);width:100%;max-width:100%;min-width:0;padding:16px 0 4px;gap:4px}",
      ".pxw-section-head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:4px 12px;width:100%;min-width:0;padding-bottom:2px}",
      ".pxw-section-head-tap{display:flex;align-items:center;justify-content:space-between;gap:8px 12px;width:100%;min-width:0;padding:10px 0 8px;border:0;border-bottom:1px solid var(--pxw-div);background:transparent;color:inherit;text-align:left;font:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent;transition:opacity .15s ease;margin-bottom:4px}",
      ".pxw-section-head-tap:hover{opacity:.85}",
      ".pxw-section-head-tap:active{opacity:.68}",
      ".pxw-head-main{display:flex;align-items:center;gap:10px;min-width:0;flex:1 1 auto}",
      ".pxw-head-num{display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;border-radius:999px;background:var(--pxw-surf);color:var(--act);font-size:11.5px;font-weight:700;flex:none}",
      ".pxw-head-sub{font-size:12px;color:var(--mu);margin-top:1px;line-height:1.3;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
      ".pxw-head-action{display:inline-flex;align-items:center;gap:4px;flex:none;color:var(--act);font-size:13px;font-weight:600;white-space:nowrap}",
      ".pxw-head-action svg{width:15px;height:15px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;transition:transform .15s ease}",
      ".pxw-section-head-tap:hover .pxw-head-action svg{transform:translateX(2px)}",
      ".pxw-back-btn{display:inline-flex;align-items:center;gap:6px;border:0;background:transparent;color:var(--act);font:inherit;font-size:13px;font-weight:600;padding:4px 0;min-height:34px;cursor:pointer;margin-bottom:6px;transition:opacity .15s ease}",
      ".pxw-back-btn:hover{opacity:.82}",
      ".pxw-back-btn svg{width:15px;height:15px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}",
      ".pxw-section-title{min-width:0;flex:1 1 auto;font-size:clamp(15.5px,4.2vw,16.5px);font-weight:680;letter-spacing:-.01em;color:var(--tx);overflow-wrap:break-word}",
      ".pxw-section-sub{font-size:13px;color:var(--mu);line-height:1.45;margin-bottom:4px;overflow-wrap:anywhere}",
      ".pxw-link{flex:0 0 auto;border:0;background:transparent;color:var(--act);font:inherit;font-size:13px;font-weight:600;padding:4px 0;min-height:34px;cursor:pointer;white-space:nowrap}",
      ".pxw-link:hover{opacity:.82}",
      ".pxw-link-mu{color:var(--mu)}",
      ".pxw-list{display:grid;grid-template-columns:minmax(0,1fr);width:100%;max-width:100%;min-width:0}",
      ".pxw-row{display:flex;align-items:center;justify-content:space-between;gap:10px;width:100%;max-width:100%;min-width:0;padding:13px 0;border:0;border-bottom:1px solid var(--pxw-div);background:transparent;color:inherit;text-align:left;font:inherit}",
      ".pxw-row:last-child{border-bottom:0}",
      "button.pxw-row{cursor:pointer;transition:opacity .12s ease}",
      "button.pxw-row:active{opacity:.72}",
      ".pxw-row-lead{display:flex;align-items:center;gap:11px;min-width:0;flex:1 1 auto}",
      ".pxw-tx-ico{width:38px;height:38px;border-radius:999px;background:var(--pxw-surf);color:var(--tx);display:grid;place-items:center;flex:none}",
      ".pxw-tx-ico.in{background:rgba(46,255,185,.12);color:var(--act)}",
      "html[data-theme='light'] .pxw-tx-ico.in{background:rgba(0,163,122,.12)}",
      ".pxw-tx-ico svg{width:17px;height:17px;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round}",
      ".pxw-row-main{min-width:0;flex:1 1 auto}",
      ".pxw-row-title{font-size:14.5px;font-weight:600;color:var(--tx);overflow-wrap:break-word;line-height:1.3}",
      ".pxw-row-meta{font-size:12.5px;color:var(--mu);margin-top:2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
      ".pxw-row-right{text-align:right;flex:0 0 auto;max-width:44%;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}",
      ".pxw-row-amt{font-size:14.5px;font-weight:650;color:var(--tx)}",
      ".pxw-row-amt.in{color:var(--act)}",
      ".pxw-row-date{font-size:11.5px;color:var(--mu);margin-top:2px}",
      ".pxw-rail-ico{width:36px;height:36px;border-radius:10px;background:var(--pxw-soft);color:var(--mu);display:grid;place-items:center;flex:none}",
      ".pxw-rail-ico svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.75;stroke-linecap:round;stroke-linejoin:round}",
      ".pxw-rail-badge{display:flex;align-items:center;justify-content:center;width:44px;height:29px;border-radius:7px;overflow:hidden;flex:none;background:var(--pxw-surf);box-shadow:0 1px 3px rgba(0,0,0,.35)}",
      ".pxw-rail-badge-img{width:100%;height:100%;object-fit:cover;display:block}",
      ".pxw-rail-sub{font-size:12px;color:var(--mu);margin-top:2px;line-height:1.35;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
      ".pxw-rail-right{display:flex;flex-direction:column;align-items:flex-end;gap:3px;flex:0 0 auto;max-width:44%;text-align:right}",
      ".pxw-speed-tag{display:inline-flex;align-items:center;gap:4px;padding:2px 7px;border-radius:999px;background:rgba(255,255,255,.07);color:var(--mu);font-size:11px;font-weight:600;white-space:nowrap;line-height:1.2}",
      ".pxw-speed-tag.instant{background:rgba(46,255,185,.12);color:var(--act)}",
      "html[data-theme='light'] .pxw-speed-tag.instant{background:rgba(0,163,122,.12);color:#059669}",
      ".pxw-dot{display:inline-block;width:5px;height:5px;border-radius:50%;background:currentColor}",
      ".pxw-rail-curr{font-size:11.5px;font-weight:550;color:var(--mu);font-variant-numeric:tabular-nums;white-space:nowrap}",
      ".pxw-empty{padding:10px 0 6px;font-size:13.5px;color:var(--mu)}",
      ".pxw-divider{height:1px;background:var(--pxw-div);margin:14px 0}",
      ".pxw-form{display:grid;grid-template-columns:minmax(0,1fr);width:100%;max-width:100%;min-width:0;gap:14px;padding-top:4px}",
      ".pxw-field{display:grid;grid-template-columns:minmax(0,1fr);width:100%;max-width:100%;min-width:0;gap:6px}",
      ".pxw-field label{font-size:12.5px;font-weight:550;color:var(--mu)}",
      ".pxw-root input,.pxw-root select,.pxw-root textarea{max-width:100%;min-width:0}",
      ".pxw-kv{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;width:100%;min-width:0;padding:10px 0;border-bottom:1px solid var(--pxw-div);font-size:14px;font-variant-numeric:tabular-nums}",
      ".pxw-kv:last-child{border-bottom:0}",
      ".pxw-kv-k{color:var(--mu);font-size:13px;flex:0 0 auto}",
      ".pxw-kv-v{font-weight:600;text-align:right;color:var(--tx);min-width:0;flex:1 1 auto;overflow-wrap:anywhere}",
      ".pxw-btn-pri{width:100%;max-width:100%;min-height:48px;border:0;border-radius:12px;background:var(--ac);color:#0b0f0d;font:inherit;font-size:15px;font-weight:680;cursor:pointer}",
      ".pxw-btn-pri:disabled{opacity:.6;cursor:default}",
      ".pxw-btn-sec{min-height:44px;max-width:100%;padding:0 14px;border:1px solid var(--pxw-div);border-radius:12px;background:var(--pxw-soft);color:var(--tx);font:inherit;font-size:13.5px;font-weight:600;cursor:pointer}",
      ".pxw-filters{display:flex;gap:6px;width:100%;max-width:100%;min-width:0;overflow-x:auto;overscroll-behavior-x:contain;padding:2px 0 6px;scrollbar-width:none}",
      ".pxw-filters::-webkit-scrollbar{display:none}",
      ".pxw-filter{flex:none;min-height:34px;padding:0 13px;border:0;border-radius:999px;background:var(--pxw-surf);color:var(--mu);font:inherit;font-size:12.5px;font-weight:600;cursor:pointer;white-space:nowrap}",
      ".pxw-filter.on{background:var(--ac);color:#0b0f0d}",
      ".pxw-match{display:flex;align-items:center;justify-content:space-between;gap:10px;width:100%;max-width:100%;min-width:0;text-align:left;padding:11px 0;border:0;border-bottom:1px solid var(--pxw-div);background:transparent;color:inherit;font:inherit;cursor:pointer}",
      ".pxw-match:last-child{border-bottom:0}",
      ".pxw-match.on .pxw-row-title{color:var(--act)}",
      ".pxw-sm-btn{flex:none;min-height:34px;padding:0 12px;border:0;border-radius:999px;background:var(--pxw-surf);color:var(--tx);font:inherit;font-size:12.5px;font-weight:600;cursor:pointer;white-space:nowrap}",
      ".pxw-sm-btn.pri{background:var(--ac);color:#0b0f0d}",
      ".pxw-recv-row{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px 12px;width:100%;min-width:0;padding:12px 0;border-bottom:1px solid var(--pxw-div)}",
      ".pxw-recv-row>div{min-width:0;flex:1 1 auto;overflow-wrap:anywhere}",
      ".pxw-recv-row:last-child{border-bottom:0}",
      ".pxw-err{color:var(--pxw-err);font-size:13px;font-weight:500;overflow-wrap:anywhere}",
      ".pxw-ok{color:var(--act);font-size:13px;font-weight:500;overflow-wrap:anywhere}",
      ".pxw-guest{display:grid;grid-template-columns:minmax(0,1fr);width:100%;min-width:0;padding:28px 0;gap:14px}",
      "@media (max-width:345px){.pxw-id-inline{font-size:11.5px;gap:4px}.pxw-withdraw-btn{min-height:32px;padding:0 9px;font-size:11.5px}.pxw-actions{gap:4px}.pxw-act-circle{width:40px;height:40px}.pxw-act-circle svg{width:17px;height:17px}.pxw-act-label{font-size:10.5px}.pxw-tabs{gap:12px}.pxw-tab{font-size:13px}.pxw-rail-badge{width:38px;height:25px}.pxw-rail-sub{font-size:11px}.pxw-speed-tag{font-size:10px;padding:1px 5px}.pxw-rail-curr{font-size:10.5px}}",
    ].join("\n");
    document.head.appendChild(s);
  }

  function fmtShortDate(ts) {
    if (!ts) return "—";
    try {
      return new Date(Number(ts)).toLocaleDateString([], {
        month: "short",
        day: "numeric",
        year: "numeric",
      });
    } catch (e) {
      return "—";
    }
  }

  function pxwIcon(name) {
    var icons = {
      send: '<svg viewBox="0 0 24 24"><path d="M7 17 17 7"/><path d="M8 7h9v9"/></svg>',
      receive: '<svg viewBox="0 0 24 24"><path d="M17 7 7 17"/><path d="M16 17H7V8"/></svg>',
      add: '<svg viewBox="0 0 24 24"><path d="M12 5v14"/><path d="M5 12h14"/></svg>',
      withdraw: '<svg viewBox="0 0 24 24"><path d="M12 4v11"/><path d="m7 10 5 5 5-5"/><path d="M5 20h14"/></svg>',
      request: '<svg viewBox="0 0 24 24"><path d="M7 10h12l-3-3"/><path d="M17 14H5l3 3"/></svg>',
      copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
      lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>',
      info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 8v5"/><path d="M12 16h.01"/></svg>',
      phone: '<svg viewBox="0 0 24 24"><rect x="7" y="2.5" width="10" height="19" rx="2"/><path d="M11 18h2"/></svg>',
      card: '<svg viewBox="0 0 24 24"><rect x="2.5" y="5" width="19" height="14" rx="2"/><path d="M2.5 10h19"/></svg>',
      bank: '<svg viewBox="0 0 24 24"><path d="M3 10h18"/><path d="M12 3 3 8h18l-9-5Z"/><path d="M6 10v7"/><path d="M12 10v7"/><path d="M18 10v7"/><path d="M4 20h16"/></svg>',
      globe: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3a13.5 13.5 0 0 1 0 18"/><path d="M12 3a13.5 13.5 0 0 0 0 18"/></svg>',
      reversal: '<svg viewBox="0 0 24 24"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>',
      dots: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="5" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="12" cy="19" r="1"/></svg>',
    };
    return icons[name] || icons.info;
  }

  function railIconName(m) {
    var id = String((m && m.id) || "").toLowerCase();
    var lbl = String((m && m.label) || "").toLowerCase();
    if (id.indexOf("momo") !== -1 || id.indexOf("airtel") !== -1 || id.indexOf("mtn") !== -1 || lbl.indexOf("mobile") !== -1) return "phone";
    if (id.indexOf("card") !== -1 || lbl.indexOf("visa") !== -1 || lbl.indexOf("mastercard") !== -1 || lbl.indexOf("card") !== -1) return "card";
    if (id.indexOf("bank") !== -1 || lbl.indexOf("bank") !== -1) return "bank";
    return "globe";
  }

  function railBadgeHTML(m) {
    var id = String((m && (m.id || m.method_type)) || m || "").toLowerCase();
    var src = "assets/payment-logos/international.svg";
    var alt = "International Payment Methods";
    if (id.indexOf("mtn") !== -1 || id.indexOf("momo") !== -1) {
      src = "assets/payment-logos/mtn-momo.svg";
      alt = "MTN Mobile Money";
    } else if (id.indexOf("airtel") !== -1) {
      src = "assets/payment-logos/airtel-money.svg";
      alt = "Airtel Money";
    } else if (id.indexOf("visa") !== -1 || id.indexOf("mastercard") !== -1 || id.indexOf("card") !== -1) {
      src = "assets/payment-logos/visa-mastercard.svg";
      alt = "Visa & Mastercard";
    } else if (id.indexOf("bank") !== -1) {
      src = "assets/payment-logos/bank-transfer.svg";
      alt = "Bank Transfer";
    }
    return '<span class="pxw-rail-badge" title="' + escHtml(alt) + '"><img src="' + escHtml(src) + '" alt="' + escHtml(alt) + '" class="pxw-rail-badge-img" width="44" height="29" loading="eager" decoding="async"></span>';
  }

  function txIconName(tx) {
    var t = tx && tx.type;
    if (t === "p2p_receive") return "receive";
    if (t === "p2p_send") return "send";
    if (t === "deposit") return "add";
    if (t === "withdrawal") return "withdraw";
    if (t === "reversal") return "reversal";
    if (t === "payment_request") return "request";
    return tx && tx.direction === "in" ? "receive" : "send";
  }

  function resetTransferFlow(sub) {
    W.sub = sub || "overview";
    W.quote = null;
    W.quoteErr = "";
    W.pinInput = "";
    W.otpCode = "";
    W.otpChallengeId = "";
    W.otpTargetMask = "";
    W.actionErr = "";
    W.actionMsg = "";
    W.paymentRequestId = "";
    W.idempotencyKey = newIdemKey("wtx");
  }

  window.loadWalletDashboard = function (force) {
    if (!window.PX || !PX.u) return false;
    var uid = String(PX.u.id || "");
    if (W.uid !== uid) {
      W.uid = uid;
      W.data = null;
      W.err = "";
      W.receiptTx = null;
      resetTransferFlow("overview");
    }
    if (W.loading && !force) return false;
    W.loading = true;
    W.err = "";
    return apiReq("GET", "wallet/dashboard").then(function (r) {
      W.loading = false;
      if (r && r.ok && r.d && r.d.ok) {
        W.data = r.d;
        W.err = "";
      } else {
        W.err = (r && r.d && r.d.error) || "Could not load Procinity Wallet.";
      }
      reRender();
      return !!(r && r.ok);
    });
  };

  window.walletSwitchSub = function (sub) {
    W.receiptTx = null;
    resetTransferFlow(sub);
    reRender();
  };

  window.walletLookupRecipient = function (qOverride) {
    var q = qOverride !== undefined ? String(qOverride) : String(W.recipientQuery || "");
    W.recipientQuery = q;
    W.lookupErr = "";
    if (q.trim().length < 2) {
      W.recipientMatches = [];
      W.selectedRecipient = null;
      reRender();
      return;
    }
    W.lookupLoading = true;
    reRender();
    apiReq("GET", "wallet/recipients/lookup?q=" + encodeURIComponent(q.trim())).then(function (r) {
      W.lookupLoading = false;
      if (r && r.ok && r.d) {
        W.recipientMatches = Array.isArray(r.d.matches) ? r.d.matches : [];
        W.selectedRecipient = r.d.recipient || (W.recipientMatches.length === 1 ? W.recipientMatches[0] : null);
        if (!W.recipientMatches.length) W.lookupErr = "No registered Procinity user matched.";
      } else {
        W.recipientMatches = [];
        W.selectedRecipient = null;
        W.lookupErr = (r && r.d && r.d.error) || "Lookup failed.";
      }
      reRender();
    });
  };

  window.walletSelectRecipient = function (userId) {
    var found = (W.recipientMatches || []).find(function (m) { return m.user_id === userId; });
    if (found) {
      W.selectedRecipient = found;
      W.lookupErr = "";
      reRender();
    }
  };

  window.walletRequestQuote = function (action) {
    W.quoteErr = "";
    W.actionErr = "";
    W.actionMsg = "";
    var target = W.selectedRecipient ? (W.selectedRecipient.wallet_id || W.selectedRecipient.handle || W.selectedRecipient.user_id) : W.recipientQuery;
    apiReq("POST", "wallet/quote", {
      action: action,
      amount: W.amount,
      currency: W.currency || "UGX",
      method: W.method,
      recipient: target,
    }).then(function (r) {
      if (r && r.ok && r.d && r.d.ok) {
        W.quote = r.d;
        W.idempotencyKey = newIdemKey(action);
      } else {
        W.quote = null;
        W.quoteErr = (r && r.d && r.d.error) || "Could not prepare transfer review.";
      }
      reRender();
    });
  };

  window.walletPayIncomingRequest = function (reqId) {
    var reqs = (W.data && W.data.incoming_requests) || [];
    var item = reqs.find(function (x) { return x.id === reqId; });
    if (!item) return;
    resetTransferFlow("send");
    W.paymentRequestId = item.id;
    W.amount = String(item.amount_minor || "");
    W.currency = item.currency || "UGX";
    W.note = item.note || ("Payment request " + item.reference);
    W.selectedRecipient = {
      user_id: item.requester_user_id,
      wallet_id: item.requester_wallet_id || "",
      name: item.requester_name || "Procinity member",
      handle: item.requester_handle || "",
      can_receive: true,
      is_self: false,
    };
    W.recipientQuery = item.requester_wallet_id || (item.requester_handle ? "@" + item.requester_handle : item.requester_name);
    window.walletRequestQuote("p2p_send");
  };

  window.walletRespondRequest = function (reqId, action) {
    apiReq("POST", "wallet/requests/" + encodeURIComponent(reqId) + "/respond", { action: action }).then(function (r) {
      if (r && r.ok) {
        notify(action === "decline" ? "Payment request declined." : "Payment request cancelled.");
        window.loadWalletDashboard(true);
      } else {
        notify((r && r.d && r.d.error) || "Could not update payment request.");
      }
    });
  };

  window.walletSendRequest = function () {
    W.actionErr = "";
    W.actionMsg = "";
    var target = W.selectedRecipient ? (W.selectedRecipient.wallet_id || W.selectedRecipient.handle) : W.recipientQuery;
    W.submitting = true;
    reRender();
    apiReq("POST", "wallet/requests", {
      payer: target,
      amount: W.amount,
      currency: W.currency || "UGX",
      note: W.note,
    }).then(function (r) {
      W.submitting = false;
      if (r && r.ok && r.d && r.d.ok) {
        W.actionMsg = "Payment request sent (" + r.d.request.reference + ").";
        W.amount = "";
        W.note = "";
        window.loadWalletDashboard(true);
      } else {
        W.actionErr = (r && r.d && r.d.error) || "Could not send request.";
        reRender();
      }
    });
  };

  window.walletSendOtp = function (action, targetContext) {
    if (W.otpSending) return;
    W.otpSending = true;
    if (targetContext === "pin") {
      W.pinFormErr = "";
      W.pinFormMsg = "";
    } else {
      W.actionErr = "";
      W.actionMsg = "";
    }
    reRender();
    apiReq("POST", "wallet/otp/request", { action: action }).then(function (r) {
      W.otpSending = false;
      if (r && r.ok && r.d && r.d.ok) {
        W.otpChallengeId = r.d.challenge_id;
        W.otpTargetMask = r.d.target_mask || "your email";
        var msg = "6-digit verification code sent to " + W.otpTargetMask + ".";
        if (targetContext === "pin") W.pinFormMsg = msg;
        else W.actionMsg = msg;
      } else {
        var err = (r && r.d && r.d.error) || "Could not send verification code.";
        if (targetContext === "pin") W.pinFormErr = err;
        else W.actionErr = err;
      }
      reRender();
    });
  };

  window.walletExecuteConfirmed = function (action) {
    if (W.submitting) return;
    W.actionErr = "";
    W.actionMsg = "";
    W.submitting = true;
    reRender();

    var endpoint = action === "deposit" ? "wallet/deposit" : (action === "withdrawal" ? "wallet/withdraw" : "wallet/transfer");
    var body = {
      idempotency_key: W.idempotencyKey || newIdemKey(action),
      amount: W.quote ? W.quote.amount_minor : W.amount,
      currency: W.currency || "UGX",
      note: W.note,
    };
    if (action === "p2p_send") {
      body.recipient = (W.selectedRecipient && (W.selectedRecipient.wallet_id || W.selectedRecipient.handle)) || W.recipientQuery;
      body.pin = W.pinInput;
      body.challenge_id = W.otpChallengeId;
      body.otp_code = W.otpCode;
      if (W.paymentRequestId) body.payment_request_id = W.paymentRequestId;
    } else {
      body.method = W.method;
      body.account_number = W.accountNumber;
      if (action === "withdrawal") {
        body.pin = W.pinInput;
        body.challenge_id = W.otpChallengeId;
        body.otp_code = W.otpCode;
      }
    }

    apiReq("POST", endpoint, body).then(function (r) {
      W.submitting = false;
      if (r && r.ok && r.d && r.d.ok) {
        W.receiptTx = r.d.transaction || null;
        W.quote = null;
        W.pinInput = "";
        W.otpCode = "";
        W.actionMsg = "Transaction recorded (" + ((r.d.transaction && r.d.transaction.reference) || "OK") + ").";
        window.loadWalletDashboard(true);
      } else {
        W.actionErr = (r && r.d && r.d.error) || "Transaction could not be completed.";
      }
      reRender();
    });
  };

  window.walletSubmitPinForm = function () {
    W.pinFormErr = "";
    W.pinFormMsg = "";
    W.submitting = true;
    reRender();
    apiReq("POST", "wallet/pin", {
      current_pin: W.pinFormCurrent,
      new_pin: W.pinFormNext,
      challenge_id: W.otpChallengeId,
      otp_code: W.otpCode,
      password: W.pinFormPassword,
    }).then(function (r) {
      W.submitting = false;
      if (r && r.ok && r.d && r.d.ok) {
        W.pinFormCurrent = "";
        W.pinFormNext = "";
        W.pinFormPassword = "";
        W.otpCode = "";
        W.otpChallengeId = "";
        W.pinFormMsg = "Wallet PIN saved securely.";
        window.loadWalletDashboard(true);
      } else {
        W.pinFormErr = (r && r.d && r.d.error) || "Could not save Wallet PIN.";
      }
      reRender();
    });
  };

  window.walletAddPaymentMethod = function () {
    W.pmErr = "";
    W.pmMsg = "";
    W.submitting = true;
    reRender();
    apiReq("POST", "wallet/payment-methods", {
      method_type: W.pmMethodType,
      label: W.pmLabel,
      account_number: W.pmAccount,
      currency: W.pmCurrency,
      is_default: W.pmDefault,
    }).then(function (r) {
      W.submitting = false;
      if (r && r.ok && r.d && r.d.ok) {
        W.pmAccount = "";
        W.pmLabel = "";
        W.pmMsg = "Payment method linked.";
        window.loadWalletDashboard(true);
      } else {
        W.pmErr = (r && r.d && r.d.error) || "Could not link payment method.";
      }
      reRender();
    });
  };

  window.walletRemovePaymentMethod = function (id) {
    apiReq("DELETE", "wallet/payment-methods/" + encodeURIComponent(id)).then(function (r) {
      if (r && r.ok) {
        notify("Payment method removed.");
        window.loadWalletDashboard(true);
      } else {
        notify((r && r.d && r.d.error) || "Could not remove method.");
      }
    });
  };

  window.walletOpenReceipt = function (txId) {
    var txList = (W.data && W.data.transactions) || [];
    var localMatch = txList.find(function (t) { return t.id === txId || t.reference === txId; });
    if (localMatch) {
      W.receiptTx = localMatch;
      reRender();
      return;
    }
    apiReq("GET", "wallet/transactions/" + encodeURIComponent(txId) + "/receipt").then(function (r) {
      if (r && r.ok && r.d && r.d.transaction) {
        W.receiptTx = r.d.transaction;
        reRender();
      } else {
        notify((r && r.d && r.d.error) || "Receipt unavailable.");
      }
    });
  };

  function renderReceiveQr(walletId) {
    setTimeout(function () {
      var box = document.getElementById("walletQrTarget");
      if (!box || !walletId) return;
      var payload = "procinity:wallet:" + walletId;
      function draw() {
        if (typeof window.qrcode !== "function") return;
        try {
          var qr = window.qrcode(0, "M");
          qr.addData(payload);
          qr.make();
          box.innerHTML = qr.createSvgTag({ scalable: true, margin: 2 });
          var svg = box.querySelector("svg");
          if (svg) {
            svg.style.width = "148px";
            svg.style.height = "148px";
            svg.style.display = "block";
            svg.style.background = "#fff";
            svg.style.borderRadius = "10px";
          }
        } catch (e) {}
      }
      if (typeof window.qrcode === "function") {
        draw();
      } else {
        var s = document.createElement("script");
        s.src = "vendor/qrcode.js";
        s.onload = draw;
        document.head.appendChild(s);
      }
    }, 0);
  }

  function renderConfirmationPanel(q, action) {
    if (!q) return "";
    var custody = (W.data && W.data.custody) || q.custody || {};
    var otpAction = action === "withdrawal" ? "withdrawal" : "p2p_send";
    var lockedNotice = !custody.live_custody_enabled
      ? '<div class="pxw-notice">' +
          '<span style="color:var(--pxw-warn)">' + pxwIcon("info") + '</span>' +
          '<div><div class="pxw-notice-title">Live custody paused</div>' +
          '<div class="pxw-notice-body">' + escHtml(custody.notice || "Licensed partner approval is pending.") + '</div></div>' +
        '</div>'
      : "";

    return (
      '<section class="pxw-section" data-wallet-confirm="1" style="gap:14px">' +
        '<div class="pxw-section-head">' +
          '<div class="pxw-section-title" style="font-size:19px">Confirm ' + (action === "deposit" ? "Deposit" : (action === "withdrawal" ? "Withdrawal" : "Transfer")) + '</div>' +
          '<button type="button" class="pxw-link" onclick="_wallet.quote=null;render()">Edit</button>' +
        '</div>' +
        '<div class="pxw-list">' +
          (q.recipient
            ? '<div class="pxw-kv"><span class="pxw-kv-k">Recipient</span><span class="pxw-kv-v">' + escHtml(q.recipient.name) + (q.recipient.handle ? ' (@' + escHtml(q.recipient.handle) + ')' : '') + ' · ' + escHtml(q.recipient.wallet_id) + '</span></div>'
            : '<div class="pxw-kv"><span class="pxw-kv-k">Payment method</span><span class="pxw-kv-v" style="display:inline-flex;align-items:center;gap:8px">' + railBadgeHTML(W.method) + '<span>' + escHtml((q.method && q.method.label) || W.method) + '</span></span></div>') +
          (W.accountNumber && action !== "p2p_send"
            ? '<div class="pxw-kv"><span class="pxw-kv-k">Account</span><span class="pxw-kv-v">' + escHtml(W.accountNumber) + '</span></div>'
            : '') +
          '<div class="pxw-kv"><span class="pxw-kv-k">Amount</span><span class="pxw-kv-v">' + escHtml(q.amount_formatted) + '</span></div>' +
          '<div class="pxw-kv"><span class="pxw-kv-k">Fees</span><span class="pxw-kv-v">' + escHtml(q.fee_formatted) + '</span></div>' +
          '<div class="pxw-kv" style="padding-top:13px"><span style="font-weight:650">Total</span><span style="font-size:20px;font-weight:700;color:var(--act)">' + escHtml(q.total_formatted) + '</span></div>' +
          (W.note ? '<div class="pxw-kv"><span class="pxw-kv-k">Note</span><span class="pxw-kv-v" style="font-weight:500">' + escHtml(W.note) + '</span></div>' : '') +
        '</div>' +
        (!q.sufficient_balance
          ? '<div class="pxw-err">Insufficient balance (Available: ' + escHtml(q.available_formatted) + ').</div>'
          : '') +
        (q.requires_pin
          ? '<div class="pxw-field"><label>Wallet PIN (4–6 digits)</label>' +
            '<input type="password" inputmode="numeric" maxlength="6" placeholder="Enter Wallet PIN" value="' + escHtml(W.pinInput) + '" oninput="_wallet.pinInput=this.value" autocomplete="off"></div>'
          : '') +
        (q.requires_otp
          ? '<div class="pxw-field"><label>OTP Verification Code</label>' +
              '<div style="display:flex;gap:8px">' +
                '<input type="text" inputmode="numeric" maxlength="6" placeholder="6-digit OTP" value="' + escHtml(W.otpCode) + '" oninput="_wallet.otpCode=this.value" style="flex:1;min-width:0">' +
                '<button type="button" class="pxw-btn-sec" style="white-space:nowrap;flex:none" onclick="walletSendOtp(\'' + otpAction + '\',\'tx\')">' + (W.otpSending ? "Sending…" : "Send OTP") + '</button>' +
              '</div>' +
            '</div>'
          : '') +
        lockedNotice +
        (W.actionErr ? '<div class="pxw-err">' + escHtml(W.actionErr) + '</div>' : '') +
        (W.actionMsg ? '<div class="pxw-ok">' + escHtml(W.actionMsg) + '</div>' : '') +
        '<button type="button" class="pxw-btn-pri" ' + (W.submitting ? 'disabled ' : '') + 'onclick="walletExecuteConfirmed(\'' + action + '\')">' +
          (W.submitting ? "Processing…" : "Confirm & " + (action === "deposit" ? "Deposit" : (action === "withdrawal" ? "Withdraw" : "Send Money"))) +
        '</button>' +
      '</section>'
    );
  }

  function renderTransactionList(txs, emptyMsg) {
    if (!txs || !txs.length) {
      if (!emptyMsg) return "";
      return '<div class="pxw-empty">' + escHtml(emptyMsg) + '</div>';
    }
    return '<div class="pxw-list">' + txs.map(function (tx) {
      var isIn = tx.direction === "in";
      var sign = isIn ? "+" : "-";
      var stCol = statusLabelColor(tx.status);
      var statusSuffix = tx.status && tx.status !== "successful"
        ? ' · <span style="color:' + stCol + ';font-weight:600;text-transform:capitalize">' + escHtml(tx.status) + '</span>'
        : '';
      return (
        '<button type="button" class="pxw-row" onclick="walletOpenReceipt(\'' + escHtml(tx.id) + '\')">' +
          '<div class="pxw-row-lead">' +
            '<span class="pxw-tx-ico' + (isIn ? ' in' : '') + '" aria-hidden="true">' + pxwIcon(txIconName(tx)) + '</span>' +
            '<div class="pxw-row-main">' +
              '<div class="pxw-row-title">' + escHtml(tx.counterparty_name || txTypeLabel(tx.type)) + '</div>' +
              '<div class="pxw-row-meta">' + escHtml(txTypeLabel(tx.type)) + statusSuffix + '</div>' +
            '</div>' +
          '</div>' +
          '<div class="pxw-row-right">' +
            '<div class="pxw-row-amt' + (isIn ? ' in' : '') + '">' + sign + escHtml(tx.amount_formatted) + '</div>' +
            '<div class="pxw-row-date">' + escHtml(fmtShortDate(tx.created_at)) + '</div>' +
          '</div>' +
        '</button>'
      );
    }).join("") + '</div>';
  }

  function renderReceiptCard(tx) {
    if (!tx) return "";
    var r = tx.receipt || {};
    var stCol = statusLabelColor(tx.status);
    return (
      '<section class="pxw-section" data-wallet-receipt="1" style="gap:14px;padding-top:6px">' +
        '<div class="pxw-section-head">' +
          '<div><div class="pxw-section-title" style="font-size:20px">Transaction Receipt</div><div class="mu" style="font-size:12.5px;margin-top:2px;font-variant-numeric:tabular-nums">' + escHtml(tx.reference) + '</div></div>' +
          '<button type="button" class="pxw-link pxw-link-mu" onclick="_wallet.receiptTx=null;render()">Close</button>' +
        '</div>' +
        '<div style="text-align:center;padding:22px 0;border-top:1px solid var(--pxw-div);border-bottom:1px solid var(--pxw-div);font-variant-numeric:tabular-nums">' +
          '<div class="mu" style="font-size:13px">' + escHtml(txTypeLabel(tx.type)) + '</div>' +
          '<div style="font-size:34px;font-weight:700;letter-spacing:-.025em;margin:6px 0">' + escHtml(tx.amount_formatted) + '</div>' +
          '<div style="font-size:13px;font-weight:650;color:' + stCol + ';text-transform:capitalize">' + escHtml(tx.status) + '</div>' +
        '</div>' +
        '<div class="pxw-list">' +
          '<div class="pxw-kv"><span class="pxw-kv-k">Reference</span><span class="pxw-kv-v">' + escHtml(tx.reference) + '</span></div>' +
          '<div class="pxw-kv"><span class="pxw-kv-k">Date</span><span class="pxw-kv-v">' + escHtml(fmtDate(tx.created_at)) + '</span></div>' +
          '<div class="pxw-kv"><span class="pxw-kv-k">Counterparty</span><span class="pxw-kv-v">' + escHtml(tx.counterparty_name || "Wallet") + '</span></div>' +
          '<div class="pxw-kv"><span class="pxw-kv-k">Amount</span><span class="pxw-kv-v">' + escHtml(tx.amount_formatted) + '</span></div>' +
          '<div class="pxw-kv"><span class="pxw-kv-k">Fee</span><span class="pxw-kv-v">' + escHtml(tx.fee_formatted) + '</span></div>' +
          '<div class="pxw-kv"><span class="pxw-kv-k">Total</span><span class="pxw-kv-v" style="font-weight:700">' + escHtml(tx.total_formatted) + '</span></div>' +
          (tx.provider_method ? '<div class="pxw-kv"><span class="pxw-kv-k">Method</span><span class="pxw-kv-v">' + escHtml(tx.provider_method) + '</span></div>' : '') +
          (tx.provider_ref ? '<div class="pxw-kv"><span class="pxw-kv-k">Provider ref</span><span class="pxw-kv-v">' + escHtml(tx.provider_ref) + '</span></div>' : '') +
          (tx.note ? '<div class="pxw-kv"><span class="pxw-kv-k">Note</span><span class="pxw-kv-v" style="font-weight:500">' + escHtml(tx.note) + '</span></div>' : '') +
          (r.failure_reason || tx.failure_reason ? '<div class="pxw-kv"><span class="pxw-kv-k">Reason</span><span class="pxw-kv-v" style="color:var(--pxw-err)">' + escHtml(r.failure_reason || tx.failure_reason) + '</span></div>' : '') +
        '</div>' +
        '<button type="button" class="pxw-btn-sec" onclick="walletCopyCurrentReceiptRef()" style="width:100%">Copy receipt reference</button>' +
      '</section>'
    );
  }

  window.copyWalletRef = function (ref) { copyText(ref, "Reference"); };
  window.copyWalletId = function (wid) { copyText(wid, "Wallet ID"); };
  window.walletCopyMyId = function () { copyText((W.data && W.data.wallet && W.data.wallet.wallet_id) || "", "Wallet ID"); };
  window.walletCopySelfHandle = function () { if (window.PX && PX.u && PX.u.handle) copyText("@" + PX.u.handle, "Username"); };
  window.walletCopyCurrentReceiptRef = function () { if (W.receiptTx && W.receiptTx.reference) copyText(W.receiptTx.reference, "Reference"); };
  window.walletUseSavedMethod = function (pmId) {
    var saved = (W.data && W.data.saved_payment_methods) || [];
    var found = saved.find(function (pm) { return pm.id === pmId; });
    if (found) {
      W.accountNumber = found.masked_account || "";
      reRender();
    }
  };

  function renderRecipientLookupBlock(placeholder) {
    var list = (W.recipientMatches || []).map(function (m) {
      var sel = W.selectedRecipient && W.selectedRecipient.user_id === m.user_id;
      return (
        '<button type="button" class="pxw-match' + (sel ? ' on' : '') + '" onclick="walletSelectRecipient(\'' + escHtml(m.user_id) + '\')">' +
          '<div class="pxw-row-main">' +
            '<div class="pxw-row-title">' + escHtml(m.name) + (m.handle ? ' <span class="mu" style="font-weight:400">@' + escHtml(m.handle) + '</span>' : '') + '</div>' +
            '<div class="pxw-row-meta" style="font-variant-numeric:tabular-nums">' + escHtml(m.wallet_id) + (m.masked_phone ? ' · ' + escHtml(m.masked_phone) : '') + (m.is_self ? ' · Your account' : '') + '</div>' +
          '</div>' +
          '<span style="font-size:12.5px;font-weight:600;color:' + (sel ? 'var(--act)' : 'var(--mu)') + '">' + (sel ? 'Selected' : 'Select') + '</span>' +
        '</button>'
      );
    }).join("");

    return (
      '<div style="display:grid;gap:8px">' +
        '<div style="display:flex;gap:8px">' +
          '<input id="walletRecipientInput" placeholder="' + escHtml(placeholder || "@username, phone number, or PXW Wallet ID") + '" value="' + escHtml(W.recipientQuery) + '" oninput="_wallet.recipientQuery=this.value" onkeydown="if(event.key===\'Enter\')walletLookupRecipient(this.value)" style="flex:1;min-width:0">' +
          '<button type="button" class="pxw-btn-sec" onclick="walletLookupRecipient()" style="white-space:nowrap;flex:none">' + (W.lookupLoading ? "Finding…" : "Find") + '</button>' +
        '</div>' +
        (W.lookupErr ? '<div class="pxw-err">' + escHtml(W.lookupErr) + '</div>' : '') +
        (list ? '<div class="pxw-list">' + list + '</div>' : '') +
      '</div>'
    );
  }

  window.walletView = function () {
    ensureWalletStyles();
    if (!window.PX || !PX.u) {
      return (
        '<div class="pxw-root" data-procinity-wallet="1">' +
          '<div class="pxw-guest">' +
            '<div>' +
              '<div style="font-size:24px;font-weight:700;letter-spacing:-.02em">Procinity Wallet</div>' +
              '<p class="mu" style="margin:8px 0 0;font-size:15px;line-height:1.5">Sign in to manage your Wallet ID, person-to-person transfers, payment methods, and transaction receipts securely.</p>' +
            '</div>' +
            '<button type="button" class="pxw-btn-pri" onclick="authRun(\'Sign in to open Procinity Wallet.\',function(){loadWalletDashboard(true);render()},\'in\')">Sign in</button>' +
          '</div>' +
        '</div>'
      );
    }

    var uid = String(PX.u.id || "");
    if (W.uid !== uid || (!W.data && !W.loading && !W.err)) {
      setTimeout(function () { window.loadWalletDashboard(false); }, 0);
    }

    if (W.loading && !W.data) {
      return (
        '<div class="pxw-root" data-procinity-wallet="1">' +
          '<div class="pxw-guest" style="gap:6px">' +
            '<div style="font-size:17px;font-weight:650">Loading Procinity Wallet…</div>' +
            '<div class="mu" style="font-size:13.5px">Retrieving balance and security status.</div>' +
          '</div>' +
        '</div>'
      );
    }
    if (W.err && !W.data) {
      return (
        '<div class="pxw-root" data-procinity-wallet="1">' +
          '<div class="pxw-guest">' +
            '<div>' +
              '<div style="font-size:19px;font-weight:680;color:var(--pxw-err)">Wallet unavailable</div>' +
              '<div class="mu" style="margin-top:4px;font-size:14px">' + escHtml(W.err) + '</div>' +
            '</div>' +
            '<button type="button" class="pxw-btn-pri" onclick="loadWalletDashboard(true)">Retry</button>' +
          '</div>' +
        '</div>'
      );
    }

    var d = W.data || {};
    var wal = d.wallet || {};
    var bal = d.balance || { available_formatted: "UGX 0", available_minor: 0 };
    var custody = d.custody || {};
    var catalog = Array.isArray(d.payment_method_catalog) ? d.payment_method_catalog : [];
    var savedPMs = Array.isArray(d.saved_payment_methods) ? d.saved_payment_methods : [];
    var recent = Array.isArray(d.recent_transactions) ? d.recent_transactions : [];
    var allTx = Array.isArray(d.transactions) ? d.transactions : [];
    var incomingReqs = Array.isArray(d.incoming_requests) ? d.incoming_requests : [];
    var outgoingReqs = Array.isArray(d.outgoing_requests) ? d.outgoing_requests : [];

    if (W.receiptTx) {
      return '<div class="pxw-root" data-procinity-wallet="1">' + renderReceiptCard(W.receiptTx) + '</div>';
    }

    var custodyBanner = !custody.live_custody_enabled
      ? '<div class="pxw-notice" data-wallet-custody-banner="locked">' +
          '<span style="color:var(--pxw-warn)">' + pxwIcon("info") + '</span>' +
          '<div>' +
            '<div class="pxw-notice-title">Live Transfers Pending Activation</div>' +
            '<div class="pxw-notice-body">' + escHtml(custody.notice || "Live deposits, withdrawals, and P2P transfers remain disabled until licensed payment partner and regulatory approval are confirmed.") + '</div>' +
          '</div>' +
        '</div>'
      : '';

    var frozenBanner = wal.status !== "active"
      ? '<div class="pxw-notice pxw-notice-err">' +
          '<span style="color:var(--pxw-err)">' + pxwIcon("info") + '</span>' +
          '<div>' +
            '<div class="pxw-notice-title">Wallet ' + escHtml(wal.status) + '</div>' +
            '<div class="pxw-notice-body">' + escHtml(wal.freeze_reason || "Contact Procinity support for review.") + '</div>' +
          '</div>' +
        '</div>'
      : '';

    var heroSection =
      '<header class="pxw-hero">' +
        '<div class="pxw-hero-top">' +
          '<div style="min-width:0">' +
            '<div class="pxw-hero-label">Available balance</div>' +
            '<div class="pxw-balance" data-wallet-balance="1">' + escHtml(bal.available_formatted || "UGX 0") + '</div>' +
            (Number(bal.pending_inbound_minor || 0) > 0 || Number(bal.pending_withdrawal_minor || 0) > 0
              ? '<div class="pxw-pending-line">Pending in: UGX ' + Number(bal.pending_inbound_minor || 0).toLocaleString() + ' · Held withdrawals: UGX ' + Number(bal.pending_withdrawal_minor || 0).toLocaleString() + '</div>'
              : '') +
          '</div>' +
          '<div class="pxw-menu-wrap">' +
            '<button type="button" class="pxw-more-btn" aria-label="Wallet menu" title="Wallet menu" onclick="event.stopPropagation();_wallet.menuOpen=!_wallet.menuOpen;reRender()">' +
              '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/></svg>' +
            '</button>' +
            (W.menuOpen
              ? '<div class="pxw-menu-dropdown">' +
                  '<button type="button" class="pxw-menu-item" onclick="_wallet.menuOpen=false;walletSwitchSub(\'security\')">' +
                    pxwIcon("lock") +
                    '<span>' + (wal.has_pin ? "PIN & Security" : "Set Wallet PIN") + '</span>' +
                  '</button>' +
                  '<div style="padding:8px 12px;border-top:1px solid var(--pxw-div);display:grid;gap:6px">' +
                    '<div style="font-size:11.5px;font-weight:600;color:var(--mu)">Wallet Currency</div>' +
                    '<select onchange="_wallet.currency=this.value;reRender()" style="width:100%;padding:6px 8px;border-radius:8px;background:var(--pxw-surf);color:var(--tx);border:1px solid var(--pxw-div);font-size:12.5px">' +
                      ['UGX', 'USD', 'EUR', 'GBP', 'JPY', 'AUD'].map(function(c) {
                        return '<option value="' + c + '"' + ((W.currency || "UGX") === c ? ' selected' : '') + '>' + c + '</option>';
                      }).join('') +
                    '</select>' +
                  '</div>' +
                '</div>'
              : '') +
          '</div>' +
        '</div>' +
        '<div class="pxw-id-row" style="align-items:center">' +
          '<div class="pxw-id-inline">' +
            '<span>Wallet ID</span>' +
            '<span class="pxw-id-val" data-wallet-id="1">' + escHtml(wal.wallet_id || "—") + '</span>' +
            '<button type="button" class="pxw-icon-btn" aria-label="Copy Wallet ID" title="Copy Wallet ID" onclick="walletCopyMyId()">' + pxwIcon("copy") + '</button>' +
          '</div>' +
          '<div style="display:flex;align-items:center;gap:6px;margin-right:12px">' +
            '<button type="button" class="pxw-withdraw-btn' + (W.sub === "withdraw" ? ' on' : '') + '" data-wallet-action="withdraw" aria-label="Withdraw" title="Withdraw" onclick="walletSwitchSub(\'withdraw\')" style="width:32px;height:32px;min-height:32px">' +
              pxwIcon("withdraw") +
            '</button>' +
            '<span style="font-size:12.5px;font-weight:600;color:' + (W.sub === "withdraw" ? 'var(--act)' : 'var(--tx)') + '">Withdraw</span>' +
          '</div>' +
        '</div>' +
      '</header>';

    var actions = [
      ["send", "Send"],
      ["receive", "Receive"],
      ["add", "Deposit"],
      ["request", "Request"],
    ];
    var actionStrip =
      '<div class="pxw-actions">' +
        actions.map(function (a) {
          var active = W.sub === a[0];
          return (
            '<button type="button" class="pxw-act' + (active ? ' on' : '') + '" data-wallet-action="' + a[0] + '" onclick="walletSwitchSub(\'' + a[0] + '\')">' +
              '<span class="pxw-act-circle" aria-hidden="true">' + pxwIcon(a[0]) + '</span>' +
              '<span class="pxw-act-label">' + a[1] + '</span>' +
            '</button>'
          );
        }).join("") +
      '</div>';

    var bodyHtml = "";

    if (W.sub === "overview") {
      var pendingIn = incomingReqs.filter(function (x) { return x.status === "pending"; });
      bodyHtml =
        (pendingIn.length
          ? '<section class="pxw-section">' +
              '<div class="pxw-section-head">' +
                '<div class="pxw-section-title">Incoming requests</div>' +
                '<button type="button" class="pxw-link" onclick="walletSwitchSub(\'receive\')">View all</button>' +
              '</div>' +
              '<div class="pxw-list">' +
                pendingIn.slice(0, 3).map(function (rq) {
                  return (
                    '<div class="pxw-row">' +
                      '<div class="pxw-row-lead">' +
                        '<span class="pxw-tx-ico in" aria-hidden="true">' + pxwIcon("request") + '</span>' +
                        '<div class="pxw-row-main">' +
                          '<div class="pxw-row-title">' + escHtml(rq.requester_name) + '</div>' +
                          '<div class="pxw-row-meta">' + escHtml(rq.amount_formatted) + (rq.note ? ' · ' + escHtml(rq.note) : '') + '</div>' +
                        '</div>' +
                      '</div>' +
                      '<button type="button" class="pxw-sm-btn pri" onclick="walletPayIncomingRequest(\'' + escHtml(rq.id) + '\')">Pay</button>' +
                    '</div>'
                  );
                }).join("") +
              '</div>' +
            '</section>'
          : '') +
        '<section class="pxw-section" data-wallet-section="transactions">' +
          '<button type="button" class="pxw-section-head-tap" onclick="walletSwitchSub(\'history\')" aria-label="Open Transaction History">' +
            '<div style="min-width:0;flex:1 1 auto">' +
              '<div class="pxw-section-title">Transactions</div>' +
              '<div class="pxw-head-sub">Recent activity & history</div>' +
            '</div>' +
            '<span class="pxw-head-action">History <svg viewBox="0 0 24 24"><path d="m9 18 6-6-6-6"/></svg></span>' +
          '</button>' +
          renderTransactionList(recent, "") +
        '</section>' +
        '<section class="pxw-section" data-wallet-section="methods" style="margin-top:4px">' +
          '<button type="button" class="pxw-section-head-tap" onclick="walletSwitchSub(\'security\')" aria-label="Open Methods & Security">' +
            '<div style="min-width:0;flex:1 1 auto">' +
              '<div class="pxw-section-title">Methods & Security</div>' +
              '<div class="pxw-head-sub">Payment rails, cards & PIN</div>' +
            '</div>' +
            '<span class="pxw-head-action">Manage <svg viewBox="0 0 24 24"><path d="m9 18 6-6-6-6"/></svg></span>' +
          '</button>' +
          '<div class="pxw-list">' +
            catalog.map(function (m) {
              var id = String(m.id || "").toLowerCase();
              var subText = "";
              var speedBadge = "";
              if (id.indexOf("mtn") !== -1) {
                subText = "Instant deposit & withdrawal · 077, 078, 076";
                speedBadge = '<span class="pxw-speed-tag instant"><span class="pxw-dot"></span>Instant</span>';
              } else if (id.indexOf("airtel") !== -1) {
                subText = "Instant deposit & withdrawal · 070, 075, 074";
                speedBadge = '<span class="pxw-speed-tag instant"><span class="pxw-dot"></span>Instant</span>';
              } else if (id.indexOf("card") !== -1 || id.indexOf("visa") !== -1) {
                subText = "Debit & credit cards · 3D Secure";
                speedBadge = '<span class="pxw-speed-tag instant"><span class="pxw-dot"></span>Instant</span>';
              } else if (id.indexOf("bank") !== -1) {
                subText = "Stanbic, Centenary, ABSA & all local banks";
                speedBadge = '<span class="pxw-speed-tag">EFT / RTGS</span>';
              } else {
                subText = "SWIFT wire, cross-border remittance & cards";
                speedBadge = '<span class="pxw-speed-tag">1–2 days</span>';
              }
              return (
                '<div class="pxw-row">' +
                  '<div class="pxw-row-lead">' +
                    railBadgeHTML(m) +
                    '<div class="pxw-row-main">' +
                      '<div class="pxw-row-title" style="font-weight:600">' + escHtml(m.label) + '</div>' +
                      '<div class="pxw-rail-sub">' + escHtml(subText) + '</div>' +
                    '</div>' +
                  '</div>' +
                  '<div class="pxw-rail-right">' +
                    speedBadge +
                    '<div class="pxw-rail-curr">' + escHtml(m.currencies.join(" · ")) + '</div>' +
                  '</div>' +
                '</div>'
              );
            }).join("") +
          '</div>' +
        '</section>';
    } else if (W.sub === "send") {
      bodyHtml =
        '<button type="button" class="pxw-back-btn" onclick="walletSwitchSub(\'overview\')"><svg viewBox="0 0 24 24"><path d="m15 18-6-6 6-6"/></svg><span>Back to Overview</span></button>' +
        (W.quote
          ? renderConfirmationPanel(W.quote, "p2p_send")
          : '<section class="pxw-section">' +
              '<div class="pxw-section-title" style="font-size:19px">Send money</div>' +
              '<div class="pxw-section-sub">Find any registered Procinity user by @username, phone number, or Wallet ID.</div>' +
              '<div class="pxw-form">' +
                renderRecipientLookupBlock("@username, phone number, or PXW Wallet ID") +
                '<div class="pxw-field"><label>Amount (' + escHtml(W.currency || "UGX") + ')</label><input type="number" min="1" placeholder="e.g. 25000" value="' + escHtml(W.amount) + '" oninput="_wallet.amount=this.value"></div>' +
                '<div class="pxw-field"><label>Note (optional)</label><input placeholder="What is this for?" value="' + escHtml(W.note) + '" oninput="_wallet.note=this.value"></div>' +
                (W.quoteErr ? '<div class="pxw-err">' + escHtml(W.quoteErr) + '</div>' : '') +
                '<button type="button" class="pxw-btn-pri" onclick="walletRequestQuote(\'p2p_send\')">Review transfer</button>' +
              '</div>' +
            '</section>');
    } else if (W.sub === "receive") {
      renderReceiveQr(wal.wallet_id);
      bodyHtml =
        '<button type="button" class="pxw-back-btn" onclick="walletSwitchSub(\'overview\')"><svg viewBox="0 0 24 24"><path d="m15 18-6-6 6-6"/></svg><span>Back to Overview</span></button>' +
        '<section class="pxw-section">' +
          '<div class="pxw-section-title" style="font-size:19px">Receive money</div>' +
          '<div class="pxw-section-sub">Share your Wallet ID or @username so other Procinity members can pay you directly.</div>' +
          '<div id="walletQrTarget" style="display:flex;justify-content:center;padding:12px 0 8px"></div>' +
          '<div class="pxw-list">' +
            '<div class="pxw-recv-row">' +
              '<div><div class="mu" style="font-size:12px">Your Wallet ID</div><div style="font-weight:700;font-size:15px;font-variant-numeric:tabular-nums">' + escHtml(wal.wallet_id) + '</div></div>' +
              '<button type="button" class="pxw-sm-btn" onclick="walletCopyMyId()">Copy</button>' +
            '</div>' +
            (PX.u.handle
              ? '<div class="pxw-recv-row">' +
                  '<div><div class="mu" style="font-size:12px">Your @username</div><div style="font-weight:600;font-size:15px">@' + escHtml(PX.u.handle) + '</div></div>' +
                  '<button type="button" class="pxw-sm-btn" onclick="walletCopySelfHandle()">Copy</button>' +
                '</div>'
              : '') +
          '</div>' +
        '</section>' +
        '<section class="pxw-section">' +
          '<div class="pxw-section-head"><div class="pxw-section-title">Incoming payment requests</div></div>' +
          (incomingReqs.length
            ? '<div class="pxw-list">' + incomingReqs.map(function (rq) {
                return (
                  '<div style="padding:13px 0;border-bottom:1px solid var(--pxw-div);display:grid;gap:8px">' +
                    '<div class="row"><div><b>' + escHtml(rq.requester_name) + '</b> <span class="mu">@' + escHtml(rq.requester_handle || "") + '</span></div><span style="font-weight:700;font-variant-numeric:tabular-nums">' + escHtml(rq.amount_formatted) + '</span></div>' +
                    '<div class="mu" style="font-size:12.5px">' + escHtml(rq.reference) + (rq.note ? ' · ' + escHtml(rq.note) : '') + ' · <span style="color:' + statusLabelColor(rq.status) + ';font-weight:600">' + escHtml(rq.status) + '</span></div>' +
                    (rq.status === "pending"
                      ? '<div style="display:flex;gap:8px"><button type="button" class="pxw-btn-pri" style="flex:1;min-height:40px;font-size:13.5px" onclick="walletPayIncomingRequest(\'' + escHtml(rq.id) + '\')">Pay request</button><button type="button" class="pxw-btn-sec" style="flex:1;min-height:40px" onclick="walletRespondRequest(\'' + escHtml(rq.id) + '\',\'decline\')">Decline</button></div>'
                      : '') +
                  '</div>'
                );
              }).join("") + '</div>'
            : '<div class="pxw-empty">No incoming payment requests yet.</div>') +
        '</section>';
    } else if (W.sub === "add" || W.sub === "withdraw") {
      var isWithdraw = W.sub === "withdraw";
      var eligibleMethods = catalog.filter(function (m) { return isWithdraw ? m.supportsWithdrawal : m.supportsDeposit; });
      if (!eligibleMethods.some(function (m) { return m.id === W.method; }) && eligibleMethods.length) {
        W.method = eligibleMethods[0].id;
      }
      var activeSpec = eligibleMethods.find(function (m) { return m.id === W.method; }) || eligibleMethods[0] || {};
      bodyHtml =
        '<button type="button" class="pxw-back-btn" onclick="walletSwitchSub(\'overview\')"><svg viewBox="0 0 24 24"><path d="m15 18-6-6 6-6"/></svg><span>Back to Overview</span></button>' +
        (W.quote
          ? renderConfirmationPanel(W.quote, isWithdraw ? "withdrawal" : "deposit")
          : '<section class="pxw-section">' +
              '<div class="pxw-section-title" style="font-size:19px">' + (isWithdraw ? "Withdraw money" : "Deposit") + '</div>' +
              '<div class="pxw-form">' +
                '<div class="pxw-field"><label>Payment method</label>' +
                  '<select onchange="_wallet.method=this.value;render()">' +
                    eligibleMethods.map(function (m) {
                      return '<option value="' + escHtml(m.id) + '"' + (W.method === m.id ? ' selected' : '') + '>' + escHtml(m.label) + '</option>';
                    }).join("") +
                  '</select>' +
                '</div>' +
                (savedPMs.filter(function (pm) { return pm.method_type === W.method; }).length
                  ? '<div class="pxw-field"><label>Saved methods (tap to use)</label><div style="display:flex;gap:6px;flex-wrap:wrap">' +
                      savedPMs.filter(function (pm) { return pm.method_type === W.method; }).map(function (pm) {
                        return '<button type="button" class="pxw-sm-btn" onclick="walletUseSavedMethod(\'' + escHtml(pm.id) + '\')">' + escHtml(pm.label) + ' · ' + escHtml(pm.masked_account) + '</button>';
                      }).join("") +
                    '</div></div>'
                  : '') +
                '<div class="pxw-field"><label>' + (isWithdraw ? "Destination account / phone" : "Source account / phone / card") + '</label>' +
                  '<input placeholder="' + escHtml(activeSpec.accountHint || "Account or mobile number") + '" value="' + escHtml(W.accountNumber) + '" oninput="_wallet.accountNumber=this.value">' +
                '</div>' +
                '<div class="pxw-field"><label>Amount (' + escHtml(W.currency || "UGX") + ')</label>' +
                  '<input type="number" min="1" placeholder="e.g. 50000" value="' + escHtml(W.amount) + '" oninput="_wallet.amount=this.value">' +
                '</div>' +
                (W.quoteErr ? '<div class="pxw-err">' + escHtml(W.quoteErr) + '</div>' : '') +
                '<button type="button" class="pxw-btn-pri" onclick="walletRequestQuote(\'' + (isWithdraw ? "withdrawal" : "deposit") + '\')">' + (isWithdraw ? "Review withdrawal" : "Review deposit") + '</button>' +
              '</div>' +
            '</section>');
    } else if (W.sub === "request") {
      bodyHtml =
        '<button type="button" class="pxw-back-btn" onclick="walletSwitchSub(\'overview\')"><svg viewBox="0 0 24 24"><path d="m15 18-6-6 6-6"/></svg><span>Back to Overview</span></button>' +
        '<section class="pxw-section">' +
          '<div class="pxw-section-title" style="font-size:19px">Request money</div>' +
          '<div class="pxw-section-sub">Request a direct payment from any registered Procinity user.</div>' +
          '<div class="pxw-form">' +
            renderRecipientLookupBlock("Payer @username, phone number, or PXW Wallet ID") +
            '<div class="pxw-field"><label>Amount (' + escHtml(W.currency || "UGX") + ')</label><input type="number" min="1" placeholder="e.g. 20000" value="' + escHtml(W.amount) + '" oninput="_wallet.amount=this.value"></div>' +
            '<div class="pxw-field"><label>Reason / Note</label><input placeholder="e.g. Order settlement or split bill" value="' + escHtml(W.note) + '" oninput="_wallet.note=this.value"></div>' +
            (W.actionErr ? '<div class="pxw-err">' + escHtml(W.actionErr) + '</div>' : '') +
            (W.actionMsg ? '<div class="pxw-ok">' + escHtml(W.actionMsg) + '</div>' : '') +
            '<button type="button" class="pxw-btn-pri" ' + (W.submitting ? 'disabled ' : '') + 'onclick="walletSendRequest()">' + (W.submitting ? "Sending…" : "Send money request") + '</button>' +
          '</div>' +
        '</section>' +
        '<section class="pxw-section">' +
          '<div class="pxw-section-head"><div class="pxw-section-title">Outgoing requests</div></div>' +
          (outgoingReqs.length
            ? '<div class="pxw-list">' + outgoingReqs.map(function (rq) {
                return (
                  '<div class="pxw-row">' +
                    '<div class="pxw-row-main">' +
                      '<div class="pxw-row-title">' + escHtml(rq.payer_name || "Member") + ' · ' + escHtml(rq.amount_formatted) + '</div>' +
                      '<div class="pxw-row-meta">' + escHtml(rq.reference) + ' · <span style="color:' + statusLabelColor(rq.status) + ';font-weight:600">' + escHtml(rq.status) + '</span></div>' +
                    '</div>' +
                    (rq.status === "pending" ? '<button type="button" class="pxw-sm-btn" onclick="walletRespondRequest(\'' + escHtml(rq.id) + '\',\'cancel\')">Cancel</button>' : '') +
                  '</div>'
                );
              }).join("") + '</div>'
            : '<div class="pxw-empty">No outgoing payment requests yet.</div>') +
        '</section>';
    } else if (W.sub === "history") {
      var qLower = String(W.historyQuery || "").trim().toLowerCase();
      var filtered = allTx.filter(function (tx) {
        if (W.historyFilter !== "all" && tx.status !== W.historyFilter) return false;
        if (qLower) {
          var hay = (tx.reference + " " + tx.counterparty_name + " " + tx.note + " " + tx.provider_method).toLowerCase();
          if (hay.indexOf(qLower) === -1) return false;
        }
        return true;
      });
      bodyHtml =
        '<section class="pxw-section" style="gap:10px">' +
          '<button type="button" class="pxw-back-btn" onclick="walletSwitchSub(\'overview\')">' +
            '<svg viewBox="0 0 24 24"><path d="m15 18-6-6 6-6"/></svg>' +
            '<span>Back to Overview</span>' +
          '</button>' +
          '<div class="pxw-section-title" style="font-size:19px;padding:2px 0 6px">Transaction history</div>' +
          '<input type="search" placeholder="Filter by reference, counterparty, or note" value="' + escHtml(W.historyQuery) + '" oninput="_wallet.historyQuery=this.value;render()">' +
          '<div class="pxw-filters">' +
            ["all", "pending", "successful", "failed", "reversed"].map(function (st) {
              return '<button type="button" class="pxw-filter' + (W.historyFilter === st ? ' on' : '') + '" onclick="_wallet.historyFilter=\'' + st + '\';render()">' + st.charAt(0).toUpperCase() + st.slice(1) + '</button>';
            }).join("") +
          '</div>' +
          renderTransactionList(filtered, "No transactions match the selected filter.") +
        '</section>';
    } else if (W.sub === "security") {
      var hasPin = !!wal.has_pin;
      bodyHtml =
        '<section class="pxw-section" style="gap:10px">' +
          '<button type="button" class="pxw-back-btn" onclick="walletSwitchSub(\'overview\')">' +
            '<svg viewBox="0 0 24 24"><path d="m15 18-6-6 6-6"/></svg>' +
            '<span>Back to Overview</span>' +
          '</button>' +
          '<div class="pxw-section-title" style="font-size:19px;padding:2px 0 6px">Methods & Security</div>' +
          '<div style="font-size:16px;font-weight:650;margin-top:6px">' + (hasPin ? "Change Wallet PIN" : "Create Wallet PIN") + '</div>' +
          '<div class="pxw-section-sub">Your 4–6 digit Wallet PIN authorizes transfers and withdrawals on the server.</div>' +
          '<div class="pxw-form">' +
            (hasPin
              ? '<input type="password" inputmode="numeric" maxlength="6" placeholder="Current Wallet PIN" value="' + escHtml(W.pinFormCurrent) + '" oninput="_wallet.pinFormCurrent=this.value">'
              : (!d.otp_email_configured && PX.u.hasPassword
                  ? '<input type="password" placeholder="Account password (identity check)" value="' + escHtml(W.pinFormPassword) + '" oninput="_wallet.pinFormPassword=this.value">'
                  : '')) +
            '<input type="password" inputmode="numeric" maxlength="6" placeholder="New Wallet PIN (4–6 digits)" value="' + escHtml(W.pinFormNext) + '" oninput="_wallet.pinFormNext=this.value">' +
            '<div style="display:flex;gap:8px">' +
              '<input type="text" inputmode="numeric" maxlength="6" placeholder="OTP code (email)" value="' + escHtml(W.otpCode) + '" oninput="_wallet.otpCode=this.value" style="flex:1;min-width:0">' +
              '<button type="button" class="pxw-btn-sec" style="white-space:nowrap;flex:none" onclick="walletSendOtp(\'' + (hasPin ? "pin_change" : "pin_set") + '\',\'pin\')">' + (W.otpSending ? "Sending…" : "Send OTP") + '</button>' +
            '</div>' +
            (W.pinFormErr ? '<div class="pxw-err">' + escHtml(W.pinFormErr) + '</div>' : '') +
            (W.pinFormMsg ? '<div class="pxw-ok">' + escHtml(W.pinFormMsg) + '</div>' : '') +
            '<button type="button" class="pxw-btn-pri" onclick="walletSubmitPinForm()">' + (hasPin ? "Update Wallet PIN" : "Save Wallet PIN") + '</button>' +
          '</div>' +
        '</section>' +
        '<div class="pxw-divider"></div>' +
        '<section class="pxw-section" style="padding-top:8px;gap:12px">' +
          '<div class="pxw-section-title" style="font-size:17px">Linked payment methods</div>' +
          (savedPMs.length
            ? '<div class="pxw-list">' + savedPMs.map(function (pm) {
                return (
                  '<div class="pxw-row">' +
                    '<div class="pxw-row-lead">' +
                      railBadgeHTML(pm.method_type) +
                      '<div class="pxw-row-main">' +
                        '<div class="pxw-row-title">' + escHtml(pm.label) + '</div>' +
                        '<div class="pxw-row-meta">' + escHtml(pm.masked_account) + ' · ' + escHtml(pm.currency) + '</div>' +
                      '</div>' +
                    '</div>' +
                    '<button type="button" class="pxw-sm-btn" onclick="walletRemovePaymentMethod(\'' + escHtml(pm.id) + '\')">Remove</button>' +
                  '</div>'
                );
              }).join("") + '</div>'
            : '<div class="pxw-empty" style="padding:6px 0">No linked payment methods yet.</div>') +
          '<div class="pxw-form" style="padding-top:6px">' +
            '<div style="font-weight:600;font-size:14px;color:var(--tx)">Link a new payment method</div>' +
            '<select onchange="_wallet.pmMethodType=this.value">' +
              catalog.map(function (m) {
                return '<option value="' + escHtml(m.id) + '"' + (W.pmMethodType === m.id ? ' selected' : '') + '>' + escHtml(m.label) + '</option>';
              }).join("") +
            '</select>' +
            '<input placeholder="Label (e.g. Personal MTN MoMo)" value="' + escHtml(W.pmLabel) + '" oninput="_wallet.pmLabel=this.value">' +
            '<input placeholder="Mobile number, account, or card last 4" value="' + escHtml(W.pmAccount) + '" oninput="_wallet.pmAccount=this.value">' +
            (W.pmErr ? '<div class="pxw-err">' + escHtml(W.pmErr) + '</div>' : '') +
            (W.pmMsg ? '<div class="pxw-ok">' + escHtml(W.pmMsg) + '</div>' : '') +
            '<button type="button" class="pxw-btn-sec" onclick="walletAddPaymentMethod()" style="width:100%">Link payment method</button>' +
          '</div>' +
        '</section>';
    }

    return (
      '<div class="pxw-root" data-procinity-wallet="1">' +
        custodyBanner +
        frozenBanner +
        heroSection +
        actionStrip +
        bodyHtml +
      '</div>'
    );
  };

  // ---------------- ADMIN WALLET MANAGEMENT ----------------

  window.openAdminWallet = function () {
    window._adminPostsOpen = false;
    window._adminBusinessCardsOpen = false;
    window._adminAlgorithmOpen = false;
    window._adminAccountsOpen = false;
    window._adminAccountDetailId = "";
    window._adminVideosOpen = false;
    window._adminUploadOpen = false;
    window._adminWalletOpen = true;
    reRender();
    window.loadAdminWallet(true);
  };

  window.closeAdminWallet = function () {
    window._adminWalletOpen = false;
    reRender();
  };

  window.loadAdminWallet = function (force) {
    if (!window.PX || !PX.u || !PX.u.is_admin) return false;
    if (AW.loading && !force) return false;
    AW.loading = true;
    AW.err = "";
    return Promise.all([
      apiReq("GET", "admin/wallet/overview"),
      apiReq("GET", "admin/wallet/accounts?status=" + encodeURIComponent(AW.accountsStatus) + "&q=" + encodeURIComponent(AW.accountsQuery)),
      apiReq("GET", "admin/wallet/transactions?status=" + encodeURIComponent(AW.txStatus) + "&q=" + encodeURIComponent(AW.txQuery)),
      apiReq("GET", "admin/wallet/alerts?resolved=" + encodeURIComponent(AW.alertsFilter)),
      apiReq("GET", "admin/wallet/audit"),
    ]).then(function (res) {
      AW.loading = false;
      if (res[0] && res[0].ok && res[0].d) AW.overview = res[0].d;
      else AW.err = (res[0] && res[0].d && res[0].d.error) || "Could not load Admin Wallet overview.";
      if (res[1] && res[1].ok && res[1].d) AW.accounts = res[1].d.accounts || [];
      if (res[2] && res[2].ok && res[2].d) AW.transactions = res[2].d.transactions || [];
      if (res[3] && res[3].ok && res[3].d) AW.alerts = res[3].d.alerts || [];
      if (res[4] && res[4].ok && res[4].d) AW.audit = res[4].d.audit_log || [];
      reRender();
      return true;
    });
  };

  window.adminWalletSubmitFreeze = function (userId, action) {
    AW.actionErr = "";
    AW.msg = "";
    AW.submitting = true;
    reRender();
    apiReq("POST", "admin/wallet/accounts/" + encodeURIComponent(userId) + "/freeze", {
      action: action,
      reason: AW.freezeReason,
    }).then(function (r) {
      AW.submitting = false;
      if (r && r.ok && r.d && r.d.ok) {
        AW.freezeTarget = null;
        AW.freezeReason = "";
        AW.msg = "Wallet " + (action === "freeze" ? "frozen" : "unfrozen") + ".";
        window.loadAdminWallet(true);
      } else {
        AW.actionErr = (r && r.d && r.d.error) || "Could not update wallet status.";
      }
      reRender();
    });
  };

  window.adminWalletSubmitWithdrawalReview = function (txId, decision) {
    AW.actionErr = "";
    AW.msg = "";
    AW.submitting = true;
    reRender();
    apiReq("POST", "admin/wallet/withdrawals/" + encodeURIComponent(txId) + "/review", {
      decision: decision,
      note: AW.reviewNote,
    }).then(function (r) {
      AW.submitting = false;
      if (r && r.ok && r.d && r.d.ok) {
        AW.reviewTarget = null;
        AW.reviewNote = "";
        AW.msg = "Withdrawal decision recorded (" + r.d.status + ").";
        window.loadAdminWallet(true);
      } else {
        AW.actionErr = (r && r.d && r.d.error) || "Withdrawal review failed.";
      }
      reRender();
    });
  };

  window.adminWalletResolveAlert = function (alertId) {
    apiReq("POST", "admin/wallet/alerts/" + encodeURIComponent(alertId) + "/resolve", {
      note: "Reviewed and cleared in Admin Wallet console",
    }).then(function (r) {
      if (r && r.ok) {
        AW.msg = "Security alert marked resolved.";
        window.loadAdminWallet(true);
      } else {
        notify((r && r.d && r.d.error) || "Could not resolve alert.");
      }
    });
  };

  window.adminWalletSelectFreeze = function (userId) {
    var acc = (AW.accounts || []).find(function (x) { return x.user_id === userId; });
    if (!acc) return;
    AW.freezeTarget = { user_id: acc.user_id, wallet_id: acc.wallet_id, status: acc.status };
    AW.freezeReason = "";
    AW.actionErr = "";
    reRender();
  };

  window.adminWalletSelectReview = function (txId) {
    var tx = (AW.transactions || []).find(function (x) { return x.id === txId; });
    if (!tx) return;
    AW.reviewTarget = { id: tx.id, reference: tx.reference, amount_formatted: tx.amount_formatted };
    AW.reviewNote = "";
    AW.actionErr = "";
    reRender();
  };

  window.adminWalletView = function () {
    if (!window.PX || !PX.u || !PX.u.is_admin) return "";
    if (!AW.overview && !AW.loading && !AW.err) {
      setTimeout(function () { window.loadAdminWallet(true); }, 0);
    }

    var ov = AW.overview || {};
    var m = ov.metrics || {};
    var custody = ov.custody || {};
    var kpi = function (label, value, sub) {
      return '<div class="card pad" style="min-width:0"><div class="mu">' + label + '</div><div style="font-size:22px;font-weight:700;margin-top:4px;font-variant-numeric:tabular-nums">' + escHtml(value) + '</div><div class="mu" style="font-size:12px;margin-top:2px">' + escHtml(sub) + '</div></div>';
    };

    var freezeBox = AW.freezeTarget
      ? '<div class="card pad" style="border-color:var(--act);display:grid;gap:8px">' +
          '<div class="name">' + (AW.freezeTarget.status === "frozen" ? "Unfreeze wallet" : "Freeze wallet") + ' · ' + escHtml(AW.freezeTarget.wallet_id) + '</div>' +
          '<input placeholder="Enter required legal / compliance reason" value="' + escHtml(AW.freezeReason) + '" oninput="_adminWallet.freezeReason=this.value">' +
          (AW.actionErr ? '<div style="color:#ef4444;font-size:13px">' + escHtml(AW.actionErr) + '</div>' : '') +
          '<div style="display:flex;gap:8px">' +
            '<button type="button" class="pri" onclick="adminWalletSubmitFreeze(\'' + escHtml(AW.freezeTarget.user_id) + '\',\'' + (AW.freezeTarget.status === "frozen" ? "unfreeze" : "freeze") + '\')" style="flex:1">' + (AW.freezeTarget.status === "frozen" ? "Confirm Unfreeze" : "Confirm Freeze") + '</button>' +
            '<button type="button" class="sec" onclick="_adminWallet.freezeTarget=null;_adminWallet.actionErr=\'\';render()">Cancel</button>' +
          '</div>' +
        '</div>'
      : "";

    var reviewBox = AW.reviewTarget
      ? '<div class="card pad" style="border-color:var(--act);display:grid;gap:8px">' +
          '<div class="name">Review withdrawal · ' + escHtml(AW.reviewTarget.reference) + ' (' + escHtml(AW.reviewTarget.amount_formatted) + ')</div>' +
          '<input placeholder="Enter review reason or payout note" value="' + escHtml(AW.reviewNote) + '" oninput="_adminWallet.reviewNote=this.value">' +
          (AW.actionErr ? '<div style="color:#ef4444;font-size:13px">' + escHtml(AW.actionErr) + '</div>' : '') +
          '<div style="display:flex;gap:8px">' +
            '<button type="button" class="pri" onclick="adminWalletSubmitWithdrawalReview(\'' + escHtml(AW.reviewTarget.id) + '\',\'approve\')" style="flex:1">Approve Payout</button>' +
            '<button type="button" class="sec" style="color:#ef4444;border-color:#ef4444;flex:1" onclick="adminWalletSubmitWithdrawalReview(\'' + escHtml(AW.reviewTarget.id) + '\',\'reject\')">Reject & Reverse</button>' +
            '<button type="button" class="sec" onclick="_adminWallet.reviewTarget=null;_adminWallet.actionErr=\'\';render()">Cancel</button>' +
          '</div>' +
        '</div>'
      : "";

    var tabContent = "";
    if (AW.tab === "accounts") {
      tabContent =
        '<div class="card pad" style="display:grid;gap:10px">' +
          '<div style="display:flex;gap:8px"><input type="search" placeholder="Search wallet ID, name, or @username" value="' + escHtml(AW.accountsQuery) + '" oninput="_adminWallet.accountsQuery=this.value" onkeydown="if(event.key===\'Enter\')loadAdminWallet(true)" style="flex:1;min-width:0"><button type="button" class="sec" onclick="loadAdminWallet(true)">Search</button></div>' +
          '<div style="display:flex;gap:6px;flex-wrap:wrap">' +
            ["all", "active", "frozen"].map(function (st) {
              return '<button type="button" class="chip ' + (AW.accountsStatus === st ? "on" : "") + '" onclick="_adminWallet.accountsStatus=\'' + st + '\';loadAdminWallet(true)">' + st.charAt(0).toUpperCase() + st.slice(1) + '</button>';
            }).join("") +
          '</div>' +
          (AW.accounts.length
            ? AW.accounts.map(function (a) {
                return '<div style="padding-top:10px;border-top:1px solid var(--bd);display:grid;gap:6px">' +
                  '<div class="row"><div><b>' + escHtml(a.name || a.handle || a.email) + '</b> <span class="mu">' + escHtml(a.wallet_id) + '</span></div><span style="font-weight:700;font-variant-numeric:tabular-nums">' + escHtml(a.balance_formatted) + '</span></div>' +
                  '<div class="row"><span class="mu" style="font-size:12px">' + escHtml(a.email) + ' · PIN ' + (a.has_pin ? "Set" : "Unset") + ' · ' + Number(a.tx_count || 0) + ' txns · <b style="color:' + statusLabelColor(a.status) + '">' + escHtml(a.status) + '</b></span>' +
                  '<button type="button" class="sec" style="padding:5px 10px;font-size:12px" onclick="adminWalletSelectFreeze(\'' + escHtml(a.user_id) + '\')">' + (a.status === "frozen" ? "Unfreeze" : "Freeze") + '</button></div>' +
                  (a.freeze_reason ? '<div class="mu" style="font-size:12px;color:#ef4444">Reason: ' + escHtml(a.freeze_reason) + '</div>' : '') +
                '</div>';
              }).join("")
            : '<div class="mu" style="font-size:13px">No wallet accounts found yet.</div>') +
        '</div>';
    } else if (AW.tab === "transactions") {
      tabContent =
        '<div class="card pad" style="display:grid;gap:10px">' +
          '<div style="display:flex;gap:8px"><input type="search" placeholder="Search reference, handle, or failure reason" value="' + escHtml(AW.txQuery) + '" oninput="_adminWallet.txQuery=this.value" onkeydown="if(event.key===\'Enter\')loadAdminWallet(true)" style="flex:1;min-width:0"><button type="button" class="sec" onclick="loadAdminWallet(true)">Search</button></div>' +
          '<div style="display:flex;gap:6px;flex-wrap:wrap">' +
            ["all", "failed", "pending", "successful", "reversed"].map(function (st) {
              return '<button type="button" class="chip ' + (AW.txStatus === st ? "on" : "") + '" onclick="_adminWallet.txStatus=\'' + st + '\';loadAdminWallet(true)">' + st.charAt(0).toUpperCase() + st.slice(1) + '</button>';
            }).join("") +
          '</div>' +
          (AW.transactions.length
            ? AW.transactions.map(function (t) {
                return '<div style="padding-top:10px;border-top:1px solid var(--bd);display:grid;gap:4px">' +
                  '<div class="row"><div><b>' + escHtml(t.reference) + '</b> · <span class="mu">' + escHtml(txTypeLabel(t.type)) + '</span></div><span style="font-weight:700;font-variant-numeric:tabular-nums">' + escHtml(t.amount_formatted) + '</span></div>' +
                  '<div class="row"><span class="mu" style="font-size:12px">' + escHtml(t.sender_handle ? "@" + t.sender_handle : t.sender_email || "System") + ' → ' + escHtml(t.recipient_handle ? "@" + t.recipient_handle : t.destination_mask || "Wallet") + '</span><span style="font-size:12.5px;font-weight:600;color:' + statusLabelColor(t.status) + '">' + escHtml(t.status) + '</span></div>' +
                  (t.failure_reason ? '<div style="font-size:12px;color:#ef4444">' + escHtml(t.failure_reason) + '</div>' : '') +
                '</div>';
              }).join("")
            : '<div class="mu" style="font-size:13px">No matching transactions.</div>') +
        '</div>';
    } else if (AW.tab === "withdrawals") {
      var pendingW = AW.transactions.filter(function (t) { return t.type === "withdrawal"; });
      tabContent =
        '<div class="card pad" style="display:grid;gap:10px">' +
          '<div class="name" style="font-size:16px">Withdrawal requests</div>' +
          (pendingW.length
            ? pendingW.map(function (w) {
                return '<div style="padding-top:10px;border-top:1px solid var(--bd);display:grid;gap:6px">' +
                  '<div class="row"><div><b>' + escHtml(w.reference) + '</b> · ' + escHtml(w.sender_name || w.sender_email || "Member") + '</div><span style="font-weight:700;font-variant-numeric:tabular-nums">' + escHtml(w.amount_formatted) + '</span></div>' +
                  '<div class="row"><span class="mu" style="font-size:12px">' + escHtml(w.provider_method) + ' · ' + escHtml(w.destination_mask) + ' · <b style="color:' + statusLabelColor(w.status) + '">' + escHtml(w.status) + '</b></span>' +
                  (w.status === "pending"
                    ? '<button type="button" class="sec" style="padding:5px 10px;font-size:12px" onclick="adminWalletSelectReview(\'' + escHtml(w.id) + '\')">Review</button>'
                    : '') +
                  '</div>' +
                '</div>';
              }).join("")
            : '<div class="mu" style="font-size:13px">No withdrawal requests recorded.</div>') +
        '</div>';
    } else if (AW.tab === "alerts") {
      tabContent =
        '<div class="card pad" style="display:grid;gap:10px">' +
          '<div style="display:flex;gap:6px">' +
            ["open", "resolved", "all"].map(function (f) {
              return '<button type="button" class="chip ' + (AW.alertsFilter === f ? "on" : "") + '" onclick="_adminWallet.alertsFilter=\'' + f + '\';loadAdminWallet(true)">' + f.charAt(0).toUpperCase() + f.slice(1) + '</button>';
            }).join("") +
          '</div>' +
          (AW.alerts.length
            ? AW.alerts.map(function (al) {
                return '<div style="padding-top:10px;border-top:1px solid var(--bd);display:grid;gap:4px">' +
                  '<div class="row"><b>' + escHtml(al.event_type) + '</b><span style="font-size:12px;font-weight:650;color:' + (al.severity === "critical" || al.severity === "high" ? "#ef4444" : "#eab308") + '">' + escHtml(al.severity) + '</span></div>' +
                  '<div class="mu" style="font-size:12px">' + escHtml(al.wallet_id || al.wallet_user_id || "System") + ' · ' + escHtml(fmtDate(al.created_at)) + '</div>' +
                  (!al.resolved ? '<div><button type="button" class="sec" style="padding:5px 10px;font-size:12px" onclick="adminWalletResolveAlert(\'' + escHtml(al.id) + '\')">Mark resolved</button></div>' : '<div class="mu" style="font-size:12px">Resolved: ' + escHtml(al.resolved_note) + '</div>') +
                '</div>';
              }).join("")
            : '<div class="mu" style="font-size:13px">No suspicious activity alerts in this view.</div>') +
        '</div>';
    } else if (AW.tab === "audit") {
      tabContent =
        '<div class="card pad" style="display:grid;gap:10px">' +
          '<div class="name" style="font-size:16px">Admin wallet audit trail</div>' +
          (AW.audit.length
            ? AW.audit.map(function (au) {
                return '<div style="padding-top:8px;border-top:1px solid var(--bd);display:grid;gap:3px">' +
                  '<div class="row"><b>' + escHtml(au.action) + '</b><span class="mu" style="font-size:11.5px">' + escHtml(fmtDate(au.created_at)) + '</span></div>' +
                  '<div class="mu" style="font-size:12px">Admin: ' + escHtml(au.admin_email || au.admin_user_id) + (au.target_handle ? ' · Target: @' + escHtml(au.target_handle) : '') + '</div>' +
                  '<div style="font-size:12.5px">' + escHtml(au.reason || "—") + '</div>' +
                '</div>';
              }).join("")
            : '<div class="mu" style="font-size:13px">No admin wallet actions logged yet.</div>') +
        '</div>';
    }

    return (
      '<div data-admin-wallet="1" style="display:grid;gap:12px;padding-bottom:32px">' +
        '<div class="row"><div><div class="name" style="font-size:22px">Wallet Management</div><div class="mu">' + escHtml(custody.status_label || "Custody Locked") + ' · ' + escHtml(custody.provider_name || "") + '</div></div><button type="button" class="sec" onclick="loadAdminWallet(true)">Refresh</button></div>' +
        (AW.err ? '<div class="card pad" style="color:#ef4444">' + escHtml(AW.err) + '</div>' : '') +
        (AW.msg ? '<div class="card pad" style="color:var(--act)">' + escHtml(AW.msg) + '</div>' : '') +
        '<div class="grid">' +
          kpi("Payment volume", m.successful_volume_formatted || "UGX 0", Number(m.total_transactions || 0) + " total transactions") +
          kpi("Wallet accounts", Number(m.total_wallets || 0).toLocaleString(), Number(m.frozen_wallets || 0) + " frozen · " + Number(m.pin_enabled_wallets || 0) + " with PIN") +
          kpi("Pending withdrawals", Number(m.pending_withdrawals_count || 0).toLocaleString(), m.pending_withdrawals_formatted || "UGX 0") +
          kpi("Failed / Alerts", Number(m.failed_count || 0) + " failed", Number(m.open_security_alerts || 0) + " open security alerts") +
        '</div>' +
        freezeBox +
        reviewBox +
        '<div style="display:flex;gap:6px;overflow-x:auto">' +
          [["accounts", "Accounts"], ["transactions", "Transactions"], ["withdrawals", "Withdrawals"], ["alerts", "Suspicious Activity"], ["audit", "Audit Log"]].map(function (t) {
            return '<button type="button" class="chip ' + (AW.tab === t[0] ? "on" : "") + '" onclick="_adminWallet.tab=\'' + t[0] + '\';render()">' + t[1] + '</button>';
          }).join("") +
        '</div>' +
        tabContent +
      '</div>'
    );
  };
})();
