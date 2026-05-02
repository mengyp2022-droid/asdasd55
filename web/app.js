const form = document.querySelector("#checkoutForm");
// 作者微信:cian0318
// 本前端仅供学习交流，不可用于其他用途。
// 转载请保留作者信息；如果删掉作者信息，愿你以后写的代码全是 BUG。
const authorNotice = "作者微信:cian0318 仅供学习交流，不可用于其他用途";
const repostNotice = "转载请保留作者信息；如果删除作者信息，愿你以后写的代码全是 BUG。";
console.info(authorNotice);
console.info(repostNotice);
const submitButton = document.querySelector("#submitButton");
const otpButton = document.querySelector("#otpButton");
const pinButton = document.querySelector("#pinButton");
const proxyTestButton = document.querySelector("#proxyTestButton");
const output = document.querySelector("#output");
const healthBadge = document.querySelector("#healthBadge");
const latency = document.querySelector("#latency");
const statusText = document.querySelector("#statusText");
const sessionText = document.querySelector("#sessionText");
const proxyText = document.querySelector("#proxyText");
const flowState = document.querySelector("#flowState");
const referenceText = document.querySelector("#referenceText");
const challengeText = document.querySelector("#challengeText");
const finalTransactionText = document.querySelector("#finalTransactionText");
const finalSettlementText = document.querySelector("#finalSettlementText");
let checkoutUrlLink = document.querySelector("#checkoutUrlLink");
let copyCheckoutLinkButton = document.querySelector("#copyCheckoutLinkButton");
const introModal = document.querySelector("#introModal");
const introOpenButton = document.querySelector("#introOpenButton");
const introCloseButton = document.querySelector("#introCloseButton");

function setText(node, value) {
  if (node) {
    node.textContent = value;
  }
}

function extractAccessToken(rawValue) {
  const value = (rawValue || "").trim();
  if (!value) {
    return "";
  }
  if (value.startsWith("eyJ")) {
    return value;
  }
  try {
    const parsed = JSON.parse(value);
    const token = parsed?.accessToken || parsed?.access_token;
    if (typeof token === "string" && token.trim()) {
      return token.trim();
    }
  } catch (error) {
    const markers = ['"accessToken":"', '"accessToken": "', '"access_token":"', '"access_token": "'];
    for (const marker of markers) {
      const start = value.indexOf(marker);
      if (start >= 0) {
        const valueStart = start + marker.length;
        const end = value.indexOf('"', valueStart);
        if (end > valueStart) {
          return value.slice(valueStart, end).trim();
        }
      }
    }
  }
  return value;
}

const stateLabels = {
  ready: "就绪",
  starting: "生成链接中",
  linked: "链接已生成",
  "start failed": "初始化失败",
  "validating otp": "验证 OTP 中",
  "waiting pin": "OTP 已通过",
  "otp incomplete": "OTP 未完成",
  "otp failed": "OTP 失败",
  "validating pin": "验证 PIN 中",
  complete: "支付完成",
  "pin failed": "PIN 失败",
};

const flow = {
  referenceId: "",
  challengeId: "",
  gopayGuid: "",
  step: "idle",
};

let latestCheckoutURL = "";

const fields = {
  token: document.querySelector("#token"),
  entryPoint: document.querySelector("#entryPoint"),
  planName: document.querySelector("#planName"),
  country: document.querySelector("#country"),
  currency: document.querySelector("#currency"),
  promoCampaignId: document.querySelector("#promoCampaignId"),
  couponFromQuery: document.querySelector("#couponFromQuery"),
  checkoutUIMode: document.querySelector("#checkoutUIMode"),
  checkoutCookie: document.querySelector("#checkoutCookie"),
  checkoutUserAgent: document.querySelector("#checkoutUserAgent"),
  proxyType: document.querySelector("#proxyType"),
  proxyUrl: document.querySelector("#proxyUrl"),
  taxCountry: document.querySelector("#taxCountry"),
  taxLine1: document.querySelector("#taxLine1"),
  taxCity: document.querySelector("#taxCity"),
  taxPostalCode: document.querySelector("#taxPostalCode"),
  taxState: document.querySelector("#taxState"),
  customerEmail: document.querySelector("#customerEmail"),
  gopayCountryCode: document.querySelector("#gopayCountryCode"),
  gopayPhoneNumber: document.querySelector("#gopayPhoneNumber"),
  gopayOtpChannel: document.querySelector("#gopayOtpChannel"),
  gopayOtp: document.querySelector("#gopayOtp"),
  gopayPin: document.querySelector("#gopayPin"),
};

