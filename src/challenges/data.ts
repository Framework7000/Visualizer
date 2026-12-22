// The practice challenges. Expected answers are never typed in by hand: the
// grader runs each `solution` and compares the learner's program with it.

import { Value } from '../lang/types'

export type Check =
  // Printed output must match, also when the given variables get new values.
  | { type: 'output'; cases?: Record<string, Value>[] }
  // Each call must give the same result as the solution's function.
  | { type: 'function'; calls: string[] }
  // The turtle drawing must have the same shape (any position or direction).
  | { type: 'drawing' }

export type Track = 'Text' | 'Numbers' | 'Data' | 'Algorithms' | 'First Steps' | 'Loops' | 'Decisions' | 'Lists' | 'Functions' | 'Turtle Art'
export type Level = 'Easy' | 'Medium' | 'Hard'

export interface Challenge {
  id: string
  title: string
  track: Track
  level: Level
  grades: string
  goal: string
  example?: string
  starter: string
  solution: string
  hints: string[]
  check: Check
  mustUse?: string[]
}

export const TRACKS: { name: Track; icon: 'steps' | 'loop' | 'fork' | 'list' | 'func' | 'turtle' | 'board' | 'bolt' | 'dash' | 'leaders'; blurb: string; color: string }[] = [
  { name: 'First Steps', icon: 'steps', blurb: 'Print, variables and math', color: '#38BDF8' },
  { name: 'Loops', icon: 'loop', blurb: 'Repeat without retyping', color: '#8B72FF' },
  { name: 'Decisions', icon: 'fork', blurb: 'Make your code choose', color: '#F59E0B' },
  { name: 'Lists', icon: 'list', blurb: 'Store and search many things', color: '#34D399' },
  { name: 'Functions', icon: 'func', blurb: 'Build your own commands', color: '#FF6AC6' },
  { name: 'Turtle Art', icon: 'turtle', blurb: 'Draw with code', color: '#2DD4BF' },
  { name: 'Text', icon: 'board', blurb: 'Letters, words and secret codes', color: '#FB923C' },
  { name: 'Numbers', icon: 'bolt', blurb: 'Primes, binary and remainders', color: '#22D3EE' },
  { name: 'Data', icon: 'dash', blurb: 'Dictionaries, stacks and tables', color: '#F472B6' },
  { name: 'Algorithms', icon: 'leaders', blurb: 'Sort, search and plan', color: '#A78BFA' },
]

export const XP: Record<Level, number> = { Easy: 20, Medium: 35, Hard: 50 }

