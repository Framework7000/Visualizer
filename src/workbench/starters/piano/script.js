const notes = [
  ["A", 261.6], ["S", 293.7], ["D", 329.6], ["F", 349.2],
  ["G", 392.0], ["H", 440.0], ["J", 493.9], ["K", 523.3]
];
let sound = null;

function play(pitch, button) {
  sound = sound || new AudioContext();
  const note = sound.createOscillator();
  const volume = sound.createGain();
  note.type = "triangle";
  note.frequency.value = pitch;
  volume.gain.setValueAtTime(0.4, sound.currentTime);
  volume.gain.exponentialRampToValueAtTime(0.001, sound.currentTime + 0.9);
  note.connect(volume).connect(sound.destination);
  note.start();
  note.stop(sound.currentTime + 0.9);

  button.classList.add("on");
  setTimeout(() => button.classList.remove("on"), 160);
}

const buttons = {};
for (const [key, pitch] of notes) {
  const button = document.createElement("button");
  button.textContent = key;
  button.onpointerdown = () => play(pitch, button);
  document.getElementById("piano").append(button);
  buttons[key] = [pitch, button];
}

window.addEventListener("keydown", (event) => {
  const found = buttons[event.key.toUpperCase()];
  if (found && !event.repeat) play(...found);
});