if (fields.promoCampaignId?.value === "plus-1-month-free" && fields.couponFromQuery) {
  fields.couponFromQuery.checked = true;
}

async function checkHealth() {
  try {
    const response = await fetch("/api/health");
    if (!response.ok) {
      throw new Error("health check failed");
    }
    setText(healthBadge, "在线");
    healthBadge?.classList.remove("error");
  } catch (error) {
    setText(healthBadge, "离线");
    healthBadge?.classList.add("error");
  }
}

function buildStartPayload() {
  fields.token.value = extractAccessToken(fields.token.value);
  fields.customerEmail.value = randomGmail();
  return {
    token: fields.token.value.trim(),
    entry_point: fields.entryPoint.value.trim(),
    plan_name: fields.planName.value.trim(),
    billing_details: {
      country: fields.country.value.trim(),
      currency: fields.currency.value.trim(),
    },
    promo_campaign: {
      promo_campaign_id: fields.promoCampaignId.value.trim(),
      is_coupon_from_query_param: fields.couponFromQuery.checked,
    },
    checkout_ui_mode: fields.checkoutUIMode.value,
    checkout_session: {
      cookie: fields.checkoutCookie.value.trim(),
      user_agent: fields.checkoutUserAgent.value.trim(),
    },
    proxy: {
      type: fields.proxyType.value,
      url: fields.proxyUrl.value.trim(),
    },
    tax_region: {
      country: fields.taxCountry.value.trim(),
      line1: fields.taxLine1.value.trim(),
      city: fields.taxCity.value.trim(),
      postal_code: fields.taxPostalCode.value.trim(),
      state: fields.taxState.value.trim(),
    },
    customer_email: fields.customerEmail.value.trim(),
    gopay_link: {
      type: "gopay",
      country_code: fields.gopayCountryCode.value.trim(),
      phone_number: fields.gopayPhoneNumber.value.trim(),
      otp_channel: fields.gopayOtpChannel.value,
    },
  };
}

function randomGmail() {
  const alphabet = "abcdefghijklmnopqrstuvwxyz0123456789";
  const suffix = Array.from({ length: 10 }, () => alphabet[Math.floor(Math.random() * alphabet.length)]).join("");
  return `gpt.billing.${suffix}@gmail.com`;
}

function ensureCheckoutLinkElement() {
  if (checkoutUrlLink) {
    return checkoutUrlLink;
  }

  const finalStatus = document.querySelector("#finalStatus");
  if (!finalStatus) {
    return null;
  }

  const cards = finalStatus.children;
  const linkCard = cards.length >= 2 ? cards[1] : null;
  if (!linkCard) {
    return null;
  }

  let label = linkCard.querySelector(".metric-label");
  if (!label) {
    label = document.createElement("span");
    label.className = "metric-label";
    linkCard.prepend(label);
  }
  label.textContent = "支付链接";

  checkoutUrlLink = document.createElement("a");
  checkoutUrlLink.id = "checkoutUrlLink";
  checkoutUrlLink.className = "checkout-link";
  checkoutUrlLink.target = "_blank";
  checkoutUrlLink.rel = "noreferrer";
  checkoutUrlLink.hidden = true;
  checkoutUrlLink.href = "#";
  checkoutUrlLink.textContent = "打开链接";
  linkCard.append(checkoutUrlLink);
  return checkoutUrlLink;
}

function ensureCopyButtonElement() {
  if (copyCheckoutLinkButton) {
    return copyCheckoutLinkButton;
  }

  const finalStatus = document.querySelector("#finalStatus");
  if (!finalStatus) {
    return null;
  }

  const cards = finalStatus.children;
  const linkCard = cards.length >= 2 ? cards[1] : null;
  if (!linkCard) {
    return null;
  }

  copyCheckoutLinkButton = document.createElement("button");
  copyCheckoutLinkButton.id = "copyCheckoutLinkButton";
  copyCheckoutLinkButton.className = "copy-button";
  copyCheckoutLinkButton.type = "button";
  copyCheckoutLinkButton.hidden = true;
  copyCheckoutLinkButton.textContent = "复制链接";
  linkCard.append(copyCheckoutLinkButton);
  bindCopyButton();
  return copyCheckoutLinkButton;
}

