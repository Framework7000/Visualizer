class Account {
    private String owner;
    private double money;

    public Account(String owner, double money) {
        this.owner = owner;
        this.money = money;
    }

    public void save(double amount) {
        money += amount;
    }

    public boolean spend(double amount) {
        if (amount > money) {
            System.out.println("Not enough money for " + amount);
            return false;
        }
        money -= amount;
        return true;
    }

    public String toString() {
        return owner + " has " + money;
    }
}

public class Main {
    public static void main(String[] args) {
        Account ana = new Account("Ana", 50.0);
        ana.save(25.5);
        ana.spend(100.0);
        ana.spend(20.0);
        System.out.println(ana);
    }
}
