---
title: JNCTF_wp
date: 2026-11-06
category: 比赛wp
cover: uploads\jnctf-wp\cover1.jpg
preview: uploads\jnctf-wp\cover1.jpg
summary: jnctf-writeup
---

# misc
## 签到
### 先观察
给出了两行字符
```text
FEyVFgAgFcyraZuwNgh6NCHe4uh2d4==

Xq7MzP2xKvR9bTeW4hLs0YcNjF8aU3GdmV5rQwEt1HpOkAn6ByJfCuZgDI+/Sloi
```
第一眼看可以发现第一行其实是 base64 编码 但是不能直接进行解码
因为第二行 给出了类似字符表的东西 *Sloi*
已知标准的字符表是 

`ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/`

### 一一对应
所以解体的时候要把题目字符换回标准字符
举个简单的例子
| 题目字符 | 在自定义表中的下标 | 标准表中相同下标的字符 |
|---|---:|---|
| `F` | 25 | `Z` |
| `E` | 38 | `m` |
| `y` | 49 | `x` |
| `V` | 33 | `h` |

一一对应得到还原为标准Base64：`ZmxhZ3t3ZWxjb21lX3RvX0pOQ1RGfQ==`
在进行base64解码得到flag
`flag{welcome_to_JNCTF}`

## 奶娃快跑
题目*提示奶娃可以跑到12233吗？*
意思就是跑到12233就可以了
但是我查看网页源代码没有找到
这个我实在没找突破口就直接手搓了~~跑酷手子~~
![alt text](../assets/uploads/jnctf-wp/image-5.png)

# web
## httpcat

### 网页上

发现有这个
```http
Go to "/meow" meow~
```
接着顺手在网址栏后面加上了`/meow`回车
又有`GET me with param neko=🐱 meow~`的字样

### burp上的操作

1. 由上面可以知道 需要更改抓包的网址 repeater 里的第一行的请求头 (应该叫请求头吧)
第一次我试了 GET /meow?neko🐱 HTTP/1.1
但是返回来的是
```http
HTTP/1.0 200 OK
Server: BaseHTTP/0.6 Python/3.12.14
Date: Fri, 06 Nov 2026 15:37:59 GMT
Content-Type: text/plain; charset=utf-8
Content-Length: 33

GET me with param neko=🐱 meow~
```
一样的内容
接着我就想起来了在ctf2上做的题目 要把某些文字符号进行url编码
这里使用了这个在线工具 `https://tool.oschina.net/encode?type=4`
就试着把🐱 url编码得到 `%F0%9F%90%B1`

接着重新试了一下
```http
GET /meow?neko=%F0%9F%90%B1 HTTP/1.1
```
返回
```http
HTTP/1.0 200 OK
Server: BaseHTTP/0.6 Python/3.12.14
Date: Fri, 06 Nov 2026 15:45:18 GMT
Content-Type: text/plain; charset=utf-8
Content-Length: 13

POST me meow~
```
2. 接着试着将 get 改为 post
返回了
```http
HTTP/1.0 200 OK
Server: BaseHTTP/0.6 Python/3.12.14
Date: Fri, 06 Nov 2026 15:47:03 GMT
Content-Type: text/plain; charset=utf-8
Content-Length: 66

Give me a JSON array containing catfood and milk in the body meow~
```
其中 **Give me a JSON array** 有可能是线索 **catfood and milk**当时想的有可能是线索
要求body里放JSON数组 接着就又添加了

```http 
Content-Type: application/json
```
但是返回的还是之前一样的内容 这时候就在想是不是 **catfood and milk** 也是条件
接着在最后面添加了 ["catfood","milk"]

然后又返回了 `Only CatBrowser is allowed meow~` 的字样
这是在提示应该添加 `User-Agent`

之后又更改了 `User-Agent: CatBrowser` 在前面

又提示了`Basic Auth is enabled meow~ (Hint: Bruteforce needed)`

### 爆破
#### Authorization设置
先在 repeater 里新增一个Authorization头

```http
Authorization: Basic admin:password
```
#### 设置payload
1. 这里我添加了我觉得有可能的用户名密码

```text
admin:admin
admin:password
admin:123456
cat:cat
cat:meow
neko:neko
neko:meow
root:root
test:test
guest:guest
```
2. 这里需要手动添加一下攻击的位置 
3. 在`Payload processing`中勾选`Base64-encode`这样做是为了符合Authorization的格式
4. start attack

