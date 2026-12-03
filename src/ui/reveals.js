import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

/** Scroll-in reveals for the plain-HTML part of the page (contact + footer). */
export function initReveals() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const items = gsap.utils.toArray('.contact-copy > *, .lead-form, .site-footer > *');
  items.forEach((el, i) => {
    gsap.from(el, {
      y: 40,
      opacity: 0,
      duration: 1,
      ease: 'power3.out',
      delay: (i % 4) * 0.06,
      scrollTrigger: { trigger: el, start: 'top 88%', once: true },
    });
  });
  ScrollTrigger.refresh();
}
