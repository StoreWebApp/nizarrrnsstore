(async () => {
  if (!(await wajibLogin("admin"))) return;
  const semuaPesanan = () => ambil(db.from("orders").select("*, order_items(*), profiles(username)").order("created_at", { ascending: false }));

  const render = jalankan({
    async home() {
      const [o, p, m] = await Promise.all([semuaPesanan(), ambil(db.from("products").select("id")), ambil(db.from("profiles").select("id").eq("role", "member"))]);
      const data = [["Pendapatan lunas", rp(o.filter((x) => x.status === "lunas").reduce((t, x) => t + x.total, 0))],
        ["Menunggu verifikasi", o.filter((x) => x.status === "menunggu").length], ["Produk", p.length], ["Member", m.length]];
      return { html: `<h1>Ringkasan</h1><div class="grid">${data.map(([a, b]) => `<div class="kartu">${a}<span class="angka">${b}</span></div>`).join("")}</div>` };
    },
    async produk() {
      const [p, f] = await Promise.all([ambil(db.from("products").select("*").order("created_at", { ascending: false })), ambil(db.from("product_files").select("*"))]);
      return { html: `<h1>Produk</h1><form id="fp" class="kartu"><input type="hidden" name="id">
        <label>Nama<input name="nama" required></label><label>Harga (angka saja)<input name="harga" type="number" min="0" required></label>
        <label>Deskripsi<textarea name="deskripsi"></textarea></label><label>Link gambar (https)<input name="gambar" type="url"></label>
        <label>Link file produk (rahasia, muncul setelah lunas)<input name="url" type="url" required></label>
        <label>Tampilkan di toko<input name="aktif" type="checkbox" checked></label><button>Simpan produk</button></form>
        ${p.map((x) => `<div class="kartu baris"><span>${esc(x.nama)}<br><span class="harga">${rp(x.harga)}</span> ${x.aktif ? "" : '<span class="status batal">disembunyikan</span>'}</span><button class="garis" data-edit="${x.id}">Ubah</button></div>`).join("")}`,
        pasang() {
          const form = $("#fp");
          document.querySelectorAll("[data-edit]").forEach((b) => (b.onclick = () => {
            const x = p.find((i) => i.id === b.dataset.edit);
            ["id", "nama", "harga", "deskripsi", "gambar"].forEach((k) => (form.elements[k].value = x[k] ?? ""));
            form.elements.url.value = f.find((i) => i.product_id === x.id)?.url || "";
            form.elements.aktif.checked = x.aktif;
            form.scrollIntoView({ behavior: "smooth" });
          }));
          form.onsubmit = async (e) => {
            e.preventDefault();
            const d = Object.fromEntries(new FormData(form));
            const baris = { nama: d.nama, harga: Number(d.harga), deskripsi: d.deskripsi, gambar: d.gambar, aktif: form.elements.aktif.checked };
            if (d.id) baris.id = d.id;
            const hasil = await ambil(db.from("products").upsert(baris).select().single());
            form.elements.id.value = hasil.id;
            await ambil(db.from("product_files").upsert({ product_id: hasil.id, url: d.url }));
            toast("Produk disimpan"); render();
          };
        } };
    },
    async pesanan() {
      const o = await semuaPesanan();
      return { html: `<h1>Pesanan</h1>` + (o.map((x) => `<div class="kartu">
        <div class="baris"><b>#${x.id} ${esc(x.profiles?.username)}</b><span class="status ${x.status}">${x.status}</span></div>
        <p class="kecil">${tgl(x.created_at)}</p><p>${x.order_items.map((i) => esc(i.nama)).join(", ")}</p><p class="harga">${rp(x.total)} (${esc(x.metode)})</p>
        <div class="baris"><button data-id="${x.id}" data-s="lunas">Tandai lunas</button><button class="garis" data-id="${x.id}" data-s="batal">Batalkan</button></div></div>`).join("") || "<p>Belum ada pesanan.</p>"),
        pasang() {
          document.querySelectorAll("[data-s]").forEach((b) => (b.onclick = async () => {
            if (!confirm(`Ubah pesanan #${b.dataset.id} menjadi ${b.dataset.s}?`)) return;
            await ambil(db.from("orders").update({ status: b.dataset.s }).eq("id", b.dataset.id)); render();
          }));
        } };
    },
    async member() {
      const m = await ambil(db.from("profiles").select("*").order("created_at", { ascending: false }));
      return { html: `<h1>Member</h1>${m.map((x) => `<div class="kartu baris"><b>${esc(x.username)}</b><span class="status">${x.role}</span><span class="kecil">${tgl(x.created_at)}</span></div>`).join("")}` };
    },
    async pengaturan() {
      const s = await ambil(db.from("settings").select("*").single());
      return { html: `<h1>Tujuan pembayaran</h1><form id="fs">
        ${[["dana", "Nomor DANA"], ["ovo", "Nomor OVO"], ["gopay", "Nomor GoPay"], ["qris_url", "Link gambar QRIS (https)"]].map(([k, l]) => `<label>${l}<input name="${k}" value="${esc(s[k])}"></label>`).join("")}<button>Simpan</button></form>`,
        pasang() {
          $("#fs").onsubmit = async (e) => {
            e.preventDefault();
            await ambil(db.from("settings").update(Object.fromEntries(new FormData(e.target))).eq("id", 1));
            toast("Disimpan");
          };
        } };
    }
  });
})();
