import { writeFileSync } from "node:fs";
const ink = "#303630",
  paper = "#f7f6f0",
  sage = "#a8b5a2";
const repeat = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join("");
const path = (d, w = 1, f = "none") =>
  `<path d="${d}" stroke-width="${w}" fill="${f}"/>`;
const rect = (x, y, w, h, f = paper, s = 1) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${f}" stroke-width="${s}"/>`;
const group = (t, a) => `<g transform="${t}">${a}</g>`;
const pole =
  path(
    "M0 204 2 0H6L9 204M-15 15H24V18H-15ZM-10 32H20V34H-10ZM-7 18 3 28 15 18M4 0V202",
    1,
    paper,
  ) +
  repeat(4, (i) => rect(i * 10 - 13, 9, 3, 6, ink)) +
  rect(-5, 40, 8, 16, sage) +
  path("M-3 44h6m-6 4h6M5 62h6v8H5");
const train =
  rect(0, 0, 334, 66) +
  rect(0, 43, 334, 8, sage) +
  rect(0, 60, 334, 6, ink) +
  repeat(6, (i) =>
    group(
      "translate(" + i * 56 + " 0)",
      rect(5, 10, 19, 27, "url(#dots)") +
        rect(28, 10, 23, 47, "none") +
        path("M40 10v47M5 29h19M0 5h56M9 66v5h21v-5", 1.5) +
        rect(31, 14, 6, 20, sage) +
        rect(42, 14, 6, 20, sage) +
        path("M8 25l11-11m-8 14 10-10", 1),
    ),
  ) +
  path(
    "M0 0h334M32 0v-5h49v5m52 0-18-12 18-10h-22m22 22-12-12 12-10m62 22v-6h36v6",
    2,
  );
const sky =
  `<circle cx="202" cy="86" r="47" stroke="none" fill="#e5bc65"/>` +
  path(
    "M5 89h65l11-5h34l9-4h35m-50 7h26m84-28h34l10-3h60M158 103h67m-39 4h55M16 124l49-10 16 4 32-8 28 6 27-5 18 4 38-6 53 7 34-11 45 12v43H0Z",
    1,
    paper,
  ) +
  repeat(32, (i) =>
    group(
      "translate(" + i * 11 + " " + (142 - ((i * 17) % 24)) + ")",
      rect(0, 0, 12, 34, i % 3 ? "url(#dots)" : paper, 0.7) +
        path("M2 4h7m-7 4h7m-7 4h7M4 0v-5", 0.7),
    ),
  ) +
  path(
    "M-5 7Q118 142 360 17M-5 17Q150 149 360 25M-5 41Q139 156 360 35M-5 101Q95 80 360 93M-5 111Q91 85 360 102",
    1.2,
  ) +
  group("translate(79 27)", pole) +
  group("translate(292 66) scale(.7)", pole) +
  path(
    "M118 45q8-2 11 4 3-7 13-8m-7-9q5 0 7 3 2-5 8-5m103 51q5-1 8 4 3-6 9-6",
    2,
  ) +
  group("translate(-25 144) scale(.83)", train) +
  path("M251 144q15 1 17 16l4 30-5 9h-22v-55Z", 1.5, paper) +
  path("M249 150h12l6 24h-18Z", 1, ink) +
  rect(247, 180, 23, 6, sage) +
  path("M0 204h355m-355 5h355", 3) +
  repeat(36, (i) => path("M" + i * 10 + " 214l9-10", 1.4)) +
  group("translate(318 36)", pole) +
  path("M0 189h350M0 194h350M0 217h350", 2) +
  repeat(15, (i) => rect(i * 25, 188, 3, 36, ink));
