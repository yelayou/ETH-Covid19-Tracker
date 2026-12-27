const HEIGHT = 340;
const MARGIN = { top: 28, right: 8, bottom: 28, left: 48 };
const Y_MAX = 5000;
const Y_STEP = 1000;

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
		row.insertCell().textContent = number.format(month.cases);
		row.insertCell().textContent = number.format(month.deaths);
	}
}

function drawChart(days) {
	const width = chart.clientWidth;
	const right = width - MARGIN.right;
	const bottom = HEIGHT - MARGIN.bottom;
	const x = (i) => MARGIN.left + (i / (days.length - 1)) * (right - MARGIN.left);
	const y = (value) => bottom - (value / Y_MAX) * (bottom - MARGIN.top);

	const peak = days.reduce((best, day, i) => (day.average > days[best].average ? i : best), 0);
	const svg = svgElement("svg", {
		viewBox: `0 0 ${width} ${HEIGHT}`,
		height: HEIGHT,
		tabindex: 0,
		role: "img",
		"aria-label": `Line chart of new COVID-19 cases per day in Ethiopia, 7-day average. The average peaks at ${number.format(days[peak].average)} on ${longDate(days[peak].date)}. Use the arrow keys to read values; monthly totals are in the table below.`,
	});

	for (let value = 0; value <= Y_MAX; value += Y_STEP) {
		svg.append(
			svgElement("line", { class: "grid", x1: MARGIN.left, x2: right, y1: y(value), y2: y(value) }),
			svgElement("text", { x: MARGIN.left - 8, y: y(value) + 4, "text-anchor": "end" }, number.format(value)),
		);
	}
	days.forEach((day, i) => {
		const isYearStart = day.date.endsWith("-01-01") || i === 0;
		if (isYearStart) svg.append(svgElement("text", { x: x(i), y: HEIGHT - 6 }, day.date.slice(0, 4)));
	});

	const line = days.map((day, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(day.average).toFixed(1)}`).join("");
	svg.append(
		svgElement("path", { class: "area", d: `${line}L${right},${bottom}L${MARGIN.left},${bottom}Z` }),
		svgElement("path", { class: "line", d: line }),
		svgElement("circle", { class: "dot", cx: x(peak), cy: y(days[peak].average), r: 5 }),
		svgElement("text", { class: "peak", x: x(peak) - 10, y: y(days[peak].average) - 8, "text-anchor": "end" },
			`Peak average: ${number.format(days[peak].average)}`),
	);

	const crosshair = svgElement("line", { class: "crosshair", y1: MARGIN.top, y2: bottom });
	const marker = svgElement("circle", { class: "dot", r: 5 });
	const hover = svgElement("g", { visibility: "hidden" });
	hover.append(crosshair, marker);
	svg.append(hover);

	const tooltip = document.createElement("div");
	tooltip.className = "tooltip";
	tooltip.hidden = true;
	const value = document.createElement("strong");
	const date = document.createElement("span");
	const reported = document.createElement("span");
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
