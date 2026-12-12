(function () {
  try {
    var stored = localStorage.getItem('fd_theme') || 'system';
    var prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    var isDark = stored === 'dark' || (stored === 'system' && prefersDark);
    document.documentElement.classList.toggle('dark', isDark);
  } catch (e) {
    // Ignore storage errors
  }
})();
