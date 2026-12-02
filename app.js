(() => {
  const $ = (id) => document.getElementById(id);
  const cfg = window.CASA_CONFIG || {};
  const LIVE = !!(cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY && window.supabase);

  const ROOMS = [
    { id: "garden", name: "Garden Room", price: 95, desc: "Cozy room with a private terrace facing the tropical garden.", color: "#7cc6b0,#1aa3b5" },
    { id: "ocean", name: "Ocean View Suite", price: 160, desc: "Spacious suite, king bed and a balcony right over the water.", color: "#1aa3b5,#0e5e6f" },
    { id: "villa", name: "Beach Villa", price: 290, desc: "Two bedrooms, private plunge pool and steps to the sand.", color: "#f2c879,#e8714a" },
  ];

  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const money = (n) => "$" + n.toLocaleString();
  const nights = (a, b) => Math.round((new Date(b) - new Date(a)) / 864e5);
  function toast(msg) {
    const t = $("toast"); t.textContent = msg; t.hidden = false;
    clearTimeout(toast.t); toast.t = setTimeout(() => (t.hidden = true), 3200);
  }

  /* ---------------- Backend layer ---------------- */
  let api;

  if (LIVE) {
    const sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
    api = {
      async user() { const { data } = await sb.auth.getSession(); return data.session?.user || null; },
      onChange(cb) { sb.auth.onAuthStateChange(() => cb()); },
      async signUp(email, password) {
        const { data, error } = await sb.auth.signUp({ email, password });
        if (error) throw error;
        if (!data.session) throw new Error("Check your email to confirm your account, then log in.");
      },
      async signIn(email, password) {
        const { error } = await sb.auth.signInWithPassword({ email, password });
        if (error) throw error;
      },
      async signOut() { await sb.auth.signOut(); },
      async isAdmin(u) {
        const { data } = await sb.from("admins").select("user_id").eq("user_id", u.id).maybeSingle();
        return !!data;
      },
      async mine() {
        const { data, error } = await sb.from("bookings").select("*").order("created_at", { ascending: false });
        if (error) throw error; return data;
      },
      async all() { return this.mine(); }, // RLS returns everything for admins
      async add(b) {
        const { error } = await sb.from("bookings").insert(b);
        if (error) throw error;
      },
      async cancel(id) {
        const { error } = await sb.from("bookings").update({ status: "cancelled" }).eq("id", id);
        if (error) throw error;
      },
    };
  } else {
    // Demo mode: everything in localStorage
    $("demoBanner").hidden = false;
    const read = (k, d) => JSON.parse(localStorage.getItem(k) || d);
    const write = (k, v) => localStorage.setItem(k, JSON.stringify(v));
    const listeners = [];
    const fire = () => listeners.forEach((f) => f());
    api = {
      async user() { return read("casa_session", "null"); },
      onChange(cb) { listeners.push(cb); },
      async signUp(email, password) {
        const users = read("casa_users", "[]");
        if (users.some((u) => u.email === email)) throw new Error("Account already exists. Log in instead.");
        const u = { id: crypto.randomUUID(), email, password };
        users.push(u); write("casa_users", users);
        write("casa_session", { id: u.id, email }); fire();
      },
      async signIn(email, password) {
        const u = read("casa_users", "[]").find((x) => x.email === email && x.password === password);
        if (!u) throw new Error("Wrong email or password.");
        write("casa_session", { id: u.id, email }); fire();
      },
      async signOut() { localStorage.removeItem("casa_session"); fire(); },
      async isAdmin(u) { return u.email.startsWith("admin@"); }, // demo only
      async mine() {
        const u = await this.user();
        return read("casa_bookings", "[]").filter((b) => b.user_id === u.id).sort((a, b) => b.created_at.localeCompare(a.created_at));
      },
      async all() { return read("casa_bookings", "[]").sort((a, b) => b.created_at.localeCompare(a.created_at)); },
      async add(b) {
        const u = await this.user(); const all = read("casa_bookings", "[]");
        all.push({ ...b, id: crypto.randomUUID(), user_id: u.id, user_email: u.email, status: "confirmed", created_at: new Date().toISOString() });
        write("casa_bookings", all);
      },
      async cancel(id) {
        const all = read("casa_bookings", "[]"); const b = all.find((x) => x.id === id);
        if (b) b.status = "cancelled"; write("casa_bookings", all);
      },
    };
  }

  /* ---------------- UI ---------------- */
  let currentUser = null, admin = false, signupMode = false;

  $("yr").textContent = new Date().getFullYear();
  $("burger").onclick = () => $("menu").classList.toggle("open");
  $("menu").addEventListener("click", (e) => { if (e.target.tagName === "A") $("menu").classList.remove("open"); });

  // rooms
  $("roomCards").innerHTML = ROOMS.map((r) => `
    <div class="card">
      <div class="pic" style="background-image:url(images/${r.id}.jpg),linear-gradient(135deg,${r.color})"></div>
      <div class="body"><h3>${r.name}</h3><div class="price">${money(r.price)} / night</div>
      <p>${r.desc}</p><a class="btn small" href="#book" data-room="${r.id}">Book this</a></div>
    </div>`).join("");
  $("bRoom").innerHTML = ROOMS.map((r) => `<option value="${r.id}">${r.name} (${money(r.price)}/night)</option>`).join("");
  $("roomCards").addEventListener("click", (e) => { const r = e.target.dataset.room; if (r) { $("bRoom").value = r; updateTotal(); } });

  // dates
  const today = new Date().toISOString().slice(0, 10);
  $("bIn").min = $("bOut").min = today;
  function updateTotal() {
    const n = nights($("bIn").value, $("bOut").value);
    const room = ROOMS.find((r) => r.id === $("bRoom").value);
    $("bTotal").textContent = n > 0 ? `${n} night${n > 1 ? "s" : ""} · Total ${money(n * room.price)}` : "";
  }
  ["bIn", "bOut", "bRoom"].forEach((id) => $(id).addEventListener("change", updateTotal));
  $("bIn").addEventListener("change", () => { $("bOut").min = $("bIn").value || today; });

  // auth modal
  function openAuth(signup = false) {
    signupMode = signup;
    $("authTitle").textContent = signup ? "Create account" : "Log in";
    $("authSubmit").textContent = signup ? "Sign up" : "Log in";
    $("authSwitchText").textContent = signup ? "Have an account?" : "No account?";
    $("authSwitch").textContent = signup ? "Log in" : "Sign up";
    $("aPass").autocomplete = signup ? "new-password" : "current-password";
    $("authErr").textContent = "";
    $("authModal").hidden = false; $("aEmail").focus();
  }
  $("authClose").onclick = () => ($("authModal").hidden = true);
  $("authModal").addEventListener("click", (e) => { if (e.target === $("authModal")) $("authModal").hidden = true; });
  $("authSwitch").onclick = (e) => { e.preventDefault(); openAuth(!signupMode); };
  $("navAuth").onclick = async () => { if (currentUser) { await api.signOut(); toast("Logged out"); } else openAuth(false); };
  $("navDash").onclick = (e) => { e.preventDefault(); $("dash").scrollIntoView(); };

  $("authForm").onsubmit = async (e) => {
    e.preventDefault(); $("authErr").textContent = "";
    $("authSubmit").disabled = true;
    try {
      const email = $("aEmail").value.trim(), pw = $("aPass").value;
      signupMode ? await api.signUp(email, pw) : await api.signIn(email, pw);
      $("authModal").hidden = true; $("authForm").reset();
      toast(signupMode ? "Account created. Welcome!" : "Welcome back!");
    } catch (err) { $("authErr").textContent = err.message || "Something went wrong."; }
    $("authSubmit").disabled = false;
  };

  // booking
  $("bookForm").onsubmit = async (e) => {
    e.preventDefault();
    if (!currentUser) { openAuth(false); return toast("Please log in to book."); }
    const n = nights($("bIn").value, $("bOut").value);
    if (n < 1) return toast("Check-out must be after check-in.");
    const room = ROOMS.find((r) => r.id === $("bRoom").value);
    try {
      await api.add({
        room: room.id, check_in: $("bIn").value, check_out: $("bOut").value,
        guests: +$("bGuests").value, notes: $("bNotes").value.trim(), total: n * room.price,
      });
      $("bookForm").reset(); $("bTotal").textContent = ""; $("bGuests").value = 2;
      toast("Booking saved!"); await render(); $("dash").scrollIntoView();
    } catch (err) { toast("Could not save: " + (err.message || err)); }
  };

  function bookingHTML(b, showUser) {
    const room = ROOMS.find((r) => r.id === b.room)?.name || b.room;
    const cancellable = b.status !== "cancelled";
    return `<div class="item"><div>
      <b>${esc(room)}</b> <span class="tag ${b.status === "cancelled" ? "cancelled" : ""}">${esc(b.status)}</span>
      <small>${esc(b.check_in)} to ${esc(b.check_out)} · ${b.guests} guest${b.guests > 1 ? "s" : ""} · ${money(b.total || 0)}</small>
      ${showUser && b.user_email ? `<small>${esc(b.user_email)}</small>` : ""}
      ${b.notes ? `<small>Note: ${esc(b.notes)}</small>` : ""}
    </div>${cancellable ? `<button class="btn small ghost" data-cancel="${esc(b.id)}">Cancel</button>` : ""}</div>`;
  }

  async function render() {
    currentUser = await api.user();
    admin = currentUser ? await api.isAdmin(currentUser) : false;
    $("navAuth").textContent = currentUser ? "Log out" : "Log in";
    $("navDash").hidden = !currentUser;
    $("navAdmin").hidden = !admin;
    $("dash").hidden = !currentUser;
    $("admin").hidden = !admin;
    $("bookHint").textContent = currentUser
      ? `Signed in as ${currentUser.email}. Your bookings sync to every device you log in on.`
      : "Log in to reserve. Your bookings are saved to your account.";
    if (!currentUser) return;
    try {
      const mine = (await api.mine()).filter((b) => admin ? b.user_id === currentUser.id : true);
      $("myBookings").innerHTML = mine.length ? mine.map((b) => bookingHTML(b)).join("") : `<p class="empty">No bookings yet.</p>`;
      if (admin) {
        const all = await api.all();
        $("allBookings").innerHTML = all.length ? all.map((b) => bookingHTML(b, true)).join("") : `<p class="empty">No bookings yet.</p>`;
      }
    } catch (err) { toast("Could not load bookings: " + (err.message || err)); }
  }

  document.addEventListener("click", async (e) => {
    const id = e.target.dataset?.cancel;
    if (!id) return;
    if (!confirm("Cancel this booking?")) return;
    try { await api.cancel(id); toast("Booking cancelled"); render(); } catch (err) { toast(err.message); }
  });

  api.onChange(render);
  render();
})();
