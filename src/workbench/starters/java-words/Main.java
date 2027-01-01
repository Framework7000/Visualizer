import java.util.*;

public class Main {
    public static void main(String[] args) {
        String text = "the cat and the dog and the bird";
        Map<String, Integer> counts = new TreeMap<>();

        for (String word : text.split(" ")) {
            counts.put(word, counts.getOrDefault(word, 0) + 1);
        }

        for (String word : counts.keySet()) {
            System.out.println(word + ": " + counts.get(word));
        }
    }
}
