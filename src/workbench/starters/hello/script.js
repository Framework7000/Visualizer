const button = document.getElementById("hi");
const answer = document.getElementById("answer");
let times = 0;

button.addEventListener("click", () => {
  times = times + 1;
  answer.textContent = "Hi! You clicked " + times + " times.";
  console.log("Clicked", times);
});
