import * as d3 from "d3"

function processData(data){
  // drug vs alcohol use, has disorder past year
  // treatment for use
  // phone/video services
  var drugUse = [
    {label:"Treatment and video services", count:0}, 
    {label:"Treatment", count:0}, 
    {label:"Phone/video services", count:0}, 
    {label:"No treatment or phone/video services", count:0}, 
  ];
  var alcUse = [
    {label:"Treatment and video services", count:0}, 
    {label:"Treatment", count:0}, 
    {label:"Phone/video services", count:0}, 
    {label:"No treatment or phone/video services", count:0}, 
  ];
  for (let i = 0; i < data.rows.length; i++){
    if (data.rows[i]["UD5ILLANY"] == 1){
      const treatment = data.rows[i]["SUTRTDRGPY3"];
      const video = data.rows[i]["SUTPHVIDRG"];
      // drug use disorder
      if (treatment === 1 && video === 1){
        // received treatment & video services for drug use
        drugUse[0].count += data.rows[i].count;
      } else if (treatment === 1){
        // received treatement
        drugUse[1].count += data.rows[i].count;
      } else if (video === 1){
        // received phone/video services
        drugUse[2].count += data.rows[i].count;
      } else if (treatment === 0 && video === 0){
        drugUse[3].count += data.rows[i].count;
      }
    }

    if (data.rows[i]["IRPYUD5ALC"] == 1){
      const treatment = data.rows[i]["SUTRTALCPY3"];
      const video = data.rows[i]["SUTPHVIALC"];
      // alcohol use disorder
      if (treatment === 1 && video === 1){
        // received treatment & video services for alcohol use
        alcUse[0].count += data.rows[i].count;
      } else if (treatment === 1){
        // received treatement
        alcUse[1].count += data.rows[i].count;
      } else if (video === 1){
        // received phone/video services
        alcUse[2].count += data.rows[i].count;
      } else if (treatment === 0 && video === 0) {
            alcUse[3].count++;
        }
    }
  }
  return { drugUse, alcUse };
}

// example of chart funciton format
export default function q3Bar(elemId, data, { width, height, options }) {
  const { drugUse, alcUse } = processData(data);
  const rows = drugUse.map((d, i) => ({
      label: d.label,
      drug: d.count,
      alcohol: alcUse[i].count
  }));
  const colors = {
      drug: "#4d79a7",
      alcohol: "#e1575a"
  };
  const labelColors = {
      drug: ["#090e28", "#bdd3eb"],
      alcohol: ["#3a0b0c", "#e5b9b9"]
  };
  const margin = {
    top: 10,
    bottom: 100,
    right: 10,
    left: 60
  }

  const categories = ["drug", "alcohol"];

  const xs = d3.scaleBand().domain(rows.map(d => d.label)).range([margin.left, width - margin.right]).padding(0.2);
  const xSub = d3.scaleBand().domain(categories).range([0, xs.bandwidth()]).padding(0.05);

  const ys = d3.scaleLinear().domain([0, d3.max(rows, d => Math.max(d.drug, d.alcohol)) || 0]).nice().range([height - margin.bottom, margin.top]);

  const svg = d3.select("#" + elemId).append("svg").attr("width", width).attr("height", height);

  const groups = svg.selectAll(".category").data(rows).join("g").attr("transform", d => `translate(${xs(d.label)},0)`);

  const tooltip = d3.select("#" + elemId)
    .append("div")
    .style("position", "absolute")
    .style("visibility", "hidden")
    .style("background", "white")
    .style("color", "black")
    .style("padding", "8px")
    .style("border-radius", "4px")
    // .style("border-color", "black")
    // .style("border-style", "solid")
    // .style("border-width", "1px")
    .style("font-size", "12px")
    .style("pointer-events", "none");

  groups.selectAll("rect")
      .data(d => categories.map(key => ({
          category: key,
          value: d[key],
          label: d.label
      })))
      .join("rect")
      .attr("x", d => xSub(d.category))
      .attr("y", d => ys(d.value))
      .attr("width", xSub.bandwidth())
      .attr("height", d => ys(0) - ys(d.value))
      .attr("fill", d => colors[d.category])
      .on("mouseover", function(event, d) {
          d3.select(this)
              .attr("opacity", 0.6);
          
          tooltip.style("visibility", "visible")
            .style("background", labelColors[d.category][0])
            .style("color", labelColors[d.category][1])
            .html(`
              <strong>${d.label} received with ${d.category} use disorder</strong><br>
              Count: ${d.value.toLocaleString()}
            `)
      })
      .on("mousemove", function(event) {
          const [x, y] = d3.pointer(event, d3.select("#" + elemId).node());

          tooltip
              .style("left", `${x}px`)
              .style("top", `${y+50}px`);
      })
      .on("mouseout", function() {
          d3.select(this).attr("opacity", 1);
          tooltip.style("visibility", "hidden");
      });;

  svg.append("g")
    .attr("transform", `translate(0,${height - margin.bottom})`)
    .call(d3.axisBottom(xs))
    .selectAll("text")
    .attr("transform", "rotate(-30)")
    .style("text-anchor", "end");

  svg.append("g")
      .attr("transform", "translate(60,0)")
      .call(d3.axisLeft(ys));
  
      const legend = svg.append("g")
    .attr("transform", `translate(${margin.left + 15}, 10)`);

  categories.forEach((category, i) => {
      const item = legend.append("g")
          .attr("transform", `translate(0, ${i * 25})`);

      item.append("rect")
          .attr("width", 12)
          .attr("height", 12)
          .attr("fill", colors[category]);

      item.append("text")
          .attr("x", 18)
          .attr("y", 10)
          .text(category === "drug" ? "Has drug use disorder" : "Has alcohol use disorder")
          .style("font-size", "12px");
  });
}
