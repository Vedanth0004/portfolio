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
