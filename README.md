# 留白 · 照片边框

一款在浏览器中运行的照片边框与文字排版工具。选择照片后，可以调整边框、文字和画布，并导出处理后的图片。

## 功能

- 多种边框样式、自定义背景、留白、圆角和阴影。
- 添加标题、摄影信息等文字，可读取照片中可用的 EXIF 信息。
- 支持 JPG、PNG、WebP 图片，支持批量处理并导出 ZIP。
- 保存和导入个人模板，支持预览、原图对照和撤销。

照片在浏览器本地处理，不需要上传到服务器。个人模板保存在当前浏览器的本地存储中；清理浏览器数据前，请先导出备份。批量编辑的单张设置保存在当前页面会话中，刷新后不会恢复。

## 在线体验
https://msw656.github.io/-/

<img width="1367" height="950" alt="image" src="https://github.com/user-attachments/assets/86931247-5efb-4c60-b29a-3922de6fb94d" />

## 使用

下载项目后，打开 `index.html` 即可使用，无需安装依赖或构建。建议使用较新的 Chrome、Edge 等浏览器。

也可以在项目目录运行本地静态服务器（需安装 Python）：

```bash
python -m http.server 8000
```

然后在浏览器访问 `http://localhost:8000/`。更多操作和限制请参阅 [使用说明.txt](使用说明.txt)。

## 测试

测试使用 Node.js 内置模块，无需安装 npm 依赖。在项目目录的 PowerShell 中执行：

```powershell
Get-ChildItem tests\*.cjs | ForEach-Object { node $_.FullName; if ($LASTEXITCODE -ne 0) { throw "测试失败：$($_.Name)" } }
```

这些自动测试主要验证核心逻辑，不能替代浏览器中的实际操作和不同设备的兼容性检查。浏览器内也可打开 `diagnostics.html` 运行自检。

## 使用许可

版权所有 © 2026 msw656。本项目允许非商业用途下使用、Fork、修改和分享；商业使用须事先获得书面授权。完整条件见 [LICENSE.txt](LICENSE.txt)。本许可不适用于另有授权条款的第三方内容。

本项目使用了非商业限制，因此不属于开源促进会定义的开源许可。
