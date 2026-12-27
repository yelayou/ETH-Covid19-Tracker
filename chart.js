const HEIGHT = 400;
const MARGIN = { top: 16, right: 8, bottom: 28, left: 48 };
const Y_MAX = 5000;
const Y_STEP = 1000;
const WIDE = 640; // chart width on a 704px viewport, where the page hides the list of waves
// Highest 7-day average in each main wave. The page lists the same five.
const WAVE_PEAKS = ["2020-08-26", "2021-04-07", "2021-08-29", "2021-12-31", "2022-06-18"];

const DOT = "fill-series stroke-page stroke-2";

const chart = document.getElementById("chart");
const number = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const formatDate = (iso, options) =>
	new Date(iso).toLocaleDateString("en-US", { timeZone: "UTC", ...options });
const longDate = (iso) => formatDate(iso, { month: "short", day: "numeric", year: "numeric" });

function svgElement(name, attributes = {}, text) {
	const element = document.createElementNS("http://www.w3.org/2000/svg", name);
	for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
	if (text !== undefined) element.textContent = text;
	return element;
}

// The source holds running totals; turn them into daily figures.
function toDaily(rows) {
	const daily = rows.map((row, i) => ({
		date: row.date,
		cases: row.confirmed - (rows[i - 1]?.confirmed ?? 0),
		deaths: row.deaths - (rows[i - 1]?.deaths ?? 0),
	}));
	return daily.map((day, i) => {
		const week = daily.slice(Math.max(0, i - 6), i + 1);
		return { ...day, average: week.reduce((sum, d) => sum + d.cases, 0) / week.length };
	});
}

function drawTable(days) {
	const months = new Map();
	for (const day of days) {
		const key = day.date.slice(0, 7);
		const month = months.get(key) ?? { cases: 0, deaths: 0 };
		month.cases += day.cases;
		month.deaths += day.deaths;
		months.set(key, month);
	}
	const body = document.getElementById("monthly");
	for (const [key, month] of months) {
		const row = body.insertRow();
		const heading = document.createElement("th");
		heading.scope = "row";
		heading.textContent = formatDate(`${key}-01`, { month: "short", year: "numeric" });
		row.append(heading);
		row.className = "border-t border-rule";
		heading.className = "py-2 text-left font-normal";
		row.insertCell().textContent = number.format(month.cases);
		const deaths = row.insertCell();
		deaths.className = "pr-3";
		deaths.textContent = number.format(month.deaths);
	}
}

