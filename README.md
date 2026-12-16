# ASTER 矿床理论影像解读

一个只做 ASTER 遥感图像与成矿模型理论解释的本地网页。它检索资料库中的 ASTER 产品说明和矿床模型理论，再把选中的图像缩略图与资料一起交给支持图像输入的 LLM。

它不判断“这里已经有矿”，也不输出矿体概率。

## 快速启动

要求 Windows 10/11、64 位 Node.js 22.19 或更新的 22.x，以及 Python 3.10 或 3.12。

1. 按[数据准备说明](docs/DATA.md)放置 ASTER 场景并生成本机预览。
2. 复制 `.env.example` 为 `.env`，在本机配置模型服务和 API Key。密钥只放在 `.env`，不要发给同事或提交到 GitHub。
3. 在项目根目录运行 `npm start`。
4. 浏览器打开 `http://127.0.0.1:3080/`。

端口默认只监听 `127.0.0.1`。如要多人访问，需另行增加身份验证和网络访问控制。

## 系统结构

- `public/` 是网页。选择场景、图层并自由提问。
- `server.mjs` 提供本机网页和 `/api/chat`，在服务端读取 `.env` 中的模型密钥。
- `runtime/aster-rag.mjs` 根据图层和问题检索资料库，并读取选中图层的预览图。
- `runtime/aster-model-knowledge.json` 是带来源链接的理论资料库。
- `runtime/prepare_aster_rag.py` 从原始 GeoTIFF 生成网页预览和本机目录索引。
- `docs/EXPLAINER.md` 面向讲解者，说明系统如何工作。
- `docs/INTEGRATION.md` 面向同事，说明接口与扩展方式。
- `docs/DEMO.md` 记录一次真实运行的输入与输出要点。
- `docs/VALIDATION.md` 说明当前标签情况和为何没有准确率数字。

当前检索按图层对应关系和关键词从 12 段已整理资料中选取相关内容，再交给 LLM。资料库可以继续扩充，检索方式也可以在保持来源可追溯的前提下迭代。

## 数据与隐私

原始 `AllData.zip` 和场景图像不包含在这个仓库中。它们只保留在本机 `runtime/research/`，该目录已被 Git 忽略。服务发送给模型的是所选图层的 512 × 384 预览缩略图和检索到的理论文字，完整 GeoTIFF 留在本机。

随数据目录整理出的 GeoVIEW 金矿记录只供位置背景参考，不是像元级金品位标签或独立预测验证。

## 来源

- [Australian ASTER Geoscience Product Notes](https://geodownloads.dmp.wa.gov.au/downloads/geophysics/71088/Australian_ASTER_Geoscience_Product_Notes.pdf)
- [USGS ASTER alteration mapping methods](https://pubs.usgs.gov/of/2013/1139/)
- [USGS ASTER method validation](https://pubs.usgs.gov/publication/sim3190)
- [USGS orogenic gold model](https://pubs.usgs.gov/publication/dr1198/full)
- [USGS epithermal gold-silver model](https://pubs.usgs.gov/publication/sir20105070Q)
- [Western Australia Mineral Systems Atlas](https://www.wa.gov.au/service/natural-resources/mineral-resources/access-the-mineral-systems-atlas)
