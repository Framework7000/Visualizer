// Java programs whose output is compared with the real Java compiler.
const main = (body: string, more = '') => `public class Main {\n${more}    public static void main(String[] args) {\n${body.split('\n').map((l) => '        ' + l).join('\n')}\n    }\n}`

export const PROGRAMS: Record<string, string> = {
  maths: main(`int a = 7, b = 2;
System.out.println(a / b + " " + a % b + " " + (-a) / b + " " + (-a) % b);
System.out.println((double) a / b);
System.out.println(a / b * 2.0);
double d = 5;
System.out.println(d + 1);
int cut = (int) 3.99;
System.out.println(cut + a * b - 1);
System.out.println(1 + 2 + "x" + 1 + 2);
System.out.println(Math.pow(2, 3) + " " + Math.sqrt(16) + " " + Math.abs(-4) + " " + Math.max(3, 4.5) + " " + Math.round(2.5) + " " + Math.ceil(1.2));
a += 3; a *= 2; a -= 1; a /= 4; a %= 3;
System.out.println(a);
int x = 10;
x += 2.7;
x /= 5;
System.out.println(x);
System.out.println(12 & 10 | 1 ^ 3);
System.out.println(1 << 4 >> 2);
System.out.println(5 / 2.0 - (3 - 1) - 1);
System.out.println(0x1F + 0b101 + 1_000);`),
  chars: main(`char c = 'A';
c++;
System.out.println(c);
System.out.println(c + 1);
System.out.println((char) (c + 1));
System.out.println('a' + 'b');
System.out.println("" + 'a' + 'b');
int code = 'z';
System.out.println(code - 'a');
char next = (char) ('a' + 25);
System.out.println(next == 'z');
System.out.println(c < 'Z' && c != 'Q');
System.out.println(Character.isDigit('7') + " " + Character.isLetter('7') + " " + Character.toUpperCase('q'));
String digits = "9075";
int sum = 0;
for (int i = 0; i < digits.length(); i++) {
    sum += digits.charAt(i) - '0';
}
System.out.println(sum);`),
  text: main(`String s = "Computer Science";
System.out.println(s.length() + " " + s.substring(0, 3) + " " + s.substring(9) + " " + s.indexOf("er") + " " + s.indexOf("zz"));
System.out.println(s.toUpperCase() + s.toLowerCase());
System.out.println(s.equals("computer science") + " " + s.equalsIgnoreCase("computer science") + " " + s.contains("Sci"));
System.out.println(s.replace("e", "3") + " " + "  hi ".trim() + "!" + "ab".repeat(2 + 1) + " " + "".isEmpty());
String[] parts = "a,b,c".split(",");
System.out.println(parts.length + parts[2]);
String t = "x";
t += 1;
t += 2.0;
t += true;
t += 'c';
System.out.println(t);
String none = null;
System.out.println("is " + none + " " + (none == null));
String q = "say \\"hi\\"\\tok\\\\";
System.out.println(q);
System.out.printf("%d %5d|%-5d|%05d %.2f %8.3f %s %b %c%%%n", 1, 22, 33, 44, 2.5, 3.14159, "ok", true, 'z');
System.out.println(String.format("%.1f", 2.25 * 2) + String.valueOf(12) + Integer.parseInt("30"));`),
  loops: main(`for (int i = 0; i < 3; i++) System.out.print(i + " ");
for (int i = 10; i >= 0; i -= 5) { System.out.print(i + " "); }
for (int i = 1; i <= 3; ++i) System.out.print(i + ",");
System.out.println();
for (int i = 1; i < 100; i *= 3) System.out.print(i + " ");
System.out.println();
for (int i = 0; i < 6; i++) { if (i == 2) { i++; continue; } System.out.print(i + " "); }
System.out.println();
int n = 5;
while (n > 0) { n -= 2; if (n == 1) continue; System.out.print(n); }
System.out.println();
do { n++; } while (n < 4);
System.out.println(n);
for (int i = 0; i < 3; i++) for (int j = i; j < 3; j++) { if (j == 2) break; System.out.print(i * 10 + j + " "); }
System.out.println();
int k;
for (k = 0; k < 4; k++) {}
System.out.println(k);
for (char c = 'a'; c <= 'e'; c++) System.out.print(c);
System.out.println();`),
  choices: main(`int day = 3;
switch (day) {
    case 1: System.out.println("Mon"); break;
    case 2:
    case 3: System.out.println("Mid"); break;
    default: System.out.println("Other");
}
String g = day > 2 ? "big" : "small";
System.out.println(g);
int age = 15;
if (age < 13) System.out.println("kid");
else if (age < 18) { System.out.println("teen"); }
else System.out.println("adult");
boolean a = true, b = false;
if (!(a && b) == (!a || !b)) System.out.println("De Morgan");
System.out.println(a ^ b);
System.out.println(!a);
System.out.println(age % 2 == 0 ? 1 : 2.5);
switch (g) { case "big" -> System.out.println("arrow"); default -> System.out.println("no"); }`),
  arrays: `import java.util.Arrays;\n` + main(`int[] nums = {5, 3, 9, 1};
int[] zeros = new int[3];
double[] ds = new double[2];
boolean[] flags = new boolean[2];
String[] names = {"Ana", "Ben"};
zeros[1] = nums[2];
nums[0]++;
nums[1] += 4;
ds[0] = 3;
Arrays.sort(nums);
System.out.println(Arrays.toString(nums) + Arrays.toString(zeros) + Arrays.toString(ds) + Arrays.toString(flags) + Arrays.toString(names));
int[][] grid = new int[2][3];
int[][] other = {{1, 2}, {3, 4}, {5, 6}};
for (int r = 0; r < grid.length; r++) for (int c = 0; c < grid[0].length; c++) grid[r][c] = r * c + 1;
int total = 0;
for (int[] row : other) for (int v : row) total += v;
System.out.println(Arrays.toString(grid[1]) + total + other[2][1]);
char[] letters = "dog".toCharArray();
System.out.println(letters[0]);
int[] copy = nums;
copy[0] = 100;
System.out.println(nums[0]);`),
  lists: `import java.util.*;\n` + main(`ArrayList<String> names = new ArrayList<>();
names.add("Ana"); names.add("Cruz"); names.add(1, "Ben");
System.out.println(names + " " + names.size() + names.get(0) + names.contains("Ben") + names.indexOf("Cruz") + names.indexOf("Zed"));
names.set(0, "Amy");
String gone = names.remove(1);
System.out.println(gone + names);
List<Integer> nums = new ArrayList<Integer>();
for (int i = 0; i < 5; i++) nums.add(i * i);
for (int i = nums.size() - 1; i >= 0; i--) if (nums.get(i) % 2 == 0) nums.remove(i);
System.out.println(nums);
ArrayList<Double> ds = new ArrayList<>();
ds.add(2.0);
ds.add(1.5);
System.out.println(ds);
Collections.sort(ds);
System.out.println(ds + " " + ds.isEmpty());
TreeMap<String, Integer> count = new TreeMap<>();
for (String w : "b a b".split(" ")) count.put(w, count.getOrDefault(w, 0) + 1);
for (String key : count.keySet()) System.out.println(key + "=" + count.get(key));
System.out.println(count + " " + count.containsKey("z") + count.size());
HashMap<String, Integer> ages = new HashMap<>();
ages.put("Al", 9);
System.out.println(ages.get("Al") + 1);`),
  methods: main(`count++;
hello("Texas");
System.out.println(add(2, 3) + " " + half(5) + " " + fact(5) + " " + isEven(4) + " " + count);
int[] data = {1, 2, 3};
doubleAll(data);
System.out.println(sum(data) + " " + first("xyz"));`, `    static int count = 10;
    static final double RATE = 0.5;

    static void hello(String name) {
        count += 5;
        System.out.println("Hello " + name);
    }

    public static int add(int a, int b) { return a + b; }
    static double half(int n) { return n * RATE; }
    static int fact(int n) { if (n <= 1) return 1; return n * fact(n - 1); }
    static boolean isEven(int n) { return n % 2 == 0; }
    static void doubleAll(int[] a) { for (int i = 0; i < a.length; i++) a[i] *= 2; }
    static int sum(int[] a) { int s = 0; for (int x : a) s += x; return s; }
    static char first(String s) { return s.charAt(0); }

`),
  objects: `import java.util.ArrayList;

interface Speaker { String speak(); }

abstract class Animal implements Speaker {
    private String name;
    protected int energy = 10;
    static int made = 0;

    Animal(String name) {
        this.name = name;
        made++;
    }

    public String getName() { return name; }
    public abstract String speak();
    void play(int n) { energy -= n; }
    public String toString() { return name + "(" + energy + ")"; }
}

class Dog extends Animal {
    Dog(String name) { super(name); }
    public String speak() { return "Woof"; }
}

class Cat extends Animal {
    private boolean asleep;
    Cat(String name) { super(name); energy = 7 / 2; }
    @Override
    public String speak() { return asleep ? "Zzz" : "Meow"; }
    void nap() { asleep = true; play(-1); }
}

public class Main {
    static class Point { int x, y = 2; }

    public static void main(String[] args) {
        ArrayList<Animal> pets = new ArrayList<>();
        pets.add(new Dog("Rex"));
        Cat c = new Cat("Mia");
        pets.add(c);
        c.nap();
        for (Animal a : pets) {
            a.play(2);
            System.out.println(a.getName() + " says " + a.speak() + " " + a);
        }
        System.out.println(Animal.made + " " + pets);
        Point p = new Point();
        p.x += 5;
        System.out.println(p.x / 2 + p.y + " " + -7 / 2 + " " + -7 % 3);
        Animal same = c;
        System.out.println(same == c);
    }
}`,
}
