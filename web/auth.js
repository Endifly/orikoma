import { endpoint } from "./config.js";
const $ = (id) => document.getElementById(id);
const admin = !!$("admin-access");
let invite = admin
  ? new URLSearchParams(location.hash.slice(1)).get("invite")
  : null;
if (invite) history.replaceState(null, "", location.pathname);
if (admin)
  window.addEventListener("hashchange", () => {
    if (location.hash.startsWith("#invite=")) location.reload();
  });
const api = new URL(endpoint, location.href).origin;
const account = $("account");
const error = $("authError");
let user,
  providers = {},
  working = false;
async function request(path, body) {
  const res = await fetch(api + "/api/" + path, {
    credentials: "include",
    cache: "no-store",
    ...(body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {}),
  });
  const data = await res.json();
  if (!res.ok) throw Error(data.error || "Could not complete sign-in.");
  return data;
}
function render() {
  const active = admin ? user?.role === "admin" : !!user;
  $("signout").hidden = !user;
  $("identity").textContent = user ? user.name + " · " + user.role : "";
  $("authTitle").textContent = active
    ? admin
      ? "Administration"
      : "Your account"
    : admin
      ? invite
        ? "Register administrator"
        : "Administrator sign-in"
      : "Sign in to Orikoma";
  $("access").hidden = active;
  if (admin) {
    $("stats").hidden = !active;
    $("enroll").hidden = !invite;
    $("adminLogin").hidden = !!invite;
    $("adminHint").textContent = invite
      ? "Use this one-time invitation to create your administrator passkey."
      : "Use a registered administrator passkey to continue.";
  } else {
    $("accountOpen").textContent = user ? "Account" : "Sign in";
    $("addKey").hidden = user?.role !== "member";
    $("keyCount").textContent = user
      ? user.passkeys + " registered passkey" + (user.passkeys === 1 ? "" : "s")
      : "";
    $("google").disabled = !providers.google;
    $("apple").disabled = !providers.apple;
    $("ssoHint").hidden = providers.google && providers.apple;
  }
}
async function refresh() {
  const state = await request("auth/session");
  if (!admin) $("localLogin").hidden = !state.localLogin;
  user = state.user;
  providers = state.providers;
  render();
  if (admin && user?.role === "admin") {
    const stats = await request("admin");
    for (const key of ["members", "admins", "invitations"])
      $(key).textContent = stats[key];
  }
}
async function handle(fn) {
  if (working) return;
  working = true;
  error.textContent = "";
  account.setAttribute("aria-busy", "true");
  const buttons = [...account.querySelectorAll("button:not(#accountClose)")];
  for (const button of buttons) button.disabled = true;
  try {
    await fn();
  } catch (e) {
    error.textContent =
      e.name === "NotAllowedError"
        ? "Passkey operation cancelled or timed out."
        : e.message;
  } finally {
    working = false;
    for (const button of buttons) button.disabled = false;
    if (!admin) {
      $("google").disabled = !providers.google;
      $("apple").disabled = !providers.apple;
    }
    account.removeAttribute("aria-busy");
  }
}
async function passkey(action) {
  if (!window.PublicKeyCredential)
    throw Error("Passkeys require HTTPS or localhost and a supported browser.");
  const optionsJSON = await request("auth/options", {
    action,
    invite,
    name: $("displayName")?.value.trim(),
  });
  const { startRegistration, startAuthentication } =
    window.SimpleWebAuthnBrowser;
  const credential = await (
    action.endsWith("login") ? startAuthentication : startRegistration
  )({ optionsJSON });
  await request("auth/verify", { credential });
  if (action === "invite") {
    invite = null;
    render();
    $("adminHint").textContent =
      "Passkey registered. Sign in with it to open administration.";
    return;
  }
  await refresh();
  if (!admin && action !== "add") account.close();
}
for (const button of document.querySelectorAll("[data-passkey]"))
  button.onclick = () => handle(() => passkey(button.dataset.passkey));
$("signout").onclick = () =>
  handle(async () => {
    await request("auth/logout", {});
    if (admin) {
      location.replace("./admin.html");
      return;
    }
    await refresh();
    account.close();
  });
if (!admin) {
  const open = () => {
    if (!account.open) account.showModal();
    handle(refresh);
  };
  $("localLogin").onclick = () =>
    handle(async () => {
      await request("auth/local", {});
      await refresh();
      account.close();
    });
  $("accountOpen").onclick = open;
  $("accountClose").onclick = () => account.close();
  window.addEventListener("ori-sign-in", open);
  $("join").onsubmit = (e) => {
    e.preventDefault();
    handle(() => passkey("join"));
  };
  for (const provider of ["google", "apple"])
    $(provider).onclick = () => {
      const popup = window.open(
        api + "/api/auth/" + provider + "/start",
        "ori-sso",
        "width=520,height=720",
      );
      if (!popup) {
        error.textContent = "Allow the sign-in popup to continue.";
        return;
      }
      const poll = setInterval(() => {
        if (!popup.closed) return;
        clearInterval(poll);
        handle(async () => {
          await refresh();
          if (user) account.close();
          else error.textContent = "Sign-in was cancelled or unsuccessful.";
        });
      }, 600);
    };
  const signed = new URLSearchParams(location.search).get("signin");
  if (signed) {
    history.replaceState(null, "", location.pathname);
    if (window.opener) window.close();
    else if (signed === "failed") {
      account.showModal();
      error.textContent = "Sign-in failed. Try again.";
    }
  }
}
render();
refresh().catch((e) => {
  error.textContent = e.message;
});
