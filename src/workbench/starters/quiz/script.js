// Add your own questions here. "right" is the number of the right choice.
const questions = [
  { ask: "Which planet is the biggest?", choices: ["Mars", "Jupiter", "Earth"], right: 1 },
  { ask: "What is the Sun?", choices: ["A star", "A planet", "A moon"], right: 0 },
  { ask: "How many moons does Earth have?", choices: ["None", "Two", "One"], right: 2 }
];

let at = 0;
let points = 0;

const question = document.getElementById("question");
const choices = document.getElementById("choices");
const next = document.getElementById("next");

function showQuestion() {
  const now = questions[at];
  document.getElementById("count").textContent = "Question " + (at + 1) + " of " + questions.length;
  question.textContent = now.ask;
  choices.innerHTML = "";
  next.hidden = true;

  now.choices.forEach((text, number) => {
    const button = document.createElement("button");
    button.textContent = text;
    button.onclick = () => check(number);
    choices.append(button);
  });
}

function check(number) {
  if (!next.hidden) return; // already answered
  const right = questions[at].right;
  choices.children[right].classList.add("right");
  if (number === right) points += 1;
  else choices.children[number].classList.add("wrong");
  next.hidden = false;
}

next.onclick = () => {
  at += 1;
  if (at < questions.length) {
    showQuestion();
  } else {
    question.textContent = "You got " + points + " of " + questions.length;
    choices.innerHTML = "";
    next.hidden = true;
  }
};

showQuestion();
