// Enable the collapsible navigation only when JavaScript is available.
document.documentElement.classList.add('js');
const menuButton = document.querySelector('.menu-toggle');
const navigation = document.querySelector('#site-nav');
const navLinks = [...document.querySelectorAll('.nav-link')];
const mobileLayout = window.matchMedia('(max-width: 800px)');

function closeMenu(returnFocus = false) {
  navigation.classList.remove('open');
  menuButton.setAttribute('aria-expanded', 'false');
  if (returnFocus && mobileLayout.matches) menuButton.focus();
}

menuButton.addEventListener('click', () => {
  const isOpen = navigation.classList.toggle('open');
  menuButton.setAttribute('aria-expanded', String(isOpen));
});
navLinks.forEach(link => link.addEventListener('click', () => closeMenu()));
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && navigation.classList.contains('open')) closeMenu(true);
});
document.addEventListener('click', event => {
  if (!navigation.contains(event.target) && !menuButton.contains(event.target)) closeMenu();
});
mobileLayout.addEventListener('change', () => closeMenu());

// Update the current location as sections move beneath the sticky header.
const sections = navLinks.map(link => document.querySelector(link.getAttribute('href')));
let scrollPending = false;
function updateActiveLink() {
  const marker = document.querySelector('.site-header').offsetHeight + 32;
  let current = 0;
  let currentTop = -Infinity;
  const sameRow = [];
  sections.forEach((section, index) => {
    const top = section.getBoundingClientRect().top;
    if (top <= marker && top > currentTop + 4) {
      currentTop = top;
      sameRow.length = 0;
      sameRow.push(index);
    } else if (top <= marker && Math.abs(top - currentTop) <= 4) {
      sameRow.push(index);
    }
  });
  if (sameRow.length) {
    const selected = sameRow.find(index => navLinks[index].hash === window.location.hash);
    current = selected ?? sameRow[0];
  }
  if (window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2) {
    current = sections.length - 1;
  }
  navLinks.forEach((link, index) => {
    link.classList.toggle('active', index === current);
    if (index === current) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  });
  scrollPending = false;
}
window.addEventListener('scroll', () => {
  if (!scrollPending) {
    scrollPending = true;
    window.requestAnimationFrame(updateActiveLink);
  }
}, { passive: true });
window.addEventListener('resize', updateActiveLink);
window.addEventListener('hashchange', updateActiveLink);
updateActiveLink();

// Read project details from the card so the dialog stays in sync with the page.
const dialog = document.querySelector('#project-dialog');
document.querySelectorAll('[data-project-details]').forEach(button => {
  button.addEventListener('click', () => {
    const card = button.closest('.project-card');
    document.querySelector('#dialog-title').textContent = card.querySelector('h3').textContent;
    document.querySelector('#dialog-description').textContent = card.querySelector('.project-description').textContent;
    document.querySelector('#dialog-tags').replaceChildren(
      ...[...card.querySelectorAll('.project-features li')].map(item => item.cloneNode(true))
    );
    dialog.showModal();
  });
});
document.querySelector('.dialog-close').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', event => {
  if (event.target === dialog) {
    const bounds = dialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right ||
        event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
  }
});
document.querySelector('#year').textContent = new Date().getFullYear();

// Count hosted page loads without sending names, contact details or browser IDs.
async function recordHostedVisit() {
  const endpoint = window.PORTFOLIO_CONFIG?.googleSheetsUrl?.trim();
  if (!endpoint || location.protocol !== 'https:' || navigator.doNotTrack === '1' ||
      window.doNotTrack === '1' || navigator.globalPrivacyControl === true) return;

  const day = new Date().toISOString().slice(0, 10);
  const dayKey = 'vedanth-portfolio-visit-day';
  const seenKey = 'vedanth-portfolio-visited';
  let storage;
  let firstToday = false;
  let firstVisit = false;
  try {
    storage = window.localStorage;
    storage.setItem('vedanth-portfolio-storage-check', '1');
    storage.removeItem('vedanth-portfolio-storage-check');
    firstToday = storage.getItem(dayKey) !== day;
    firstVisit = firstToday && storage.getItem(seenKey) !== '1';
  } catch (error) {
    storage = null;
  }

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      body: JSON.stringify({ event: 'visit', firstToday, firstVisit })
    });
    const result = await response.json();
    if (response.ok && result.ok && storage) {
      storage.setItem(dayKey, day);
      storage.setItem(seenKey, '1');
    }
  } catch (error) {
    // Counting must never interrupt the website.
  }
}
recordHostedVisit();

// Save inquiries through the configured backend.
const inquiryForm = document.querySelector('#inquiry-form');
const phoneField = document.querySelector('#client-phone');
const inquiryStatus = document.querySelector('#inquiry-status');

inquiryForm.querySelectorAll('input, textarea').forEach(field => {
  field.addEventListener('input', () => field.setCustomValidity(''));
});

inquiryForm.addEventListener('submit', async event => {
  event.preventDefault();
  const nameField = document.querySelector('#client-name');
  const messageField = document.querySelector('#client-message');
  const phone = phoneField.value.trim();
  const digits = phone.replace(/\D/g, '');
  nameField.setCustomValidity(nameField.value.trim() ? '' : 'Enter your name.');
  messageField.setCustomValidity(messageField.value.trim() ? '' : 'Enter a message.');
  phoneField.setCustomValidity(
    /^\+?[\d\s().-]+$/.test(phone) && digits.length >= 7 && digits.length <= 15
      ? '' : 'Enter a valid phone number with 7 to 15 digits.'
  );
  if (!inquiryForm.reportValidity()) return;

  const data = Object.fromEntries(new FormData(inquiryForm));
  const button = inquiryForm.querySelector('[type="submit"]');
  const googleUrl = window.PORTFOLIO_CONFIG?.googleSheetsUrl?.trim();
  if (window.location.protocol === 'file:' && !googleUrl) {
    inquiryStatus.textContent = 'Open start-inquiries.cmd in the project folder, then use the website it opens.';
    return;
  }
  button.disabled = true;
  inquiryStatus.textContent = 'Saving your inquiry…';
  try {
    const endpoint = googleUrl || window.PORTFOLIO_CONFIG?.inquiryEndpoint;
    if (!endpoint) throw new Error('Inquiry service is not configured.');
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': googleUrl ? 'text/plain;charset=UTF-8' : 'application/json' },
      credentials: 'omit',
      body: JSON.stringify(data)
    });
    const result = await response.json().catch(() => null);
    if (!result) throw new TypeError('Inquiry service unavailable.');
    if (!response.ok || (googleUrl && !result.ok)) throw new Error(result.message || 'Could not save your inquiry.');
    inquiryForm.reset();
    inquiryStatus.textContent = result.message;
  } catch (error) {
    inquiryStatus.textContent = error instanceof TypeError
      ? 'The inquiry service could not be reached. Check your saved responses before retrying.'
      : error.message;
  } finally {
    button.disabled = false;
  }
});