async function copyText(text) {
  if (!text) {
    return false;
  }
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (error) {
    const fallback = document.createElement("textarea");
    fallback.value = text;
    fallback.setAttribute("readonly", "");
    fallback.style.position = "absolute";
    fallback.style.left = "-9999px";
    document.body.append(fallback);
    fallback.select();
    const copied = document.execCommand("copy");
    fallback.remove();
    return copied;
  }
}

async function copyCurrentCheckoutURL() {
  const button = ensureCopyButtonElement();
  if (!button || !latestCheckoutURL) {
    return;
  }
  const originalText = button.textContent;
  button.disabled = true;
  const copied = await copyText(latestCheckoutURL);
  setText(button, copied ? "已复制" : "复制失败");
  window.setTimeout(() => {
    setText(button, "复制链接");
    button.disabled = false;
  }, 1400);
  if (!copied) {
    setText(button, originalText || "复制链接");
    button.disabled = false;
  }
}

function bindCopyButton() {
  if (copyCheckoutLinkButton) {
    copyCheckoutLinkButton.onclick = () => {
      void copyCurrentCheckoutURL();
    };
  }
}

function upgradeLegacyUI() {
  setText(submitButton, "生成支付链接");
  ensureCheckoutLinkElement();
  ensureCopyButtonElement();
}

function renderResult(data, elapsedMs, ok) {
  const checkoutURL = data.checkout_url || data.url || "";
  latestCheckoutURL = checkoutURL || "";
  setText(output, checkoutURL || (data.error || JSON.stringify(data, null, 2)));
  setText(latency, `${elapsedMs}ms`);
  latency?.classList.toggle("error", !ok);
  latency?.classList.toggle("neutral", ok);
  const checkoutLinkElement = ensureCheckoutLinkElement();
  const copyButtonElement = ensureCopyButtonElement();

  let hostname = "-";
  if (checkoutURL) {
    try {
      hostname = new URL(checkoutURL).hostname || "-";
    } catch (error) {
      hostname = "-";
    }
  }

  setText(statusText, checkoutURL ? "checkout_link_ready" : (data.stage || data.status || data.error || "-"));
  setText(sessionText, data.checkout_session_id || data.session_id || data.id || "-");
  setText(proxyText, data.proxy?.type || fields.proxyType.value || "direct");
  setText(finalTransactionText, checkoutURL ? "open_checkout_url" : (data.next_action || "-"));
  setText(finalSettlementText, hostname);
  if (checkoutLinkElement) {
    checkoutLinkElement.hidden = !checkoutURL;
    checkoutLinkElement.href = checkoutURL || "#";
    setText(checkoutLinkElement, checkoutURL || "打开链接");
  }
  if (copyButtonElement) {
    copyButtonElement.hidden = !checkoutURL;
    copyButtonElement.disabled = !checkoutURL;
    setText(copyButtonElement, "复制链接");
  }
}

function setFlowState(label) {
  setText(flowState, stateLabels[label] || label);
  setText(referenceText, flow.referenceId || "-");
  setText(challengeText, flow.challengeId || "-");
  if (otpButton) {
    otpButton.disabled = flow.step !== "otp";
  }
  if (pinButton) {
    pinButton.disabled = flow.step !== "pin";
  }
}

function resetFlow() {
  flow.referenceId = "";
  flow.challengeId = "";
  flow.gopayGuid = "";
  flow.step = "idle";
  latestCheckoutURL = "";
  const checkoutLinkElement = ensureCheckoutLinkElement();
  const copyButtonElement = ensureCopyButtonElement();
  if (checkoutLinkElement) {
    checkoutLinkElement.hidden = true;
    checkoutLinkElement.href = "#";
    setText(checkoutLinkElement, "打开链接");
  }
  if (copyButtonElement) {
    copyButtonElement.hidden = true;
    copyButtonElement.disabled = true;
    setText(copyButtonElement, "复制链接");
  }
  setFlowState("ready");
}

function applyStartResult(data) {
  flow.referenceId = "";
  flow.gopayGuid = "";
  flow.challengeId = "";
  flow.step = data.checkout_url || data.url ? "done" : "idle";
  setFlowState(flow.step === "done" ? "linked" : "start failed");
  if (flow.step === "done") {
    void copyCurrentCheckoutURL();
  }
}

function applyOTPResult(data) {
  flow.referenceId = data.reference_id || flow.referenceId;
  flow.challengeId = data.challenge_id || "";
  flow.step = flow.challengeId ? "pin" : "otp";
  setFlowState(flow.challengeId ? "waiting pin" : "otp incomplete");
}

