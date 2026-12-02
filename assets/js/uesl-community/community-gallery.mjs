import { mountPhotoViewer } from './photo-gallery.mjs';

const gallery = document.querySelector('[data-photo-gallery]');
const viewer = document.getElementById('photo-viewer');
mountPhotoViewer(gallery, viewer);

function mountPhotoCarousel(carousel) {
  const slide = carousel.querySelector('[data-photo-slide]');
  const remaining = [...carousel.querySelector('[data-photo-slides]').content.children];
  if (!remaining.length) return;

  const photos = [slide.firstElementChild, ...remaining];
  for (const photo of remaining) photo.inert = true;
  slide.append(...remaining);

  const images = photos.map(photo => photo.querySelector('img'));
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let index = 0;
  let timer;

  function scheduleRotation() {
    window.clearInterval(timer);
    if (reducedMotion.matches) return;
    timer = window.setInterval(() => {
      if (document.hidden || viewer.open || slide.matches(':hover, :focus-within')) return;
      const next = (index + 1) % photos.length;
      if (!images[next].complete) return;
      photos[index].inert = true;
      photos[next].inert = false;
      index = next;
    }, 2000);
  }

  reducedMotion.addEventListener('change', scheduleRotation);
  scheduleRotation();
}

const carousel = gallery.querySelector('[data-photo-carousel]');
if (carousel) mountPhotoCarousel(carousel);
