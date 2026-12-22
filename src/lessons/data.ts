// Lessons grouped the way Texas and US schools teach coding. `ref` is the
// student expectation a lesson practises:
//   Grades 3-5 and 6-8: 19 TAC Chapter 126 (Technology Applications, adopted 2022)
//   Computer Science I, II, III: 19 TAC 127.789, 127.790, 127.791
//   AP: College Board course topics. UIL: 2026-27 Computer Science topic list.

export interface Lesson { id: string; title: string; idea: string; ref: string; code: string }
export interface Course { id: string; name: string; who: string; color: string; icon: 'steps' | 'loop' | 'fork' | 'list' | 'func' | 'turtle' | 'leaders' | 'star' | 'bolt'; lessons: Lesson[] }

export const COURSES: Course[] = [
  {
    id: 'g35', name: 'Grades 3–5', who: 'Texas elementary', color: '#38BDF8', icon: 'steps',
    lessons: [
      { id: 'sequence', title: 'Step by Step', idea: 'Code runs from top to bottom', ref: 'Grade 3 (2)(B)', code: `# A computer does one line at a time
print("Wash your hands")
print("Get the bread")
print("Add peanut butter")
print("Eat!")` },
      { id: 'store', title: 'Treasure Box', idea: 'A variable keeps a value', ref: 'Grade 3 (2)(A)', code: `# A variable is a box with a name
hero = "Luna"
coins = 5
print(hero, "has", coins, "coins")` },
      { id: 'modify', title: 'Level Up', idea: 'Change what is in the box', ref: 'Grade 4 (2)(A)', code: `coins = 5
coins = coins + 10
print("Found a chest:", coins)
coins = coins - 3
print("Bought a map:", coins)
coins = coins * 2
print("Double day:", coins)` },
      { id: 'drum', title: 'Drum Beat', idea: 'A loop repeats for you', ref: 'Grade 3 (2)(B)', code: `for beat in range(1, 5):
    print("Boom", beat)
print("Tss!")` },
      { id: 'umbrella', title: 'Umbrella Check', idea: 'If chooses what to do', ref: 'Grade 3 (2)(B)', code: `rain = 70
if rain > 50:
    print("Take an umbrella")
else:
    print("Leave it at home")` },
      { id: 'garden-fence', title: 'Robot Square', idea: 'Find the pattern, then loop it', ref: 'Grade 4 (2)(B)', code: `# The same two moves, four times
color("#38bdf8")
for side in range(4):
    forward(90)
    right(90)` },
      { id: 'find-bug', title: 'Fix the Bug', idea: 'Watch the steps to spot the mistake', ref: 'Grade 3 (1)', code: `# This should count 1, 2, 3, 4, 5.
# Watch it, then fix the range.
for n in range(1, 5):
    print(n)` },
      { id: 'two-ways', title: 'Two Ways to Add', idea: 'Compare two algorithms for one job', ref: 'Grade 5 (1)', code: `# Way 1: add the numbers one by one
total = 0
for n in range(1, 11):
    total = total + n
print("Loop:", total)

# Way 2: one smart step
fast = 10 * 11 // 2
print("Shortcut:", fast)` },
    ],
  },
  {
    id: 'g68', name: 'Grades 6–8', who: 'Texas middle school', color: '#A78BFA', icon: 'loop',
    lessons: [
      { id: 'data-types', title: 'Kinds of Data', idea: 'Whole, decimal, text, true or false', ref: 'Grade 8 data (A)', code: `age = 12
height = 1.52
name = "Mateo"
likes_code = True
print(name, age, height, likes_code)
print(age + 1)
print(name + "!")` },
      { id: 'boolean', title: 'True or False', idea: 'Data as a yes-or-no question', ref: 'Grade 6 data (A)', code: `score = 85
passed = score >= 70
perfect = score == 100
print(passed)
print(perfect)
print(passed and not perfect)` },
      { id: 'binary', title: 'Secret Binary', idea: 'Turn a number into 0s and 1s', ref: 'Grade 7 data (A)', code: `number = 13
bits = ""
while number > 0:
    bit = number % 2
    bits = str(bit) + bits
    number = number // 2
print(bits)` },
      { id: 'nested', title: 'Times Grid', idea: 'A loop inside a loop', ref: 'Grade 7 (2)(B)', code: `grid = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]
for r in range(3):
    for c in range(4):
        grid[r][c] = (r + 1) * (c + 1)
print(grid)` },
      { id: 'stairs', title: 'Star Pyramid', idea: 'Nested loops draw a shape', ref: 'Grade 8 (2)(B)', code: `for row in range(1, 5):
    line = ""
    for star in range(row):
        line = line + "* "
    print(line)` },
      { id: 'guess', title: 'Keep Trying', idea: 'While repeats until something is true', ref: 'Grade 6 (1)(F)', code: `secret = 7
guess = 1
tries = 0
while guess != secret:
    guess = guess + 2
    tries = tries + 1
print("Got it in", tries, "tries")` },
      { id: 'general', title: 'One Recipe, Many Uses', idea: 'Abstraction: one function for every size', ref: 'Grade 7 (1)(C)', code: `def paint_needed(width, height):
    area = width * height
    return area / 10

bedroom = paint_needed(4, 3)
gym = paint_needed(21, 9)
print(bedroom, "liters")
print(gym, "liters")` },
      { id: 'trend', title: 'Trend Finder', idea: 'Use data to find a pattern', ref: 'Grade 7 data (C)', code: `# Temperature each day in Austin
temps = [61, 64, 63, 70, 74, 78]
warmer = 0
for i in range(1, len(temps)):
    if temps[i] > temps[i - 1]:
        warmer += 1
print("Warmer on", warmer, "of 5 days")` },
    ],
  },
  {
    id: 'cs1', name: 'Computer Science I', who: 'Texas high school', color: '#F59E0B', icon: 'fork',
    lessons: [
      { id: 'divmod', title: 'Share the Cookies', idea: 'Whole division and what is left', ref: 'CS I (4)(N)', code: `cookies = 23
friends = 5
each = cookies // friends
left = cookies % friends
print("Each gets", each)
print("Left over", left)` },
      { id: 'mathlib', title: 'Math Toolbox', idea: 'abs, round, power, square root', ref: 'CS I (4)(O)', code: `import math

far = abs(-12)
near = round(3.7)
cube = pow(2, 3)
side = math.sqrt(6.25)
print(far, near, cube, side)` },
      { id: 'largest3', title: 'Biggest of Three', idea: 'Compare to find the largest', ref: 'CS I (4)(K)', code: `a = 14
b = 32
c = 27
big = a
if b > big:
    big = b
if c > big:
    big = c
print("Biggest:", big)` },
      { id: 'gcd', title: 'Greatest Common Divisor', idea: 'Euclid’s 2,000-year-old loop', ref: 'CS I (4)(K)', code: `a = 48
b = 18
while b != 0:
    rest = a % b
    a = b
    b = rest
print("GCD is", a)` },
      { id: 'primes', title: 'Prime Hunter', idea: 'Only 1 and itself divide a prime', ref: 'CS I (4)(K)', code: `primes = []
for n in range(2, 14):
    is_prime = True
    for d in range(2, n):
        if n % d == 0:
            is_prime = False
            break
    if is_prime:
        primes.append(n)
print(primes)` },
      { id: 'change', title: 'Making Change', idea: 'Use the biggest coin first', ref: 'CS I (4)(K)', code: `cents = 68
coins = {"quarter": 0, "dime": 0, "nickel": 0, "penny": 0}
for name, value in [("quarter", 25), ("dime", 10), ("nickel", 5), ("penny", 1)]:
    coins[name] = cents // value
    cents = cents % value
print(coins)` },
      { id: 'average', title: 'Class Average', idea: 'Add up, then divide', ref: 'CS I (4)(K)', code: `scores = [88, 92, 75, 97, 84]
total = 0
for score in scores:
    total += score
average = total / len(scores)
print("Average:", average)` },
      { id: 'logic', title: 'Ride Rules', idea: 'and, or, not', ref: 'CS I (4)(U)', code: `height = 130
with_adult = True
closed = False
if (height >= 140 or with_adult) and not closed:
    print("Enjoy the ride!")
else:
    print("Not today")` },
      { id: 'dice', title: 'Dice Roller', idea: 'Random numbers', ref: 'CS I (4)(V)', code: `import random

rolls = []
for turn in range(6):
    rolls.append(random.randint(1, 6))
print(rolls)
print("Total", sum(rolls))` },
      { id: 'scope', title: 'Inside and Outside', idea: 'Local and global variables', ref: 'CS I (6)(E)', code: `score = 10

def bonus():
    score = 99
    print("Inside:", score)

bonus()
print("Outside:", score)` },
      { id: 'return', title: 'Give It Back', idea: 'Functions that return an answer', ref: 'CS I (6)(H)', code: `def tip(bill, percent):
    amount = bill * percent / 100
    return amount

dinner = 42
extra = tip(dinner, 15)
print("Pay", dinner + extra)` },
      { id: 'ascii', title: 'Letters Are Numbers', idea: 'Every letter has a code', ref: 'CS I (6)(K)', code: `word = "TEXAS"
codes = []
for letter in word:
    codes.append(ord(letter))
print(codes)` },
      { id: 'bin-to-dec', title: 'Read Binary', idea: 'From 0s and 1s back to a number', ref: 'CS I (6)(M)', code: `bits = "1011"
value = 0
for bit in bits:
    value = value * 2 + int(bit)
print(bits, "is", value)` },
      { id: 'strings', title: 'Text Tricks', idea: 'Join, cut and change text', ref: 'CS I (6)(P)', code: `first = "lone"
last = "star"
state = first + " " + last
print(state.title())
print(len(state))
print(state[0:4])
print(state.replace("star", "wolf"))` },
      { id: 'array-find', title: 'Search a List', idea: 'Look at each item in turn', ref: 'CS I (6)(Q)', code: `lockers = [14, 7, 31, 9, 22]
target = 9
found = -1
for i in range(len(lockers)):
    if lockers[i] == target:
        found = i
        break
print("Locker", found)` },
      { id: 'safe-divide', title: 'Safe Divide', idea: 'Handle a division by zero', ref: 'CS I (4)(L)', code: `def share(total, people):
    try:
        return total / people
    except ZeroDivisionError:
        return "Nobody to share with"

print(share(12, 4))
print(share(12, 0))` },
    ],
  },
  {
    id: 'cs2', name: 'Computer Science II', who: 'Texas high school', color: '#34D399', icon: 'list',
    lessons: [
      { id: 'binary-search', title: 'Binary Search', idea: 'Throw away half each time', ref: 'CS II (5)(G)', code: `nums = [3, 8, 12, 19, 25, 31, 44]
target = 31
low = 0
high = len(nums) - 1
while low <= high:
    mid = (low + high) // 2
    if nums[mid] == target:
        print("Found at", mid)
        break
    elif nums[mid] < target:
        low = mid + 1
    else:
        high = mid - 1` },
      { id: 'bubble', title: 'Bubble Sort', idea: 'Big values float to the end', ref: 'CS II (5)(H)', code: `nums = [5, 2, 8, 1, 9, 3]
n = len(nums)
for i in range(n - 1):
    for j in range(n - 1 - i):
        if nums[j] > nums[j + 1]:
            nums[j], nums[j + 1] = nums[j + 1], nums[j]
print(nums)` },
      { id: 'selection', title: 'Selection Sort', idea: 'Pick the smallest, put it first', ref: 'CS II (5)(H)', code: `nums = [29, 10, 14, 37, 13]
for i in range(len(nums) - 1):
    smallest = i
    for j in range(i + 1, len(nums)):
        if nums[j] < nums[smallest]:
            smallest = j
    nums[i], nums[smallest] = nums[smallest], nums[i]
print(nums)` },
      { id: 'insertion', title: 'Insertion Sort', idea: 'Like sorting cards in your hand', ref: 'CS II (5)(H)', code: `nums = [7, 3, 9, 1, 5]
for i in range(1, len(nums)):
    key = nums[i]
    j = i - 1
    while j >= 0 and nums[j] > key:
        nums[j + 1] = nums[j]
        j -= 1
    nums[j + 1] = key
print(nums)` },
      { id: 'merge', title: 'Merge Sort', idea: 'Split, sort, then join', ref: 'CS II (5)(H)', code: `def merge_sort(items):
    if len(items) <= 1:
        return items
    half = len(items) // 2
    left = merge_sort(items[:half])
    right = merge_sort(items[half:])
    done = []
    while left and right:
        if left[0] < right[0]:
            done.append(left.pop(0))
        else:
            done.append(right.pop(0))
    return done + left + right

print(merge_sort([6, 3, 8, 1]))` },
      { id: 'factorial', title: 'Factorial', idea: 'A function that calls itself', ref: 'CS II (5)(F)', code: `def fact(n):
    if n == 1:
        return 1
    return n * fact(n - 1)

print(fact(5))` },
      { id: 'fib', title: 'Fibonacci Tree', idea: 'Two calls inside every call', ref: 'CS II (5)(J)', code: `def fib(n):
    if n <= 1:
        return n
    return fib(n - 1) + fib(n - 2)

print(fib(5))` },
      { id: 'two-d', title: 'Seat Map', idea: 'Rows and columns', ref: 'CS II (4)(F)', code: `seats = [[1, 0, 1], [0, 0, 1], [1, 1, 0]]
free = 0
for row in range(3):
    for col in range(3):
        if seats[row][col] == 0:
            free += 1
            seats[row][col] = 1
print("Free seats:", free)` },
      { id: 'demorgan', title: 'De Morgan’s Law', idea: 'Two rules that mean the same', ref: 'CS II (5)(D)', code: `same = 0
for a in [True, False]:
    for b in [True, False]:
        left = not (a and b)
        right = not a or not b
        if left == right:
            same += 1
print("Matched", same, "of 4")` },
      { id: 'hex', title: 'Hex Colors', idea: 'Count in base 16', ref: 'CS II (5)(N)', code: `digits = "0123456789ABCDEF"
number = 255
text = ""
while number > 0:
    rest = number % 16
    text = digits[rest] + text
    number = number // 16
print("#" + text)` },
      { id: 'quadratic', title: 'Quadratic Roots', idea: 'Solve 4x² − 16x + 15 = 0', ref: 'CS II (5)(J)', code: `import math

a = 4
b = -16
c = 15
inside = b ** 2 - 4 * a * c
root = math.sqrt(inside)
x1 = (-b + root) / (2 * a)
x2 = (-b - root) / (2 * a)
print("x =", x1, "or", x2)` },
      { id: 'big-o', title: 'Count the Work', idea: 'n steps or n × n steps', ref: 'CS II (5)(I)', code: `n = 4
one_loop = 0
for i in range(n):
    one_loop += 1

two_loops = 0
for i in range(n):
    for j in range(n):
        two_loops += 1
print("O(n):", one_loop)
print("O(n squared):", two_loops)` },
      { id: 'rounding', title: 'Tiny Errors', idea: 'Decimals are not always exact', ref: 'CS II (5)(O)', code: `total = 0
for i in range(3):
    total += 0.1
print(total)
print(total == 0.3)
print(round(total, 2) == 0.3)` },
      { id: 'inherit', title: 'Family of Robots', idea: 'A class that builds on another', ref: 'CS II (5)(R)', code: `class Robot:
    def __init__(self, name):
        self.name = name
        self.power = 10

    def act(self):
        return "beeps"

class Flyer(Robot):
    def act(self):
        self.power -= 3
        return "flies"

team = [Robot("Bolt"), Flyer("Sky")]
for bot in team:
    print(bot.name, bot.act(), bot.power)` },
      { id: 'copies', title: 'Same or Copy?', idea: 'Two names can share one list', ref: 'CS II (5)(Z)', code: `original = [1, 2, 3]
same = original
copy = original[:]
original.append(4)
print("same:", same)
print("copy:", copy)` },
    ],
  },
  {
    id: 'cs3', name: 'Computer Science III', who: 'Texas high school', color: '#F472B6', icon: 'func',
    lessons: [
      { id: 'stack', title: 'Stack of Books', idea: 'Last in, first out', ref: 'CS III (4)(E)', code: `stack = []
for book in ["Math", "Art", "Music"]:
    stack.append(book)
while stack:
    top = stack.pop()
    print("Took", top)` },
      { id: 'queue', title: 'Taco Line', idea: 'First in, first out', ref: 'CS III (4)(E)', code: `queue = []
for person in ["Ana", "Ben", "Cruz"]:
    queue.append(person)
while queue:
    served = queue.pop(0)
    print("Taco for", served)` },
      { id: 'linked-list', title: 'Linked List', idea: 'Each item points to the next', ref: 'CS III (4)(B)', code: `# Every stop knows only the next one
links = {"Dallas": "Waco", "Waco": "Austin", "Austin": None}

# Put Temple between Waco and Austin
links["Temple"] = links["Waco"]
links["Waco"] = "Temple"

node = "Dallas"
while node:
    print(node)
    node = links[node]` },
      { id: 'tree-walk', title: 'Binary Tree Walk', idea: 'Left, middle, right', ref: 'CS III (5)(C)', code: `tree = {50: [30, 70], 30: [20, 40], 70: [60, 80], 20: [], 40: [], 60: [], 80: []}
order = []

def walk(node):
    kids = tree[node]
    if kids:
        walk(kids[0])
    order.append(node)
    if kids:
        walk(kids[1])

walk(50)
print(order)` },
      { id: 'bfs', title: 'Explore a Map', idea: 'Breadth-first search', ref: 'CS III (4)(E)', code: `graph = {"A": ["B", "C"], "B": ["D"], "C": ["D", "E"], "D": ["F"], "E": ["F"], "F": []}
queue = ["A"]
seen = ["A"]
while queue:
    node = queue.pop(0)
    print("Visit", node)
    for friend in graph[node]:
        if friend not in seen:
            seen.append(friend)
            queue.append(friend)` },
      { id: 'priority', title: 'Emergency Room', idea: 'Most urgent goes first', ref: 'CS III (4)(E)', code: `waiting = [3, 9, 5, 7]
seen_order = []
while waiting:
    urgent = max(waiting)
    waiting.remove(urgent)
    seen_order.append(urgent)
print(seen_order)` },
      { id: 'map', title: 'Word Counter', idea: 'A map from word to number', ref: 'CS III (4)(G)', code: `text = "go team go go team"
counts = {}
for word in text.split():
    counts[word] = counts.get(word, 0) + 1
print(counts)` },
      { id: 'hash', title: 'Hash Table', idea: 'A rule picks the shelf', ref: 'CS III (5)(D)', code: `shelves = [[], [], [], [], []]
for number in [12, 7, 23, 40, 31]:
    spot = number % 5
    shelves[spot].append(number)
    print(number, "goes to shelf", spot)
print(shelves)` },
      { id: 'quick', title: 'Quick Sort', idea: 'Small on the left, big on the right', ref: 'CS III (2)(D)', code: `def quick(items):
    if len(items) <= 1:
        return items
    pivot = items[0]
    small = [x for x in items[1:] if x < pivot]
    big = [x for x in items[1:] if x >= pivot]
    return quick(small) + [pivot] + quick(big)

print(quick([5, 2, 8, 1, 9]))` },
      { id: 'heap', title: 'Heap Sort', idea: 'The biggest always rises to the top', ref: 'CS III (2)(D)', code: `nums = [4, 9, 2, 7, 5]

def sink(root, size):
    left = 2 * root + 1
    if left >= size:
        return
    child = left
    if left + 1 < size and nums[left + 1] > nums[left]:
        child = left + 1
    if nums[child] > nums[root]:
        nums[root], nums[child] = nums[child], nums[root]
        sink(child, size)

for i in [1, 0]:
    sink(i, 5)
for last in range(4, 0, -1):
    nums[0], nums[last] = nums[last], nums[0]
    sink(0, last)
print(nums)` },
      { id: 'hanoi', title: 'Towers of Hanoi', idea: 'Move the tower, one disk at a time', ref: 'CS III (5)(E)', code: `pegs = {"A": [3, 2, 1], "B": [], "C": []}

def move(n, start, spare, goal):
    if n == 0:
        return
    move(n - 1, start, goal, spare)
    pegs[goal].append(pegs[start].pop())
    move(n - 1, spare, start, goal)

move(3, "A", "B", "C")
print(pegs)` },
      { id: 'matrix', title: 'Matrix Multiply', idea: 'Row times column', ref: 'CS III (5)(E)', code: `a = [[1, 2], [3, 4]]
b = [[5, 6], [7, 8]]
answer = [[0, 0], [0, 0]]
for r in range(2):
    for c in range(2):
        for k in range(2):
            answer[r][c] += a[r][k] * b[k][c]
print(answer)` },
      { id: 'magic', title: 'Magic Square', idea: 'Every row adds up to 15', ref: 'CS III (5)(E)', code: `square = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]
row = 0
col = 1
for number in range(1, 10):
    square[row][col] = number
    up = (row - 1) % 3
    right = (col + 1) % 3
    if square[up][right] != 0:
        row = (row + 1) % 3
    else:
        row = up
        col = right
for line in square:
    print(line, "=", sum(line))` },
      { id: 'fractal', title: 'Fractal Snowflake', idea: 'A shape made of itself', ref: 'CS III (5)(E)', code: `color("#7dd3fc")

def edge(size, depth):
    if depth == 0:
        forward(size)
        return
    for turn in [60, -120, 60, 0]:
        edge(size / 3, depth - 1)
        left(turn)

for side in range(3):
    edge(180, 2)
    right(120)` },
      { id: 'ternary', title: 'One-Line Choice', idea: 'The ternary operator', ref: 'CS III (5)(B)', code: `labels = []
for age in [8, 15, 34]:
    label = "adult" if age >= 18 else "kid"
    labels.append(label)
print(labels)` },
      { id: 'bitwise', title: 'Bit Switches', idea: 'and, or, xor on single bits', ref: 'CS III (5)(A)', code: `a = 12
b = 10
both = a & b
either = a | b
different = a ^ b
double = a << 1
print(both, either, different, double)` },
      { id: 'sets', title: 'Who Likes Both?', idea: 'Sets keep one of each', ref: 'CS III (4)(F)', code: `soccer = {"Ana", "Ben", "Cruz"}
chess = {"Ben", "Dee", "Ana"}
both = sorted(soccer & chess)
everyone = sorted(soccer | chess)
print("Both:", both)
print("Everyone:", everyone)` },
    ],
  },
  {
    id: 'csp', name: 'AP CS Principles', who: 'College Board', color: '#22D3EE', icon: 'star',
    lessons: [
      { id: 'nested-if', title: 'Ticket Price', idea: 'A choice inside a choice', ref: 'AP CSP 3.7', code: `age = 15
student = True
if age >= 12:
    if student:
        price = 8
    else:
        price = 12
else:
    price = 5
print("Ticket: $", price)` },
      { id: 'filter', title: 'Filter a List', idea: 'Keep only what you need', ref: 'AP CSP 3.10', code: `steps = [4200, 9800, 12050, 7600, 10400]
goal_days = []
for day in steps:
    if day >= 9000:
        goal_days.append(day)
print(goal_days)` },
      { id: 'caesar', title: 'Secret Message', idea: 'Caesar cipher', ref: 'AP CSP 5.6', code: `message = "HOWDY"
shift = 3
secret = ""
for letter in message:
    spot = ord(letter) - 65
    moved = (spot + shift) % 26
    secret += chr(moved + 65)
print(secret)` },
      { id: 'procedure', title: 'Procedures with Inputs', idea: 'Parameters and arguments', ref: 'AP CSP 3.13', code: `def workout(minutes, effort):
    points = minutes * effort
    if points > 100:
        points = 100
    return points

monday = workout(30, 2)
friday = workout(45, 3)
print(monday, friday)` },
      { id: 'coin-sim', title: 'Coin Simulation', idea: 'Try it 20 times on a computer', ref: 'AP CSP 3.16', code: `import random

result = {"heads": 0, "tails": 0}
for flip in range(20):
    side = random.choice(["heads", "tails"])
    result[side] += 1
print(result)` },
      { id: 'efficiency', title: 'Slow or Fast Search', idea: 'Count the looks', ref: 'AP CSP 3.17', code: `target = 90
slow = 0
for n in range(1, 101):
    slow += 1
    if n == target:
        break

fast = 0
low = 1
high = 100
while low <= high:
    fast += 1
    mid = (low + high) // 2
    if mid == target:
        break
    if mid < target:
        low = mid + 1
    else:
        high = mid - 1
print("Linear:", slow, "Binary:", fast)` },
      { id: 'learn-line', title: 'Tiny AI', idea: 'A computer learns a rule from data', ref: 'AP CSP AI unit', code: `# The hidden rule is y = 3 times x
xs = [1, 2, 3]
ys = [3, 6, 9]
weight = 0.0
for lap in range(3):
    for i in range(3):
        guess = weight * xs[i]
        error = ys[i] - guess
        weight += 0.07 * error * xs[i]
print("Learned:", round(weight, 2))` },
    ],
  },
  {
    id: 'csa', name: 'AP CS A ideas', who: 'College Board, shown in Python', color: '#FB923C', icon: 'bolt',
    lessons: [
      { id: 'substring', title: 'Pieces of Text', idea: 'Objects have methods', ref: 'AP CSA Unit 1', code: `word = "computer"
part = word[0:3]
spot = word.find("put")
size = len(word)
print(part, spot, size)
print(word.upper())` },
      { id: 'reverse', title: 'Mirror Word', idea: 'Loop through a string', ref: 'AP CSA Unit 2', code: `word = "level"
flipped = ""
for letter in word:
    flipped = letter + flipped
print(flipped)
if word == flipped:
    print("Palindrome!")` },
      { id: 'class', title: 'Build a Class', idea: 'Constructor and methods', ref: 'AP CSA Unit 3', code: `class Account:
    def __init__(self, owner):
        self.owner = owner
        self.balance = 0

    def deposit(self, amount):
        self.balance += amount

    def get_balance(self):
        return self.balance

mine = Account("Sofia")
mine.deposit(50)
mine.deposit(25)
print(mine.owner, mine.get_balance())` },
      { id: 'max-list', title: 'Find the Max', idea: 'A standard list algorithm', ref: 'AP CSA Unit 4', code: `points = [12, 31, 18, 44, 27]
best = points[0]
for p in points:
    if p > best:
        best = p
print("Best:", best)` },
      { id: 'remove-while', title: 'Remove Safely', idea: 'Go backwards when removing', ref: 'AP CSA Unit 4', code: `nums = [4, 7, 10, 3, 8]
i = len(nums) - 1
while i >= 0:
    if nums[i] % 2 == 0:
        nums.pop(i)
    i -= 1
print(nums)` },
      { id: 'row-sum', title: 'Row Totals', idea: 'Walk through a 2D array', ref: 'AP CSA Unit 4', code: `sales = [[3, 5, 2], [4, 1, 6], [7, 2, 2]]
totals = []
for row in sales:
    total = 0
    for item in row:
        total += item
    totals.append(total)
print(totals)` },
    ],
  },
  {
    id: 'uil', name: 'UIL Contest', who: 'Texas competition', color: '#2DD4BF', icon: 'leaders',
    lessons: [
      { id: 'sieve', title: 'Sieve of Primes', idea: 'Cross out the multiples', ref: 'UIL algorithms', code: `keep = [0, 0] + [1] * 14
for n in range(2, 4):
    if keep[n] == 1:
        for m in range(n * n, 16, n):
            keep[m] = 0
primes = [i for i in range(16) if keep[i] == 1]
print(primes)` },
      { id: 'dp', title: 'Climb the Stairs', idea: 'Dynamic programming', ref: 'UIL dynamic programming', code: `# How many ways to climb 6 steps, 1 or 2 at a time?
ways = [1, 1, 0, 0, 0, 0, 0]
for i in range(2, 7):
    ways[i] = ways[i - 1] + ways[i - 2]
print("Ways:", ways[6])` },
      { id: 'postfix', title: 'Postfix Calculator', idea: 'Do math with a stack', ref: 'UIL notation', code: `stack = []
for part in "3 4 + 5 *".split():
    if part.isdigit():
        stack.append(int(part))
    else:
        b = stack.pop()
        a = stack.pop()
        if part == "+":
            stack.append(a + b)
        else:
            stack.append(a * b)
print(stack[0])` },
      { id: 'dfs', title: 'Depth-First Search', idea: 'Go deep, then come back', ref: 'UIL graphs', code: `graph = {"A": ["B", "C"], "B": ["D", "E"], "C": ["F"], "D": [], "E": [], "F": []}
seen = []

def visit(node):
    seen.append(node)
    for friend in graph[node]:
        if friend not in seen:
            visit(friend)

visit("A")
print(seen)` },
      { id: 'dijkstra', title: 'Shortest Road', idea: 'Dijkstra’s algorithm', ref: 'UIL graphs', code: `roads = {"Austin": {"Waco": 100, "Houston": 165}, "Waco": {"Dallas": 95}, "Houston": {"Dallas": 240}, "Dallas": {}}
miles = {"Austin": 0, "Waco": 999, "Houston": 999, "Dallas": 999}
todo = ["Austin", "Waco", "Houston", "Dallas"]
while todo:
    node = todo[0]
    for city in todo:
        if miles[city] < miles[node]:
            node = city
    todo.remove(node)
    for city, far in roads[node].items():
        if miles[node] + far < miles[city]:
            miles[city] = miles[node] + far
print("Dallas is", miles["Dallas"], "miles away")` },
      { id: 'radix', title: 'Radix Sort', idea: 'Sort by the last digit first', ref: 'UIL sorting', code: `nums = [42, 17, 35, 21, 14]
for place in [1, 10]:
    buckets = [[] for d in range(10)]
    for n in nums:
        digit = n // place % 10
        buckets[digit].append(n)
    nums = []
    for bucket in buckets:
        nums += bucket
    print(nums)` },
      { id: 'gates', title: 'Logic Gates', idea: 'AND, OR, XOR, NAND', ref: 'UIL digital logic', code: `table = []
for a in [0, 1]:
    for b in [0, 1]:
        both = a & b
        either = a | b
        one = a ^ b
        table.append([a, b, both, either, one])
print("a b AND OR XOR")
for row in table:
    print(row)` },
      { id: 'state-machine', title: 'Traffic Light', idea: 'A finite state machine', ref: 'UIL theory', code: `next_light = {"green": "yellow", "yellow": "red", "red": "green"}
light = "green"
for tick in range(5):
    light = next_light[light]
    print(light)` },
      { id: 'twos', title: 'Negative in Binary', idea: 'Two’s complement: flip, then add 1', ref: 'UIL number systems', code: `number = 5
flipped = 255 - number
answer = flipped + 1
bits = ""
for place in range(8):
    bits = str(answer % 2) + bits
    answer = answer // 2
print("-5 is", bits)` },
    ],
  },
]

export const LESSONS = COURSES.flatMap((c) => c.lessons)
export const findLesson = (id: string | undefined) => LESSONS.find((l) => l.id === id)
export const courseOf = (id: string | undefined) => COURSES.find((c) => c.lessons.some((l) => l.id === id))
