// The feedback form on /feedback/ (lib/pages/feedback.mjs), sent in place so the visitor sees the result where they
// are looking. Without JavaScript the browser posts the same form and the API redirects to /feedback/thanks/ or
// /feedback/not-sent/, so nothing here is required for it to work.
//
// Events (the message and email are never sent to analytics):
//   feedback_submit  stored — topic only
//   feedback_error   a failure the visitor saw, by reason
(function () {
  var form = document.querySelector('form.feedback');
  if (!form || !window.fetch) return;

  var MAX = 2000;   // Feedback.MaxMessageLength
  var api = form.getAttribute('data-api');
  var message = form.querySelector('#fb-message');
  var email = form.querySelector('#fb-email');
  var page = form.querySelector('input[name=page]');
  var trap = form.querySelector('#fb-website');
  var msg = form.querySelector('.feedback-msg');
  var button = form.querySelector('button[type=submit]');

  // This script reports problems in words next to the field, so the browser's own bubbles step aside.
  form.noValidate = true;

  // The page the visitor came from: the ?from= a "Tell us" link carries, else this site's referring page.
  var from = new URLSearchParams(location.search).get('from');
  if (!from && document.referrer) {
    try {
      var ref = new URL(document.referrer);
      if (ref.origin === location.origin && ref.pathname.indexOf('/feedback/') !== 0) from = ref.pathname;
    } catch (e) { /* not a URL: no page */ }
  }
  if (from && from.charAt(0) === '/' && from.charAt(1) !== '/') page.value = from;

  function track(name, params) { if (window.gtag) window.gtag('event', name, params || {}); }
  function topic() { var c = form.querySelector('input[name=category]:checked'); return c ? c.value : ''; }

  // A problem is said in words, tied to its field, and focus moves there (WCAG 3.3.1).
  function problem(field, text, reason) {
    msg.textContent = text;
    if (field) {
      field.setAttribute('aria-invalid', 'true');
      field.focus();
    }
    track('feedback_error', { reason: reason });
  }
  function clear() {
    msg.textContent = '';
    message.removeAttribute('aria-invalid');
    email.removeAttribute('aria-invalid');
  }

  function sent() {
    track('feedback_submit', { topic: topic() || 'none' });
    while (form.firstChild) form.removeChild(form.firstChild);
    var title = document.createElement('h2');
    title.textContent = 'Thanks — we got your message.';
    title.tabIndex = -1;
    var note = document.createElement('p');
    note.textContent = 'We read every message. We’ll only reply if you left an email.';
    form.appendChild(title);
    form.appendChild(note);
    title.focus();
  }

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    clear();
    var text = message.value.trim();
    if (!text) return problem(message, 'Please write a message.', 'empty');
    if (text.length > MAX) return problem(message, 'Please keep your message under 2,000 characters.', 'too_long');
    if (email.value.trim() && email.validity.typeMismatch)
      return problem(email, 'That email address doesn’t look right. Leave it empty if you don’t need a reply.', 'email');

    button.disabled = true;
    msg.textContent = 'Sending…';
    fetch(api + '/v1/feedback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ category: topic(), message: text, email: email.value.trim(), page: page.value, website: trap.value })
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (data) {
        if (r.ok) return sent();
        button.disabled = false;
        problem(null, (data && data.message) || 'Your message wasn’t sent. Please try again in a minute.', 'api_' + ((data && data.code) || r.status));
      });
    }).catch(function () {
      button.disabled = false;
      problem(null, 'Your message wasn’t sent — check your connection and try again.', 'network');
    });
  });
})();