function drawChart(days) {
	const width = chart.clientWidth;
	const right = width - MARGIN.right;
	const bottom = HEIGHT - MARGIN.bottom;
	const x = (i) => MARGIN.left + (i / (days.length - 1)) * (right - MARGIN.left);
	const y = (value) => bottom - (value / Y_MAX) * (bottom - MARGIN.top);

	const waves = WAVE_PEAKS.map((date) => days.findIndex((day) => day.date === date));
	const peak = waves.reduce((best, i) => (days[i].average > days[best].average ? i : best));
	const svg = svgElement("svg", {
		viewBox: `0 0 ${width} ${HEIGHT}`,
		height: HEIGHT,
		class: "block w-full touch-pan-y overflow-visible",
		tabindex: 0,
		role: "img",
		"aria-label": `Line chart of new COVID-19 cases per day in Ethiopia, 7-day average, with five main waves. The highest peaks at ${number.format(days[peak].average)} on ${longDate(days[peak].date)}. Use the arrow keys to read values; monthly totals are in the table below.`,
	});

	for (let value = 0; value <= Y_MAX; value += Y_STEP) {
		svg.append(
			svgElement("line", { class: "stroke-rule", x1: MARGIN.left, x2: right, y1: y(value), y2: y(value) }),
			svgElement("text", { class: "fill-muted text-[13px] tabular-nums", x: MARGIN.left - 8, y: y(value) + 4, "text-anchor": "end" }, number.format(value)),
		);
	}
	days.forEach((day, i) => {
		const isYearStart = day.date.endsWith("-01-01") || i === 0;
		if (isYearStart) svg.append(svgElement("text", { class: "fill-muted text-[13px]", x: x(i), y: HEIGHT - 6 }, day.date.slice(0, 4)));
	});

	const line = days.map((day, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(day.average).toFixed(1)}`).join("");
	svg.append(
		svgElement("path", { class: "fill-series/10", d: `${line}L${right},${bottom}L${MARGIN.left},${bottom}Z` }),
		svgElement("path", { class: "fill-none stroke-series stroke-2", "stroke-linejoin": "round", d: line }),
	);
	waves.forEach((i, wave) => {
		const { average, date } = days[i];
		const lines = width >= WIDE
			? [formatDate(date, { month: "short", year: "numeric" }), number.format(average)]
			: [wave + 1];
		svg.append(svgElement("circle", { class: DOT, cx: x(i), cy: y(average), r: 5 }));
		lines.reverse().forEach((text, line) => {
			svg.append(svgElement("text", {
				class: `stroke-page stroke-4 text-[13px] [paint-order:stroke] ${line === 0 ? "fill-ink font-semibold" : "fill-muted"}`,
				x: x(i),
				y: y(average) - 12 - line * 16,
				"text-anchor": "middle",
			}, text));
		});
	});


	const crosshair = svgElement("line", { class: "stroke-muted", y1: MARGIN.top, y2: bottom });
	const marker = svgElement("circle", { class: DOT, r: 5 });
	const hover = svgElement("g", { visibility: "hidden" });
	hover.append(crosshair, marker);
	svg.append(hover);

	const tooltip = document.createElement("div");
	tooltip.className = "pointer-events-none absolute top-0 border border-rule bg-page px-3 py-2 text-sm whitespace-nowrap shadow-lg";
	tooltip.hidden = true;
	const value = document.createElement("strong");
	value.className = "block text-base";
	const date = document.createElement("span");
	const reported = document.createElement("span");
	date.className = reported.className = "block text-muted";
	tooltip.append(value, date, reported);
	tooltip.setAttribute("aria-live", "polite");

	let selected = peak;
	function select(i) {
		selected = Math.min(days.length - 1, Math.max(0, i));
		const day = days[selected];
		const px = x(selected);
		crosshair.setAttribute("x1", px);
		crosshair.setAttribute("x2", px);
		marker.setAttribute("cx", px);
		marker.setAttribute("cy", y(day.average));
		hover.setAttribute("visibility", "visible");
		value.textContent = `${number.format(day.average)} per day`;
		date.textContent = `7 days to ${longDate(day.date)}`;
		reported.textContent = `${number.format(day.cases)} reported that day`;
		tooltip.hidden = false;
		const fitsRight = px + 12 + tooltip.offsetWidth <= width;
		tooltip.style.left = `${fitsRight ? px + 12 : Math.max(0, px - 12 - tooltip.offsetWidth)}px`;
	}
	function clear() {
		hover.setAttribute("visibility", "hidden");
		tooltip.hidden = true;
	}
	function selectAtPointer(event) {
		const offset = event.clientX - svg.getBoundingClientRect().left - MARGIN.left;
		select(Math.round((offset / (right - MARGIN.left)) * (days.length - 1)));
	}

	svg.addEventListener("pointerdown", selectAtPointer);
	svg.addEventListener("pointermove", selectAtPointer);
	svg.addEventListener("pointerleave", clear);
	svg.addEventListener("blur", clear);
	svg.addEventListener("keydown", (event) => {
		const step = { ArrowLeft: -7, ArrowRight: 7 }[event.key];
		if (!step) return;
		event.preventDefault();
		select(tooltip.hidden ? selected : selected + step);
	});

	chart.replaceChildren(svg, tooltip);
}

async function start() {
	try {
		const response = await fetch("data/ethiopia.json");
		if (!response.ok) throw new Error(`Data request failed: ${response.status}`);
		const days = toDaily(await response.json());
		drawTable(days);
		let drawnWidth;
		new ResizeObserver(() => {
			if (chart.clientWidth === drawnWidth) return;
			drawnWidth = chart.clientWidth;
			drawChart(days);
		}).observe(chart);
	} catch (error) {
		console.error(error);
		chart.textContent = "The chart could not be loaded.";
	}
}

start();
