# 听风手记 · Breeze

蓝白像素入场，滚动翻到黑色磁带 B 面，再进入可以点开的文章目录。解压项目后双击 `dist/index.html`，就能在本机预览首页、筛选、搜索和正文。

## 第一次发布到 GitHub Pages

以下以公开仓库 `breeze-blog` 和默认分支 `main` 为例。发布后，访客打开网页链接就能阅读。

1. 登录 GitHub，点右上角 **＋ → New repository**。仓库名填 `breeze-blog`，可见性选 **Public**，勾选 **Add a README file** 后创建。若已使用相同仓库名，可换一个，并把下面地址中的仓库名一同替换。
2. 进入仓库的 **Settings → Pages**。在 **Build and deployment → Source** 选择 **GitHub Actions**。项目自带发布工作流。
3. 在 Windows 上，找一个存放项目的目录，打开 PowerShell。把下面的 `你的用户名` 换成自己的 GitHub 用户名，执行克隆命令。

~~~powershell
git clone https://github.com/你的用户名/breeze-blog.git
cd breeze-blog
~~~

4. 解压下载的项目，把解压后**含有 build.ps1 的那一层里面的内容**复制到刚克隆的 `breeze-blog` 文件夹中。覆盖新仓库自带的 README。确认 `.github/workflows/pages.yml`、`build.ps1`、`assets/`、`templates/`、`examples/` 和 `content/` 都在仓库根目录。解压后的 `dist/` 可用于离线预览。
5. 在同一个 PowerShell 窗口提交并上传。若 Git 提示登录，在它打开的 GitHub 页面完成授权。

~~~powershell
git add .
git commit -m "Publish Breeze blog"
git push origin main
~~~

6. 在 GitHub 仓库的 **Actions → Publish blog to GitHub Pages** 查看进度。等 **build** 和 **deploy** 都显示绿色，打开 **Settings → Pages → Visit site**。使用上述仓库名时，公开网址为 `https://你的用户名.github.io/breeze-blog/`。

如果仓库名使用 `你的用户名.github.io`，根网址就是 `https://你的用户名.github.io/`。本项目的链接使用相对路径，两种网址都可用。

## 在 GitHub 网页上发一篇文章

1. 打开仓库里的 `content/_template.md`，复制文件内容。回到 `content` 目录，点 **Add file → Create new file**。
2. 给新文件取名，例如 `my-first-post.md`。文件名会成为文章链接的一部分，中文也可以。以下划线开头的文件是模板或草稿，构建时会跳过。
3. 粘贴模板，修改标题、日期、分类、摘要和正文。开头和结尾的三条短横线界定文章信息。日期使用 `年-月-日`，如下所示。

~~~markdown
---
title: 我的学习笔记
cover: uploads/notes-cover.jpg
preview: uploads/notes-preview.webp
---


## 今天的问题

这里写正文，可以用 **粗体**、列表、引用、表格和代码块。

## 我怎么验证的

这里放过程和结果。
~~~

4. 点 **Commit changes**，将更改提交到 `main`。发布流程会重新生成目录、分类、搜索索引、首页 B 面推荐和独立正文页。目录按日期从新到旧排列。完成后刷新公开网址。
5. 要改文章，打开原来的 Markdown 文件，点铅笔图标编辑并提交。保留文件名可以保持旧链接有效。要撤下文章，可在文件头添加 `draft: true` 后提交。

当前的五篇文章来自 `examples/`，目录和正文都标了「示例」。第一篇正式文章发布后，网站自动只展示 `content/` 中可发布的文章。模板和草稿始终不会进入目录。

### 给文章插图或换封面

把图片提交到仓库的 `assets/uploads/`。例如图片名为 `my-photo.jpg`，正文中写下这一行。

~~~markdown
![这张图的说明](../assets/uploads/my-photo.jpg)
~~~

要把这张图也用作文章封面，在开头两行 `---` 之间加入下面的字段。省略封面字段时会使用默认网点图。

~~~yaml
cover: uploads/my-photo.jpg
cover_alt: 封面图片的文字说明
~~~

## 本地查看修改

解压包里的 `dist/index.html` 可直接打开。若希望在本地预览刚写的 Markdown，在装有 **PowerShell 7.2 或更高版本**的电脑上，于项目根目录运行下面两行。GitHub 的发布流程会自动完成同样的构建。

~~~powershell
pwsh -NoProfile -File ./build.ps1
Start-Process ./dist/index.html
~~~

## 找到发布问题

- **Actions 没有工作流**　检查仓库根目录里是否有 `.github/workflows/pages.yml`，并检查提交是否在 `main` 分支。
- **Configure Pages 报错**　检查 **Settings → Pages → Source** 是否已经选了 **GitHub Actions**，然后在失败的运行页面点 **Re-run all jobs**。
- **新文章没出现**　检查扩展名是否为 `.md`、文件名开头是否有下划线、文章是否标了 `draft: true`，以及最新的发布是否成功。点击工作流里失败的步骤可以看到具体文件和原因。
- **访问地址出现 404**　用 **Settings → Pages → Visit site** 打开实际发布地址。项目站的网址包含仓库名。

[GitHub Pages 发布来源设置](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site) · [自定义发布工作流](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)
