class Basket:
    """Holds what somebody is buying."""

    def __init__(self, owner):
        self.owner = owner
        self.items = []

    def add(self, name, price, count=1):
        self.items.append((name, price, count))

    def total(self):
        return sum(price * count for _, price, count in self.items)

    def receipt(self):
        print(f"{self.owner}'s basket")
        for name, price, count in self.items:
            print(f"  {count} x {name:<8} ${price * count:>6.2f}")
        print(f"  Total        ${self.total():>6.2f}")
