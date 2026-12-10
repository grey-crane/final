// used d3 reference docs + claude for debugging

import * as d3 from "d3"

const C = { none: "grey", mild: "orange", ser: "red", accent: "orange", grid: "grey" }
const substanceVariables = {"Alcohol": "ALCYR", "Marijuana": "MRJYR", "Any illicit drug": "ILLYR", "Any tobacco": "TOBYR", "Nicotine vaping": "NICVAPYR", "Cigarettes": "CIGYR",
  "Cocaine": "COCYR", "Crack": "CRKYR", "Heroin": "HERYR", "Hallucinogens": "HALLUCYR", "Methamphetamine": "METHAMYR", "Any prescription drug misuse": "PSYCHYR"
};

function setup(id, width, height) {
  const host = d3.select("#" + id).style("position", "relative")
  const svg = host.append("svg").attr("width", width).attr("height", height).attr("fill", "currentColor")
  const tip = host.append("div").style("position", "absolute").style("pointer-events", "none").style("display", "none").style(
    "background", "#ffffff").style("color", "#000000").style("padding", "4px 8px").style("border-radius", "4px").style(
      "font-size", "12px").style("white-space", "nowrap").style("z-index", 10)
  const show = (event, text) => {
    const [px, py] = d3.pointer(event, host.node())
    tip.text(text).style("display", "block")
    const w = tip.node().offsetWidth
    tip.style("left", Math.max(0, px + 14 + w > width ? px - 14 - w : px + 14) + "px").style("top", py + 14 + "px")
  }
  return { svg, show, hide: () => tip.style("display", "none") }
}

const grid = (svg, x0, x1, y, ticks, fmt = d => d + "%") => {
  svg.append("g").selectAll("line").data(ticks).join("line").attr("stroke", C.grid)
    .attr("x1", x0).attr("x2", x1).attr("y1", y).attr("y2", y)
  svg.append("g").selectAll("text").data(ticks).join("text").attr("x", x0 - 6).attr("y", y)
    .attr("dy", ".32em").attr("text-anchor", "end").attr("opacity", 0.65).style("font-size", "12px").text(fmt)
}

const txt = (sel) => sel.style("font-size", "12px")
function addLegend(svg, items, x, y, itemGap = 150) {
  const legend = svg.append("g").attr("class", "legend").attr("transform", `translate(${x}, ${y})`);

  items.forEach((item, i) => {
    const entry = legend.append("g").attr("transform", `translate(${i * itemGap}, 0)`);
    entry.append("circle").attr("cx", 5).attr("cy", 0).attr("r", 5).attr("fill", item.color);
    entry.append("text").attr("x", 15).attr("y", 4).style("font-size", "12px").text(item.label);
  });
}