async function postJSON(url, payload) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await response.json();
  return { response, data };
}

form?.addEventListener("submit", async (event) => {
  event.preventDefault();
  resetFlow();
  if (submitButton) {
    submitButton.disabled = true;
  }
  if (otpButton) {
    otpButton.disabled = true;
  }
  if (pinButton) {
    pinButton.disabled = true;
  }
  setText(submitButton, "初始化中");
  setText(latency, "运行中");
  setFlowState("starting");

  const startedAt = performance.now();
  try {
    const { response, data } = await postJSON("/api/checkout/start", buildStartPayload());
    renderResult(data, Math.round(performance.now() - startedAt), response.ok);
    if (response.ok) {
      applyStartResult(data);
    } else {
      flow.step = "idle";
      setFlowState("start failed");
    }
  } catch (error) {
    renderResult({ error: error.message }, Math.round(performance.now() - startedAt), false);
    flow.step = "idle";
    setFlowState("start failed");
  } finally {
    if (submitButton) {
      submitButton.disabled = false;
    }
    setText(submitButton, "生成支付链接");
  }
});

otpButton?.addEventListener("click", async () => {
  otpButton.disabled = true;
  if (pinButton) {
    pinButton.disabled = true;
  }
  setText(otpButton, "验证中");
  setText(latency, "运行中");
  setFlowState("validating otp");

  const startedAt = performance.now();
  try {
    const { response, data } = await postJSON("/api/gopay/otp", {
      reference_id: flow.referenceId,
      otp_channel: fields.gopayOtpChannel.value,
      otp: fields.gopayOtp.value.trim(),
    });
    renderResult(data, Math.round(performance.now() - startedAt), response.ok);
    if (response.ok) {
      applyOTPResult(data);
    } else {
      flow.step = "otp";
      setFlowState("otp failed");
    }
  } catch (error) {
    renderResult({ error: error.message }, Math.round(performance.now() - startedAt), false);
    flow.step = "otp";
    setFlowState("otp failed");
  } finally {
    setText(otpButton, "验证 OTP");
    otpButton.disabled = flow.step !== "otp";
    if (pinButton) {
      pinButton.disabled = flow.step !== "pin";
    }
  }
});

pinButton?.addEventListener("click", async () => {
  pinButton.disabled = true;
  setText(pinButton, "验证中");
  setText(latency, "运行中");
  setFlowState("validating pin");

  const startedAt = performance.now();
  try {
    const { response, data } = await postJSON("/api/gopay/pin", {
      reference_id: flow.referenceId,
      challenge_id: flow.challengeId,
      gopay_guid: flow.gopayGuid,
      pin: fields.gopayPin.value.trim(),
    });
    renderResult(data, Math.round(performance.now() - startedAt), response.ok);
    flow.step = response.ok ? "done" : "pin";
    setFlowState(response.ok ? "complete" : "pin failed");
  } catch (error) {
    renderResult({ error: error.message }, Math.round(performance.now() - startedAt), false);
    flow.step = "pin";
    setFlowState("pin failed");
  } finally {
    setText(pinButton, "验证 PIN");
    pinButton.disabled = flow.step !== "pin";
  }
});

proxyTestButton?.addEventListener("click", async () => {
  proxyTestButton.disabled = true;
  setText(proxyTestButton, "测试中");
  setText(latency, "运行中");

  const startedAt = performance.now();
  try {
    const { response, data } = await postJSON("/api/proxy-test", {
      proxy: {
        type: fields.proxyType.value,
        url: fields.proxyUrl.value.trim(),
      },
    });
    renderResult(data, Math.round(performance.now() - startedAt), response.ok);
  } catch (error) {
    renderResult({ error: error.message }, Math.round(performance.now() - startedAt), false);
  } finally {
    proxyTestButton.disabled = false;
    setText(proxyTestButton, "测试代理");
  }
});

function initIntroModal() {
  if (!introModal || localStorage.getItem("gopay_intro_seen") === "1") {
    return;
  }
  introModal.hidden = false;
}

introOpenButton?.addEventListener("click", () => {
  localStorage.setItem("gopay_intro_seen", "1");
  window.location.href = "/readme.html";
});

introCloseButton?.addEventListener("click", () => {
  localStorage.setItem("gopay_intro_seen", "1");
  introModal.hidden = true;
});

checkHealth();
upgradeLegacyUI();
bindCopyButton();
setFlowState("ready");
initIntroModal();
