// WEB DEMO ONLY: the network side of online play (see online.py).
// Link: index.html?room=CODE&me=billy|mel[&host=1][&relay=URL]. With no room, nothing here runs.
// Messages go through an ntfy-style relay: POST <relay>/<topic> to send, GET <relay>/<topic>/json?poll=1&since=<id>
// to read. The topic is "ecmgolf-" + the room code, so only the two phones that have the link can see the game.
window.ecmNet = (function () {
  var q = new URLSearchParams(location.search);
  var room = (q.get('room') || '').replace(/[^A-Za-z0-9]/g, '');
  var me = (q.get('me') || '').toLowerCase();
  var host = q.get('host') === '1';
  var relay = (q.get('relay') || 'https://ntfy.sh').replace(/\/$/, '');
  var topic = relay + '/ecmgolf-' + room;
  var since = 'all', inbox = [], outbox = [], status = room ? 'connecting' : 'off';
  var polling = false, sending = false, POLL_MS = 4000;

  function poll() {
    if (!room || polling || document.hidden) return;
    polling = true;
    fetch(topic + '/json?poll=1&since=' + encodeURIComponent(since), { cache: 'no-store' })
      .then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.text(); })
      .then(function (t) {
        var got = 0;
        t.split('\n').forEach(function (line) {
          if (!line.trim()) return;
          try {
            var m = JSON.parse(line);
            if (m.event === 'message' && typeof m.message === 'string') { since = m.id; inbox.push(m.message); got++; }
          } catch (e) {}
        });
        status = (got || status === 'ok') ? 'ok' : 'empty';
        if (since === 'all' && !got) since = String(Math.floor(Date.now() / 1000) - 5);  // nothing yet: from now on
      })
      .catch(function () { status = navigator.onLine === false ? 'offline' : 'error'; })
      .then(function () { polling = false; });
  }

  function flush() {
    if (!room || sending || !outbox.length) return;
    sending = true;
    fetch(topic, { method: 'POST', body: outbox[0], cache: 'no-store' })
      .then(function (r) { if (!r.ok) throw new Error('http ' + r.status); outbox.shift(); })
      .catch(function () { status = navigator.onLine === false ? 'offline' : 'error'; })
      .then(function () { sending = false; if (outbox.length) setTimeout(flush, 3000); });
  }

  if (room) {
    setInterval(poll, POLL_MS);
    setInterval(flush, 5000);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) { poll(); flush(); } });
    poll();
  }

  return {
    info: function () { return JSON.stringify({ room: room, me: me, host: host }); },
    take: function () { if (!inbox.length) return ''; var s = JSON.stringify(inbox); inbox = []; return s; },
    send: function (s) { outbox.push(String(s)); flush(); },
    status: function () { return status; }
  };
})();
