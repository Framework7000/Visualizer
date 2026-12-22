export interface Example {
  id: string
  title: string
  tag: string
  grade: string
  description: string
  code: string
}

export const EXAMPLES: Example[] = [
  {
    id: 'counting',
    title: 'Counting Stars',
    tag: 'STARS',
    grade: 'Grades 2–3',
    description: 'Count from 1 to 5 and print a star each time.',
    code: `# Let's count to five!
for i in range(1, 6):
    print("Star number", i)
print("Done counting!")`,
  },
  {
    id: 'countdown',
    title: 'Rocket Countdown',
    tag: 'ROCKET',
    grade: 'Grades 2–4',
    description: 'Count down from 5, then blast off.',
    code: `# Countdown to blast off
count = 5
while count > 0:
    print(count)
    count = count - 1
print("Blast off!")`,
  },
  {
    id: 'evens',
    title: 'Odd or Even',
    tag: 'LOGIC',
    grade: 'Grades 3–5',
    description: 'Look at each number and decide if it is odd or even.',
    code: `numbers = [4, 7, 10, 3, 8]
for n in numbers:
    if n % 2 == 0:
        print(n, "is even")
    else:
        print(n, "is odd")`,
  },
  {
    id: 'total',
    title: 'Add Up the Scores',
    tag: 'SCORES',
    grade: 'Grades 4–6',
    description: 'Walk through a list and keep a running total.',
    code: `scores = [10, 25, 5, 40, 15]
total = 0
for s in scores:
    total = total + s
    print("Running total:", total)
print("Final score:", total)`,
  },
  {
    id: 'biggest',
    title: 'Find the Biggest',
    tag: 'SEARCH',
    grade: 'Grades 5–7',
    description: 'Compare numbers one by one to find the largest.',
    code: `numbers = [3, 9, 2, 8, 5]
biggest = numbers[0]
for n in numbers:
    if n > biggest:
        biggest = n
print("The biggest number is", biggest)`,
  },
  {
    id: 'bubblesort',
    title: 'Sorting Machine',
    tag: 'SORT',
    grade: 'Grades 6–8',
    description: 'Watch bars swap places until the list is sorted small to big.',
    code: `# Bubble sort: swap neighbors until it's sorted
nums = [5, 2, 8, 1, 9, 3]
n = len(nums)
for i in range(n):
    for j in range(n - 1 - i):
        if nums[j] > nums[j + 1]:
            nums[j], nums[j + 1] = nums[j + 1], nums[j]
print("Sorted:", nums)`,
  },
  {
    id: 'fibonacci',
    title: 'Rabbit Numbers',
    tag: 'MATH',
    grade: 'Grades 6–8',
    description: 'Each number is the sum of the two before it (Fibonacci).',
    code: `# Fibonacci: add the last two numbers
a = 0
b = 1
for i in range(8):
    print(a)
    next = a + b
    a = b
    b = next`,
  },
  {
    id: 'function',
    title: 'My Own Command',
    tag: 'FUNCTION',
    grade: 'Grades 4–6',
    description: 'Teach the computer a new command, then use it.',
    code: `# Make a new command with def
def area(width, height):
    answer = width * height
    return answer

small = area(3, 4)
big = area(10, 6)
print("Small garden:", small)
print("Big garden:", big)`,
  },
  {
    id: 'recursion',
    title: 'Family of Calls',
    tag: 'TREE',
    grade: 'Grades 7–8',
    description: 'A function that calls itself, drawn as a tree.',
    code: `# Watch the tree of calls grow
def fib(n):
    if n <= 1:
        return n
    return fib(n - 1) + fib(n - 2)

print("fib(4) is", fib(4))`,
  },
  {
    id: 'letters',
    title: 'Letter Counter',
    tag: 'DICT',
    grade: 'Grades 6–8',
    description: 'Count letters with a dictionary.',
    code: `word = "banana"
counts = {}
for letter in word:
    counts[letter] = counts.get(letter, 0) + 1
print(counts)`,
  },
  {
    id: 'turtle_star',
    title: 'Glowing Star',
    tag: 'TURTLE',
    grade: 'Grades 2–6',
    description: 'Use the turtle to draw a glowing 5-point star.',
    code: `# Draw a glowing 5-pointed star!
color("#22d3ee")
begin_fill()
for i in range(5):
    forward(80)
    right(144)
end_fill()
print("Star complete!")`,
  },
  {
    id: 'turtle_spiral',
    title: 'Rainbow Spiral',
    tag: 'SPIRAL',
    grade: 'Grades 3–8',
    description: 'Draw a colorful expanding square spiral with turtle.',
    code: `# Draw an expanding spiral!
size = 15
for i in range(12):
    if i % 3 == 0:
        color("#22d3ee")
    elif i % 3 == 1:
        color("#f472b6")
    else:
        color("#a3e635")
    forward(size)
    right(90)
    size = size + 12`,
  },
]

export const DEFAULT_EXAMPLE = EXAMPLES[0]
