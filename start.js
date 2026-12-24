profilSaya()
  .catch(() => null)
  .then((p) => setTimeout(() => location.replace(!p ? "login.html" : p.role === "admin" ? "admin.html" : "app.html"), 2000));
