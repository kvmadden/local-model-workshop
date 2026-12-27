// Passed directly to page.evaluate by both the capture and the browser spec.
export function measureShowcaseFit() {
  const showcase = document.querySelector('[data-testid="showcase"]');
  // An overflow-hidden panel can clip content without making the page scroll.
  const clipped = [...showcase.querySelectorAll('*')].filter((el) => {
    const s = getComputedStyle(el);
    return s.display !== 'none' && /hidden|auto|scroll/.test(s.overflowY) && el.scrollHeight > el.clientHeight + 1 && !/truncate|line-clamp/.test(el.className);
  }).length;

  // Cards can overflow a min-height: 0 grid. Its own box can still clear the note.
  const overlappingCards = [];
  for (const prefix of ['showcase', 'showcase-phone']) {
    const row = showcase.querySelector(`[data-testid="${prefix}-cards"]`);
    const note = showcase.querySelector(`[data-testid="${prefix}-note"]`);
    if (!row?.children.length || !note) throw new Error(`Missing ${prefix} cards or footer note`);
    const footer = note.getBoundingClientRect();
    for (const [index, card] of [...row.children].entries()) {
      const box = card.getBoundingClientRect();
      // Require positive area on both axes. Edge contact and hidden layouts have none.
      if (Math.min(box.right, footer.right) > Math.max(box.left, footer.left) &&
          Math.min(box.bottom, footer.bottom) > Math.max(box.top, footer.top)) {
        overlappingCards.push(card.dataset.testid || `${prefix}-cards[${index}]`);
      }
    }
  }

  return {
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
    scrollHeight: document.documentElement.scrollHeight,
    innerHeight: window.innerHeight,
    clipped,
    overlappingCards,
  };
}
