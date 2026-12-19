// Progressive enhancement only: every page works without this file.
(function () {
  'use strict';

  // Live scan progress. Element: <div data-poll="/api/scan-status/TOKEN"> with [data-status] and a <progress>.
  document.querySelectorAll('[data-poll]').forEach(function (el) {
    var url = el.getAttribute('data-poll');
    var statusEl = el.querySelector('[data-status]');
    var bar = el.querySelector('progress');
    function tick() {
      fetch(url, { headers: { accept: 'application/json' }, credentials: 'same-origin' })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (s) {
          if (!s) return setTimeout(tick, 4000);
          if (s.status === 'done' || s.status === 'failed') return window.location.reload();
          var total = Math.max(s.pagesTotal || 1, 1);
          var pct = Math.min(100, Math.round(((s.pagesScanned || 0) / total) * 100));
          if (bar) bar.value = s.status === 'queued' ? 3 : Math.max(pct, 6);
          if (statusEl) statusEl.textContent = s.status === 'queued' ? 'Waiting in the queue…' : 'Scanning page ' + Math.min((s.pagesScanned || 0) + 1, total) + ' of about ' + total + '…';
          setTimeout(tick, 2000);
        })
        .catch(function () { setTimeout(tick, 4000); });
    }
    setTimeout(tick, 1500);
  });

  // Copy buttons: <button data-copy="#id">
  document.querySelectorAll('[data-copy]').forEach(function (btn) {
    btn.hidden = false;
    btn.addEventListener('click', function () {
      var target = document.querySelector(btn.getAttribute('data-copy'));
      if (!target || !navigator.clipboard) return;
      var text = 'value' in target ? target.value : target.innerText;
      navigator.clipboard.writeText(text).then(function () {
        var old = btn.textContent;
        btn.textContent = 'Copied';
        setTimeout(function () { btn.textContent = old; }, 1800);
      });
    });
  });

  // Confirm destructive actions: <form data-confirm="Delete this site?">
  document.querySelectorAll('form[data-confirm]').forEach(function (form) {
    form.addEventListener('submit', function (e) {
      if (!window.confirm(form.getAttribute('data-confirm'))) e.preventDefault();
    });
  });

  // Print buttons
  document.querySelectorAll('[data-print]').forEach(function (btn) {
    btn.hidden = false;
    btn.addEventListener('click', function () { window.print(); });
  });
})();
