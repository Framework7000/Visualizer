import random

secret = random.randint(1, 20)
tries = 0
guess = 0

print("I picked a number from 1 to 20.")

while guess != secret:
    guess = int(input("Your guess: "))
    tries += 1
    if guess < secret:
        print("Higher!")
    elif guess > secret:
        print("Lower!")

print("Yes! You needed", tries, "tries.")