这里我卡住了十几分钟 最后的 length 居然一样长 到最后才发现是 Payloads encoding 有个URL encoding 的选项 要把那个给取消掉()

![alt text](../assets/uploads/jnctf-wp/image.png)

### FLAG
得到了新的线索
```http
FLAG me meow~
```
一开始看到这个想不出来往哪里走 但是又想到了前面的`POST me meow~`
联系了一下 试着把 把HTTP方法改成`FLAG`

之后显示了`You WIN meow~` 在burp里的搜索搜了flag的字样
藏在了注释里面

![alt text](../assets/uploads/jnctf-wp/image-2.png)

flag{hT7P_i5_BaSIc_In_We6_eeab207efd64}

## 脑力训练台
### 检查源代码
一开始我也不知道从哪里入手 但是看到题目给的信息 **礼物也许还藏在另一个角落** 于是打算先看看源代码
ctrl + u 打开源代码页面 发现并没有期待的flag
但是发现了两个链接
```php
<script type="module" crossorigin src="/assets/index CQUz4jXF. js"></script>
<link rel="stylesheet" crossorigin href="/assets/index-BW5aa193. css">
```
接着就开始逐一检查这两个页面 ctrl+f搜索flag的字样 第一个json文件里没有发现
但是检查到第二个css文件时找到了一串在flag字样中间的base64字符串

![alt text](../assets/uploads/jnctf-wp/image-4-1.png)

于是试着解码了一下 结果还真的试出来了就是flag
flag{Look_theru_ms_a_gmft_at_the_front}

## slay_the_spire_67
### 收集线索
打开页面链接之后 发现竟然是杀戮尖塔的网页版游戏~~这是个好东西呀~~
我看着游戏页面没有什么两样就先ctrl+u 检查网页源代码了 一开始我是以flag为搜索对象 ctrl+f进行搜索 检查到json文件时在将近200个的相似词条里面找到了不同寻常的一项
```js
window.alert(`还需连续赢下 ${E-O} 场即可获得 flag。`)
```
说明这道题需要连胜才可以拿到flag

再看这句话的前后还有这一句特别重要 `vgt(r.win).then(({ streak: O, target: E, flag: L }) => { ... })` 说明了streak target flag三个字段来自vgt()
接着在搜索vgt的位置 找到了下面这一段
```js
fetch("/api/result", {
  method: "POST",
  body: JSON.stringify({ won: i, runId: t })
})

fetch("/api/result", {
  method: "POST",
  credentials: "same-origin",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ won: i, runId: t })
});
```
第一段指的是领一个runid 第二段指的就是上报输赢 和上面发现的连胜相吻合
再网上看就是返回值处理了
```js
const r = await e.json();
```
证据收集到这里就可以知道了
- 服务端只接收两个字段：`won`（是否胜利）和 `runId`（本局编号）
- 胜负由客户端自己上报
- 连胜达到 `target` 后，服务端会把 `flag` 放进响应里
- 先手工提交一次 看看 `target` 是多少
这就该用Burp里面的repeater了

### 转战burp
#### 找到验证身份的东西
进入游戏burp的http history里面有上面提到的api/run右键选中 在repeater中发送
返回
```http
HTTP/1.1 200 OK
Content-Type: application/json; charset=utf-8
Cache-Control: no-store
Content-Length: 48

{"runId":"38e88fbc-225b-4c56-80d5-9b6d30ff0ef6"}
```
这里需要我们注意到`cookie`（在请求里面有）和`runid`

#### 伪发送一次成功 检查是否假设成功
在repeater里再开一个标签页 构造请求
```http
POST /api/result HTTP/1.1
Host: 172.18.137.222:25809
Content-Type: application/json
Cookie: ctf_session=366cb461-d9dd-41cf-926f-6f52c34893d1
Content-Length: 59

{"won":true,"runId":"38e88fbc-225b-4c56-80d5-9b6d30ff0ef6"}
```
这次返回了
```http
HTTP/1.1 200 OK
Content-Length: 36
Content-Type: application/json; charset=utf-8
Cache-Control: no-store

{"streak":1,"target":67,"flag":null}
```
观察可以知道`streak`就是当前连胜数 `target`是目标值：**67**
但是这里如果想要再次send会返回` {"error":"invalid or already used runId"}`
所以就要重新回到刚刚的`/api/run`里面进行重新获得`runid`
再回到构造的请求里面把旧的`runid`替换掉 send

#### 如此重复67次就好了