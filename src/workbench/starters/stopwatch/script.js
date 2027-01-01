const time = document.getElementById("time");
const start = document.getElementById("start");

let passed = 0;      // milliseconds
let timer = null;

function show() {
  const minutes = String(Math.floor(passed / 60000)).padStart(2, "0");
  const seconds = String(Math.floor(passed / 1000) % 60).padStart(2, "0");
  const tenths = Math.floor(passed / 100) % 10;
  time.textContent = `${minutes}:${seconds}.${tenths}`;
}

start.onclick = () => {
  if (timer) {
    clearInterval(timer);
    timer = null;
    start.textContent = "Start";
  } else {
    let before = Date.now();
    timer = setInterval(() => {
      passed += Date.now() - before;
      before = Date.now();
      show();
    }, 50);
    start.textContent = "Stop";
  }
};

document.getElementById("reset").onclick = () => {
  passed = 0;
  show();
};
