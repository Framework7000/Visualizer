// AP Computer Science A and UIL are taught in Java, so these lessons are too.
import type { Lesson } from '../lessons/data'

const main = (body: string, more = '') => `public class Main {\n${more}    public static void main(String[] args) {\n${body.split('\n').map((l) => (l ? '        ' + l : l)).join('\n')}\n    }\n}`

export const CSA: Lesson[] = [
  { id: 'j-types', title: 'Typed Variables', idea: 'Say what kind of value a box holds', ref: 'AP CSA Unit 1', code: main(`int players = 11;
double price = 2.5;
boolean open = true;
String team = "Longhorns";
System.out.println(team + " " + players);
System.out.println(players * price);
System.out.println(open);`) },
  { id: 'j-divide', title: 'Division Surprise', idea: 'int ÷ int drops the decimals', ref: 'AP CSA Unit 1', code: main(`int points = 7;
int games = 2;
int whole = points / games;
int left = points % games;
double exact = (double) points / games;
System.out.println(whole + " left " + left);
System.out.println(exact);`) },
  { id: 'j-string', title: 'String Methods', idea: 'length, substring, indexOf', ref: 'AP CSA Unit 1', code: main(`String word = "computer";
int size = word.length();
String part = word.substring(0, 4);
int spot = word.indexOf("put");
System.out.println(size + " " + part + " " + spot);
System.out.println(word.toUpperCase());`) },
  { id: 'j-random', title: 'Math.random', idea: 'Roll a number from 1 to 6', ref: 'AP CSA Unit 1', code: main(`int sixes = 0;
for (int roll = 1; roll <= 8; roll++) {
    int dice = (int) (Math.random() * 6) + 1;
    if (dice == 6) {
        sixes++;
    }
}
System.out.println("Sixes: " + sixes);`) },
  { id: 'j-if', title: 'If, Else If, Else', idea: 'Only one path runs', ref: 'AP CSA Unit 2', code: main(`int score = 84;
if (score >= 90) {
    System.out.println("A");
} else if (score >= 80) {
    System.out.println("B");
} else {
    System.out.println("Keep going");
}`) },
  { id: 'j-while', title: 'Digit Adder', idea: 'A while loop with % and /', ref: 'AP CSA Unit 2', code: main(`int number = 4725;
int sum = 0;
while (number > 0) {
    int digit = number % 10;
    sum += digit;
    number /= 10;
}
System.out.println(sum);`) },
  { id: 'j-string-loop', title: 'Reverse a String', idea: 'Walk through text with charAt', ref: 'AP CSA Unit 2', code: main(`String word = "texas";
String flipped = "";
for (int i = 0; i < word.length(); i++) {
    char letter = word.charAt(i);
    flipped = letter + flipped;
}
System.out.println(flipped);`) },
  { id: 'j-nested', title: 'Nested Loops', idea: 'Rows of stars', ref: 'AP CSA Unit 2', code: main(`for (int row = 1; row <= 4; row++) {
    String line = "";
    for (int star = 0; star < row; star++) {
        line += "*";
    }
    System.out.println(line);
}`) },
  { id: 'j-method', title: 'Write a Method', idea: 'Parameters in, answer out', ref: 'AP CSA Unit 3', code: main(`int small = area(3, 4);
int big = area(10, 6);
System.out.println(small + big);`, `    static int area(int width, int height) {
        return width * height;
    }

`) },
  { id: 'j-class', title: 'Build a Class', idea: 'Private data, public methods', ref: 'AP CSA Unit 3', code: `class Account {
    private String owner;
    private double balance;

    public Account(String owner) {
        this.owner = owner;
    }

    public void deposit(double amount) {
        balance += amount;
    }

    public double getBalance() {
        return balance;
    }
}

public class Main {
    public static void main(String[] args) {
        Account mine = new Account("Sofia");
        mine.deposit(50);
        mine.deposit(25.5);
        System.out.println(mine.getBalance());
    }
}` },
  { id: 'j-array', title: 'Array Maximum', idea: 'Visit every item once', ref: 'AP CSA Unit 4', code: main(`int[] nums = {12, 31, 18, 44, 27};
int best = nums[0];
for (int i = 1; i < nums.length; i++) {
    if (nums[i] > best) {
        best = nums[i];
    }
}
System.out.println("Best: " + best);`) },
  { id: 'j-arraylist', title: 'ArrayList Clean-Up', idea: 'Remove while going backwards', ref: 'AP CSA Unit 4', code: 'import java.util.ArrayList;\n\n' + main(`ArrayList<Integer> nums = new ArrayList<>();
for (int n = 1; n <= 6; n++) {
    nums.add(n * 3);
}
for (int i = nums.size() - 1; i >= 0; i--) {
    if (nums.get(i) % 2 == 0) {
        nums.remove(i);
    }
}
System.out.println(nums);`) },
  { id: 'j-2d', title: '2D Array Totals', idea: 'Rows, then columns', ref: 'AP CSA Unit 4', code: main(`int[][] sales = {{3, 5, 2}, {4, 1, 6}, {7, 2, 2}};
int total = 0;
for (int row = 0; row < sales.length; row++) {
    for (int col = 0; col < sales[0].length; col++) {
        total += sales[row][col];
    }
}
System.out.println("Total: " + total);`) },
  { id: 'j-selection', title: 'Selection Sort', idea: 'A sort you must know', ref: 'AP CSA Unit 4', code: 'import java.util.Arrays;\n\n' + main(`int[] nums = {29, 10, 37, 14, 5};
for (int i = 0; i < nums.length - 1; i++) {
    int smallest = i;
    for (int j = i + 1; j < nums.length; j++) {
        if (nums[j] < nums[smallest]) {
            smallest = j;
        }
    }
    int temp = nums[i];
    nums[i] = nums[smallest];
    nums[smallest] = temp;
}
System.out.println(Arrays.toString(nums));`) },
  { id: 'j-binary', title: 'Binary Search', idea: 'Half the work each time', ref: 'AP CSA Unit 4', code: main(`int[] nums = {3, 8, 12, 19, 25, 31, 44};
System.out.println(find(nums, 31));`, `    static int find(int[] nums, int target) {
        int low = 0;
        int high = nums.length - 1;
        while (low <= high) {
            int mid = (low + high) / 2;
            if (nums[mid] == target) {
                return mid;
            } else if (nums[mid] < target) {
                low = mid + 1;
            } else {
                high = mid - 1;
            }
        }
        return -1;
    }

`) },
  { id: 'j-recursion', title: 'Recursion', idea: 'A method that calls itself', ref: 'AP CSA Unit 4', code: main(`System.out.println(fib(4));`, `    static int fib(int n) {
        if (n <= 1) {
            return n;
        }
        return fib(n - 1) + fib(n - 2);
    }

`) },
]

