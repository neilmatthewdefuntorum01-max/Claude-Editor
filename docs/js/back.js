// signin.html: ibinabalik ang resulta ng sign-in sa APK o sa website. Walang binabasa o itinatago rito.
(() => {
  const q = location.search.slice(1);
  history.replaceState(null, '', location.pathname);
  const $ = (id) => document.getElementById(id);
  const params = new URLSearchParams(q);
  if (!params.has('code') && !params.has('error') && !params.has('state')) { $('head').textContent = 'Nothing to connect'; $('note').textContent = 'Open AI Office and tap Connect.'; return; }
  const phone = /Android/.test(navigator.userAgent);
  const app = params.get('state')?.startsWith('app.');
  if (!app && !(phone && !params.has('state') && !localStorage.getItem('ai-office-signin'))) { location.replace(`./#signin?${q}`); return; }
  // Ang app na AI Office lang ang makakabukas nito.
  const link = `intent://signin?${q.replace(/#/g, '%23')}#Intent;scheme=aioffice;package=app.aioffice;end`;
  $('head').textContent = 'Signed in'; $('back').href = link; $('back').hidden = false;
  $('note').textContent = 'If the app doesn\'t open by itself, tap the button.';
  location.href = link;
})();
