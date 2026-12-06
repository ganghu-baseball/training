# 第 1 課：print、變數、基本運算

# 1. print：把東西顯示在畫面上
print("Hello, Python!")
print("你好，世界")

# 2. 變數：幫資料取一個名字，方便之後使用
name = "小明"      # 字串 (str)：文字
age = 15           # 整數 (int)
height = 170.5     # 小數 (float)

print("名字：", name)
print("年齡：", age)
print("身高：", height)

# 3. 基本運算
a = 10
b = 3
print("加：", a + b)     # 13
print("減：", a - b)     # 7
print("乘：", a * b)     # 30
print("除：", a / b)     # 3.333...
print("整除：", a // b)  # 3
print("餘數：", a % b)   # 1
print("次方：", a ** b)  # 1000

# 4. f-string：把變數放進句子裡（很常用）
print(f"{name} 今年 {age} 歲，身高 {height} 公分")

# 5. type()：查看資料的種類
print(type(name), type(age), type(height))
