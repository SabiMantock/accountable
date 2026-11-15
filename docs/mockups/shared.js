/* Sample data and helpers shared by the three mockups.
   The figures follow the sample data in docs/spec.md, with today as Sunday 15 Nov 2026. */
(function () {
  const STAGES = [
    { key: "new", name: "New", prob: 5, color: "#118AB2", tint: "#DBEDF3" },
    { key: "qualified", name: "Qualified", prob: 20, color: "#FFC145", tint: "#FFF6E3" },
    { key: "proposal", name: "Proposal", prob: 40, color: "#F78C6B", tint: "#FEEEE9" },
    { key: "negotiation", name: "Negotiation", prob: 70, color: "#EF476F", tint: "#FDE3E9" },
    { key: "won", name: "Won", prob: 100, color: "#06D6A0", tint: "#DAF9F1" },
    { key: "lost", name: "Lost", prob: 0, color: "#CDD8DB", tint: "#CDD8DB" },
  ];
  const OPEN = ["new", "qualified", "proposal", "negotiation"];

  const d = (name, org, value, prob, close, extra = {}) => ({ name, org, value, prob, close, ...extra });
  const late = { late: true };

  const DEALS = {
    new: [
      d("Patient portal pilot", "Brightwater Clinics", 18000, 5, "20 Feb 2027"),
      d("Guest Wi-Fi upgrade", "Copperleaf Hotels", 24000, 5, "12 Mar 2027"),
      d("Route planning add-on", "Halden Freight", 9500, 5, "15 Jan 2027"),
      d("Staff training package", "Orchard Lane Schools", 6000, 5, "28 Feb 2027"),
      d("Spare parts catalogue", "Fenwick Tools", 4200, 5, "30 Jan 2027"),
      d("Website redesign enquiry", null, 3500, 5, null),
    ],
    qualified: [
      d("Warehouse scanners", "Northwind Traders", 32000, 20, "18 Dec 2026"),
      d("Fleet telematics", "Greybridge Logistics", 38500, 20, "3 Nov 2026", late),
      d("Branch kiosks", "Tidewater Bank", 60000, 25, "5 Feb 2027"),
      d("Clinic scheduling", "Larkspur Health", 45000, 20, "22 Jan 2027"),
      d("POS rollout, 12 stores", "Summit Outdoor", 28000, 20, "30 Dec 2026"),
      d("Annual support plan", "Marlow & Finch", 12000, 20, "15 Jan 2027"),
    ],
    proposal: [
      d("Line sensors retrofit", "Acme Robotics", 74000, 40, "12 Dec 2026"),
      d("Booking engine", "Copperleaf Hotels", 52000, 40, "28 Oct 2026", late),
      d("Records migration", "Brightwater Clinics", 41000, 40, "20 Dec 2026"),
      d("Depot cameras", "Halden Freight", 15600, 40, "9 Nov 2026", late),
      d("Library system", "Pinecrest College", 19800, 40, "8 Jan 2027"),
    ],
    negotiation: [
      d("Fraud alerts module", "Tidewater Bank", 120000, 70, "30 Nov 2026"),
      d("Telehealth licences", "Larkspur Health", 27500, 70, "19 Nov 2026"),
      d("Cold-chain monitoring", "Northwind Traders", 56000, 70, "4 Dec 2026"),
      d("Loyalty app", "Summit Outdoor", 33000, 60, "1 Nov 2026", late),
    ],
    won: [
      d("Inventory sync", "Fenwick Tools", 24000, 100, "12 Nov 2026"),
      d("Campus Wi-Fi", "Pinecrest College", 34000, 100, "6 Nov 2026"),
      d("Support renewal", "Marlow & Finch", 15000, 100, "27 Oct 2026"),
      d("Freight portal", "Halden Freight", 21000, 100, "9 Oct 2026"),
      d("Payments gateway", "Tidewater Bank", 62000, 100, "18 Sep 2026"),
      d("Room sensors", "Copperleaf Hotels", 47000, 100, "22 Jul 2026"),
      d("Training days", "Orchard Lane Schools", 18000, 100, "11 Jun 2026"),
      d("Lab tablets", "Larkspur Health", 23000, 100, "28 May 2026"),
      d("Shelf labels", "Summit Outdoor", 31000, 100, "6 May 2026"),
      d("Robot cell audit", "Acme Robotics", 26500, 100, "15 Apr 2026"),
      d("Dock scheduling", "Greybridge Logistics", 38000, 100, "20 Mar 2026"),
      d("Asset tags", "Northwind Traders", 15000, 100, "14 Jan 2026"),
      d("Clinic Wi-Fi", "Brightwater Clinics", 22000, 100, "9 Dec 2025"),
    ],
    // `reached` is the furthest open stage each lost deal got to, for the funnel.
    lost: [
      d("Kiosk refresh", "Copperleaf Hotels", 21000, 0, "16 Oct 2026", { reached: "proposal" }),
      d("Handheld printers", "Northwind Traders", 12500, 0, "2 Sep 2026", { reached: "qualified" }),
      d("ERP connector", "Acme Robotics", 44000, 0, "25 Aug 2026", { reached: "negotiation" }),
      d("Visitor badges", "Pinecrest College", 9000, 0, "17 Jun 2026", { reached: "new" }),
      d("Driver app", "Greybridge Logistics", 30000, 0, "8 Apr 2026", { reached: "proposal" }),
      d("Signage screens", "Summit Outdoor", 14000, 0, "21 Jan 2026", { reached: "new" }),
    ],
  };

  const sum = (xs) => xs.reduce((a, b) => a + b, 0);
  const expected = (deal) => (deal.value * deal.prob) / 100;
  const totals = (list) => ({
    count: list.length,
    value: sum(list.map((x) => x.value)),
    expected: sum(list.map(expected)),
    late: list.filter((x) => x.late).length,
  });

  const money = (n) => "$" + Math.round(n).toLocaleString("en-US");
  const moneyShort = (n) => (n >= 1000 ? "$" + +(n / 1000).toFixed(1) + "K" : "$" + n);
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

  const openDeals = OPEN.flatMap((k) => DEALS[k]);
  const OPEN_TOTALS = totals(openDeals);
  const STAGE_TOTALS = Object.fromEntries(STAGES.map((s) => [s.key, totals(DEALS[s.key])]));

  const MONTH_NAMES = {
    Jan: "January", Feb: "February", Mar: "March", Apr: "April", May: "May", Jun: "June",
    Jul: "July", Aug: "August", Sep: "September", Oct: "October", Nov: "November", Dec: "December",
  };
  const MONTHS = [["Dec", 2025], ["Jan", 2026], ["Feb", 2026], ["Mar", 2026], ["Apr", 2026], ["May", 2026],
    ["Jun", 2026], ["Jul", 2026], ["Aug", 2026], ["Sep", 2026], ["Oct", 2026], ["Nov", 2026]];
  const inMonth = (date, m, y) => { const p = date.split(" "); return p[1] === m && +p[2] === y; };
  const MONTHLY = MONTHS.map(([m, y]) => {
    const won = DEALS.won.filter((x) => inMonth(x.close, m, y));
    const lost = DEALS.lost.filter((x) => inMonth(x.close, m, y));
    return { m, y, full: `${MONTH_NAMES[m]} ${y}`, revenue: sum(won.map((x) => x.value)), won: won.length, lost: lost.length };
  });
  const THIS_MONTH = MONTHLY[MONTHLY.length - 1];
  const LAST_MONTH = MONTHLY[MONTHLY.length - 2];

  // Funnel: value of every deal that reached each stage, New to Won.
  const ORDER = ["new", "qualified", "proposal", "negotiation", "won"];
  const everyDeal = [
    ...openDeals.map((x) => ({ ...x, reached: OPEN.find((k) => DEALS[k].includes(x)) })),
    ...DEALS.won.map((x) => ({ ...x, reached: "won" })),
    ...DEALS.lost,
  ];
  const FUNNEL = ORDER.map((key, i) => {
    const list = everyDeal.filter((x) => ORDER.indexOf(x.reached) >= i);
    return { stage: STAGES.find((s) => s.key === key), count: list.length, value: sum(list.map((x) => x.value)) };
  });
  FUNNEL.forEach((row, i) => { row.share = i ? Math.round((row.value / FUNNEL[i - 1].value) * 100) : null; });

  const FOLLOW_UPS = [
    { group: "Overdue", items: [
      { text: "Call Tom Becker about the revised quote", record: "Depot cameras", kind: "deal", due: "4 days overdue", date: "11 Nov 2026" },
      { text: "Send case studies to Priya Raman", record: "Priya Raman", kind: "contact", due: "2 days overdue", date: "13 Nov 2026" },
      { text: "Chase the signed order form", record: "Loyalty app", kind: "deal", due: "1 day overdue", date: "14 Nov 2026" },
    ] },
    { group: "Today", items: [
      { text: "Confirm the demo time with Larkspur IT", record: "Telehealth licences", kind: "deal", due: "Today", date: "15 Nov 2026" },
      { text: "Email the pricing sheet to Jonas Weber", record: "Jonas Weber", kind: "contact", due: "Today", date: "15 Nov 2026" },
    ] },
    { group: "Next 7 days", items: [
      { text: "Prepare contract changes", record: "Fraud alerts module", kind: "deal", due: "17 Nov 2026" },
      { text: "Check in after the site visit", record: "Mei Chen", kind: "contact", due: "19 Nov 2026" },
      { text: "Book the kickoff call", record: "Cold-chain monitoring", kind: "deal", due: "20 Nov 2026" },
    ] },
    { group: "Later", items: [
      { text: "Quarterly review call", record: "Grace Okafor", kind: "contact", due: "26 Nov 2026" },
      { text: "Send the renewal reminder", record: "Annual support plan", kind: "deal", due: "1 Dec 2026" },
      { text: "Ask about budget approval", record: "Branch kiosks", kind: "deal", due: "3 Dec 2026" },
      { text: "Share the proposal draft", record: "Records migration", kind: "deal", due: "4 Dec 2026" },
    ] },
  ];

  const RECENT = [
    { type: "email", text: "Sent the revised order form to Dana Kim", record: "Loyalty app", when: "14 Nov 2026, 17:40" },
    { type: "stage", text: "Moved from Proposal to Negotiation", record: "Telehealth licences", when: "14 Nov 2026, 15:12" },
    { type: "call", text: "Tom wants cameras at two more depots before signing", record: "Depot cameras", when: "14 Nov 2026, 11:30" },
    { type: "note", text: "Budget confirmed for the first quarter", record: "Branch kiosks", when: "13 Nov 2026, 16:45" },
    { type: "stage", text: "Moved from New to Qualified", record: "Warehouse scanners", when: "13 Nov 2026, 09:20" },
    { type: "stage", text: "Moved from Negotiation to Won", record: "Inventory sync", when: "12 Nov 2026, 16:05" },
    { type: "call", text: "Site visit went well, Mei asked about training", record: "Mei Chen", when: "12 Nov 2026, 14:30" },
    { type: "email", text: "Introduction and product overview", record: "Priya Raman", when: "11 Nov 2026, 10:00" },
    { type: "stage", text: "Moved from Qualified to Proposal", record: "Library system", when: "10 Nov 2026, 15:50" },
    { type: "note", text: "Grace prefers calls on Tuesdays", record: "Grace Okafor", when: "9 Nov 2026, 13:15" },
  ];

  // Lucide icons (MIT), inlined so the mockups work from the file system.
  const ICON_PATHS = {
    dashboard: '<rect width="7" height="9" x="3" y="3" rx="1"/><rect width="7" height="5" x="14" y="3" rx="1"/><rect width="7" height="9" x="14" y="12" rx="1"/><rect width="7" height="5" x="3" y="16" rx="1"/>',
    organizations: '<path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z"/><path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2"/><path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2"/><path d="M10 6h4"/><path d="M10 10h4"/><path d="M10 14h4"/><path d="M10 18h4"/>',
    contacts: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    deals: '<circle cx="12" cy="12" r="10"/><path d="M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8"/><path d="M12 18V6"/>',
    pipeline: '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M8 7v7"/><path d="M12 7v4"/><path d="M16 7v9"/>',
    call: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>',
    email: '<rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>',
    note: '<path d="M15.5 3H5a2 2 0 0 0-2 2v14c0 1.1.9 2 2 2h14a2 2 0 0 0 2-2V8.5L15.5 3Z"/><path d="M15 3v6h6"/>',
    stage: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
    plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
    more: '<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>',
    open: '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
  };
  const icon = (name, cls = "icon") =>
    `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON_PATHS[name]}</svg>`;

  const NAV = [
    { key: "dashboard", name: "Dashboard" },
    { key: "organizations", name: "Organizations" },
    { key: "contacts", name: "Contacts" },
    { key: "deals", name: "Deals" },
    { key: "pipeline", name: "Pipeline" },
  ];

  // Line chart of revenue won each month. `t` holds the theme colors.
  function lineChart(el, { height, t, label }) {
    const w = el.clientWidth, h = height;
    const pad = { t: 30, r: 28, b: 44, l: 56 };
    const max = 80000, step = 20000;
    const iw = w - pad.l - pad.r, ih = h - pad.t - pad.b;
    const x = (i) => pad.l + (iw * i) / (MONTHLY.length - 1);
    const y = (v) => pad.t + ih - (ih * v) / max;
    let s = `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${label}">`;
    for (let v = 0; v <= max; v += step) {
      s += `<line x1="${pad.l}" x2="${w - pad.r}" y1="${y(v)}" y2="${y(v)}" stroke="${t.grid}" stroke-width="1"/>`;
      s += `<text x="${pad.l - 12}" y="${y(v) + 4}" text-anchor="end" fill="${t.axis}" class="axis">${v ? moneyShort(v) : "$0"}</text>`;
    }
    MONTHLY.forEach((p, i) => {
      s += `<text x="${x(i)}" y="${h - 22}" text-anchor="middle" fill="${t.axis}" class="axis">${p.m}</text>`;
      if (i === 0 || p.m === "Jan") s += `<text x="${x(i)}" y="${h - 4}" text-anchor="middle" fill="${t.axis}" class="axis">${p.y}</text>`;
    });
    const pts = MONTHLY.map((p, i) => `${x(i).toFixed(1)},${y(p.revenue).toFixed(1)}`).join(" ");
    s += `<polygon points="${pad.l},${y(0)} ${pts} ${x(MONTHLY.length - 1)},${y(0)}" fill="${t.area}"/>`;
    s += `<polyline points="${pts}" fill="none" stroke="${t.stroke}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>`;
    MONTHLY.forEach((p, i) => {
      s += `<circle cx="${x(i)}" cy="${y(p.revenue)}" r="4.5" fill="${t.dot}" stroke="${t.surface}" stroke-width="2"><title>${p.full}: ${money(p.revenue)} from ${plural(p.won, "deal", "deals")} won</title></circle>`;
    });
    const peak = MONTHLY.reduce((b, p, i) => (p.revenue > MONTHLY[b].revenue ? i : b), 0);
    const last = MONTHLY.length - 1;
    for (const i of new Set([peak, last])) {
      s += `<text x="${x(i) + (i === last ? 8 : 0)}" y="${y(MONTHLY[i].revenue) - 14}" text-anchor="${i === last ? "end" : "middle"}" fill="${t.label}" class="chart-label">${money(MONTHLY[i].revenue)}</text>`;
    }
    el.innerHTML = s + "</svg>";
  }

  // Paired bars: deals won and lost each month.
  function barChart(el, { height, t, label }) {
    const w = el.clientWidth, h = height;
    const pad = { t: 12, r: 8, b: 44, l: 28 };
    const max = 3;
    const iw = w - pad.l - pad.r, ih = h - pad.t - pad.b;
    const band = iw / MONTHLY.length;
    const bw = Math.min(12, (band - 8) / 2);
    // In a narrow chart, label every other month, counting back from the latest.
    const every = band < 40 ? 2 : 1;
    const labelled = (i) => (MONTHLY.length - 1 - i) % every === 0;
    const firstLabel = MONTHLY.findIndex((_, i) => labelled(i));
    const y = (v) => pad.t + ih - (ih * v) / max;
    const bar = (bx, v, fill, title) => {
      if (!v) return "";
      const top = y(v), base = y(0), r = Math.min(4, bw / 2);
      return `<path d="M${bx},${base} V${top + r} Q${bx},${top} ${bx + r},${top} H${bx + bw - r} Q${bx + bw},${top} ${bx + bw},${top + r} V${base} Z" fill="${fill}"><title>${title}</title></path>`;
    };
    let s = `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${label}">`;
    for (let v = 0; v <= max; v++) {
      s += `<line x1="${pad.l}" x2="${w - pad.r}" y1="${y(v)}" y2="${y(v)}" stroke="${t.grid}" stroke-width="1"/>`;
      s += `<text x="${pad.l - 10}" y="${y(v) + 4}" text-anchor="end" fill="${t.axis}" class="axis">${v}</text>`;
    }
    MONTHLY.forEach((p, i) => {
      const cx = pad.l + band * (i + 0.5);
      s += bar(cx - bw - 1, p.won, t.won, `${p.full}: ${plural(p.won, "deal", "deals")} won`);
      s += bar(cx + 1, p.lost, t.lost, `${p.full}: ${plural(p.lost, "deal", "deals")} lost`);
      if (!labelled(i)) return;
      s += `<text x="${cx}" y="${h - 22}" text-anchor="middle" fill="${t.axis}" class="axis">${p.m}</text>`;
      if (i === firstLabel || p.m === "Jan") s += `<text x="${cx}" y="${h - 4}" text-anchor="middle" fill="${t.axis}" class="axis">${p.y}</text>`;
    });
    el.innerHTML = s + "</svg>";
  }

  // Shows the screen named in the address (#dashboard or #pipeline).
  function router() {
    const show = () => {
      const id = location.hash === "#pipeline" ? "pipeline" : "dashboard";
      document.querySelectorAll("[data-screen]").forEach((el) => { el.hidden = el.dataset.screen !== id; });
      document.querySelectorAll("[data-nav]").forEach((a) => {
        if (a.dataset.nav === id) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
      });
      document.dispatchEvent(new CustomEvent("screen", { detail: id }));
    };
    addEventListener("hashchange", show);
    show();
  }

  window.ACC = {
    STAGES, OPEN, DEALS, OPEN_TOTALS, STAGE_TOTALS, MONTHLY, THIS_MONTH, LAST_MONTH, FUNNEL,
    FOLLOW_UPS, RECENT, NAV, money, moneyShort, plural, expected, icon, lineChart, barChart, router,
  };
})();
