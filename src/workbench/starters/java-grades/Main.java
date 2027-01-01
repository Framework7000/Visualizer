public class Main {
    static double average(int[] list) {
        int sum = 0;
        for (int mark : list) {
            sum += mark;
        }
        return (double) sum / list.length;
    }

    static String letter(double mean) {
        if (mean >= 90) return "A";
        if (mean >= 80) return "B";
        return "C";
    }

    public static void main(String[] args) {
        String[] names = {"Ana", "Ben", "Cruz"};
        int[][] marks = {{90, 84, 77}, {68, 92, 88}, {95, 91, 99}};

        for (int i = 0; i < names.length; i++) {
            double mean = average(marks[i]);
            System.out.println(names[i] + " has " + mean + ", grade " + letter(mean));
        }
    }
}
