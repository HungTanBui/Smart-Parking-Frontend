import '../../shared/styles/style.css';
import { createDiagonalFacility } from './createDiagonalFacility.js';
import { bus } from '../../shared/core/EventBus.js';

window.addEventListener('DOMContentLoaded', () => {
  const rootElement = document.getElementById('app');
  if (!rootElement) return;

  window.__BUS__ = bus;
  const facility = createDiagonalFacility();
  facility.mount(rootElement);
  window.__FACILITY__ = facility;
});
