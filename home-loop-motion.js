/* Decorative loop motion pauses outside the viewport and follows system preferences. */
(() => {
 'use strict';
 const section = document.querySelector('#mgResearchContent .mg-loop-section');
 if (!section || section.hasAttribute('data-loop-motion-ready')) return;
 const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
 let inView = false;
 section.setAttribute('data-loop-motion-ready', '');
 section.querySelectorAll('.mg-loop-steps li').forEach((step, index) => {
  step.style.setProperty('--loop-step-delay', `${index * 960}ms`);
 });
 const sync = () => {
  section.dataset.loopMotion = inView && !document.hidden && !preference.matches ? 'running' : 'paused';
 };
 if ('IntersectionObserver' in window) {
  const observer = new IntersectionObserver(([entry]) => {
   inView = entry.isIntersecting;
   sync();
  }, { threshold: .05, rootMargin: '80px 0px' });
  observer.observe(section);
 } else {
  inView = true;
 }
 document.addEventListener('visibilitychange', sync);
 preference.addEventListener('change', sync);
 sync();
})();
