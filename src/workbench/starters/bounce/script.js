const canvas = document.getElementById("sky");
const draw = canvas.getContext("2d");
const colors = ["#ff595e", "#ffca3a", "#8ac926", "#1982c4", "#c77dff"];
const balls = [];

function size() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
window.onresize = size;
size();

function addBall(x, y) {
  balls.push({
    x, y,
    dx: Math.random() * 6 - 3,
    dy: Math.random() * 6 - 3,
    r: 12 + Math.random() * 26,
    color: colors[balls.length % colors.length]
  });
}

for (let i = 0; i < 12; i++) {
  addBall(canvas.width / 2, canvas.height / 2);
}

// Click anywhere to add a ball.
canvas.onclick = (event) => addBall(event.offsetX, event.offsetY);

function step() {
  draw.clearRect(0, 0, canvas.width, canvas.height);
  for (const ball of balls) {
    ball.x += ball.dx;
    ball.y += ball.dy;
    if (ball.x < ball.r) ball.dx = Math.abs(ball.dx);
    if (ball.x > canvas.width - ball.r) ball.dx = -Math.abs(ball.dx);
    if (ball.y < ball.r) ball.dy = Math.abs(ball.dy);
    if (ball.y > canvas.height - ball.r) ball.dy = -Math.abs(ball.dy);
    draw.fillStyle = ball.color;
    draw.beginPath();
    draw.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2);
    draw.fill();
  }
  requestAnimationFrame(step);
}

step();
