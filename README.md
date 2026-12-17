# 钱大力影视 · 现代化Web版

🎬 一个现代化的影视网站，采用Netflix、Disney+风格的UI设计

> **🎉 最新更新 (2026-12-17):**  
> ✅ **所有11个播放源全部修复完成！** 通过页面级referrer policy和智能URL判断，成功解决防盗链问题。  
> 🚀 **新增Linux一键安装脚本！** 支持Ubuntu/Debian/CentOS/RHEL，自动配置systemd服务。  
> 📦 详细安装说明请查看 [INSTALL.md](INSTALL.md)

## ✨ 特性

### 🎨 现代化UI设计
- **深色主题** - 沉浸式观影体验
- **紫蓝渐变** - 独特的品牌配色方案
- **玻璃态效果** - 半透明背景 + 模糊效果
- **流畅动画** - 所有交互都有平滑过渡
- **响应式设计** - 完美适配移动端和桌面端

### 🎯 核心功能
- **分类浏览** - 电影、剧集、综艺、动漫等
- **搜索功能** - 快速查找影片
- **详情页** - 影片信息、播放源、选集列表
- **在线播放** - 支持HLS (m3u8)和MP4格式
- **多播放源** - 自动解析多个视频源

### 🚀 技术栈
- **后端**: Python + Flask
- **前端**: 原生JavaScript + 现代CSS
- **视频播放**: HLS.js
- **API**: dsx_api（自定义影视数据接口）

## 📦 快速开始

### 🚀 Linux一键安装（推荐）

```bash
# 下载并运行安装脚本
wget https://raw.githubusercontent.com/qiandali1999/dsx-movie-web/ui-redesign/install.sh
sudo bash install.sh
```

脚本会自动完成所有配置，安装后访问 `http://your-server-ip:8080`

📖 **详细安装文档**: [INSTALL.md](INSTALL.md) - 包含完整的安装、配置、反向代理、常见问题等

### 🛠️ 手动安装

**环境要求**
- Python 3.6+
- pip

**快速启动**
```bash
# 克隆项目
git clone -b ui-redesign https://github.com/qiandali1999/dsx-movie-web.git
cd dsx-movie-web

# 安装依赖
pip install Flask cryptography

# 启动服务
python app.py
```

**访问网站**  
打开浏览器访问：`http://localhost:8080`

**环境变量配置**
```bash
PORT=9999 BIND=0.0.0.0 python app.py
```

## 🎨 UI设计亮点

### 首页
- **大卡片设计** - 2:3比例的影片海报
- **悬停效果** - 卡片放大、多层阴影
- **网格布局** - 自适应列数，响应式间距

### 详情页
- **全屏模态框** - 沉浸式体验
- **渐变背景** - 视觉层次分明
- **现代化Tab** - 选集/详情切换
- **播放源标签** - 多源选择

### 交互动画
- **cubic-bezier缓动** - 自然流畅的动画曲线
- **页面过渡** - 淡入淡出效果
- **按钮反馈** - 悬停、点击状态

## 📸 预览

### 首页
![首页](https://via.placeholder.com/800x450/0a0a0a/ffffff?text=首页预览)

### 详情页
![详情页](https://via.placeholder.com/800x450/0a0a0a/ffffff?text=详情页预览)

## 🔧 配置说明

### 环境变量
- `PORT`: 服务端口（默认8080）
- `BIND`: 绑定地址（默认127.0.0.1）

### 缓存配置
- API响应缓存：10分钟
- 解析结果缓存：1小时
- 并发解析限制：3个

## 📝 开发日志

### v2.1 - 播放源全面修复 (2024-12-07)
- 🎉 **所有11个播放源全部可用** - 100%成功率
- 🔧 **修复防盗链问题** - 添加页面级referrer policy
- 🎯 **改进URL判断逻辑** - 正确处理网页地址和视频URL
- 🧪 **新增诊断工具** - test_resolve.py可测试所有播放源
- 📦 **Linux一键安装** - 支持Ubuntu/Debian/CentOS/RHEL
- 📚 **完整文档** - INSTALL.md包含详细的安装和配置说明
- 🛠️ **systemd服务** - 自动配置服务管理
- 🌐 **反向代理配置** - 提供Nginx和Apache配置示例

### v2.0 - UI大改版 (2024-12-07)
- 🎨 完全重写CSS，参考Netflix、Disney+设计
- 🌈 紫蓝渐变品牌色 + 深色主题
- 💎 玻璃态效果和流畅动画
- 📱 响应式设计优化
- 🎯 更好的视觉层次和用户体验

### v1.0 - 功能完整版
- ✅ 选集显示修复
- ✅ 分类切换功能
- ✅ 播放功能重写
- ✅ 多播放源支持

## 📄 许可证

MIT License

## 🤝 贡献

欢迎提交Issue和Pull Request！

## 📧 联系方式

GitHub: [@qiandali1999](https://github.com/qiandali1999)

---

⭐ 如果这个项目对你有帮助，请给个Star支持一下！
