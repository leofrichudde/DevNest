import type { PointerEvent } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { PhysicalPosition, PhysicalSize } from "@tauri-apps/api/dpi";

export function resizeCorner(e: PointerEvent<HTMLDivElement>, west: boolean) {
  const handle = e.currentTarget,
    id = e.pointerId,
    win = getCurrentWindow();
  const x = e.screenX,
    y = e.screenY,
    dpr = window.devicePixelRatio;
  handle.setPointerCapture(id);
  let dx = 0,
    dy = 0,
    frame = 0,
    writing = false,
    dirty = false;
  const bounds = Promise.all([win.innerSize(), win.outerPosition()]);
  const render = async () => {
    frame = 0;
    if (writing || !dirty) return;
    writing = true;
    try {
      const [start, pos] = await bounds;
      dirty = false;
      const width = Math.max(
        Math.min(start.width, Math.round(680 * dpr)),
        start.width + (west ? -dx : dx),
      );
      const height = Math.max(
        Math.min(start.height, Math.round(440 * dpr)),
        start.height + dy,
      );
      await win.setSize(new PhysicalSize(width, height));
      if (west)
        await win.setPosition(
          new PhysicalPosition(pos.x + start.width - width, pos.y),
        );
    } finally {
      writing = false;
      if (dirty && !frame) frame = requestAnimationFrame(render);
    }
  };
  function move(evt: globalThis.PointerEvent) {
    if (evt.pointerId !== id) return;
    dx = Math.round((evt.screenX - x) * dpr);
    dy = Math.round((evt.screenY - y) * dpr);
    dirty = true;
    if (!frame && !writing) frame = requestAnimationFrame(render);
  }
  function end(evt: globalThis.PointerEvent) {
    if (evt.pointerId !== id) return;
    if (evt.type === "pointerup") move(evt);
    handle.removeEventListener("pointermove", move);
    handle.removeEventListener("pointerup", end);
    handle.removeEventListener("lostpointercapture", end);
  }
  handle.addEventListener("pointermove", move);
  handle.addEventListener("pointerup", end);
  handle.addEventListener("lostpointercapture", end);
}
