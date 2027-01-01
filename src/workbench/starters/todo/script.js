const form = document.getElementById("form");
const text = document.getElementById("text");
const list = document.getElementById("list");

// The browser remembers the list, even after you close the page.
let tasks = JSON.parse(localStorage.getItem("tasks")) || [
  { name: "Feed the cat", done: true },
  { name: "Finish my website", done: false }
];

function show() {
  list.innerHTML = "";
  for (const task of tasks) {
    const item = document.createElement("li");
    item.textContent = task.name;
    item.className = task.done ? "done" : "";
    item.onclick = () => {
      task.done = !task.done;
      show();
    };
    list.append(item);
  }
  const left = tasks.filter((task) => !task.done).length;
  document.getElementById("left").textContent = left + " left. Click one to tick it.";
  localStorage.setItem("tasks", JSON.stringify(tasks));
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  if (text.value.trim() === "") return;
  tasks.push({ name: text.value, done: false });
  text.value = "";
  show();
});

show();
