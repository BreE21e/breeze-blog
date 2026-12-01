---
title: C 字符串在哪里结束？
date: 2026-11-23
category: 开发
summary: 画出四个格子，看看字符数量和数组大小为什么不同。
cover: string.webp
---

## 先数一遍格子

字符串字面量 `"cat"` 有三个可见字母。用它初始化字符数组时，还需要给空字符 `'\0'` 留一个位置。把四个格子画出来，就容易看清两种长度分别数了什么。

~~~c
char word[] = "cat";
/* word[0]    word[1]    word[2]    word[3]
     'c'        'a'        't'        '\0'  */
~~~

## 在程序里印证

下面的 `word` 是当前作用域中定义的数组。`sizeof word` 给出它占用的字节数，`strlen(word)` 数第一个空字符之前的字符。

~~~c
#include <stdio.h>
#include <string.h>

int main(void)
{
    char word[] = "cat";
    printf("%zu %zu\n", sizeof word, strlen(word));
    return 0;
}
~~~

程序输出 `4 3`。如果打印前加上 `word[1] = '\0';`，数组的四个格子仍然都在，字符串却在第二个格子就停下。现在的输出是 `4 1`。
