import pandas as pd
import matplotlib.pyplot as plt

data = pd.read_csv("steps.csv")
print(data)
print("Average:", round(data["steps"].mean()))

plt.bar(data["day"], data["steps"], color="#8B5CF6")
plt.title("My steps this week")
plt.show()
