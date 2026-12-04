// getCatRect() returns { x, y, w, h } in canvas coordinates.
function createInputHandler(canvas, getCatRect, emit, reportHover) {
  let dragStart = null;
  let movedDuringDrag = false;
  let pointer = null;
  let hovering = false;

  const point = (e) => ({ x: e.clientX, y: e.clientY });
  const isPrimaryClick = (e) => e.button === 0 && !(e.ctrlKey && process.platform === 'darwin');
  const inCat = ({ x, y }) => {
    const r = getCatRect();
    return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
  };

  function refreshHover() {
    const over = dragStart !== null || (pointer !== null && inCat(pointer));
    if (over !== hovering) {
      hovering = over;
      reportHover(over);
    }
  }

  function hasDraggedTo(at) {
    return movedDuringDrag || Math.hypot(at.x - dragStart.x, at.y - dragStart.y) >= 3;
  }

  function finishDrag(at) {
    const moved = hasDraggedTo(at);
    dragStart = null;
    emit({ type: 'drag-end', ...at, moved });
    if (!moved) emit({ type: 'pet', ...at });
    refreshHover();
  }

  canvas.addEventListener('mousemove', (e) => {
    pointer = point(e);
    if (dragStart && e.buttons === 0) {
      finishDrag(pointer);
      return;
    }
    if (dragStart && hasDraggedTo(pointer)) {
      movedDuringDrag = true;
      emit({ type: 'drag-move', ...pointer });
    }
    refreshHover();
  });

  canvas.addEventListener('mouseleave', () => {
    pointer = null;
    refreshHover();
  });

  canvas.addEventListener('mousedown', (e) => {
    if (!isPrimaryClick(e)) return;
    pointer = point(e);
    if (!inCat(pointer)) return;
    dragStart = pointer;
    movedDuringDrag = false;
    emit({ type: 'drag-start', ...pointer });
    refreshHover();
  });

  window.addEventListener('mouseup', (e) => {
    if (e.button !== 0 || !dragStart) return;
    pointer = point(e);
    finishDrag(pointer);
  });

  canvas.addEventListener('dblclick', (e) => {
    const at = point(e);
    if (isPrimaryClick(e) && inCat(at)) emit({ type: 'play', ...at });
  });

  canvas.addEventListener('contextmenu', (e) => {
    if (dragStart || !inCat(point(e))) return;
    e.preventDefault();
    emit({ type: 'context-menu' });
  });

  return refreshHover;
}

module.exports = { createInputHandler };