const eye =
  rect(0, 0, 177, 99, "url(#dots)") +
  path("M0 0h178v100H0Z", 1, paper) +
  path("M8 60Q59 8 142 44Q92 112 8 60", 1.4) +
  `<ellipse cx="79" cy="55" rx="27" ry="30" fill="${ink}"/><ellipse cx="79" cy="60" rx="22" ry="21" fill="${sage}"/><ellipse cx="79" cy="51" rx="14" ry="20" fill="${ink}"/><circle cx="68" cy="42" r="9" fill="white"/><circle cx="91" cy="62" r="4" fill="white"/>` +
  path("M8 60Q56 5 140 40l21-11-13 13 18-6-23 14Q82 9 8 60Z", 2, ink) +
  path(
    "M19 34Q72-3 142 23M40 81q32 15 63 2M28 0l-9 48L52 0M5 0 0 75 33 0m97 0 47 87-15-87m-19 0 34 44",
    2,
    paper,
  ) +
  repeat(14, (i) => path("M" + (109 + i * 4) + " 78l-7 12", 0.7));
const sea =
  rect(0, 0, 151, 99, "url(#dots)") +
  path("M0 44l22-4 10 2 23-6 28 8 68-3v60H0Z", 1, paper) +
  repeat(44, (i) =>
    path(
      "M" +
        ((i * 37) % 138) +
        " " +
        (48 + ((i * 7) % 49)) +
        "h" +
        ((i % 8) + 5),
      0.9,
    ),
  ) +
  path("M0 72h151M0 77h151M18 72v27m59-27v27m59-27v27", 2.5) +
  path("M12 21q6 0 10 6 2-6 11-6m3-10q6 0 8 4 2-4 8-4", 1.5);
const panel = (id, t, w, h, a) =>
  group(
    t,
    `<clipPath id="${id}">${rect(0, 0, w, h)}</clipPath><g clip-path="url(#${id})">${a}</g>` +
      rect(0, 0, w, h, "none", 2),
  );
const page =
  rect(0, 0, 368, 352) +
  panel("sky", "translate(16 16)", 336, 212, sky) +
  panel("eye", "translate(16 237)", 177, 99, eye) +
  panel("sea", "translate(201 237)", 151, 99, sea);
const balloon = (x, y, words) =>
  group(
    "translate(" + x + " " + y + ")",
    path(
      "M-12 37Q-49 29-43-8C-39-51 39-57 44-7Q49 28 12 37L-7 55 0 39Z",
      1.5,
      paper,
    ) +
      `<text text-anchor="middle" stroke="none" font-size="17" font-weight="600" y="4">${words}</text>`,
  );
const svg = (vb, art) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" stroke="${ink}" fill="${ink}" stroke-linejoin="round"><defs><pattern id="dots" patternUnits="userSpaceOnUse" width="3" height="3"><circle cx="1" cy="1" r=".65" stroke="none"/></pattern></defs>${art}</svg>`;
writeFileSync(
  "web/sample.svg",
  svg(
    "0 0 368 352",
    page + balloon(69, 87, "行こう！") + balloon(298, 285, "うん！"),
  ),
);
const sheet = (y, a) => group("matrix(.86 -.25 .39 .51 49 " + y + ")", a);
const cross = (x, y) => path("M" + (x - 5) + " " + y + "h10m-5-5v10", 0.8);
const art =
  `<g stroke="#849182" stroke-width=".8" stroke-dasharray="4 4">` +
  path(
    "M49 111v73m316-165v74m137 106v72M186 291v73M15 121 413 5M146 367 544 251M23 137 209 379M338 49 526 296",
    0.8,
  ) +
  "</g>" +
  sheet(
    178,
    rect(0, 0, 368, 352, "#eaece5", 1.3) + rect(13, 13, 342, 326, "none"),
  ) +
  sheet(
    149,
    rect(0, 0, 368, 352, sage, 1.4) +
      rect(13, 13, 342, 326, "none") +
      repeat(30, (i) => path("M" + (i * 11 + 18) + " 337l22-34", 0.65)),
  ) +
  sheet(112, page) +
  group("translate(421 86) scale(1.06)", balloon(0, 0, "行こう！")) +
  cross(26, 118) +
  cross(516, 259) +
  cross(385, 14) +
  cross(161, 364) +
  path("M69 234v46h53M452 314h67", 0.8) +
  `<circle cx="69" cy="234" r="3" stroke="none"/><text x="22" y="301" stroke="none" font-family="monospace" font-size="12" letter-spacing="1">FIG. 01</text>`;
writeFileSync("web/drawing.svg", svg("0 0 550 385", art));
