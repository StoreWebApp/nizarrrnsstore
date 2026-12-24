tutupLoader();

function kirim(id, aksi) {
  const form = $(id);
  if (!form) return;
  form.onsubmit = async (e) => {
    e.preventDefault();
    const tombol = form.querySelector("button");
    tombol.disabled = true;
    try { await aksi(Object.fromEntries(new FormData(form))); }
    catch (err) { toast(err.message); }
    tombol.disabled = false;
  };
}

async function masuk(email, password) {
  const { error } = await db.auth.signInWithPassword({ email, password });
  if (error) throw error;
  location.replace("index.html");
}

kirim("#form-login", async (d) => {
  const { data: email, error } = await db.rpc("login_email", { p_username: d.username, p_password: d.password });
  if (error) throw error;
  if (!email) throw new Error("Username atau password salah. Setelah 5 kali gagal, tunggu 15 menit.");
  await masuk(email, d.password);
});

kirim("#form-register", async (d) => {
  if (d.password !== d.konfirmasi) throw new Error("Konfirmasi password tidak sama.");
  const username = d.username.toLowerCase();
  const cek = await db.rpc("username_dipakai", { p_username: username });
  if (cek.error) throw cek.error;
  if (cek.data) throw new Error("Username sudah dipakai.");
  const { data, error } = await db.auth.signUp({ email: d.email, password: d.password, options: { data: { username } } });
  if (error) throw error;
  if (data.session) location.replace("index.html");
  else toast("Akun dibuat. Cek email untuk konfirmasi, lalu masuk.");
});