// Chart 1: gap/difference in use by mental health
export function q1gap(id, data, { width, height }) {
  const gapData = Object.entries(substanceVariables).map(
    ([label, variable]) => ({
      substance: label,
      withoutMentalIllness: prevalence(data.rows, variable, 0),
      withMentalIllness: prevalence(data.rows, variable, 1)
    })
  );

  function prevalence(rows, substance, mentalHealthStatus) {
    let total = 0;
    let users = 0;
    for (const row of rows) {
      if (row.AMIPY !== mentalHealthStatus) continue;
      const value = row[substance];
      if (value !== 0 && value !== 1) continue;
      total += Number(row.count) || 0;
      if (value === 1) users += Number(row.count) || 0;
    }
    return total > 0 ? (users / total) * 100 : null;
  }

  // Remove substances for which one or both groups have no valid data
  const validData = gapData.filter(d =>
    d.withoutMentalIllness !== null &&
    d.withMentalIllness !== null
  );

  const { svg, show, hide } = setup(id, width, height);
  const m = { l: 190, r: 65, t: 38, b: 50 };
  addLegend(svg, [{ label: "No mental illness", color: C.none }, { label: "Any mental illness", color: C.accent }], m.l, 17);
  const x = d3.scaleLinear([0, 100], [m.l, width - m.r]);
  const y = d3.scaleBand(
    validData.map(d => d.substance),
    [m.t, height - m.b]
  ).padding(0.3);

  // Vertical gridlines and x-axis labels
  const ticks = x.ticks(5);
  svg.append("g").selectAll("line").data(ticks).join("line").attr("x1", d => x(d)).attr("x2", d => x(d))
    .attr("y1", m.t).attr("y2", height - m.b).attr("stroke", C.grid);
  svg.append("g").selectAll("text").data(ticks).join("text").attr("x", d => x(d)).attr("y", height - 25).attr("text-anchor", "middle")
    .attr("opacity", 0.65).style("font-size", "12px").text(d => `${d}%`);

  // Substance labels
  const rows = svg.selectAll("g.row").data(validData).join("g").attr("class", "row").attr("transform", d => `translate(0, ${y(d.substance) + y.bandwidth() / 2})`);
  txt(rows.append("text")).attr("x", m.l - 10).attr("text-anchor", "end").attr("dy", ".32em").text(d => d.substance);

  // Connect the two prevalence values
  rows.append("line").attr("x1", d => x(d.withoutMentalIllness)).attr("x2", d => x(d.withMentalIllness)).attr("stroke", C.grid).attr("stroke-width", 3);

  // No mental illness
  rows.append("circle").attr("cx", d => x(d.withoutMentalIllness)).attr("r", 6).attr("fill", C.none)
    .on("mousemove", (event, d) => show(event, `${d.substance}: ${d.withoutMentalIllness.toFixed(1)}% without mental illness`)).on("mouseleave", hide);

  // Any mental illness
  rows.append("circle").attr("cx", d => x(d.withMentalIllness)).attr("r", 6).attr("fill", C.accent)
    .on("mousemove", (event, d) => show(event, `${d.substance}: ${d.withMentalIllness.toFixed(1)}% with mental illness`)).on("mouseleave", hide);

  // Difference in percentage points
  txt(rows.append("text")).attr("x", width - 5).attr("text-anchor", "end").attr("dy", ".32em").attr("opacity", 0.75)
  .text(d => `${(d.withMentalIllness - d.withoutMentalIllness) > 0 ? "+" : ""}${(d.withMentalIllness - d.withoutMentalIllness).toFixed(1)} pp`);
  txt(svg.append("text")).attr("x", (m.l + width - m.r) / 2).attr("y", height - 5).attr("text-anchor", "middle").style("font-weight", 600).text("Reported substance use (%)");
}

