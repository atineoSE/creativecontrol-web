// Lean the light gently away from the pointer. Skipped when the user prefers less motion.
const root = document.documentElement;
const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

if (!still) {
  window.addEventListener("pointermove", (e) => {
    root.style.setProperty("--px", ((e.clientX / innerWidth) * 2 - 1).toFixed(3));
    root.style.setProperty("--py", ((e.clientY / innerHeight) * 2 - 1).toFixed(3));
  }, { passive: true });
}

document.getElementById("year").textContent = new Date().getFullYear();
