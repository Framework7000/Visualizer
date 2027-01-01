const colors = ["#f94144", "#f8961e", "#f9c74f", "#43aa8b", "#277da1", "#7209b7"];
const deck = [...colors, ...colors].sort(() => Math.random() - 0.5);

let open = [];
let moves = 0;
let found = 0;

for (const color of deck) {
  const card = document.createElement("button");
  card.className = "card";
  card.style.setProperty("--color", color);
  card.onclick = () => turn(card, color);
  document.getElementById("cards").append(card);
}

function turn(card, color) {
  if (open.length === 2 || card.classList.contains("open")) return;
  card.classList.add("open");
  open.push({ card, color });
  if (open.length < 2) return;

  moves += 1;
  if (open[0].color === open[1].color) {
    found += 1;
    open = [];
  } else {
    setTimeout(() => {
      open.forEach((one) => one.card.classList.remove("open"));
      open = [];
    }, 800);
  }
  document.getElementById("moves").textContent =
    found === colors.length ? "All found in " + moves + " moves!" : moves + " moves";
}