export const CHALLENGES: Challenge[] = [
  // ---- First Steps ----
  {
    id: 'hello', title: 'Say Hello', track: 'First Steps', level: 'Easy', grades: '2–4',
    goal: 'Print exactly: Hello, world!',
    starter: `# Write your first line of code below\n`,
    solution: `print("Hello, world!")`,
    hints: ['Use the print( ) command.', 'Text goes inside quotes: print("some text")'],
    check: { type: 'output' },
  },
  {
    id: 'pizza', title: 'Pizza Party', track: 'First Steps', level: 'Easy', grades: '2–4',
    goal: 'Each pizza has 8 slices. Print how many slices there are in total.',
    example: '3 pizzas prints 24',
    starter: `pizzas = 3\nslices = 8\n`,
    solution: `pizzas = 3\nslices = 8\nprint(pizzas * slices)`,
    hints: ['The star * means multiply.', 'Print the variables multiplied together, not a number you worked out yourself.'],
    check: { type: 'output', cases: [{ pizzas: 5 }, { pizzas: 10, slices: 6 }] },
  },
  {
    id: 'name-tag', title: 'Name Tag', track: 'First Steps', level: 'Easy', grades: '3–5',
    goal: 'Print a sentence that uses both variables, like: Maya is 9 years old',
    starter: `name = "Maya"\nage = 9\n`,
    solution: `name = "Maya"\nage = 9\nprint(name, "is", age, "years old")`,
    hints: ['print( ) can show many things. Put commas between them.', 'Start with: print(name, "is", ...)'],
    check: { type: 'output', cases: [{ name: 'Leo', age: 12 }] },
  },
  {
    id: 'swap', title: 'Swap the Cups', track: 'First Steps', level: 'Medium', grades: '4–6',
    goal: 'Swap the drinks so that cup_a holds what cup_b had, and cup_b holds what cup_a had. The print is already there.',
    starter: `cup_a = "milk"\ncup_b = "juice"\n\n# Swap them here\n\nprint(cup_a, cup_b)`,
    solution: `cup_a = "milk"\ncup_b = "juice"\ntemp = cup_a\ncup_a = cup_b\ncup_b = temp\nprint(cup_a, cup_b)`,
    hints: ['If you pour b into a first, the milk is lost. You need a third cup.', 'Start with: temp = cup_a'],
    check: { type: 'output', cases: [{ cup_a: 'tea', cup_b: 'water' }] },
  },
  {
    id: 'time', title: 'Movie Time', track: 'First Steps', level: 'Medium', grades: '4–6',
    goal: 'Turn minutes into hours and minutes. Print the hours, then the minutes that are left over, on one line.',
    example: '135 minutes prints 2 15',
    starter: `minutes = 135\n`,
    solution: `minutes = 135\nprint(minutes // 60, minutes % 60)`,
    hints: ['// divides and throws away the leftover. 135 // 60 is 2.', '% gives only the leftover. 135 % 60 is 15.'],
    check: { type: 'output', cases: [{ minutes: 59 }, { minutes: 240 }] },
  },

  // ---- Loops ----
  {
    id: 'count-up', title: 'Count to Ten', track: 'Loops', level: 'Easy', grades: '2–4',
    goal: 'Use a loop to print the numbers 1 to 10, one on each line.',
    starter: `for i in range(5):\n    print(i)`,
    solution: `for i in range(1, 11):\n    print(i)`,
    hints: ['range(5) starts at 0. range(1, 5) starts at 1.', 'range stops just before the last number.'],
    check: { type: 'output' }, mustUse: ['for', 'while'],
  },
  {
    id: 'times-table', title: 'Times Table', track: 'Loops', level: 'Easy', grades: '3–5',
    goal: 'Print the times table for n, from 1 to 5, like: 7 x 1 = 7',
    starter: `n = 7\n\nfor i in range(1, 6):\n    print(n, "x", i)`,
    solution: `n = 7\nfor i in range(1, 6):\n    print(n, "x", i, "=", n * i)`,
    hints: ['The line is almost done. It is missing "=" and the answer.', 'The answer is n * i.'],
    check: { type: 'output', cases: [{ n: 4 }, { n: 12 }] }, mustUse: ['for', 'while'],
  },
  {
    id: 'sum-to-n', title: 'Sum It Up', track: 'Loops', level: 'Medium', grades: '4–6',
    goal: 'Add all the numbers from 1 to n and print only the final total.',
    example: 'n = 5 prints 15, because 1+2+3+4+5 = 15',
    starter: `n = 5\ntotal = 0\n`,
    solution: `n = 5\ntotal = 0\nfor i in range(1, n + 1):\n    total = total + i\nprint(total)`,
    hints: ['Loop with range(1, n + 1).', 'Inside the loop, add i to total. Print after the loop, with no spaces in front.'],
    check: { type: 'output', cases: [{ n: 10 }, { n: 100 }] },
  },
  {
    id: 'triangle', title: 'Star Triangle', track: 'Loops', level: 'Medium', grades: '4–7',
    goal: 'Print a triangle of stars with the given number of rows. Row 1 has 1 star, row 2 has 2, and so on.',
    starter: `rows = 4\n`,
    solution: `rows = 4\nfor i in range(1, rows + 1):\n    print("*" * i)`,
    hints: ['Text can be multiplied: "*" * 3 gives ***', 'Loop from 1 to rows and print that many stars.'],
    check: { type: 'output', cases: [{ rows: 1 }, { rows: 7 }] },
  },
  {
    id: 'piggy-bank', title: 'Piggy Bank', track: 'Loops', level: 'Hard', grades: '5–8',
    goal: 'You save 1 dollar in week 1, 2 in week 2, 4 in week 3, doubling every week. Print how many weeks it takes until you have at least the goal.',
    example: 'goal = 10 prints 4, because 1+2+4+8 = 15',
    starter: `goal = 10\nsaved = 0\ncoin = 1\nweeks = 0\n`,
    solution: `goal = 10\nsaved = 0\ncoin = 1\nweeks = 0\nwhile saved < goal:\n    saved += coin\n    coin *= 2\n    weeks += 1\nprint(weeks)`,
    hints: ['You do not know how many rounds you need, so use while.', 'Keep going while saved < goal.', 'Each round: add coin to saved, double coin, add 1 to weeks.'],
    check: { type: 'output', cases: [{ goal: 1 }, { goal: 1000 }] },
  },

  // ---- Decisions ----
  {
    id: 'ride', title: 'Roller Coaster', track: 'Decisions', level: 'Easy', grades: '3–5',
    goal: 'Riders must be at least 48 inches tall. Print Ride! if they can go, or Too short if they cannot.',
    starter: `height = 50\n`,
    solution: `height = 50\nif height >= 48:\n    print("Ride!")\nelse:\n    print("Too short")`,
    hints: ['"At least" means bigger than or equal: >=', 'Use if ... : and else:'],
    check: { type: 'output', cases: [{ height: 48 }, { height: 47 }] },
  },
  {
    id: 'even-odd', title: 'Even or Odd', track: 'Decisions', level: 'Easy', grades: '3–5',
    goal: 'Print even if the number is even, or odd if it is odd.',
    starter: `number = 7\n`,
    solution: `number = 7\nif number % 2 == 0:\n    print("even")\nelse:\n    print("odd")`,
    hints: ['Even numbers have no leftover when you divide by 2.', 'Check: number % 2 == 0'],
    check: { type: 'output', cases: [{ number: 10 }, { number: 0 }] },
  },
  {
    id: 'grade', title: 'Grade Maker', track: 'Decisions', level: 'Medium', grades: '5–7',
    goal: 'Print the letter grade: A for 90 and up, B for 80 and up, C for 70 and up, and F for anything lower.',
    starter: `score = 85\n`,
    solution: `score = 85\nif score >= 90:\n    print("A")\nelif score >= 80:\n    print("B")\nelif score >= 70:\n    print("C")\nelse:\n    print("F")`,
    hints: ['Check the highest grade first.', 'Use elif for the middle grades.'],
    check: { type: 'output', cases: [{ score: 90 }, { score: 79 }, { score: 12 }] },
  },
  {
    id: 'leap', title: 'Leap Year', track: 'Decisions', level: 'Hard', grades: '6–8',
    goal: 'Print True for a leap year and False otherwise. Leap years divide by 4, but years that divide by 100 only count if they also divide by 400.',
    example: '2024 is True, 1900 is False, 2000 is True',
    starter: `year = 2024\n`,
    solution: `year = 2024\nprint((year % 4 == 0 and year % 100 != 0) or year % 400 == 0)`,
    hints: ['"Divides by 4" is year % 4 == 0.', 'Join rules with and / or.', 'A comparison is already True or False, so you can print it.'],
    check: { type: 'output', cases: [{ year: 1900 }, { year: 2000 }, { year: 2023 }] },
  },
  {
    id: 'fizzbuzz', title: 'FizzBuzz', track: 'Decisions', level: 'Hard', grades: '6–8',
    goal: 'Count from 1 to n. For multiples of 3 print Fizz, for multiples of 5 print Buzz, for both print FizzBuzz, and otherwise print the number.',
    starter: `n = 15\n`,
    solution: `n = 15\nfor i in range(1, n + 1):\n    if i % 15 == 0:\n        print("FizzBuzz")\n    elif i % 3 == 0:\n        print("Fizz")\n    elif i % 5 == 0:\n        print("Buzz")\n    else:\n        print(i)`,
    hints: ['Check the "both" rule first.', 'A number that divides by 3 and 5 also divides by 15.'],
    check: { type: 'output', cases: [{ n: 5 }, { n: 31 }] },
  },

  // ---- Lists ----
  {
    id: 'first-last', title: 'First and Last', track: 'Lists', level: 'Easy', grades: '3–5',
    goal: 'Print the first animal and the last animal on one line.',
    starter: `animals = ["cat", "dog", "fox", "owl"]\n`,
    solution: `animals = ["cat", "dog", "fox", "owl"]\nprint(animals[0], animals[-1])`,
    hints: ['Lists start counting at 0.', 'Position -1 is always the last one.'],
    check: { type: 'output', cases: [{ animals: ['ant', 'bee'] }] },
  },
  {
    id: 'biggest', title: 'Find the Biggest', track: 'Lists', level: 'Medium', grades: '5–7',
    goal: 'Print the biggest number in the list. Try it with a loop, without using max( ).',
    starter: `numbers = [3, 9, 2, 8, 5]\nbiggest = numbers[0]\n`,
    solution: `numbers = [3, 9, 2, 8, 5]\nbiggest = numbers[0]\nfor n in numbers:\n    if n > biggest:\n        biggest = n\nprint(biggest)`,
    hints: ['Look at every number with a loop.', 'If a number is bigger than biggest, remember it instead.'],
    check: { type: 'output', cases: [{ numbers: [-5, -2, -9] }, { numbers: [1, 2, 3, 40] }] }, mustUse: ['for', 'while'],
  },
  {
    id: 'evens', title: 'Only the Evens', track: 'Lists', level: 'Medium', grades: '5–7',
    goal: 'Make a new list with only the even numbers, then print that list.',
    starter: `numbers = [4, 7, 10, 3, 8]\nevens = []\n`,
    solution: `numbers = [4, 7, 10, 3, 8]\nevens = []\nfor n in numbers:\n    if n % 2 == 0:\n        evens.append(n)\nprint(evens)`,
    hints: ['Loop over the numbers and check n % 2 == 0.', 'Add to the list with evens.append(n).'],
    check: { type: 'output', cases: [{ numbers: [1, 3, 5] }, { numbers: [2, 2, 9, 6] }] },
  },
  {
    id: 'word-count', title: 'Letter Counter', track: 'Lists', level: 'Hard', grades: '6–8',
    goal: 'Count how many times each letter appears in the word. Print the dictionary.',
    example: '"noon" prints {\'n\': 2, \'o\': 2}',
    starter: `word = "banana"\ncounts = {}\n`,
    solution: `word = "banana"\ncounts = {}\nfor letter in word:\n    counts[letter] = counts.get(letter, 0) + 1\nprint(counts)`,
    hints: ['A dictionary stores a number for each letter.', 'counts.get(letter, 0) gives 0 if the letter is new.', 'Set counts[letter] to that number plus 1.'],
    check: { type: 'output', cases: [{ word: 'noon' }, { word: 'code' }] },
  },
  {
    id: 'bubble', title: 'Sorting Machine', track: 'Lists', level: 'Hard', grades: '6–8',
    goal: 'Sort the list from small to big by swapping neighbors, then print it. Watch your bars slide into place!',
    starter: `nums = [5, 2, 8, 1, 9, 3]\nn = len(nums)\n`,
    solution: `nums = [5, 2, 8, 1, 9, 3]\nn = len(nums)\nfor i in range(n):\n    for j in range(n - 1 - i):\n        if nums[j] > nums[j + 1]:\n            nums[j], nums[j + 1] = nums[j + 1], nums[j]\nprint(nums)`,
    hints: ['You need a loop inside a loop.', 'Compare nums[j] with nums[j + 1].', 'Swap with: nums[j], nums[j + 1] = nums[j + 1], nums[j]'],
    check: { type: 'output', cases: [{ nums: [3, 2, 1] }, { nums: [4, 4, 0, 7] }] }, mustUse: ['for', 'while'],
  },

  // ---- Functions ----
  {
    id: 'double', title: 'Double Maker', track: 'Functions', level: 'Easy', grades: '4–6',
    goal: 'Finish the function so that double(n) gives back n times 2.',
    starter: `def double(n):\n    return n\n\nprint(double(4))`,
    solution: `def double(n):\n    return n * 2\n\nprint(double(4))`,
    hints: ['return gives an answer back.', 'The answer should be n * 2.'],
    check: { type: 'function', calls: ['double(4)', 'double(0)', 'double(-7)', 'double(150)'] },
  },
  {
    id: 'area', title: 'Garden Area', track: 'Functions', level: 'Easy', grades: '4–6',
    goal: 'Write a function area(width, height) that gives back the area of a rectangle.',
    starter: `def area(width, height):\n    pass\n\nprint(area(3, 4))`,
    solution: `def area(width, height):\n    return width * height\n\nprint(area(3, 4))`,
    hints: ['pass means "do nothing". Replace it.', 'Area is width times height. Do not forget return.'],
    check: { type: 'function', calls: ['area(3, 4)', 'area(10, 1)', 'area(7, 7)'] },
  },
  {
    id: 'palindrome', title: 'Mirror Words', track: 'Functions', level: 'Medium', grades: '6–8',
    goal: 'Write is_mirror(word). It gives back True if the word reads the same backwards, like level, and False if not.',
    starter: `def is_mirror(word):\n    pass\n\nprint(is_mirror("level"))`,
    solution: `def is_mirror(word):\n    return word == word[::-1]\n\nprint(is_mirror("level"))`,
    hints: ['word[::-1] gives the word backwards.', 'Compare the word with its backwards version using ==.'],
    check: { type: 'function', calls: ['is_mirror("level")', 'is_mirror("code")', 'is_mirror("noon")', 'is_mirror("a")'] },
  },
  {
    id: 'factorial', title: 'Factorial', track: 'Functions', level: 'Medium', grades: '6–8',
    goal: 'Write factorial(n), which multiplies all the numbers from 1 to n. factorial(0) is 1.',
    example: 'factorial(4) is 1 x 2 x 3 x 4 = 24',
    starter: `def factorial(n):\n    pass\n\nprint(factorial(4))`,
    solution: `def factorial(n):\n    if n <= 1:\n        return 1\n    return n * factorial(n - 1)\n\nprint(factorial(4))`,
    hints: ['You can use a loop, or let the function call itself.', 'factorial(n) is n * factorial(n - 1).', 'Stop when n is 0 or 1 and give back 1.'],
    check: { type: 'function', calls: ['factorial(4)', 'factorial(0)', 'factorial(1)', 'factorial(7)'] },
  },
  {
    id: 'binary-search', title: 'Guess in the Middle', track: 'Functions', level: 'Hard', grades: '7–8',
    goal: 'Write find(items, target) for a sorted list. Always look in the middle and throw away the wrong half. Give back the position, or -1 if it is not there.',
    starter: `def find(items, target):\n    low = 0\n    high = len(items) - 1\n    return -1\n\nprint(find([1, 3, 5, 7, 9, 11], 9))`,
    solution: `def find(items, target):\n    low = 0\n    high = len(items) - 1\n    while low <= high:\n        mid = (low + high) // 2\n        if items[mid] == target:\n            return mid\n        elif items[mid] < target:\n            low = mid + 1\n        else:\n            high = mid - 1\n    return -1\n\nprint(find([1, 3, 5, 7, 9, 11], 9))`,
    hints: ['Loop while low <= high.', 'The middle is (low + high) // 2.', 'If the middle is too small, move low to mid + 1. If it is too big, move high to mid - 1.'],
    check: { type: 'function', calls: ['find([1, 3, 5, 7, 9, 11], 9)', 'find([1, 3, 5, 7, 9, 11], 1)', 'find([2, 4, 6], 5)', 'find([], 3)', 'find([8], 8)'] },
  },

  // ---- Turtle Art ----
  {
    id: 'square', title: 'Draw a Square', track: 'Turtle Art', level: 'Easy', grades: '2–5',
    goal: 'Draw a square with sides of 80.',
    starter: `forward(80)\nright(90)\n`,
    solution: `for i in range(4):\n    forward(80)\n    right(90)`,
    hints: ['A square has 4 sides. Repeat the two lines 4 times.', 'Try: for i in range(4):'],
    check: { type: 'drawing' },
  },
  {
    id: 'turtle-triangle', title: 'Triangle Turn', track: 'Turtle Art', level: 'Easy', grades: '3–6',
    goal: 'Draw a triangle with 3 equal sides of 100.',
    starter: `for i in range(3):\n    forward(100)\n    right(90)`,
    solution: `for i in range(3):\n    forward(100)\n    right(120)`,
    hints: ['The turtle must turn a full circle, 360 degrees, in 3 turns.', '360 divided by 3 is 120.'],
    check: { type: 'drawing' },
  },
  {
    id: 'staircase', title: 'Staircase', track: 'Turtle Art', level: 'Medium', grades: '4–7',
    goal: 'Draw 4 stairs. Each stair goes 30 up and 30 across.',
    starter: `forward(30)\nright(90)\nforward(30)\n`,
    solution: `for i in range(4):\n    forward(30)\n    right(90)\n    forward(30)\n    left(90)`,
    hints: ['After going across, turn left so the turtle faces up again.', 'Repeat one whole stair 4 times.'],
    check: { type: 'drawing' },
  },
  {
    id: 'star', title: 'Five-Point Star', track: 'Turtle Art', level: 'Medium', grades: '5–8',
    goal: 'Draw a star with 5 points and lines of 120.',
    starter: `for i in range(5):\n    forward(120)\n`,
    solution: `for i in range(5):\n    forward(120)\n    right(144)`,
    hints: ['A star turns around twice: 720 degrees in 5 turns.', '720 divided by 5 is 144.'],
    check: { type: 'drawing' },
  },
  {
    id: 'square-spiral', title: 'Square Spiral', track: 'Turtle Art', level: 'Hard', grades: '6–8',
    goal: 'Draw a spiral with 12 lines. The first line is 10 long and each new line is 10 longer. Turn 90 degrees after each line.',
    starter: `size = 10\n`,
    solution: `size = 10\nfor i in range(12):\n    forward(size)\n    right(90)\n    size += 10`,
    hints: ['Use a loop with 12 rounds.', 'Go forward by size, turn, then make size 10 bigger.'],
    check: { type: 'drawing' },
  },

  // ---- Text ----
  {
    id: "shout", title: "Shout It", track: 'Text', level: 'Easy', grades: '3–5',
    goal: "Print the word in capital letters with an exclamation mark at the end.",
    example: "howdy prints HOWDY!",
    starter: `word = "howdy"
`,
    solution: `word = "howdy"
print(word.upper() + "!")`,
    hints: ["word.upper() gives the word in capitals.", "Join text with +, like word.upper() + \"!\""],
    check: { type: 'output', cases: [{ word: "texas" }] },
  },
  {
    id: "initials", title: "Initials", track: 'Text', level: 'Easy', grades: '4–6',
    goal: "Print the first letter of each name, joined together.",
    example: "Ada Lovelace prints AL",
    starter: `first = "Ada"
last = "Lovelace"
`,
    solution: `first = "Ada"
last = "Lovelace"
print(first[0] + last[0])`,
    hints: ["first[0] is the first letter.", "Add the two letters together with +."],
    check: { type: 'output', cases: [{ first: "Alan", last: "Turing" }] },
  },
  {
    id: "vowels", title: "Vowel Counter", track: 'Text', level: 'Medium', grades: '5–7',
    goal: "Count how many vowels (a, e, i, o, u) are in the word and print the number.",
    example: "armadillo prints 4",
    starter: `word = "armadillo"
count = 0
`,
    solution: `word = "armadillo"
count = 0
for letter in word:
    if letter in "aeiou":
        count += 1
print(count)`,
    hints: ["Loop with: for letter in word:", "Check with: if letter in \"aeiou\":"],
    check: { type: 'output', cases: [{ word: "sky" }, { word: "queue" }] },
  },
  {
    id: "palindrome", title: "Mirror Check", track: 'Text', level: 'Medium', grades: '6–8',
    goal: "Write is_mirror(word). It gives back True when the word reads the same backwards.",
    example: "racecar gives True",
    starter: `def is_mirror(word):
    pass

print(is_mirror("racecar"))`,
    solution: `def is_mirror(word):
    return word == word[::-1]

print(is_mirror("racecar"))`,
    hints: ["Build the word backwards first.", "word[::-1] is the word backwards. Compare it with word."],
    check: { type: 'function', calls: ['is_mirror("racecar")', 'is_mirror("robot")', 'is_mirror("noon")', 'is_mirror("ab")'] },
  },
  {
    id: "caesar", title: "Secret Code", track: 'Text', level: 'Hard', grades: '7–8',
    goal: "Write encode(text, shift). Move every capital letter forward by shift places. After Z comes A again.",
    example: "HOWDY with 3 gives KRZGB",
    starter: `def encode(text, shift):
    secret = ""
    return secret

print(encode("HOWDY", 3))`,
    solution: `def encode(text, shift):
    secret = ""
    for letter in text:
        spot = (ord(letter) - 65 + shift) % 26
        secret += chr(spot + 65)
    return secret

print(encode("HOWDY", 3))`,
    hints: ["ord(\"A\") is 65, so ord(letter) - 65 is 0 for A, 1 for B.", "Add shift, then use % 26 to go back to A after Z.", "chr(number + 65) turns it back into a letter."],
    check: { type: 'function', calls: ['encode("HOWDY", 3)', 'encode("XYZ", 3)', 'encode("A", 0)', 'encode("TEXAS", 13)'] },
  },

  // ---- Numbers ----
  {
    id: "leftovers", title: "Bus Trip", track: 'Numbers', level: 'Easy', grades: '4–6',
    goal: "Each bus holds the same number of seats. Print how many full buses you fill, then how many people are left.",
    example: "100 people and 44 seats prints 2 12",
    starter: `people = 100
seats = 44
`,
    solution: `people = 100
seats = 44
print(people // seats, people % seats)`,
    hints: ["// gives the full buses.", "% gives the people left over."],
    check: { type: 'output', cases: [{ people: 90 }, { people: 30, seats: 50 }] },
  },
  {
    id: "to-binary", title: "Into Binary", track: 'Numbers', level: 'Medium', grades: '6–8',
    goal: "Write to_binary(n). Give back the number as text made of 0s and 1s. n is at least 1.",
    example: "13 gives 1101",
    starter: `def to_binary(n):
    bits = ""
    return bits

print(to_binary(13))`,
    solution: `def to_binary(n):
    bits = ""
    while n > 0:
        bits = str(n % 2) + bits
        n = n // 2
    return bits

print(to_binary(13))`,
    hints: ["n % 2 gives the last bit.", "Put each new bit in front: bits = str(n % 2) + bits", "Then cut n in half with n // 2, until it is 0."],
    check: { type: 'function', calls: ['to_binary(13)', 'to_binary(1)', 'to_binary(8)', 'to_binary(255)'] },
  },
  {
    id: "gcd", title: "Biggest Shared Divider", track: 'Numbers', level: 'Medium', grades: '6–8',
    goal: "Write gcd(a, b). Give back the biggest number that divides both with nothing left.",
    example: "gcd(48, 18) is 6",
    starter: `def gcd(a, b):
    pass

print(gcd(48, 18))`,
    solution: `def gcd(a, b):
    while b != 0:
        a, b = b, a % b
    return a

print(gcd(48, 18))`,
    hints: ["Euclid found a trick: replace a with b, and b with a % b.", "Stop when b is 0. Then a is the answer."],
    check: { type: 'function', calls: ['gcd(48, 18)', 'gcd(7, 5)', 'gcd(100, 25)', 'gcd(9, 9)'] },
  },
  {
    id: "prime", title: "Prime or Not", track: 'Numbers', level: 'Medium', grades: '6–8',
    goal: "Write is_prime(n). It gives back True when only 1 and n divide it. 1 is not prime.",
    starter: `def is_prime(n):
    pass

print(is_prime(13))`,
    solution: `def is_prime(n):
    if n < 2:
        return False
    for d in range(2, n):
        if n % d == 0:
            return False
    return True

print(is_prime(13))`,
    hints: ["Try every number from 2 up to n - 1.", "If n % d == 0, it is not prime: return False.", "Return True only after the loop has finished."],
    check: { type: 'function', calls: ['is_prime(13)', 'is_prime(1)', 'is_prime(2)', 'is_prime(21)', 'is_prime(97)'] },
  },
  {
    id: "collatz", title: "The 3n + 1 Puzzle", track: 'Numbers', level: 'Hard', grades: '6–8',
    goal: "Start with n. If it is even, halve it. If it is odd, multiply by 3 and add 1. Print how many steps it takes to reach 1.",
    example: "6 prints 8",
    starter: `n = 6
steps = 0
`,
    solution: `n = 6
steps = 0
while n != 1:
    if n % 2 == 0:
        n = n // 2
    else:
        n = n * 3 + 1
    steps += 1
print(steps)`,
    hints: ["Use while n != 1:", "n % 2 == 0 means n is even.", "Halve with // so the number stays whole."],
    check: { type: 'output', cases: [{ n: 1 }, { n: 7 }, { n: 27 }] },
  },

  // ---- Data ----
  {
    id: "price-tag", title: "Price Tag", track: 'Data', level: 'Easy', grades: '5–7',
    goal: "Look up the price of the wanted snack in the dictionary and print it.",
    starter: `prices = {"taco": 3, "chips": 2, "juice": 4}
want = "taco"
`,
    solution: `prices = {"taco": 3, "chips": 2, "juice": 4}
want = "taco"
print(prices[want])`,
    hints: ["Square brackets look up a key: prices[\"taco\"]", "Use the variable want as the key."],
    check: { type: 'output', cases: [{ want: "juice" }, { want: "chips" }] },
  },
  {
    id: "word-count", title: "Count the Votes", track: 'Data', level: 'Medium', grades: '6–8',
    goal: "Write count_votes(votes). Give back a dictionary with how many votes each name got.",
    starter: `def count_votes(votes):
    counts = {}
    return counts

print(count_votes(["Ana", "Ben", "Ana"]))`,
    solution: `def count_votes(votes):
    counts = {}
    for name in votes:
        counts[name] = counts.get(name, 0) + 1
    return counts

print(count_votes(["Ana", "Ben", "Ana"]))`,
    hints: ["Loop over the votes.", "counts.get(name, 0) gives 0 when the name is new.", "Store counts.get(name, 0) + 1 back into counts[name]."],
    check: { type: 'function', calls: ['count_votes(["Ana", "Ben", "Ana"])', 'count_votes([])', 'count_votes(["x", "x", "x"])'] },
  },
  {
    id: "row-sum", title: "Row Totals", track: 'Data', level: 'Medium', grades: '7–8',
    goal: "Write row_totals(table). Give back a list with the sum of each row.",
    example: "[[3, 5], [4, 1]] gives [8, 5]",
    starter: `def row_totals(table):
    totals = []
    return totals

print(row_totals([[3, 5], [4, 1]]))`,
    solution: `def row_totals(table):
    totals = []
    for row in table:
        totals.append(sum(row))
    return totals

print(row_totals([[3, 5], [4, 1]]))`,
    hints: ["Each row is a list of its own.", "sum(row) adds up one row. Append it to totals."],
    check: { type: 'function', calls: ['row_totals([[3, 5], [4, 1]])', 'row_totals([[1, 1, 1]])', 'row_totals([])'] },
  },
  {
    id: "undo", title: "Undo Button", track: 'Data', level: 'Medium', grades: '6–8',
    goal: "Go through the actions. \"undo\" removes the last typed word; anything else is typed. Print the list that is left.",
    starter: `actions = ["cat", "dog", "undo", "fox"]
stack = []
`,
    solution: `actions = ["cat", "dog", "undo", "fox"]
stack = []
for a in actions:
    if a == "undo":
        stack.pop()
    else:
        stack.append(a)
print(stack)`,
    hints: ["Use stack.append( ) to type a word.", "stack.pop( ) removes the last one."],
    check: { type: 'output', cases: [{ actions: ["a", "b", "undo", "undo", "c"] }] },
  },
  {
    id: "brackets", title: "Matching Brackets", track: 'Data', level: 'Hard', grades: '7–8',
    goal: "Write balanced(text). Give back True when every ( has its own ) after it.",
    starter: `def balanced(text):
    pass

print(balanced("(()())"))`,
    solution: `def balanced(text):
    open_now = 0
    for ch in text:
        if ch == "(":
            open_now += 1
        elif ch == ")":
            open_now -= 1
            if open_now < 0:
                return False
    return open_now == 0

print(balanced("(()())"))`,
    hints: ["Count the brackets that are open right now.", "If the count goes below 0, a ) came too early.", "At the end the count must be 0."],
    check: { type: 'function', calls: ['balanced("(()())")', 'balanced("(()")', 'balanced(")(")', 'balanced("")'] },
  },

  // ---- Algorithms ----
  {
    id: "make-change", title: "Making Change", track: 'Algorithms', level: 'Medium', grades: '6–8',
    goal: "Write coins(cents). Give back the smallest number of coins, using 25, 10, 5 and 1.",
    example: "68 cents needs 7 coins",
    starter: `def coins(cents):
    count = 0
    return count

print(coins(68))`,
    solution: `def coins(cents):
    count = 0
    for value in [25, 10, 5, 1]:
        count += cents // value
        cents = cents % value
    return count

print(coins(68))`,
    hints: ["Always use the biggest coin first.", "cents // 25 is the number of quarters. cents % 25 is what is left."],
    check: { type: 'function', calls: ['coins(68)', 'coins(100)', 'coins(4)', 'coins(0)'] },
  },
  {
    id: "is-sorted", title: "Already Sorted?", track: 'Algorithms', level: 'Easy', grades: '5–7',
    goal: "Write is_sorted(items). Give back True when no item is bigger than the one after it.",
    starter: `def is_sorted(items):
    pass

print(is_sorted([1, 3, 3, 8]))`,
    solution: `def is_sorted(items):
    for i in range(len(items) - 1):
        if items[i] > items[i + 1]:
            return False
    return True

print(is_sorted([1, 3, 3, 8]))`,
    hints: ["Compare each item with its neighbor, items[i + 1].", "Stop the loop one before the end: range(len(items) - 1)"],
    check: { type: 'function', calls: ['is_sorted([1, 3, 3, 8])', 'is_sorted([2, 1])', 'is_sorted([5])', 'is_sorted([1, 2, 9, 4])'] },
  },
  {
    id: "selection-sort", title: "Pick the Smallest", track: 'Algorithms', level: 'Hard', grades: '7–8',
    goal: "Write my_sort(items) without using sort or sorted. Give back the list from small to big.",
    starter: `def my_sort(items):
    return items

print(my_sort([5, 2, 9, 1]))`,
    solution: `def my_sort(items):
    for i in range(len(items)):
        small = i
        for j in range(i + 1, len(items)):
            if items[j] < items[small]:
                small = j
        items[i], items[small] = items[small], items[i]
    return items

print(my_sort([5, 2, 9, 1]))`,
    hints: ["Find the smallest item from place i to the end.", "Swap it into place i. Then do the same for i + 1.", "Swap with: items[i], items[small] = items[small], items[i]"],
    check: { type: 'function', calls: ['my_sort([5, 2, 9, 1])', 'my_sort([3, 3, 1])', 'my_sort([])', 'my_sort([4, 3, 2, 1])'] },
  },
  {
    id: "stairs", title: "Climb the Stairs", track: 'Algorithms', level: 'Hard', grades: '7–8',
    goal: "You climb 1 or 2 steps at a time. Write ways(n): in how many ways can you climb n steps?",
    example: "4 steps can be climbed in 5 ways",
    starter: `def ways(n):
    pass

print(ways(4))`,
    solution: `def ways(n):
    a, b = 1, 1
    for i in range(n - 1):
        a, b = b, a + b
    return b

print(ways(4))`,
    hints: ["1 step has 1 way. 2 steps have 2 ways.", "To reach step n, you came from n - 1 or from n - 2. Add those two."],
    check: { type: 'function', calls: ['ways(4)', 'ways(1)', 'ways(2)', 'ways(10)'] },
  },
  {
    id: "shortest", title: "Fewest Stops", track: 'Algorithms', level: 'Hard', grades: '7–8',
    goal: "Write stops(roads, start, goal). Give back the smallest number of roads from start to goal, or -1 if there is no way.",
    starter: `def stops(roads, start, goal):
    return -1

print(stops({"A": ["B", "C"], "B": ["D"], "C": [], "D": []}, "A", "D"))`,
    solution: `def stops(roads, start, goal):
    queue = [start]
    far = {start: 0}
    while queue:
        node = queue.pop(0)
        if node == goal:
            return far[node]
        for friend in roads[node]:
            if friend not in far:
                far[friend] = far[node] + 1
                queue.append(friend)
    return -1

print(stops({"A": ["B", "C"], "B": ["D"], "C": [], "D": []}, "A", "D"))`,
    hints: ["This is breadth-first search. Keep a queue of places to visit.", "Remember how far each place is: far[friend] = far[node] + 1", "Skip places that are already in far."],
    check: { type: 'function', calls: ['stops({"A": ["B", "C"], "B": ["D"], "C": [], "D": []}, "A", "D")', 'stops({"A": ["B"], "B": [], "C": []}, "A", "C")', 'stops({"A": []}, "A", "A")'] },
  },
]

export const findChallenge = (id: string | undefined) => CHALLENGES.find((c) => c.id === id)
