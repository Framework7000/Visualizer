from shop import Basket

basket = Basket("Ana")
basket.add("apple", 0.50, 4)
basket.add("bread", 2.75)
basket.add("milk", 1.20, 2)

basket.receipt()
