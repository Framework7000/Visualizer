const screen = document.getElementById("screen");
const keys = document.getElementById("keys");

let first = null;  // the number before the sign
let sign = null;
let fresh = true;  // the next digit starts a new number

const math = {
  "+": (a, b) => a + b,
  "-": (a, b) => a - b,
  "x": (a, b) => a * b,
  "/": (a, b) => a / b
};

function press(key) {
  if (key === "C") {
    screen.textContent = "0";
    first = sign = null;
    fresh = true;
  } else if (key in math || key === "=") {
    const now = Number(screen.textContent);
    if (sign && !fresh) {
      const answer = math[sign](first, now);
      screen.textContent = Number(answer.toFixed(8));
    }
    first = Number(screen.textContent);
    sign = key === "=" ? null : key;
    fresh = true;
  } else {
    if (key === "." && !fresh && screen.textContent.includes(".")) return;
    screen.textContent = fresh ? (key === "." ? "0." : key) : screen.textContent + key;
    fresh = false;
  }
}

for (const key of ["7", "8", "9", "/", "4", "5", "6", "x", "1", "2", "3", "-", "C", "0", ".", "+", "="]) {
  const button = document.createElement("button");
  button.textContent = key;
  if (key in math || key === "=") button.className = "sign";
  if (key === "=") button.style.gridColumn = "span 4";
  button.onclick = () => press(key);
  keys.append(button);
}
