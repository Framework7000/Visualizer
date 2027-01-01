let stars = 0;
let helpers = 0;
let price = 10;

const score = document.getElementById("score");
const helper = document.getElementById("helper");

function show() {
  score.textContent = stars;
  document.getElementById("price").textContent = price;
  document.getElementById("speed").textContent = helpers + " stars every second";
  helper.disabled = stars < price;
}

document.getElementById("star").onclick = () => {
  stars += 1;
  show();
};

helper.onclick = () => {
  stars -= price;
  helpers += 1;
  price = Math.round(price * 1.5);
  show();
};

// Every helper finds one star each second.
setInterval(() => {
  stars += helpers;
  show();
}, 1000);

show();
