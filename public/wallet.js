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
    if (t === "deposit") return "Add Money";
    if (t === "withdrawal") return "Withdrawal";
    if (t === "payment_request") return "Payment Request";
    if (t === "reversal") return "Reversal";
    return String(t || "Transaction");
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
      ? '<div style="padding:11px 12px;border:1px solid rgba(234,179,8,.4);border-radius:10px;background:rgba(234,179,8,.08);font-size:13px;line-height:1.45">' +
          '<b style="color:#eab308">Live custody paused:</b> ' + escHtml(custody.notice || "Licensed partner approval is pending.") +
        '</div>'
      : "";

    return (
      '<div class="card pad" data-wallet-confirm="1" style="display:grid;gap:12px">' +
        '<div class="row">' +
          '<div class="name" style="font-size:18px">Confirm ' + (action === "deposit" ? "Deposit" : (action === "withdrawal" ? "Withdrawal" : "Transfer")) + '</div>' +
          '<button type="button" class="sec" style="padding:6px 10px;font-size:12.5px" onclick="_wallet.quote=null;render()">Edit</button>' +
        '</div>' +
        '<div style="display:grid;gap:8px;padding:12px;border:1px solid var(--bd);border-radius:10px;font-variant-numeric:tabular-nums">' +
          (q.recipient
            ? '<div class="row"><span class="mu">Recipient</span><span style="font-weight:600">' + escHtml(q.recipient.name) + (q.recipient.handle ? ' (@' + escHtml(q.recipient.handle) + ')' : '') + ' · ' + escHtml(q.recipient.wallet_id) + '</span></div>'
            : '<div class="row"><span class="mu">Payment method</span><span style="font-weight:600">' + escHtml((q.method && q.method.label) || W.method) + '</span></div>') +
          (W.accountNumber && action !== "p2p_send"
            ? '<div class="row"><span class="mu">Account</span><span style="font-weight:600">' + escHtml(W.accountNumber) + '</span></div>'
            : '') +
          '<div class="row"><span class="mu">Amount</span><span style="font-weight:600">' + escHtml(q.amount_formatted) + '</span></div>' +
          '<div class="row"><span class="mu">Fees</span><span style="font-weight:600">' + escHtml(q.fee_formatted) + '</span></div>' +
          '<div class="row" style="padding-top:8px;border-top:1px solid var(--bd)"><span style="font-weight:650">Total</span><span style="font-size:18px;font-weight:700;color:var(--act)">' + escHtml(q.total_formatted) + '</span></div>' +
          (W.note ? '<div class="row"><span class="mu">Note</span><span>' + escHtml(W.note) + '</span></div>' : '') +
        '</div>' +
        (!q.sufficient_balance
          ? '<div style="color:#ef4444;font-size:13.5px;font-weight:500">Insufficient balance (Available: ' + escHtml(q.available_formatted) + ').</div>'
          : '') +
        (q.requires_pin
          ? '<div><label class="mu" style="display:block;margin-bottom:5px;font-size:13px">Wallet PIN (4–6 digits)</label>' +
            '<input type="password" inputmode="numeric" maxlength="6" placeholder="Enter Wallet PIN" value="' + escHtml(W.pinInput) + '" oninput="_wallet.pinInput=this.value" autocomplete="off"></div>'
          : '') +
        (q.requires_otp
          ? '<div style="display:grid;gap:6px"><label class="mu" style="font-size:13px">OTP Verification Code</label>' +
              '<div style="display:flex;gap:8px">' +
                '<input type="text" inputmode="numeric" maxlength="6" placeholder="6-digit OTP" value="' + escHtml(W.otpCode) + '" oninput="_wallet.otpCode=this.value" style="flex:1;min-width:0">' +
                '<button type="button" class="sec" style="white-space:nowrap;flex:none" onclick="walletSendOtp(\'' + otpAction + '\',\'tx\')">' + (W.otpSending ? "Sending…" : "Send OTP") + '</button>' +
              '</div>' +
            '</div>'
          : '') +
        lockedNotice +
        (W.actionErr ? '<div style="color:#ef4444;font-size:13.5px">' + escHtml(W.actionErr) + '</div>' : '') +
        (W.actionMsg ? '<div style="color:var(--act);font-size:13.5px">' + escHtml(W.actionMsg) + '</div>' : '') +
        '<button type="button" class="pri" ' + (W.submitting ? 'disabled ' : '') + 'onclick="walletExecuteConfirmed(\'' + action + '\')" style="width:100%;padding:12px">' +
          (W.submitting ? "Processing…" : "Confirm & " + (action === "deposit" ? "Add Money" : (action === "withdrawal" ? "Withdraw" : "Send Money"))) +
        '</button>' +
      '</div>'
    );
  }

  function renderTransactionList(txs, emptyMsg) {
    if (!txs || !txs.length) {
      return '<div class="mu" style="padding:14px 0;font-size:13.5px">' + escHtml(emptyMsg || "No transactions recorded yet.") + '</div>';
    }
    return txs.map(function (tx) {
      var sign = tx.direction === "in" ? "+" : "-";
      var stCol = statusLabelColor(tx.status);
      return (
        '<button type="button" onclick="walletOpenReceipt(\'' + escHtml(tx.id) + '\')" style="display:flex;align-items:center;justify-content:space-between;gap:10px;width:100%;text-align:left;border:0;border-top:1px solid var(--bd);background:transparent;color:inherit;padding:12px 2px;font:inherit;cursor:pointer">' +
          '<div style="min-width:0;flex:1">' +
            '<div style="font-size:15px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + escHtml(tx.counterparty_name || txTypeLabel(tx.type)) + '</div>' +
            '<div class="mu" style="font-size:12.5px;margin-top:2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' +
              escHtml(txTypeLabel(tx.type)) + ' · ' + escHtml(tx.reference) + ' · <span style="color:' + stCol + ';font-weight:600">' + escHtml(tx.status) + '</span>' +
            '</div>' +
          '</div>' +
          '<div style="text-align:right;flex:none;font-variant-numeric:tabular-nums">' +
            '<div style="font-size:15px;font-weight:650;color:' + (tx.direction === "in" ? "var(--act)" : "var(--tx)") + '">' + sign + escHtml(tx.amount_formatted) + '</div>' +
            '<div class="mu" style="font-size:11.5px;margin-top:2px">' + escHtml(fmtDate(tx.created_at)) + '</div>' +
          '</div>' +
        '</button>'
      );
    }).join("");
  }

  function renderReceiptCard(tx) {
    if (!tx) return "";
    var r = tx.receipt || {};
    var stCol = statusLabelColor(tx.status);
    return (
      '<div class="card pad" data-wallet-receipt="1" style="display:grid;gap:12px">' +
        '<div class="row">' +
          '<div><div class="name" style="font-size:19px">Transaction Receipt</div><div class="mu" style="font-variant-numeric:tabular-nums">' + escHtml(tx.reference) + '</div></div>' +
          '<button type="button" class="sec" onclick="_wallet.receiptTx=null;render()">Close</button>' +
        '</div>' +
        '<div style="text-align:center;padding:12px 0;border-top:1px solid var(--bd);border-bottom:1px solid var(--bd);font-variant-numeric:tabular-nums">' +
          '<div class="mu" style="font-size:13px">' + escHtml(txTypeLabel(tx.type)) + '</div>' +
          '<div style="font-size:28px;font-weight:700;margin:4px 0">' + escHtml(tx.amount_formatted) + '</div>' +
          '<div style="font-size:13.5px;font-weight:650;color:' + stCol + ';text-transform:capitalize">' + escHtml(tx.status) + '</div>' +
        '</div>' +
        '<div style="display:grid;gap:8px;font-size:13.5px;font-variant-numeric:tabular-nums">' +
          '<div class="row"><span class="mu">Reference</span><span>' + escHtml(tx.reference) + '</span></div>' +
          '<div class="row"><span class="mu">Date</span><span>' + escHtml(fmtDate(tx.created_at)) + '</span></div>' +
          '<div class="row"><span class="mu">Counterparty</span><span>' + escHtml(tx.counterparty_name || "Wallet") + '</span></div>' +
          '<div class="row"><span class="mu">Amount</span><span>' + escHtml(tx.amount_formatted) + '</span></div>' +
          '<div class="row"><span class="mu">Fee</span><span>' + escHtml(tx.fee_formatted) + '</span></div>' +
          '<div class="row"><span class="mu">Total</span><span style="font-weight:650">' + escHtml(tx.total_formatted) + '</span></div>' +
          (tx.provider_method ? '<div class="row"><span class="mu">Method</span><span>' + escHtml(tx.provider_method) + '</span></div>' : '') +
          (tx.provider_ref ? '<div class="row"><span class="mu">Provider ref</span><span>' + escHtml(tx.provider_ref) + '</span></div>' : '') +
          (tx.note ? '<div class="row"><span class="mu">Note</span><span>' + escHtml(tx.note) + '</span></div>' : '') +
          (r.failure_reason || tx.failure_reason ? '<div class="row"><span class="mu">Reason</span><span style="color:#ef4444">' + escHtml(r.failure_reason || tx.failure_reason) + '</span></div>' : '') +
        '</div>' +
        '<button type="button" class="sec" onclick="walletCopyCurrentReceiptRef()" style="width:100%">Copy receipt reference</button>' +
      '</div>'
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
        '<button type="button" onclick="walletSelectRecipient(\'' + escHtml(m.user_id) + '\')" style="display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;text-align:left;padding:9px 10px;border:1px solid ' + (sel ? 'var(--act)' : 'var(--bd)') + ';border-radius:10px;background:' + (sel ? 'rgba(46,255,185,.08)' : 'transparent') + ';color:inherit;cursor:pointer">' +
          '<div style="min-width:0">' +
            '<div style="font-weight:600;font-size:14.5px">' + escHtml(m.name) + (m.handle ? ' <span class="mu">@' + escHtml(m.handle) + '</span>' : '') + '</div>' +
            '<div class="mu" style="font-size:12px;font-variant-numeric:tabular-nums">' + escHtml(m.wallet_id) + (m.masked_phone ? ' · ' + escHtml(m.masked_phone) : '') + (m.is_self ? ' · Your account' : '') + '</div>' +
          '</div>' +
          '<span style="font-size:12.5px;font-weight:600;color:' + (sel ? 'var(--act)' : 'var(--mu)') + '">' + (sel ? 'Selected' : 'Select') + '</span>' +
        '</button>'
      );
    }).join("");

    return (
      '<div style="display:grid;gap:8px">' +
        '<div style="display:flex;gap:8px">' +
          '<input id="walletRecipientInput" placeholder="' + escHtml(placeholder || "@username, phone number, or PXW Wallet ID") + '" value="' + escHtml(W.recipientQuery) + '" oninput="_wallet.recipientQuery=this.value" onkeydown="if(event.key===\'Enter\')walletLookupRecipient(this.value)" style="flex:1;min-width:0">' +
          '<button type="button" class="sec" onclick="walletLookupRecipient()" style="white-space:nowrap;flex:none">' + (W.lookupLoading ? "Finding…" : "Find") + '</button>' +
        '</div>' +
        (W.lookupErr ? '<div class="mu" style="color:#ef4444;font-size:13px">' + escHtml(W.lookupErr) + '</div>' : '') +
        (list ? '<div style="display:grid;gap:6px">' + list + '</div>' : '') +
      '</div>'
    );
  }

  window.walletView = function () {
    if (!window.PX || !PX.u) {
      return (
        '<div class="card pad" style="margin-top:8px;padding:16px">' +
          '<div class="name" style="font-size:20px">Sign in to access Procinity Wallet</div>' +
          '<p class="mu" style="margin:8px 0 18px;font-size:15px;line-height:1.45">Manage your Wallet ID, person-to-person transfers, payment methods, and transaction receipts securely.</p>' +
          '<button type="button" class="pri" onclick="authRun(\'Sign in to open Procinity Wallet.\',function(){loadWalletDashboard(true);render()},\'in\')" style="width:100%;padding:12px">Sign in</button>' +
        '</div>'
      );
    }

    var uid = String(PX.u.id || "");
    if (W.uid !== uid || (!W.data && !W.loading && !W.err)) {
      setTimeout(function () { window.loadWalletDashboard(false); }, 0);
    }

    if (W.loading && !W.data) {
      return '<div class="card pad"><div class="name">Loading Procinity Wallet…</div><div class="mu" style="margin-top:4px">Retrieving ledger balance and security status.</div></div>';
    }
    if (W.err && !W.data) {
      return (
        '<div class="card pad" style="display:grid;gap:10px">' +
          '<div class="name" style="color:#ef4444">Wallet unavailable</div>' +
          '<div class="mu">' + escHtml(W.err) + '</div>' +
          '<button type="button" class="pri" onclick="loadWalletDashboard(true)">Retry</button>' +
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
      return '<div style="display:grid;gap:12px;padding-bottom:24px">' + renderReceiptCard(W.receiptTx) + '</div>';
    }

    var custodyBanner = !custody.live_custody_enabled
      ? '<div class="card pad" data-wallet-custody-banner="locked" style="border-color:rgba(234,179,8,.35);display:grid;gap:4px">' +
          '<div style="font-size:13.5px;font-weight:650;color:#eab308">Wallet Custody & Live Transfers Pending Activation</div>' +
          '<div class="mu" style="font-size:12.5px;line-height:1.45">' + escHtml(custody.notice || "Live deposits, withdrawals, and P2P transfers remain disabled until licensed payment partner and regulatory approval are confirmed.") + '</div>' +
        '</div>'
      : '';

    var frozenBanner = wal.status !== "active"
      ? '<div class="card pad" style="border-color:#ef4444;display:grid;gap:4px">' +
          '<div style="font-size:14px;font-weight:650;color:#ef4444">Wallet ' + escHtml(wal.status) + '</div>' +
          '<div class="mu" style="font-size:13px">' + escHtml(wal.freeze_reason || "Contact Procinity support for review.") + '</div>' +
        '</div>'
      : '';

    var heroCard =
      '<div class="card pad" style="display:grid;gap:12px;padding:16px">' +
        '<div class="row" style="align-items:flex-start">' +
          '<div style="min-width:0">' +
            '<div class="mu" style="font-size:13px">Available balance</div>' +
            '<div data-wallet-balance="1" style="font-size:30px;font-weight:700;letter-spacing:-0.02em;margin-top:2px;font-variant-numeric:tabular-nums">' + escHtml(bal.available_formatted || "UGX 0") + '</div>' +
            (Number(bal.pending_inbound_minor || 0) > 0 || Number(bal.pending_withdrawal_minor || 0) > 0
              ? '<div class="mu" style="font-size:12px;margin-top:4px;font-variant-numeric:tabular-nums">Pending in: UGX ' + Number(bal.pending_inbound_minor || 0).toLocaleString() + ' · Held withdrawals: UGX ' + Number(bal.pending_withdrawal_minor || 0).toLocaleString() + '</div>'
              : '') +
          '</div>' +
          '<button type="button" class="sec" onclick="walletSwitchSub(\'security\')" style="padding:7px 11px;font-size:12.5px;white-space:nowrap">' + (wal.has_pin ? "PIN & Security" : "Set Wallet PIN") + '</button>' +
        '</div>' +
        '<div class="row" style="padding-top:10px;border-top:1px solid var(--bd);font-size:13px">' +
          '<div style="min-width:0"><span class="mu">Wallet ID: </span><b data-wallet-id="1" style="font-variant-numeric:tabular-nums">' + escHtml(wal.wallet_id || "—") + '</b></div>' +
          '<button type="button" class="sec" onclick="walletCopyMyId()" style="padding:5px 10px;font-size:12px">Copy ID</button>' +
        '</div>' +
      '</div>';

    var actions = [
      ["send", "Send"],
      ["receive", "Receive"],
      ["add", "Add money"],
      ["withdraw", "Withdraw"],
      ["request", "Request"],
    ];
    var actionStrip =
      '<div style="display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:6px">' +
        actions.map(function (a) {
          var active = W.sub === a[0];
          return '<button type="button" data-wallet-action="' + a[0] + '" onclick="walletSwitchSub(\'' + a[0] + '\')" style="min-height:44px;padding:8px 4px;border-radius:10px;border:1px solid ' + (active ? 'var(--act)' : 'var(--bd)') + ';background:' + (active ? 'var(--ac)' : 'var(--card)') + ';color:' + (active ? '#111' : 'var(--tx)') + ';font:inherit;font-size:12px;font-weight:650;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + a[1] + '</button>';
        }).join("") +
      '</div>';

    var navRow =
      '<div style="display:flex;gap:6px;overflow-x:auto">' +
        [["overview", "Dashboard"], ["history", "History"], ["security", "Methods & Security"]].map(function (t) {
          var active = W.sub === t[0];
          return '<button type="button" onclick="walletSwitchSub(\'' + t[0] + '\')" class="chip ' + (active ? 'on' : '') + '" style="white-space:nowrap">' + t[1] + '</button>';
        }).join("") +
      '</div>';

    var bodyHtml = "";

    if (W.sub === "overview") {
      bodyHtml =
        (incomingReqs.filter(function (x) { return x.status === "pending"; }).length
          ? '<div class="card pad" style="display:grid;gap:8px"><div class="row"><div class="name" style="font-size:16px">Incoming money requests</div><button type="button" class="sec" style="padding:4px 9px;font-size:12px" onclick="walletSwitchSub(\'receive\')">Open</button></div>' +
            incomingReqs.filter(function (x) { return x.status === "pending"; }).slice(0, 3).map(function (rq) {
              return '<div class="row" style="padding-top:8px;border-top:1px solid var(--bd)"><div><div style="font-weight:600">' + escHtml(rq.requester_name) + ' requests ' + escHtml(rq.amount_formatted) + '</div><div class="mu" style="font-size:12px">' + escHtml(rq.note || rq.reference) + '</div></div><button type="button" class="pri" style="padding:6px 11px;font-size:12.5px" onclick="walletPayIncomingRequest(\'' + escHtml(rq.id) + '\')">Pay</button></div>';
            }).join("") + '</div>'
          : '') +
        '<div class="card pad" style="display:grid;gap:8px">' +
          '<div class="row"><div class="name" style="font-size:17px">Recent transactions</div><button type="button" class="sec" style="padding:5px 10px;font-size:12.5px" onclick="walletSwitchSub(\'history\')">Transaction history</button></div>' +
          renderTransactionList(recent, "No wallet transactions yet.") +
        '</div>' +
        '<div class="card pad" style="display:grid;gap:8px">' +
          '<div class="row"><div class="name" style="font-size:16px">Supported payment rails</div><button type="button" class="sec" style="padding:5px 10px;font-size:12.5px" onclick="walletSwitchSub(\'security\')">Manage</button></div>' +
          '<div style="display:grid;gap:6px">' +
            catalog.map(function (m) {
              return '<div class="row" style="padding-top:6px;border-top:1px solid var(--bd);font-size:13.5px"><span>' + escHtml(m.label) + '</span><span class="mu" style="font-size:12px">' + escHtml(m.currencies.join(" / ")) + '</span></div>';
            }).join("") +
          '</div>' +
        '</div>';
    } else if (W.sub === "send") {
      bodyHtml = W.quote
        ? renderConfirmationPanel(W.quote, "p2p_send")
        : '<div class="card pad" style="display:grid;gap:12px">' +
            '<div class="name" style="font-size:18px">Send money</div>' +
            '<div class="mu" style="font-size:13px">Find any registered Procinity user by @username, phone number, or Wallet ID.</div>' +
            renderRecipientLookupBlock("@username, phone number, or PXW Wallet ID") +
            '<div><label class="mu" style="display:block;margin-bottom:5px;font-size:13px">Amount (' + escHtml(W.currency || "UGX") + ')</label><input type="number" min="1" placeholder="e.g. 25000" value="' + escHtml(W.amount) + '" oninput="_wallet.amount=this.value"></div>' +
            '<div><label class="mu" style="display:block;margin-bottom:5px;font-size:13px">Note (optional)</label><input placeholder="What is this for?" value="' + escHtml(W.note) + '" oninput="_wallet.note=this.value"></div>' +
            (W.quoteErr ? '<div style="color:#ef4444;font-size:13.5px">' + escHtml(W.quoteErr) + '</div>' : '') +
            '<button type="button" class="pri" onclick="walletRequestQuote(\'p2p_send\')" style="width:100%;padding:12px">Review transfer</button>' +
          '</div>';
    } else if (W.sub === "receive") {
      renderReceiveQr(wal.wallet_id);
      bodyHtml =
        '<div class="card pad" style="display:grid;gap:12px">' +
          '<div class="name" style="font-size:18px">Receive money</div>' +
          '<div class="mu" style="font-size:13px">Share your Wallet ID or @username so other Procinity members can pay you directly.</div>' +
          '<div id="walletQrTarget" style="display:flex;justify-content:center;padding:8px 0"></div>' +
          '<div class="row" style="padding:10px 12px;border:1px solid var(--bd);border-radius:10px"><div><div class="mu" style="font-size:12px">Your Wallet ID</div><div style="font-weight:700;font-variant-numeric:tabular-nums">' + escHtml(wal.wallet_id) + '</div></div><button type="button" class="sec" onclick="walletCopyMyId()">Copy</button></div>' +
          (PX.u.handle ? '<div class="row" style="padding:10px 12px;border:1px solid var(--bd);border-radius:10px"><div><div class="mu" style="font-size:12px">Your @username</div><div style="font-weight:600">@' + escHtml(PX.u.handle) + '</div></div><button type="button" class="sec" onclick="walletCopySelfHandle()">Copy</button></div>' : '') +
        '</div>' +
        '<div class="card pad" style="display:grid;gap:8px">' +
          '<div class="name" style="font-size:16px">Incoming payment requests</div>' +
          (incomingReqs.length
            ? incomingReqs.map(function (rq) {
                return '<div style="padding-top:10px;border-top:1px solid var(--bd);display:grid;gap:6px">' +
                  '<div class="row"><div><b>' + escHtml(rq.requester_name) + '</b> <span class="mu">@' + escHtml(rq.requester_handle || "") + '</span></div><span style="font-weight:700;font-variant-numeric:tabular-nums">' + escHtml(rq.amount_formatted) + '</span></div>' +
                  '<div class="mu" style="font-size:12.5px">' + escHtml(rq.reference) + (rq.note ? ' · ' + escHtml(rq.note) : '') + ' · <span style="color:' + statusLabelColor(rq.status) + '">' + escHtml(rq.status) + '</span></div>' +
                  (rq.status === "pending"
                    ? '<div style="display:flex;gap:8px"><button type="button" class="pri" style="flex:1" onclick="walletPayIncomingRequest(\'' + escHtml(rq.id) + '\')">Pay request</button><button type="button" class="sec" style="flex:1" onclick="walletRespondRequest(\'' + escHtml(rq.id) + '\',\'decline\')">Decline</button></div>'
                    : '') +
                '</div>';
              }).join("")
            : '<div class="mu" style="font-size:13px">No incoming payment requests yet.</div>') +
        '</div>';
    } else if (W.sub === "add" || W.sub === "withdraw") {
      var isWithdraw = W.sub === "withdraw";
      var eligibleMethods = catalog.filter(function (m) { return isWithdraw ? m.supportsWithdrawal : m.supportsDeposit; });
      if (!eligibleMethods.some(function (m) { return m.id === W.method; }) && eligibleMethods.length) {
        W.method = eligibleMethods[0].id;
      }
      var activeSpec = eligibleMethods.find(function (m) { return m.id === W.method; }) || eligibleMethods[0] || {};
      bodyHtml = W.quote
        ? renderConfirmationPanel(W.quote, isWithdraw ? "withdrawal" : "deposit")
        : '<div class="card pad" style="display:grid;gap:12px">' +
            '<div class="name" style="font-size:18px">' + (isWithdraw ? "Withdraw money" : "Add money") + '</div>' +
            '<div><label class="mu" style="display:block;margin-bottom:5px;font-size:13px">Payment method</label>' +
              '<select onchange="_wallet.method=this.value;render()">' +
                eligibleMethods.map(function (m) {
                  return '<option value="' + escHtml(m.id) + '"' + (W.method === m.id ? ' selected' : '') + '>' + escHtml(m.label) + '</option>';
                }).join("") +
              '</select>' +
            '</div>' +
            (savedPMs.length
              ? '<div><div class="mu" style="font-size:12.5px;margin-bottom:4px">Saved methods (tap to use)</div><div style="display:flex;gap:6px;flex-wrap:wrap">' +
                  savedPMs.filter(function (pm) { return pm.method_type === W.method; }).map(function (pm) {
                    return '<button type="button" class="sec" style="font-size:12px;padding:6px 10px" onclick="walletUseSavedMethod(\'' + escHtml(pm.id) + '\')">' + escHtml(pm.label) + ' · ' + escHtml(pm.masked_account) + '</button>';
                  }).join("") +
                '</div></div>'
              : '') +
            '<div><label class="mu" style="display:block;margin-bottom:5px;font-size:13px">' + (isWithdraw ? "Destination account / phone" : "Source account / phone / card") + '</label>' +
              '<input placeholder="' + escHtml(activeSpec.accountHint || "Account or mobile number") + '" value="' + escHtml(W.accountNumber) + '" oninput="_wallet.accountNumber=this.value">' +
            '</div>' +
            '<div><label class="mu" style="display:block;margin-bottom:5px;font-size:13px">Amount (' + escHtml(W.currency || "UGX") + ')</label>' +
              '<input type="number" min="1" placeholder="e.g. 50000" value="' + escHtml(W.amount) + '" oninput="_wallet.amount=this.value">' +
            '</div>' +
            (W.quoteErr ? '<div style="color:#ef4444;font-size:13.5px">' + escHtml(W.quoteErr) + '</div>' : '') +
            '<button type="button" class="pri" onclick="walletRequestQuote(\'' + (isWithdraw ? "withdrawal" : "deposit") + '\')" style="width:100%;padding:12px">' + (isWithdraw ? "Review withdrawal" : "Review deposit") + '</button>' +
          '</div>';
    } else if (W.sub === "request") {
      bodyHtml =
        '<div class="card pad" style="display:grid;gap:12px">' +
          '<div class="name" style="font-size:18px">Request money</div>' +
          '<div class="mu" style="font-size:13px">Request a direct payment from any registered Procinity user.</div>' +
          renderRecipientLookupBlock("Payer @username, phone number, or PXW Wallet ID") +
          '<div><label class="mu" style="display:block;margin-bottom:5px;font-size:13px">Amount (' + escHtml(W.currency || "UGX") + ')</label><input type="number" min="1" placeholder="e.g. 20000" value="' + escHtml(W.amount) + '" oninput="_wallet.amount=this.value"></div>' +
          '<div><label class="mu" style="display:block;margin-bottom:5px;font-size:13px">Reason / Note</label><input placeholder="e.g. Order settlement or split bill" value="' + escHtml(W.note) + '" oninput="_wallet.note=this.value"></div>' +
          (W.actionErr ? '<div style="color:#ef4444;font-size:13.5px">' + escHtml(W.actionErr) + '</div>' : '') +
          (W.actionMsg ? '<div style="color:var(--act);font-size:13.5px">' + escHtml(W.actionMsg) + '</div>' : '') +
          '<button type="button" class="pri" ' + (W.submitting ? 'disabled ' : '') + 'onclick="walletSendRequest()" style="width:100%;padding:12px">' + (W.submitting ? "Sending…" : "Send money request") + '</button>' +
        '</div>' +
        '<div class="card pad" style="display:grid;gap:8px">' +
          '<div class="name" style="font-size:16px">Outgoing requests</div>' +
          (outgoingReqs.length
            ? outgoingReqs.map(function (rq) {
                return '<div class="row" style="padding-top:8px;border-top:1px solid var(--bd)"><div><div style="font-weight:600">' + escHtml(rq.payer_name || "Member") + ' · ' + escHtml(rq.amount_formatted) + '</div><div class="mu" style="font-size:12px">' + escHtml(rq.reference) + ' · <span style="color:' + statusLabelColor(rq.status) + '">' + escHtml(rq.status) + '</span></div></div>' +
                  (rq.status === "pending" ? '<button type="button" class="sec" style="padding:5px 10px;font-size:12px" onclick="walletRespondRequest(\'' + escHtml(rq.id) + '\',\'cancel\')">Cancel</button>' : '') +
                '</div>';
              }).join("")
            : '<div class="mu" style="font-size:13px">No outgoing payment requests yet.</div>') +
        '</div>';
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
        '<div class="card pad" style="display:grid;gap:10px">' +
          '<div class="name" style="font-size:18px">Transaction history</div>' +
          '<input type="search" placeholder="Filter by reference, counterparty, or note" value="' + escHtml(W.historyQuery) + '" oninput="_wallet.historyQuery=this.value;render()">' +
          '<div style="display:flex;gap:6px;flex-wrap:wrap">' +
            ["all", "pending", "successful", "failed", "reversed"].map(function (st) {
              return '<button type="button" class="chip ' + (W.historyFilter === st ? 'on' : '') + '" onclick="_wallet.historyFilter=\'' + st + '\';render()">' + st.charAt(0).toUpperCase() + st.slice(1) + '</button>';
            }).join("") +
          '</div>' +
          renderTransactionList(filtered, "No transactions match the selected filter.") +
        '</div>';
    } else if (W.sub === "security") {
      var hasPin = !!wal.has_pin;
      bodyHtml =
        '<div class="card pad" style="display:grid;gap:10px">' +
          '<div class="name" style="font-size:18px">' + (hasPin ? "Change Wallet PIN" : "Create Wallet PIN") + '</div>' +
          '<div class="mu" style="font-size:13px">Your 4–6 digit Wallet PIN authorizes transfers and withdrawals on the server.</div>' +
          (hasPin
            ? '<input type="password" inputmode="numeric" maxlength="6" placeholder="Current Wallet PIN" value="' + escHtml(W.pinFormCurrent) + '" oninput="_wallet.pinFormCurrent=this.value">'
            : (!d.otp_email_configured && PX.u.hasPassword
                ? '<input type="password" placeholder="Account password (identity check)" value="' + escHtml(W.pinFormPassword) + '" oninput="_wallet.pinFormPassword=this.value">'
                : '')) +
          '<input type="password" inputmode="numeric" maxlength="6" placeholder="New Wallet PIN (4–6 digits)" value="' + escHtml(W.pinFormNext) + '" oninput="_wallet.pinFormNext=this.value">' +
          '<div style="display:flex;gap:8px">' +
            '<input type="text" inputmode="numeric" maxlength="6" placeholder="OTP code (email)" value="' + escHtml(W.otpCode) + '" oninput="_wallet.otpCode=this.value" style="flex:1;min-width:0">' +
            '<button type="button" class="sec" style="white-space:nowrap;flex:none" onclick="walletSendOtp(\'' + (hasPin ? "pin_change" : "pin_set") + '\',\'pin\')">' + (W.otpSending ? "Sending…" : "Send OTP") + '</button>' +
          '</div>' +
          (W.pinFormErr ? '<div style="color:#ef4444;font-size:13px">' + escHtml(W.pinFormErr) + '</div>' : '') +
          (W.pinFormMsg ? '<div style="color:var(--act);font-size:13px">' + escHtml(W.pinFormMsg) + '</div>' : '') +
          '<button type="button" class="pri" onclick="walletSubmitPinForm()" style="width:100%">' + (hasPin ? "Update Wallet PIN" : "Save Wallet PIN") + '</button>' +
        '</div>' +
        '<div class="card pad" style="display:grid;gap:10px">' +
          '<div class="name" style="font-size:17px">Linked payment methods</div>' +
          (savedPMs.length
            ? savedPMs.map(function (pm) {
                return '<div class="row" style="padding-top:8px;border-top:1px solid var(--bd)"><div><div style="font-weight:600">' + escHtml(pm.label) + '</div><div class="mu" style="font-size:12.5px">' + escHtml(pm.masked_account) + ' · ' + escHtml(pm.currency) + '</div></div><button type="button" class="sec" style="padding:5px 9px;font-size:12px" onclick="walletRemovePaymentMethod(\'' + escHtml(pm.id) + '\')">Remove</button></div>';
              }).join("")
            : '<div class="mu" style="font-size:13px">No linked payment methods yet.</div>') +
          '<div style="padding-top:10px;border-top:1px solid var(--bd);display:grid;gap:8px">' +
            '<div style="font-weight:600;font-size:14px">Link a new payment method</div>' +
            '<select onchange="_wallet.pmMethodType=this.value">' +
              catalog.map(function (m) {
                return '<option value="' + escHtml(m.id) + '"' + (W.pmMethodType === m.id ? ' selected' : '') + '>' + escHtml(m.label) + '</option>';
              }).join("") +
            '</select>' +
            '<input placeholder="Label (e.g. Personal MTN MoMo)" value="' + escHtml(W.pmLabel) + '" oninput="_wallet.pmLabel=this.value">' +
            '<input placeholder="Mobile number, account, or card last 4" value="' + escHtml(W.pmAccount) + '" oninput="_wallet.pmAccount=this.value">' +
            (W.pmErr ? '<div style="color:#ef4444;font-size:13px">' + escHtml(W.pmErr) + '</div>' : '') +
            (W.pmMsg ? '<div style="color:var(--act);font-size:13px">' + escHtml(W.pmMsg) + '</div>' : '') +
            '<button type="button" class="sec" onclick="walletAddPaymentMethod()">Link payment method</button>' +
          '</div>' +
        '</div>';
    }

    return (
      '<div data-procinity-wallet="1" style="display:grid;gap:12px;padding-bottom:28px">' +
        custodyBanner +
        frozenBanner +
        heroCard +
        actionStrip +
        navRow +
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
