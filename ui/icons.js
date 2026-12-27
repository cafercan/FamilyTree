// Arayüz simgeleri: tek çizgi kalınlığında, 24x24 ızgarada, metin renginde SVG.
// Emoji yerine kullanılır; her işletim sisteminde ve temada aynı görünür.
"use strict";

const ICONS = {
  upload: ["M12 15V4", "M7.5 8.5 12 4l4.5 4.5", "M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"],
  download: ["M12 4v11", "M7.5 10.5 12 15l4.5-4.5", "M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"],
  restore: ["M4 5v5h5", "M4.6 10A8 8 0 1 1 4 13.5"],
  personAdd: ["M15 20v-1.5a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4V20", "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z", "M18.5 8v6", "M15.5 11h6"],
  person: ["M19 20v-1.5a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4V20", "M12 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z"],
  search: ["M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13z", "M15.5 15.5 20 20"],
  more: ["M5.5 12.6a.6.6 0 1 0 0-1.2.6.6 0 0 0 0 1.2z", "M12 12.6a.6.6 0 1 0 0-1.2.6.6 0 0 0 0 1.2z", "M18.5 12.6a.6.6 0 1 0 0-1.2.6.6 0 0 0 0 1.2z"],
  plus: ["M12 5v14", "M5 12h14"],
  minus: ["M5 12h14"],
  close: ["M6 6l12 12", "M18 6 6 18"],
  fit: ["M4 9V4h5", "M15 4h5v5", "M20 15v5h-5", "M9 20H4v-5"],
  palette: ["M12 3.5a8.5 8.5 0 1 0 0 17V3.5z", "M12 7.5h7", "M12 12h8.4", "M12 16.5h7"],
  settings: ["M4 7h9", "M17 7h3", "M15 9.2a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.4z", "M4 17h3", "M11 17h9", "M9 19.2a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.4z"],
  home: ["M4 11l8-7 8 7", "M6 9.5V20h12V9.5", "M10 20v-6h4v6"],
  warning: ["M12 4 2.8 19.5h18.4z", "M12 10v4.5", "M12 17h.01"],
  edit: ["M4 20h4L19 9l-4-4L4 16z", "M13 7l4 4"],
  trash: ["M4 7h16", "M9 7V4h6v3", "M6.5 7l1 13h9l1-13"],
  link: ["M9.5 14.5l5-5", "M8 11l-2.5 2.5a3.5 3.5 0 0 0 5 5L13 16", "M16 13l2.5-2.5a3.5 3.5 0 0 0-5-5L11 8"],
  unlink: ["M8 11l-2.5 2.5a3.5 3.5 0 0 0 5 5L13 16", "M16 13l2.5-2.5a3.5 3.5 0 0 0-5-5L11 8", "M4 4l16 16"],
  relation: ["M6 20a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z", "M18 20a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z", "M12 9a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z", "M6 15v-3h12v3", "M12 9v3"],
  tree: ["M4 12h5", "M9 12V6h5", "M9 12v6h5", "M14 4h6v4h-6z", "M14 16h6v4h-6z"],
  info: ["M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17z", "M12 11v5", "M12 8h.01"],
  viewVertical: ["M9 4h6v4H9z", "M4 16h6v4H4z", "M14 16h6v4h-6z", "M12 8v4", "M7 16v-4h10v4"],
  viewHorizontal: ["M4 9h4v6H4z", "M16 4h4v6h-4z", "M16 14h4v6h-4z", "M8 12h4", "M16 7h-4v10h4"],
  viewRadial: ["M12 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z", "M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17z", "M12 9.5v-6", "M9.8 13.3l-5.2 3", "M14.2 13.3l5.2 3"],
  viewText: ["M4 6h16", "M8 12h12", "M12 18h8"],
};

function icon(name) {
  return s("svg", { class: "icon", viewBox: "0 0 24 24", "aria-hidden": "true" },
    (ICONS[name] || []).map((d) => s("path", { d })));
}

/** HTML'deki `data-icon` taşıyan öğelerin başına simgesini koyar */
function placeIcons(root) {
  for (const el of root.querySelectorAll("[data-icon]")) el.prepend(icon(el.dataset.icon));
}