// Chart 2: by age
export function q1age(id, data, { width, height, options = {} }) {
  const ages = [{ code: 2, label: "18–25" }, { code: 3, label: "26–34" }, { code: 4, label: "35–49" }, 
    { code: 5, label: "50–64" }, { code: 6, label: "65+" }];
  const groups = [{ code: 0, label: "No mental illness", color: C.none }, { code: 1, label: "Any mental illness", color: C.accent }];
  const availableSubstances = options.substances || ["Marijuana", "Alcohol", "Any tobacco", "Nicotine vaping", "Any illicit drug", "Any prescription drug misuse",
    "Hallucinogens", "Cocaine", "Methamphetamine", "Heroin"];
  const { svg, show, hide } = setup(id, width, height);
  const host = d3.select("#" + id);

  // Create dropdown controls
  host.select(".q1age-controls").remove();
  const controls = host.insert("div", "svg").attr("class", "q1age-controls").style("margin-bottom", "12px");
  controls.append("label").attr("for", `${id}-substance`).style("margin-right", "8px").style("font-size", "13px").text("Select substance:");
  const dropdown = controls.append("select").attr("id", `${id}-substance`).style("padding", "5px").style("font-size", "13px");
  dropdown.selectAll("option").data(availableSubstances).join("option").attr("value", d => d).text(d => d);
  const selectedDefault = availableSubstances.includes("Marijuana")
    ? "Marijuana"
    : availableSubstances[0];
  dropdown.property("value", selectedDefault);

  // Calculate prevalence using aggregated respondent counts
  function prevalence(variable, ageCode, mentalHealthCode) {
    let total = 0;
    let users = 0;
    for (const row of data.rows) {
      if (row.age !== ageCode) continue;
      if (row.AMIPY !== mentalHealthCode) continue;
      const value = row[variable];
      if (value !== 0 && value !== 1) continue;
      const count = Number(row.count) || 0;
      total += count;
      if (value === 1) users += count;
    }
    return total > 0 ? (users / total) * 100 : null;
  }

  const m = { t: 40, r: 25, b: 50, l: 75 };
  const x0 = d3.scaleBand().domain(ages.map(d => d.label)).range([m.l, width - m.r]).padding(0.2);
  const x1 = d3.scaleBand().domain(groups.map(d => d.code)).range([0, x0.bandwidth()]).padding(0.08);

  function drawChart(substance) {
    const variable = substanceVariables[substance];
    const chartData = ages.map(age => ({
      ...age,
      values: groups.map(group => ({
        ...group,
        value: prevalence(variable, age.code, group.code)
      }))
    }));

    const maxValue = d3.max(chartData, d => d3.max(d.values, v => v.value)) || 10;
    const y = d3.scaleLinear().domain([0, Math.ceil(maxValue / 10) * 10 || 10]).nice().range([height - m.b, m.t]);

    // Clear previous chart before redrawing
    svg.selectAll("*").remove();

    // Horizontal gridlines
    const ticks = y.ticks(5);

    svg.append("g").selectAll("line").data(ticks).join("line").attr("x1", m.l).attr("x2", width - m.r)
      .attr("y1", d => y(d)).attr("y2", d => y(d)).attr("stroke", C.grid).attr("opacity", 0.5);

    // Y-axis labels
    svg.append("g").selectAll("text").data(ticks).join("text").attr("x", m.l - 8).attr("y", d => y(d))
      .attr("dy", ".32em").attr("text-anchor", "end").style("font-size", "12px").text(d => `${d}%`);
    txt(svg.append("text")).attr("transform", `translate(18, ${(m.t + height - m.b) / 2}) rotate(-90)`).attr("text-anchor", "middle")
      .style("font-weight", 600).text("Reported substance use (%)");

    // Age labels
    svg.append("g").selectAll("text").data(ages).join("text").attr("x", d => x0(d.label) + x0.bandwidth() / 2)
      .attr("y", height - 15).attr("text-anchor", "middle").style("font-size", "12px").text(d => d.label);

    // Grouped bars
    for (const age of chartData) {
      for (const group of age.values) {
        if (group.value === null) continue;
        const barX = x0(age.label) + x1(group.code);

        svg.append("rect").attr("x", barX).attr("y", y(group.value)).attr("width", x1.bandwidth()).attr("height", y(0) - y(group.value)).attr("fill", group.color)
          .on("mousemove", event => show(event,`${substance} · ${age.label} · ${group.label}: ${group.value.toFixed(1)}%`))
          .on("mouseleave", hide);

        svg.append("text").attr("x", barX + x1.bandwidth() / 2).attr("y", y(group.value) - 5).attr("text-anchor", "middle")
          .style("font-size", "10px").text(`${group.value.toFixed(1)}%`);
      }
    }

    // Legend
    const legend = svg.append("g").attr("transform", `translate(${m.l}, 15)`);
    groups.forEach((group, i) => {
      const entry = legend.append("g").attr("transform", `translate(${i * 175}, 0)`);
      entry.append("rect").attr("width", 11).attr("height", 11).attr("fill", group.color);
      entry.append("text").attr("x", 17).attr("y", 10).style("font-size", "12px").text(group.label);
    });
  }

  // Initial chart
  drawChart(selectedDefault);

  // Update chart when dropdown selection changes
  dropdown.on("change", function() {drawChart(this.value);});
}

