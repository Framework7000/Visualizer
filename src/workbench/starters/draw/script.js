const board = document.getElementById("board");
const pen = board.getContext("2d");
board.width = window.innerWidth;
board.height = window.innerHeight;

let drawing = false;

board.onpointerdown = (event) => {
  drawing = true;
  pen.beginPath();
  pen.moveTo(event.offsetX, event.offsetY);
};

board.onpointermove = (event) => {
  if (!drawing) return;
  pen.strokeStyle = document.getElementById("color").value;
  pen.lineWidth = document.getElementById("size").value;
  pen.lineCap = pen.lineJoin = "round";
  pen.lineTo(event.offsetX, event.offsetY);
  pen.stroke();
};

window.onpointerup = () => {
  drawing = false;
};

document.getElementById("clear").onclick = () => {
  pen.clearRect(0, 0, board.width, board.height);
};