export const UIL_JAVA: Lesson[] = [
  { id: 'j-char-math', title: 'Char Math', idea: 'Letters are numbers in Java', ref: 'UIL primitives', code: main(`char letter = 'C';
int code = letter + 2;
char moved = (char) (letter + 2);
System.out.println(code);
System.out.println(moved);
System.out.println(letter - 'A');`) },
  { id: 'j-ternary', title: 'Ternary and Switch', idea: 'Two short ways to choose', ref: 'UIL control flow', code: main(`int day = 6;
String kind = day > 5 ? "weekend" : "school";
System.out.println(kind);
switch (day) {
    case 6:
        System.out.println("Saturday");
        break;
    case 7:
        System.out.println("Sunday");
        break;
    default:
        System.out.println("Weekday");
}`) },
  { id: 'j-printf', title: 'Neat Output', idea: 'printf lines things up', ref: 'UIL output', code: main(`double[] prices = {4.5, 12.25, 0.99};
double total = 0;
for (double price : prices) {
    System.out.printf("%8.2f%n", price);
    total += price;
}
System.out.printf("Total %.2f%n", total);`) },
  { id: 'j-treemap', title: 'TreeMap Counter', idea: 'Keys that stay in order', ref: 'UIL collections', code: 'import java.util.TreeMap;\n\n' + main(`String[] votes = {"taco", "pizza", "taco", "kolache"};
TreeMap<String, Integer> count = new TreeMap<>();
for (String food : votes) {
    count.put(food, count.getOrDefault(food, 0) + 1);
}
for (String food : count.keySet()) {
    System.out.println(food + " " + count.get(food));
}`) },
  { id: 'j-poly', title: 'Polymorphism', idea: 'Same call, different result', ref: 'UIL objects', code: `class Shape {
    double area() {
        return 0;
    }
}

class Square extends Shape {
    double side;

    Square(double side) {
        this.side = side;
    }

    double area() {
        return side * side;
    }
}

class Circle extends Shape {
    double radius;

    Circle(double radius) {
        this.radius = radius;
    }

    double area() {
        return 3 * radius * radius;
    }
}

public class Main {
    public static void main(String[] args) {
        Shape[] shapes = {new Square(4), new Circle(2)};
        for (Shape s : shapes) {
            System.out.println(s.area());
        }
    }
}` },
]