// Chart 3: use by severity
export function q1sev(id, data, { width, height, options = {} }) {
  const substances = options.substances || ["Any illicit drug", "Marijuana", "Nicotine vaping", "Any prescription drug misuse", "Hallucinogens", "Cocaine"];
  const groups = [{ key: "none", label: "No mental illness", color: C.none },
  { key: "mild", label: "Mild/Moderate", color: C.mild },
  { key: "serious", label: "Serious", color: C.ser }
  ];

  function getGroup(row) {
      if (row.AMIPY === 0) return "none";
      if (row.SMIPY === 1) return "serious";
      if (row.LMMIPY === 1) return "mild";
      return null;
  }

  function prevalence(rows, variable, groupKey) {
      let total = 0;
      let users = 0;
      for (const row of rows) {
          if (getGroup(row) !== groupKey) continue;
          const value = row[variable];
          if (value !== 0 && value !== 1) continue;
          const count = Number(row.count) || 0;
          total += count;
          if (value === 1) users += count;
      }
      return total > 0 ? (users / total) * 100 : null;
  }

  const chartData = substances.filter(label => substanceVariables[label]).map(label => {
      const variable = substanceVariables[label];
      return {
          substance: label,
          values: groups.map(group =>
              prevalence(data.rows, variable, group.key)
          )
      };
  });

  const validData = chartData.filter(d =>
      d.values.every(v => v !== null)
  );

  const { svg, show, hide } = setup(id, width, height);
  const m = { l: 55, r: 190, t: 42, b: 48 };
  const x = d3.scalePoint().domain(groups.map(d => d.label)).range([m.l, width - m.r]).padding(0.2);
  const maxValue = d3.max(validData, d => d3.max(d.values)) || 10;
  const y = d3.scaleLinear().domain([0, Math.max(10, Math.ceil(maxValue / 10) * 10)]).nice().range([height - m.b, m.t]);
  grid(svg, m.l, width - m.r, y, y.ticks(5));

  // Mental-health category labels
  svg.selectAll(".x-label").data(groups).join("text").attr("class", "x-label").attr("x", d => x(d.label)).attr("y", height - 12)
      .attr("text-anchor", "middle").style("font-size", "12px").text(d => d.label);
  const colors = d3.scaleOrdinal().domain(substances).range(d3.schemeTableau10);

  // One line per substance
  for (const d of validData) {
      const lineData = d.values.map((value, i) => ({
          group: groups[i].label,
          value
      }));

      svg.append("path").datum(lineData).attr("fill", "none").attr("stroke", colors(d.substance)).attr("stroke-width", 2.5)
          .attr("d", d3.line().x(point => x(point.group)).y(point => y(point.value)));

      svg.selectAll(null).data(lineData).join("circle").attr("cx", point => x(point.group)).attr("cy", point => y(point.value)).attr("r", 4).attr("fill", colors(d.substance))
          .on("mousemove", (event, point) => show(event, `${d.substance} · ${point.group}: ${point.value.toFixed(1)}%`)).on("mouseleave", hide);
  }

  // Substance legend
  const legend = svg.append("g").attr("transform", `translate(${width - m.r + 15}, ${m.t})`);
  validData.forEach((d, i) => {
      const entry = legend.append("g").attr("transform", `translate(0, ${i * 22})`);
      entry.append("line").attr("x1", 0).attr("x2", 18).attr("y1", 0).attr("y2", 0).attr("stroke", colors(d.substance)).attr("stroke-width", 2.5);
      entry.append("text").attr("x", 25).attr("y", 4).style("font-size", "11px").text(d.substance);
  });
  txt(svg.append("text")).attr("transform", `translate(18, ${(m.t + height - m.b) / 2}) rotate(-90)`).attr("text-anchor", "middle").style("font-weight", 600).text("Reported substance use (%)");
}