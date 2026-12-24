(async () => {
  const saya = await wajibLogin("member");
  if (!saya) return;
  const kunci = "keranjang-" + saya.id;
  let keranjang = [];
  try { keranjang = JSON.parse(localStorage.getItem(kunci)) || []; } catch (e) {}
  const simpan = () => localStorage.setItem(kunci, JSON.stringify(keranjang));
  const produk = () => ambil(db.from("products").select("*").eq("aktif", true).order("created_at", { ascending: false }));

  const kartu = (p) => `<article class="kartu">
    ${aman(p.gambar) ? `<img src="${aman(p.gambar)}" alt="">` : ""}
    <h2>${esc(p.nama)}</h2><p class="kecil">${esc(p.deskripsi)}</p><p class="harga">${rp(p.harga)}</p>
    <button data-beli="${p.id}">Tambah</button></article>`;
  const pasangBeli = () => document.querySelectorAll("[data-beli]").forEach((b) => (b.onclick = () => {
    if (!keranjang.includes(b.dataset.beli)) keranjang.push(b.dataset.beli);
    simpan(); toast("Masuk keranjang");
  }));

  setInterval(() => { const j = $("#jam"); if (j) j.textContent = new Date().toLocaleString("id-ID"); }, 1000);

  const render = jalankan({
    async home() {
      const [p, o] = await Promise.all([produk(), ambil(db.from("orders").select("status"))]);
      return { html: `<h1>Halo, ${esc(saya.username)}</h1><p class="kecil" id="jam">${new Date().toLocaleString("id-ID")}</p>
        <div class="grid"><div class="kartu">Produk tersedia<span class="angka">${p.length}</span></div>
        <div class="kartu">Pesanan saya<span class="angka">${o.length}</span></div>
        <div class="kartu">Menunggu bayar<span class="angka">${o.filter((x) => x.status === "menunggu").length}</span></div></div>
        <h2>Produk terbaru</h2><div class="grid">${p.slice(0, 4).map(kartu).join("")}</div>`, pasang: pasangBeli };
    },
    async produk() {
      const p = await produk();
      return { html: `<h1>Produk digital</h1><input id="cari" placeholder="Cari produk" aria-label="Cari produk"><div class="grid">${p.map(kartu).join("") || "Belum ada produk."}</div>`,
        pasang() {
          pasangBeli();
          $("#cari").oninput = (e) => document.querySelectorAll("#isi article").forEach((a) => (a.hidden = !a.querySelector("h2").textContent.toLowerCase().includes(e.target.value.toLowerCase())));
        } };
    },
    async keranjang() {
      const item = (await produk()).filter((p) => keranjang.includes(p.id));
      if (!item.length) return { html: `<h1>Keranjang</h1><p>Masih kosong. <a href="#produk">Lihat produk</a></p>` };
      return { html: `<h1>Keranjang</h1>${item.map((p) => `<div class="kartu baris"><span>${esc(p.nama)}</span><span class="harga">${rp(p.harga)}</span><button class="garis" data-hapus="${p.id}">Hapus</button></div>`).join("")}
        <p class="baris"><b>Total</b><span class="angka">${rp(item.reduce((t, p) => t + p.harga, 0))}</span></p>
        <label>Metode pembayaran<select id="metode"><option>DANA</option><option>OVO</option><option>GoPay</option><option>QRIS</option><option>Cash</option></select></label>
        <button id="pesan">Buat pesanan</button>`,
        pasang() {
          document.querySelectorAll("[data-hapus]").forEach((b) => (b.onclick = () => { keranjang = keranjang.filter((i) => i !== b.dataset.hapus); simpan(); render(); }));
          $("#pesan").onclick = async (e) => {
            e.target.disabled = true;
            try {
              await ambil(db.rpc("buat_pesanan", { p_ids: item.map((p) => p.id), p_metode: $("#metode").value }));
              keranjang = []; simpan(); location.hash = "pesanan";
            } catch (err) { e.target.disabled = false; }
          };
        } };
    },
    async pesanan() {
      const [orders, set, file] = await Promise.all([
        ambil(db.from("orders").select("*, order_items(*)").order("created_at", { ascending: false })),
        ambil(db.from("settings").select("*").single()),
        ambil(db.from("product_files").select("*"))
      ]);
      const bayar = (o) => {
        const tujuan = { DANA: set.dana, OVO: set.ovo, GoPay: set.gopay }[o.metode];
        const info = o.metode === "QRIS" ? (aman(set.qris_url) ? `<img src="${aman(set.qris_url)}" alt="QRIS" style="max-width:260px;aspect-ratio:auto">` : "<p>Minta QRIS lewat WhatsApp.</p>")
          : o.metode === "Cash" ? "<p>Atur pembayaran tunai lewat WhatsApp.</p>" : `<p>Transfer ${esc(o.metode)} ke <b>${esc(tujuan || "(tanyakan via WhatsApp)")}</b></p>`;
        return `${info}<a class="tombol" target="_blank" rel="noopener" href="${wa(`Halo, saya ${saya.username}. Konfirmasi pesanan #${o.id}, total ${rp(o.total)}, via ${o.metode}. Bukti bayar saya lampirkan.`)}">Konfirmasi via WhatsApp</a>`;
      };
      const unduh = (o) => o.order_items.map((i) => {
        const f = file.find((x) => x.product_id === i.product_id);
        return f && aman(f.url) ? `<a class="tombol" target="_blank" rel="noopener" href="${aman(f.url)}">Unduh ${esc(i.nama)}</a>` : "";
      }).join("");
      return { html: `<h1>Pesanan saya</h1>` + (orders.map((o) => `<div class="kartu">
        <div class="baris"><b>#${o.id}</b><span class="status ${o.status}">${o.status}</span></div>
        <p class="kecil">${tgl(o.created_at)}</p><p>${o.order_items.map((i) => esc(i.nama)).join(", ")}</p><p class="harga">${rp(o.total)} (${esc(o.metode)})</p>
        ${o.status === "menunggu" ? bayar(o) : o.status === "lunas" ? unduh(o) : ""}</div>`).join("") || "<p>Belum ada pesanan.</p>") };
    },
    async bantuan() {
      return { html: `<h1>Bantuan</h1><div class="kartu"><h2>Cara order</h2><p>Pilih produk, buat pesanan, bayar, lalu kirim bukti lewat WhatsApp. Link unduhan muncul di menu Pesanan setelah admin memverifikasi.</p>
        <a class="tombol" target="_blank" rel="noopener" href="${wa("Halo admin, saya butuh bantuan.")}">Chat WhatsApp</a></div>` };
    },
    async akun() {
      const { data: { user } } = await db.auth.getUser();
      return { html: `<h1>Akun</h1><div class="kartu"><p>Username: <b>${esc(saya.username)}</b></p><p>Email: ${esc(user.email)}</p></div>
        <form id="ganti"><label>Password baru<input name="p" type="password" minlength="8" required></label><button>Ganti password</button></form>`,
        pasang() {
          $("#ganti").onsubmit = async (e) => {
            e.preventDefault();
            const { error } = await db.auth.updateUser({ password: e.target.p.value });
            toast(error ? error.message : "Password diganti"); e.target.reset();
          };
        } };
    }
  });
})();
