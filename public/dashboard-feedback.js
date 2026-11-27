const dashboardSkeletonLines = { lines: 3, cards: 3, threads: 2, tiles: 2, metric: 1, graph: 9, preview: 3 };

function dashboardSkeleton(label, shape = 'lines', count = 1) {
  const pieces = '<span class="skeleton-piece" aria-hidden="true"></span>'.repeat(dashboardSkeletonLines[shape]);
  const card = shape === 'cards' || shape === 'tiles' ? ' card p-4' : '';
  return Array.from({ length: count }, (_, index) =>
    `<span class="skeleton skeleton-${shape}${card}" ${index ? 'aria-hidden="true"' : 'role="status"'}>${pieces}${index ? '' : '<span class="sr-only">' + esc(label) + '</span>'}</span>`
  ).join('');
}

function showDashboardSkeleton(id, label, shape, count) {
  const target = document.getElementById(id);
  if (target) target.innerHTML = dashboardSkeleton(label, shape, count);
}

function dashboardEmpty(message, actionLabel, handler) {
  return `<div class="dashboard-empty"><span>${esc(message)}</span><button type="button" class="pillbtn" onclick="${esc(handler)}">${esc(actionLabel)}</button></div>`;
}

function setDashboardStatus(id, value) {
  const node = document.getElementById(id);
  if (!node || node.textContent === value) return;
  node.textContent = value;
  node.classList.add('status-changed');
}

document.addEventListener('animationend', event => {
  if (event.animationName === 'dashboard-fade') event.target.classList.remove('status-changed');
  if (event.animationName === 'dashboard-enter') event.target.classList.remove('chat-message-enter');
});

function watchDashboardFrame(frame, label, shape) {
  const placeholder = document.createElement('div');
  placeholder.className = 'dashboard-frame-placeholder';
  placeholder.hidden = true;
  frame.after(placeholder);
  const show = () => {
    placeholder.innerHTML = dashboardSkeleton(label, shape);
    placeholder.hidden = false;
  };
  const failed = (message, retry) => {
    placeholder.innerHTML = dashboardEmpty(message, 'Retry', retry);
    placeholder.hidden = false;
  };
  new MutationObserver(() => {
    const src = frame.getAttribute('src');
    if (src && src !== 'about:blank') show();
    else placeholder.hidden = true;
  }).observe(frame, { attributeFilter: ['src'] });
  frame.addEventListener('load', () => {
    if (frame.getAttribute('src') && frame.getAttribute('src') !== 'about:blank') placeholder.hidden = true;
  });
  return { show, failed, hide: () => { placeholder.hidden = true; } };
}

// Make existing clickable rows and cards work with the keyboard as well.
const dashboardActionSelector = '[onclick]:not(#sidebarBackdrop, [onclick^="event.stopPropagation"]), .modelitem, .botitem';
const nativeDashboardAction = 'button, a[href], input, textarea, select, label, summary';
function prepareDashboardActions(root) {
  const actions = [...root.querySelectorAll(dashboardActionSelector)];
  if (root.matches(dashboardActionSelector)) actions.push(root);
  for (const action of actions) {
    if (action.matches(nativeDashboardAction)) continue;
    action.dataset.keyAction = '';
    if (!action.hasAttribute('tabindex')) action.tabIndex = 0;
    if (!action.hasAttribute('role') && !action.querySelector(nativeDashboardAction)) action.setAttribute('role', 'button');
  }
}

prepareDashboardActions(document.body);
new MutationObserver(records => {
  for (const record of records) {
    for (const node of record.addedNodes) {
      if (node.nodeType === Node.ELEMENT_NODE) prepareDashboardActions(node);
    }
  }
}).observe(document.body, { childList: true, subtree: true });

document.addEventListener('keydown', event => {
  if (event.defaultPrevented || event.repeat || !['Enter', ' '].includes(event.key)) return;
  const action = event.target;
  if (!action.matches('[data-key-action]:not([aria-disabled="true"])')) return;
  event.preventDefault();
  action.click();
});
