import * as d3 from "d3"

function processData(data) {
  const newData = [];
  const categories = {
    "SUTUNCOST3": {label: "Costs too much", group: "Financial"},
    "SUTUNINSCV3": {label: "No health insurance coverage", group: "Financial"},
    "SUTUNENFCV3": {label: "Health insurance did not cover enough", group: "Financial"},

    "SUTUNWHER3": {label: "Did not know how/where to get treatment", group: "Access/Availability"},
    "SUTUNNOFND3": {label: "Could not find preferred provider", group: "Access/Availability"},
    "SUTUNNOOPN3": {label: "No openings with preferred provider", group: "Access/Availability"},
    "SUTUNPROBS3": {label: "Problems with transportation, child care, appointment times", group: "Access/Availability"},
    "SUTUNTIME3": {label: "Not enough time", group: "Access/Availability"},

    "SUTUNPRIV3": {label: "Worried that information is not kept private", group: "Social"},
    "SUTUNPTHNK3": {label: "Worried what people would think or say", group: "Social"},
    "SUTUNCARE3": {label: "No one would care if they got better", group: "Social"},
    "SUTUNFFLKE3": {label: "Family/friends/religious group wouldn't like it", group: "Social"},

    "SUTUNCONSQ3": {label: "Worried about loss of job, home, children, etc", group: "Personal"},
    "SUTUNSTART3": {label: "Not ready to start", group: "Personal"},
    "SUTUNQUIT3": {label: "Not ready to stop/cut back on alcohol/drug use", group: "Personal"},
    "SUTUNHNDL3": {label: "Thought they could handle alcohol/drug use on their own", group: "Personal"},
    "SUTUNFORCE3": {label: "Worried about being forced against their will", group: "Personal"},
    "SUTUNNOHLP3": {label: "Didn't think treatment would help", group: "Personal"},
    
  };

  // Initialize one result for each reason
  for (const [key, category] of Object.entries(categories)) {
    newData.push({
      key: key,
      label: category.label,
      group: category.group,
      count: 0
    });
  }

  // Count respondents
  for (const row of data.rows) {
    if (row["SUTNEEDPY3"] == 1) {
      for (let i = 0; i < newData.length; i++) {
        const key = newData[i].key;

        if (row[key] == 1) {
          newData[i].count++;
        }
      }
    }
  }

  return newData;
}

export default function q4Bar(elemId, data, { width, height, options }) {
  const newData = processData(data);

  const rows = newData.map(d => ({
    label: d.label,
    value: d.count,
    group: d.group
  }));

  const margin = {
    top: 10,
    bottom: 150,
    right: 10,
    left: 60
  };

  const container = d3.select("#" + elemId)
    .style("position", "relative");

  // Clear previous chart elements if the container isn't
  // already cleared by your Chart component.
  container.selectAll("*").remove();

  const xs = d3.scaleBand()
    .domain(rows.map(d => d.label))
    .range([margin.left, width - margin.right])
    .padding(0.2);

  const ys = d3.scaleLinear()
    .domain([0, d3.max(rows, d => d.value) || 0])
    .nice()
    .range([height - margin.bottom, margin.top]);

  const svg = container.append("svg")
    .attr("width", width)
    .attr("height", height);

  const tooltip = container.append("div")
    .style("position", "absolute")
    .style("visibility", "hidden")
    .style("background", "#222")
    .style("color", "white")
    .style("padding", "8px")
    .style("border-radius", "4px")
    .style("font-size", "12px")
    .style("pointer-events", "none");

  const groups = svg.selectAll(".category")
    .data(rows)
    .join("g")
    .attr("class", "category")
    .attr("transform", d => `translate(${xs(d.label)},0)`);

  const colorScale = d3.scaleOrdinal()
    .domain(["Financial", "Access/Availability", "Social", "Personal"])
    .range(["#4e79a7", "#f28e2b", "#e15759", "#76b7b2"]);

  groups.append("rect")
    .attr("x", 0)
    .attr("y", d => ys(d.value))
    .attr("width", xs.bandwidth())
    .attr("height", d => ys(0) - ys(d.value))
    .attr("fill", d => colorScale(d.group))
    .on("mouseover", function(event, d) {
      d3.select(this).attr("opacity", 0.6);

      tooltip
        .style("visibility", "visible")
        .text(`${d.label}: ${d.value.toLocaleString()}`);
    })
    .on("mousemove", function(event) {
      const [x, y] = d3.pointer(event, container.node());

      tooltip
        .style("left", `${x + 10}px`)
        .style("top", `${y + 10}px`);
    })
    .on("mouseout", function() {
      d3.select(this).attr("opacity", 1);
      tooltip.style("visibility", "hidden");
    });

  // X axis
  svg.append("g")
    .attr("transform", `translate(0,${height - margin.bottom})`)
    .call(d3.axisBottom(xs))
    .selectAll("text")
    .attr("transform", "rotate(-30)")
    .style("text-anchor", "end");

  // Y axis
  svg.append("g")
    .attr("transform", `translate(${margin.left},0)`)
    .call(d3.axisLeft(ys));
}