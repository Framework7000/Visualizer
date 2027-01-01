const canvas = document.getElementById("game");
const draw = canvas.getContext("2d");

let basket = 200;
let apple = { x: 240, y: 0, speed: 3 };
let points = 0;
let lives = 3;
const keys = {};

window.onkeydown = (event) => { keys[event.key] = true; };
window.onkeyup = (event) => { keys[event.key] = false; };
canvas.onpointermove = (event) => {
  basket = event.offsetX * (canvas.width / canvas.clientWidth) - 45;
};
canvas.onclick = () => {
  if (lives === 0) { lives = 3; points = 0; apple.speed = 3; }
};

function newApple() {
  apple.x = 20 + Math.random() * 440;
  apple.y = -20;
}

function step() {
  if (keys.ArrowLeft) basket -= 7;
  if (keys.ArrowRight) basket += 7;
  basket = Math.max(0, Math.min(390, basket));

  if (lives > 0) apple.y += apple.speed;
  if (apple.y > 372 && apple.y < 400 && apple.x > basket && apple.x < basket + 90) {
    points += 1;
    apple.speed += 0.25;
    newApple();
  } else if (apple.y > 430) {
    lives -= 1;
    newApple();
  }

  // Paint the grass, the apple, the basket and the words.
  draw.clearRect(0, 0, 480, 420);
  draw.fillStyle = "#6bbf59";
  draw.fillRect(0, 396, 480, 24);
  draw.fillStyle = "#e5383b";
  draw.beginPath();
  draw.arc(apple.x, apple.y, 15, 0, Math.PI * 2);
  draw.fill();
  draw.fillStyle = "#8a5a2b";
  draw.fillRect(basket, 374, 90, 24);
  draw.fillStyle = "#123";
  draw.font = "bold 22px system-ui";
  draw.fillText("Apples " + points, 16, 32);
  draw.fillText("Lives " + lives, 390, 32);
  if (lives === 0) {
    draw.font = "bold 40px system-ui";
    draw.fillText("Click to play again", 62, 200);
  }
  requestAnimationFrame(step);
}

step();
